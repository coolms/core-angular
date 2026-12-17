import {
    computed,
    inject,
    Injectable,
    InjectionToken,
    makeEnvironmentProviders,
    provideAppInitializer,
    type EnvironmentProviders,
    type Provider,
    type Type,
} from '@angular/core';
import type { CanMatchFn, Route, Routes } from '@angular/router';
import { provideStore, Store } from '@ngxs/store';
import { from, map, of, switchMap, take, type Observable } from 'rxjs';
import type { ApiManifest } from '../../api/api-manifest.types';
import { AuthState } from '../../auth/auth.state';
import { AppInitService } from '../../bootstrap/app-init.service';
import { ConsoleAccessService } from '../../bootstrap/console-access.service';
import { ComponentRegistry } from '../../navi-graph/component-registry';
import { AppConfigState } from '../../state/app-config.state';
import {
    assembleConsole,
    CONSOLE_CONTRACT,
    isPortProvision,
    type ConsoleEntry,
    type ConsoleOverlay,
    type ConsolePanel,
    type ConsoleTopbarItem,
} from './console-v1';

/**
 * The host side of `console@1`: what a theme calls to turn the assembled
 * entries into routes, providers and the lists its shell renders.
 *
 * Activation is the backend's: `GET /app-config` carries `ui.modules`, the
 * modules whose console entry the installer matched against the theme's
 * declaration. A module in the bundle but not in that list is dormant -- no
 * route matches, no tile, no overlay; a module in the list but not in the
 * bundle is reported by name ({@link ConsoleActivation.missing}), never
 * silently absent.
 */

/** Every entry this build assembled, after {@link assembleConsole}'s checks. */
export const CONSOLE_ENTRIES = new InjectionToken<readonly ConsoleEntry[]>('coolms.console.entries');

/**
 * The port a dock panel talks back through: the layout provides one per
 * panel it mounts, so the panel never needs an output the slot cannot carry.
 */
export abstract class ConsolePanelHost {
    abstract close(): void;
    abstract maximize(on: boolean): void;
}

/** The console modules the manifest says are installed here. */
export function installedConsoleModules(manifest: ApiManifest | null): ReadonlySet<string> {
    return new Set(
        (manifest?.ui?.modules ?? [])
            .filter(m => m.contract === CONSOLE_CONTRACT.name)
            .map(m => m.module),
    );
}

@Injectable({ providedIn: 'root' })
export class ConsoleActivation {
    private readonly entries = inject(CONSOLE_ENTRIES, { optional: true }) ?? [];
    private readonly manifest = inject(Store).selectSignal(AppConfigState.manifest);

    readonly installed = computed(() => installedConsoleModules(this.manifest()));

    /** The entries of installed modules, in assembly order. */
    readonly active = computed(() => this.entries.filter(e => this.installed().has(e.module)));

    readonly topbar = computed<readonly ConsoleTopbarItem[]>(() =>
        this.active().flatMap(e => e.topbar ?? [])
            .slice()
            .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    );
    readonly overlays = computed<readonly ConsoleOverlay[]>(() => this.active().flatMap(e => e.overlays ?? []));
    readonly panels   = computed<readonly ConsolePanel[]>(() => this.active().flatMap(e => e.panels ?? []));

    /** Modules the manifest names that this build has no entry for: what a diagnostics page shows by name. */
    readonly missing = computed(() =>
        [...this.installed()].filter(m => !this.entries.some(e => e.module === m)).sort(),
    );

    isInstalled(module: string): boolean {
        return this.installed().has(module);
    }
}

/**
 * `canMatch` for a module's mount: the route exists only where the module is
 * installed. Answered once the manifest is in: on a cold deep link the router
 * recognises the URL while the initializer is still fetching `/theme/config`
 * (the two run as parallel initializers), and a synchronous read then found
 * no module installed, so every pasted module URL fell to the wildcard and
 * landed on the dashboard (no chunk requested for the mount, the dashboard's
 * instead). `ready$` is what the auth guard waits on
 * too, and it fires whether or not the config fetch succeeded.
 *
 * !! Then the console's own manifest, when someone is signed in: `ui.modules` is
 * the console's, not the public config's, and arrives with it
 * ({@link ConsoleAccessService}). canMatch runs before the layout's auth guard,
 * which asks the same question, so answering from the public config alone said
 * "no" to every module once that config stopped carrying them. Nobody signed in:
 * nothing is asked, the answer is the public config's, and the layout's guard
 * sends the person to sign in. A refusal merges nothing, so the answer is no.
 *
 * Nobody signed in: the mount is taken as there, so the layout's guard sees the address asked for and sends the person to
 * sign in with it, and a link leads on once they are. Signed in, the question is asked again and a module that is not
 * installed falls to the wildcard as before. Every request is still decided by the server.
 */
export function consoleModuleInstalled(module: string): CanMatchFn {
    return (): Observable<boolean> => {
        const activation    = inject(ConsoleActivation);
        const consoleAccess = inject(ConsoleAccessService);
        const store         = inject(Store);
        return inject(AppInitService).ready$.pipe(
            take(1),
            switchMap(() => (store.selectSnapshot(AuthState.isAuthenticated) ? from(consoleAccess.ensure()) : of('nobody' as const))),
            map(asked => asked === 'nobody' || activation.isInstalled(module)),
        );
    };
}


/**
 * The children a theme mounts under its authenticated layout for the
 * assembled entries: one `Route` per mount, lazy as written, `data` from the
 * entry's nav hint, `canMatch` from the manifest. The theme keeps its own
 * shape around them (login, the layout, `canActivate: [authGuard]`, the
 * wildcard).
 */
export function consoleChildren(entries: readonly ConsoleEntry[]): Routes {
    const routes: Routes = [];
    for (const e of assembleConsole(entries)) {
        for (const m of e.routes ?? []) {
            if ('redirectTo' in m) {
                routes.push({ path: m.path, redirectTo: m.redirectTo, pathMatch: 'full' });
                continue;
            }
            const route: Route = {
                path: m.path,
                canMatch: [consoleModuleInstalled(e.module)],
                ...(m.nav ? { data: { ...m.nav } } : {}),
                ...(m.providers ? { providers: [...m.providers] } : {}),
            };
            if ('children' in m) {
                route.loadChildren = m.children;
            } else {
                route.loadComponent = m.component;
            }
            routes.push(route);
        }
    }
    return routes;
}

/**
 * The providers a theme adds for the assembled entries: the store with the
 * host's states and every module state -- in its strict-CSP mode, which reads
 * a selector's path without `new Function`, so the admin needs no `'unsafe-eval'`
 * (every eval its CSP reported was that getter) -- the registry bindings (an
 * initializer, so they exist before the first render), every module
 * provision, and {@link CONSOLE_ENTRIES} for the shell. Place it AFTER the
 * library providers a module's provisions extend (the editor bridge, the
 * PDF viewer), as the hand-written lines were.
 */
export function provideConsole(
    entries: readonly ConsoleEntry[],
    options: { readonly hostStates: readonly Type<unknown>[] },
): EnvironmentProviders {
    const checked = assembleConsole(entries);
    const providers: (Provider | EnvironmentProviders)[] = [
        { provide: CONSOLE_ENTRIES, useValue: checked },
        provideStore(
            [...options.hostStates, ...checked.flatMap(e => e.states ?? [])],
            { compatibility: { strictContentSecurityPolicy: true } },
        ),
        provideAppInitializer(() => {
            const registry = inject(ComponentRegistry);
            for (const e of checked) {
                for (const b of e.bindings ?? []) registry.register(b.name, b.component);
            }
        }),
    ];
    for (const e of checked) {
        for (const p of e.providers ?? []) {
            providers.push(isPortProvision(p) ? { provide: p.port, useExisting: p.useExisting } : p);
        }
    }
    return makeEnvironmentProviders(providers);
}

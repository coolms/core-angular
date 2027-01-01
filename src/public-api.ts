/**
 * `@coolms/core-angular` -- the CoolMS client runtime for Angular.
 *
 * Everything a CoolMS front-end needs before it has any UI: the session and its
 * refresh/cross-tab machinery, the boot manifest and app config, theme and user
 * preferences, error handling, the HTTP interceptors, and the wire types the
 * backend's form-render and navi-graph endpoints emit.
 *
 * It is deliberately NOT "the admin's core": nothing here is admin chrome. It is
 * also not a general Angular library -- every endpoint it speaks is a CoolMS
 * one, so it is worthless without a CoolMS backend. The layering is
 *
 *     @coolms/core-angular  ->  @coolms/admin-ui-angular  ->  @coolms/x-ui-angular
 *
 * and the reason it must be a package rather than app code is federation: the
 * kit and every remote need this at runtime as ONE `singleton`, and a remote
 * cannot import from its host.
 *
 * This barrel is the whole public surface. Nothing outside `core/` may deep-link
 * past it -- eslint enforces that, so this file is what "core exports" MEANS. A
 * symbol not listed here is internal, and adding one is a deliberate act.
 *
 * The single component (`LoginComponent`) is here on purpose: core owns the auth
 * lifecycle, so it ships a working sign-in rather than leaving every consumer to
 * rebuild one against endpoints only core knows.
 */

// -- Wire types + the API client core owns ------------------------------------
export * from './api/api-manifest.types';
export * from './api/auth.types';
export * from './api/form-render.types';
export * from './api/hydra.types';
export * from './api/auth-audience';
export * from './api/identity-api.client';
export * from './api/realtime-token.client';

// -- Session ------------------------------------------------------------------
export * from './auth/auth.actions';
export * from './auth/auth.state';
export * from './auth/auth.guard';
export * from './auth/audience-refusal';
export * from './auth/login-page.guard';
// The password that must change first: the declared refusal, where the host draws the change, the guards.
export * from './auth/password-change';
export * from './auth/password-change-page.guard';
export * from './auth/auth.interceptor';
export * from './auth/auth-refresh.coordinator';
export * from './auth/cross-tab-auth-sync.service';
// Elevation as session state: the state, the port the prompt binds to, the service
// that reads one source, and the interceptor that opens the prompt on a 403.
export * from './auth/elevation.types';
export * from './auth/elevation-prompt.port';
export * from './auth/elevation.service';
export * from './auth/elevation.interceptor';
export * from './auth/elevated-windows.service';
export * from './auth/elevation-ending-bar.component';
export * from './auth/login/login.component';

// -- Boot + configuration -----------------------------------------------------
export * from './bootstrap/app-init.service';
export * from './bootstrap/console-access.service';
export * from './config/config.service';
export * from './state/app-config.state';

// -- Cross-cutting services ---------------------------------------------------
export * from './errors/error-handler.service';
export * from './errors/problem-words';
export * from './theme/theme.service';
// The platform's loader mark. It lives here rather than in the UI kit
// because the kit is not the lowest layer that needs it: the editor sits
// ABOVE the kit and still has to show it, and a second copy of a brand
// mark is worse than a component in a runtime package.
export * from './loader/cms-loader.component';
export * from './services/user-preferences.service';
export * from './services/user-preferences.types';
export * from './services/preferences-notice.port';
export * from './sidebar/sidebar-state.service';
export * from './entity-search/entity-search.service';

// -- Navigation graph ---------------------------------------------------------
export * from './navi-graph/navi-graph.service';
export * from './navi-graph/navi-graph.types';
export * from './navi-graph/component-registry';

// -- Host contracts (the platform rule: hosts implement contracts, modules offer entries) -------------------------------------
// `console@1`: the types a module's entry is written against, and the host
// side a theme calls to assemble, activate and provide the entries.
export * from './contracts/console/console-v1';
export * from './contracts/console/console-host';

// -- Section scoping ----------------------------------------------------------
// The interceptor stamps `X-CoolMS-Section`; the port is how the app tells it
// which section is active without core naming a feature.
export * from './interceptors/section.interceptor';
export * from './section/current-section.port';

// -- Floating menus: one open in the whole app ----------------------------------
export * from './floating/floating-menus.service';
export * from './floating/floating-positions';

// -- What every editor draws around its document --------------------------------
// Here and not in the UI kit, which itself uses the text editor in its forms:
// an editor that took them from the kit would close a circle.
export * from './editor-bars/cms-toolbar-row.component';
export * from './editor-bars/cms-toolbar-tabs.component';
export * from './editor-bars/cms-editor-statusbar.component';
export * from './editor-bars/cms-side-panel.component';
export * from './editor-bars/side-panel-keeper.service';

// -- The one context menu, and what decides about its items ----------------------
// Here and not in the UI kit for the same reason: the editors open it too. The
// kit passes these on under the same names.
export * from './context-menu/context-menu.component';
export * from './context-menu/context-menu.service';
export * from './esc-coordinator/esc-coordinator.service';
export * from './keyboard-scope/keyboard-scope.service';
export * from './availability/capability-state';
export * from './availability/disabled-by';
export * from './availability/node-availability';
export * from './availability/selection-cardinality';

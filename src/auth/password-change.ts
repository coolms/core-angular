import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { type CanActivateFn, Router, type UrlTree } from '@angular/router';
import { catchError, throwError } from 'rxjs';

/** The problem type the server answers while the account must change its password first. */
export const PASSWORD_CHANGE_REQUIRED_TYPE = '/errors/password-change-required';

/** The declared form the password change draws, as the server names it in the refusal (`form`). */
export const PASSWORD_CHANGE_FORM = 'identity.password_change';

/** Where the host draws the password change: a route of its own, outside the guarded pages. */
export const PASSWORD_CHANGE_ROUTE = new InjectionToken<string>('PASSWORD_CHANGE_ROUTE', {
    providedIn: 'root',
    factory: () => '/password-change',
});

/** Whether an answer is the declared "change your password first" refusal (403, its problem type). */
export function isPasswordChangeRequired(err: unknown): boolean {
    if (!(err instanceof HttpErrorResponse) || err.status !== 403) {
        return false;
    }
    const body = err.error;
    const type = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)['type'] : undefined;

    return typeof type === 'string' && (type === PASSWORD_CHANGE_REQUIRED_TYPE || type.endsWith(PASSWORD_CHANGE_REQUIRED_TYPE));
}

/**
 * Where to go after the change: a path inside this app (one leading slash, no scheme, no host), else its home. The
 * server carries no return address, so the host keeps it; anything else in `next` is ignored, never followed.
 */
export function safeNext(raw: string | null | undefined): string {
    if (typeof raw !== 'string' || raw === '' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
        return '/';
    }
    if (/[\u0000-\u001f]/.test(raw)) {
        return '/';
    }

    return raw;
}

/**
 * The account must change its password before anything else: known from the sign-in's answer
 * (`passwordChangeRequired`), or from the declared refusal of any later call. Cleared on sign-out here; the host's
 * password change page must call {@link clear} itself when the change succeeds, or the guards keep sending the person
 * back to it.
 */
@Injectable({ providedIn: 'root' })
export class PasswordChangeGate {
    private readonly route = inject(PASSWORD_CHANGE_ROUTE);
    readonly required = signal(false);

    mark(): void {
        this.required.set(true);
    }

    clear(): void {
        this.required.set(false);
    }

    /** Whether a router URL is the password change itself. */
    isHere(url: string): boolean {
        return url === this.route || url.startsWith(this.route + '?') || url.startsWith(this.route + '#');
    }

    /** The password change, keeping where the person was going (`next`); that address itself is never a `next`. */
    urlTree(router: Router, going: string | null | undefined): UrlTree {
        const at = typeof going === 'string' ? going : '/';
        const next = this.isHere(at) ? '/' : safeNext(at);

        return router.createUrlTree([this.route], next === '/' ? {} : { queryParams: { next } });
    }
}

/**
 * The declared refusal of any call sends the person to the password change, keeping where they were; the refusal is
 * still the caller's error. Already there, nothing moves.
 */
export const passwordChangeInterceptor: HttpInterceptorFn = (req, next) => {
    const gate = inject(PasswordChangeGate);
    const router = inject(Router);

    return next(req).pipe(
        catchError((err: unknown) => {
            if (isPasswordChangeRequired(err)) {
                gate.mark();
                const at = router.url;
                if (!gate.isHere(at)) {
                    void router.navigateByUrl(gate.urlTree(router, at));
                }
            }
            return throwError(() => err);
        }),
    );
};

/** The guarded pages wait while the password must change first: the person is sent to it, keeping the page asked for. */
export const passwordChangeGuard: CanActivateFn = (_route, state) => {
    const gate = inject(PasswordChangeGate);

    return gate.required() ? gate.urlTree(inject(Router), state.url) : true;
};

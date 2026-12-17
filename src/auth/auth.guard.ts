import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { from, map, of, switchMap, take } from 'rxjs';
import { Store } from '@ngxs/store';
import { AuthState } from './auth.state';
import { AppInitService } from '../bootstrap/app-init.service';
import { ConsoleAccessService } from '../bootstrap/console-access.service';
import { PasswordChangeGate } from './password-change';
import { RETURN_PARAM, returnAfterSignIn } from './return-after-sign-in';

/**
 * Protects routes that require authentication.
 *
 * The guard is intentionally ASYNC: it waits for AppInitService.ready$ before
 * evaluating auth state.  Without this, Angular's router can evaluate
 * isAuthenticated while APP_INITIALIZER is still in-flight -- RestoreSession
 * will have placed a non-null (but expired) token in state, causing the guard
 * to pass even though the subsequent config/refresh requests will fail and
 * dispatch Logout.  Waiting for ready$ guarantees the auth state is settled.
 *
 * Signed in is not enough: the console is granted, and the server says to whom
 * (ConsoleAccessService). An account it refuses -- a customer who registered on the
 * public site -- is signed out of this sign-in, on the server as well as here, and
 * sent to the login page, which says why. A failure to ask is not a refusal: the console opens, and every request it
 * makes is still decided by the server.
 *
 * Somebody not signed in is asked to, and the address they asked for goes with them, so a link leads on once they are.
 */
export const authGuard: CanActivateFn = (_route, state) => {
    const passwordChange = inject(PasswordChangeGate);
    const init    = inject(AppInitService);
    const store   = inject(Store);
    const router  = inject(Router);
    const consoleAccess = inject(ConsoleAccessService);

    return init.ready$.pipe(
        take(1),
        switchMap(() => {
            if (!store.selectSnapshot(AuthState.isAuthenticated)) {
                const asked = returnAfterSignIn(state.url);
                const queryParams = asked === null ? {} : { [RETURN_PARAM]: asked };
                return of(router.createUrlTree(['/login'], { queryParams }));
            }
            // The password must change first: nothing else is asked until it has, the console's grant included.
            if (passwordChange.required()) {
                return of(passwordChange.urlTree(router, state.url));
            }
            return from(consoleAccess.ensure()).pipe(
                switchMap(access => {
                    // Signed out while asking: nobody to open the console for.
                    if (!store.selectSnapshot(AuthState.isAuthenticated)) {
                        return of(router.createUrlTree(['/login']));
                    }
                    if ('refused' !== access && 'sign-in-again' !== access) {
                        return of(true);
                    }
                    const reason = 'refused' === access
                        ? ConsoleAccessService.REFUSED_REASON
                        : ConsoleAccessService.SIGN_IN_AGAIN_REASON;
                    // A sign-in that has to be made again keeps the address asked for, as one never made does.
                    const asked = 'refused' === access ? null : returnAfterSignIn(state.url);
                    const queryParams = asked === null ? { reason } : { reason, [RETURN_PARAM]: asked };
                    return consoleAccess.signOut().pipe(
                        map(() => router.createUrlTree(['/login'], { queryParams })),
                    );
                }),
            );
        }),
    );
};

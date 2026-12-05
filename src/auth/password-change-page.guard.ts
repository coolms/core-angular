import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { map, take } from 'rxjs';
import { AppInitService } from '../bootstrap/app-init.service';
import { AuthState } from './auth.state';

/**
 * Guards the password change page: it is for a signed-in person (one who must change it first, or anyone changing
 * their own), so a signed-out one is sent to the sign-in. It waits for the session to settle, as the other guards do.
 */
export const passwordChangePageGuard: CanActivateFn = () => {
    const init = inject(AppInitService);
    const store = inject(Store);
    const router = inject(Router);

    return init.ready$.pipe(
        take(1),
        map(() => store.selectSnapshot(AuthState.isAuthenticated) ? true : router.createUrlTree(['/login'])),
    );
};

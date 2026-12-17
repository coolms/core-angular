import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import { Store } from '@ngxs/store';
import { firstValueFrom, isObservable, of, type Observable } from 'rxjs';
import { authGuard } from './auth.guard';
import { AppInitService } from '../bootstrap/app-init.service';
import { ConsoleAccessService, type ConsoleAccess } from '../bootstrap/console-access.service';
import { PasswordChangeGate } from './password-change';

/**
 * The admin opens for an account the console is granted to, and for no other.
 *
 * Coverage:
 *   1. Not signed in: the login page, and the console is not asked.
 *   2. Granted: the route opens.
 *   3. Refused: this sign-in is signed out (the service ends it on the server), and the
 *      login page says why.
 *   4. Unknown (the question failed): the route opens -- the server still decides
 *      every request the console makes.
 *   5. Signed out while asking: the login page, not an open route for nobody.
 */
describe('authGuard', () => {
    let dispatched: unknown[];
    let asked: number;
    let signedOut: number;

    const run = async (
        authenticated: boolean,
        access: ConsoleAccess,
        stillSignedIn: boolean = authenticated,
        mustChangePassword = false,
    ): Promise<boolean | UrlTree> => {
        dispatched = [];
        asked = 0;
        signedOut = 0;
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: AppInitService, useValue: { ready$: of(undefined) } },
                {
                    provide: Store,
                    useValue: {
                        selectSnapshot: () => (asked > 0 ? stillSignedIn : authenticated),
                        dispatch: (action: unknown) => { dispatched.push(action); return of(undefined); },
                    },
                },
                {
                    provide: ConsoleAccessService,
                    useValue: {
                        ensure: () => { asked++; return Promise.resolve(access); },
                        signOut: () => { signedOut++; return of(undefined); },
                    },
                },
            ],
        });
        if (mustChangePassword) {
            TestBed.inject(PasswordChangeGate).mark();
        }
        const result = TestBed.runInInjectionContext(
            () => authGuard({} as ActivatedRouteSnapshot, { url: '/content/pages?tab=2' } as RouterStateSnapshot),
        );
        return isObservable(result)
            ? firstValueFrom(result as Observable<boolean | UrlTree>)
            : (result as boolean | UrlTree);
    };

    const url = (result: boolean | UrlTree): string =>
        result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : String(result);

    it('sends an anonymous visitor to sign in without asking the console', async () => {
        expect(url(await run(false, 'granted'))).toBe('/login?return=%2Fcontent%2Fpages%3Ftab%3D2');
        expect(asked).toBe(0);
    });

    it('opens for an account the console is granted to', async () => {
        expect(await run(true, 'granted')).toBe(true);
        expect(signedOut).toBe(0);
    });

    it('signs a refused account out and says why on the login page', async () => {
        expect(url(await run(true, 'refused'))).toBe('/login?reason=' + ConsoleAccessService.REFUSED_REASON);
        expect(signedOut).toBe(1);
        expect(dispatched.length).toBe(0);
    });

    it('signs a sign-in that names no audience out and asks for a new one', async () => {
        expect(url(await run(true, 'sign-in-again'))).toBe('/login?reason=' + ConsoleAccessService.SIGN_IN_AGAIN_REASON
            + '&return=%2Fcontent%2Fpages%3Ftab%3D2');
        expect(signedOut).toBe(1);
    });

    it('opens when the question failed, and signs nobody out', async () => {
        expect(await run(true, 'unknown')).toBe(true);
        expect(signedOut).toBe(0);
    });

    it('sends a sign-in that ended while asking to the login page', async () => {
        expect(url(await run(true, 'unknown', false))).toBe('/login');
        expect(signedOut).toBe(0);
    });

    it('sends an account that must change its password first to the change, keeping the page, without asking the console', async () => {
        expect(url(await run(true, 'granted', true, true))).toBe('/password-change?next=%2Fcontent%2Fpages%3Ftab%3D2');
        expect(asked, 'the console is not asked').toBe(0);
        expect(signedOut).toBe(0);
    });

    it('a sign-in to be made again keeps the address asked for; a refused account is not sent back to it', async () => {
        expect(url(await run(true, 'sign-in-again'))).toBe('/login?reason=' + ConsoleAccessService.SIGN_IN_AGAIN_REASON
            + '&return=%2Fcontent%2Fpages%3Ftab%3D2');
        TestBed.resetTestingModule();
        expect(url(await run(true, 'refused'))).toBe('/login?reason=' + ConsoleAccessService.REFUSED_REASON);
    });

    it('a visitor who is not signed in goes to sign in, whatever the password flag says', async () => {
        expect(url(await run(false, 'granted', false, true))).toBe('/login?return=%2Fcontent%2Fpages%3Ftab%3D2');
    });
});

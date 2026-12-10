import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import {
    PASSWORD_CHANGE_REQUIRED_TYPE, PASSWORD_CHANGE_ROUTE, PasswordChangeGate, isPasswordChangeRequired,
    passwordChangeGuard, passwordChangeInterceptor, safeNext,
} from './password-change';

const refusal = (status: number, type: string): HttpErrorResponse =>
    new HttpErrorResponse({ status, error: { type, title: 'Change your password', detail: 'Choose a new password first.', form: 'identity.password_change' } });

describe('the password that must change first', () => {
    it('is the declared 403 by its problem type, and nothing else', () => {
        expect(isPasswordChangeRequired(refusal(403, PASSWORD_CHANGE_REQUIRED_TYPE))).toBeTrue();
        expect(isPasswordChangeRequired(refusal(403, 'https://api.example.test' + PASSWORD_CHANGE_REQUIRED_TYPE))).withContext('an absolute type').toBeTrue();
        expect(isPasswordChangeRequired(refusal(401, PASSWORD_CHANGE_REQUIRED_TYPE))).withContext('another status').toBeFalse();
        expect(isPasswordChangeRequired(refusal(403, '/errors/confirmation-required'))).withContext('another refusal').toBeFalse();
        expect(isPasswordChangeRequired(new HttpErrorResponse({ status: 403, error: 'forbidden' }))).toBeFalse();
        expect(isPasswordChangeRequired(new Error('x'))).toBeFalse();
    });

    it('goes on to a path inside the app only; anything else is its home', () => {
        expect(safeNext('/content/pages?tab=2')).toBe('/content/pages?tab=2');
        for (const bad of [null, undefined, '', 'content', '//evil.example', 'https://evil.example/', '/\\evil.example', '/a\u0000b']) {
            expect(safeNext(bad as string | null | undefined)).withContext(String(bad)).toBe('/');
        }
    });

    describe('the guard and the address it sends to', () => {
        const url = (result: unknown): string =>
            result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : String(result);
        const guard = (going: string): unknown => TestBed.runInInjectionContext(
            () => passwordChangeGuard({} as ActivatedRouteSnapshot, { url: going } as RouterStateSnapshot),
        );

        beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

        it('lets the page open while no change is required', () => {
            expect(guard('/users')).toBeTrue();
        });

        it('sends to the change, keeping the page asked for', () => {
            TestBed.inject(PasswordChangeGate).mark();

            expect(url(guard('/users'))).toBe('/password-change?next=%2Fusers');
            expect(url(guard('/'))).withContext('home needs no next').toBe('/password-change');
        });

        it('never keeps the change itself, or an address outside the app, as where to go next', () => {
            const gate = TestBed.inject(PasswordChangeGate);
            const router = TestBed.inject(Router);

            expect(url(gate.urlTree(router, '/password-change?next=%2Fusers'))).toBe('/password-change');
            expect(url(gate.urlTree(router, '//evil.example'))).toBe('/password-change');
        });

        it('draws the change where the host says', () => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PASSWORD_CHANGE_ROUTE, useValue: '/account/password' }] });
            TestBed.inject(PasswordChangeGate).mark();

            expect(url(guard('/users'))).toBe('/account/password?next=%2Fusers');
        });
    });

    describe('the interceptor', () => {
        let http: HttpClient;
        let backend: HttpTestingController;
        let gate: PasswordChangeGate;
        let navigated: string[];

        beforeEach(() => {
            navigated = [];
            TestBed.configureTestingModule({
                providers: [
                    provideRouter([]),
                    provideHttpClient(withInterceptors([passwordChangeInterceptor])),
                    provideHttpClientTesting(),
                ],
            });
            http = TestBed.inject(HttpClient);
            backend = TestBed.inject(HttpTestingController);
            gate = TestBed.inject(PasswordChangeGate);
            const router = TestBed.inject(Router);
            spyOn(router, 'navigateByUrl').and.callFake((to: string | UrlTree) => {
                navigated.push(typeof to === 'string' ? to : router.serializeUrl(to));
                return Promise.resolve(true);
            });
        });

        afterEach(() => backend.verify());

        it('the declared refusal marks the change required and sends the person to it; the caller still gets the refusal', () => {
            let failed: unknown = null;
            http.get('/api/v1/auth/me').subscribe({ error: (e: unknown) => { failed = e; } });
            backend.expectOne('/api/v1/auth/me').flush(
                { type: PASSWORD_CHANGE_REQUIRED_TYPE, detail: 'Choose a new password first.' },
                { status: 403, statusText: 'Forbidden' },
            );

            expect(gate.required()).toBeTrue();
            expect(navigated).toEqual(['/password-change']);
            expect(isPasswordChangeRequired(failed)).toBeTrue();
        });

        it('another refusal changes nothing', () => {
            http.get('/api/v1/users').subscribe({ error: () => undefined });
            backend.expectOne('/api/v1/users').flush({ type: '/errors/confirmation-required' }, { status: 403, statusText: 'Forbidden' });

            expect(gate.required()).toBeFalse();
            expect(navigated).toEqual([]);
        });
    });
});

import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { Store, provideStore } from '@ngxs/store';
import { of, throwError } from 'rxjs';

import { IdentityApiClient } from '../api/identity-api.client';
import type { ThemeConfigResponse } from '../api/api-manifest.types';
import type { TokenResponse } from '../api/auth.types';
import { AppInitService } from '../bootstrap/app-init.service';
import { UserPreferencesService } from '../services/user-preferences.service';
import { AppConfigState, SetAppConfig } from '../state/app-config.state';
import { authInterceptor } from './auth.interceptor';
import { AuthState } from './auth.state';
import { SetTokens } from './auth.actions';
import { mayCarryTheToken } from './token-audience';

/**
 * A 401 on a token whose expiry still looks fresh is the server saying this
 * session is over (a sign-out everywhere from another device), and the
 * interceptor must let the refresh find out. It hands the refused token to the
 * coordinator; otherwise the coordinator would hand that same token back and the
 * request would be retried with it, forever 401, never signed out.
 */
describe('authInterceptor -- a refused token', () => {
    const KEY = 'coolms_token';
    const soon = (s: number): string => new Date(Date.now() + s * 1000).toISOString();

    let http: HttpTestingController;
    let refreshes: string[];
    let refreshAnswer: () => ReturnType<IdentityApiClient['refresh']>;

    beforeEach(() => {
        localStorage.removeItem(KEY);
        refreshes = [];
        refreshAnswer = () => of<TokenResponse>({ accessToken: 'access-2', refreshToken: 'refresh-2', expiresAt: soon(900) });
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([authInterceptor])),
                provideHttpClientTesting(),
                provideStore([AuthState]),
                {
                    provide: IdentityApiClient,
                    useValue: {
                        refresh: (token: string) => {
                            refreshes.push(token);
                            return refreshAnswer();
                        },
                    },
                },
                { provide: UserPreferencesService, useValue: { loadFromServer: () => undefined, awaitPerson: () => undefined, continueAs: () => undefined } },
                { provide: AppInitService, useValue: { ready$: of(true) } },
                { provide: Router, useValue: { navigated: true, navigate: () => Promise.resolve(true) } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        TestBed.inject(Store).dispatch(new SetTokens({ accessToken: 'access-1', refreshToken: 'refresh-1', expiresAt: soon(900) }));
    });

    afterEach(() => {
        http.verify();
        localStorage.removeItem(KEY);
    });

    /** Resolves once the lock-guarded refresh has run and the retry is out. */
    const retried = async (): Promise<ReturnType<HttpTestingController['expectOne']>> => {
        for (let i = 0; i < 50; i++) {
            const pending = http.match('/api/v1/notifications');
            if (pending.length > 0) {
                return pending[0];
            }
            await new Promise(r => setTimeout(r, 10));
        }
        return http.expectOne('/api/v1/notifications');
    };

    it('refreshes and retries with the new token', async () => {
        let body: unknown = null;
        TestBed.inject(HttpClient).get('/api/v1/notifications').subscribe(b => (body = b));

        const first = http.expectOne('/api/v1/notifications');
        expect(first.request.headers.get('Authorization')).toBe('Bearer access-1');
        first.flush(null, { status: 401, statusText: 'Unauthorized' });

        const again = await retried();
        expect(refreshes, 'the refused token was refreshed, not handed back').toEqual(['refresh-1']);
        expect(again.request.headers.get('Authorization')).toBe('Bearer access-2');
        again.flush({ ok: true });
        expect(body).toEqual({ ok: true });
    });

    it('signs this client out when the refresh is refused too', async () => {
        refreshAnswer = () => throwError(() => new HttpErrorResponse({ status: 401 }));
        let failed = false;
        TestBed.inject(HttpClient).get('/api/v1/notifications').subscribe({ error: () => (failed = true) });

        http.expectOne('/api/v1/notifications').flush(null, { status: 401, statusText: 'Unauthorized' });
        for (let i = 0; i < 50 && !failed; i++) {
            await new Promise(r => setTimeout(r, 10));
        }

        expect(failed).toBe(true);
        expect(TestBed.inject(Store).selectSnapshot(AuthState.isAuthenticated)).toBe(false);
    });
});

describe('mayCarryTheToken', () => {
    const PAGE = 'https://console.example.test';
    const BASE = `${PAGE}/admin/`;
    const ours = (url: string, apiBase: string | null = '/api/v1'): boolean =>
        mayCarryTheToken(url, BASE, PAGE, () => apiBase);

    it.each([
        '/api/v1/vfs/nodes',
        'api/v1/vfs/nodes',
        '?page=2',
        'https://console.example.test/api/v1/vfs/nodes',
        'https://console.example.test:443/api/v1/vfs/nodes',
        '//console.example.test/api/v1/vfs/nodes',
    ])('%s is this site', url => {
        expect(ours(url)).toBe(true);
    });

    it.each([
        'https://other.example.test/api/v1/vfs/nodes',
        '//other.example.test/vfs/files/preview',
        '/\\other.example.test/vfs/files/preview',
        '\\\\other.example.test/vfs/files/preview',
        ' //other.example.test/vfs/files/preview',
        '/\t/other.example.test/vfs/files/preview',
        'https://console.example.test@other.example.test/api/v1',
        'https://console.example.test.other.example.test/api/v1',
        'https://console.example.test:8443/api/v1',
        'http://console.example.test/api/v1',
        'data:text/plain,hello',
        'https://',
    ])('%s is not', url => {
        expect(ours(url)).toBe(false);
    });

    it('an API on an origin of its own is ours, and nothing beside it', () => {
        const api = 'https://api.example.test/api/v1';

        expect(ours('https://api.example.test/api/v1/vfs/nodes', api)).toBe(true);
        expect(ours('/api/v1/vfs/nodes', api)).toBe(true);
        expect(ours('https://other.example.test/api/v1/vfs/nodes', api)).toBe(false);
    });

    it('without a manifest only the page\u0027s own origin is ours', () => {
        expect(ours('/api/v1/vfs/nodes', null)).toBe(true);
        expect(ours('https://api.example.test/api/v1/vfs/nodes', null)).toBe(false);
    });

    describe('on a page whose base names another host', () => {
        const from = (url: string, apiBase: string | null): boolean =>
            mayCarryTheToken(url, 'https://other.example.test/', PAGE, () => apiBase);

        it('an address with no host leads there, and is not ours', () => {
            expect(from('/api/v1/vfs/nodes', '/api/v1')).toBe(false);
            expect(from('api/v1/vfs/nodes', 'api/v1')).toBe(false);
            expect(from('/api/v1/vfs/nodes', null)).toBe(false);
        });

        it('while the origins of the page and of the API stay ours', () => {
            expect(from(`${PAGE}/api/v1/vfs/nodes`, '/api/v1')).toBe(true);
            expect(from('https://api.example.test/api/v1/vfs/nodes', 'https://api.example.test/api/v1')).toBe(true);
        });
    });
});

describe('authInterceptor -- a request to another host', () => {
    const KEY = 'coolms_token';
    const soon = (s: number): string => new Date(Date.now() + s * 1000).toISOString();

    let http: HttpTestingController;
    let refreshes: number;

    beforeEach(() => {
        localStorage.removeItem(KEY);
        refreshes = 0;
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([authInterceptor])),
                provideHttpClientTesting(),
                provideStore([AuthState, AppConfigState]),
                {
                    provide: IdentityApiClient,
                    useValue: {
                        refresh: () => {
                            refreshes++;
                            return of({ accessToken: 'access-2', refreshToken: 'refresh-2', expiresAt: soon(900) });
                        },
                    },
                },
                { provide: UserPreferencesService, useValue: { loadFromServer: () => undefined, awaitPerson: () => undefined, continueAs: () => undefined } },
                { provide: AppInitService, useValue: { ready$: of(true) } },
                { provide: Router, useValue: { navigated: true, navigate: () => Promise.resolve(true) } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        TestBed.inject(Store).dispatch(
            new SetTokens({ accessToken: 'access-1', refreshToken: 'refresh-1', expiresAt: soon(900) }),
        );
    });

    afterEach(() => {
        http.verify();
        localStorage.removeItem(KEY);
    });

    const headerOf = (url: string): string | null => {
        TestBed.inject(HttpClient).get(url).subscribe({ error: () => undefined });
        const sent = http.expectOne(url);
        const header = sent.request.headers.get('Authorization');
        sent.flush({});
        return header;
    };

    it('carries no token', () => {
        expect(headerOf('//other.example.test/vfs/files/preview')).toBeNull();
        expect(headerOf('/\\other.example.test/vfs/files/preview')).toBeNull();
        expect(headerOf('https://other.example.test/vfs/files/preview')).toBeNull();
    });

    it('while a request to this site does', () => {
        expect(headerOf('/api/v1/vfs/nodes')).toBe('Bearer access-1');
        expect(headerOf(`${window.location.origin}/api/v1/vfs/nodes`)).toBe('Bearer access-1');
    });

    it('and so does one to the origin the manifest names for the API', () => {
        const config = { manifest: { apiBase: 'https://api.example.test/api/v1' } } as ThemeConfigResponse;
        TestBed.inject(Store).dispatch(new SetAppConfig(config));

        expect(headerOf('https://api.example.test/api/v1/vfs/nodes')).toBe('Bearer access-1');
        expect(headerOf('https://other.example.test/api/v1/vfs/nodes')).toBeNull();
    });

    it('nor does an address with no host, on a page whose base names another', () => {
        const base = document.createElement('base');
        base.href = 'https://other.example.test/';
        document.head.prepend(base);
        try {
            expect(headerOf('/api/v1/vfs/nodes')).toBeNull();
            expect(headerOf(`${window.location.origin}/api/v1/vfs/nodes`)).toBe('Bearer access-1');
        } finally {
            base.remove();
        }
    });

    it('a 401 from there neither refreshes nor signs out', async () => {
        let status = 0;
        const url = 'https://other.example.test/vfs/files/preview';
        TestBed.inject(HttpClient).get(url).subscribe({ error: (e: { status: number }) => (status = e.status) });
        http.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });
        await new Promise(r => setTimeout(r, 50));

        expect(status).toBe(401);
        expect(refreshes).toBe(0);
        expect(TestBed.inject(Store).selectSnapshot(AuthState.isAuthenticated)).toBe(true);
    });
});

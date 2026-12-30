import { vi } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngxs/store';
import { Subject, of } from 'rxjs';
import { IdentityApiClient } from '../api/identity-api.client';
import type { UserDto } from '../api/auth.types';
import { Login, Logout, SetTokens } from '../auth/auth.actions';
import { AuthState } from '../auth/auth.state';
import { AppConfigState } from '../state/app-config.state';
import { PREFERENCES_NOTICE } from './preferences-notice.port';
import { UserPreferencesService } from './user-preferences.service';

const URL = '/api/v1/auth/me/preferences';
const KEY = 'coolms_ui_prefs';

/**
 * The person's interface preferences, as the server keeps them: one entry per grid (`datagrid:<id>`), the old nested
 * `grids` entry moved there on load; only the entries that changed are sent; a refusal (422) is shown to the person;
 * and on load the server's value wins for every entry it has.
 */
describe('UserPreferencesService', () => {
    let prefs: UserPreferencesService;
    let http: HttpTestingController;
    let told: string[];

    /** An entry set without the records of when each changed and whose they are (checked on their own below). */
    const withoutAt = (entries: Record<string, unknown>): Record<string, unknown> => {
        const { _at: _ignored, _of: _whose, ...rest } = entries;
        return rest;
    };
    const local = (): Record<string, unknown> => withoutAt(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    const seed = (all: Record<string, unknown>): void => localStorage.setItem(KEY, JSON.stringify(all));
    const sentRaw = (): Array<{ uiPrefs: Record<string, unknown> }> =>
        http.match(r => r.method === 'PATCH' && r.url === URL).map(r => r.request.body as { uiPrefs: Record<string, unknown> });
    const sent = (): unknown[] => sentRaw().map(b => ({ uiPrefs: withoutAt(b.uiPrefs) }));

    function build(notice = true): void {
        told = [];
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: Store, useValue: { selectSnapshot: () => ({ auth: { preferencesUrl: URL } }) } },
                ...(notice ? [{ provide: PREFERENCES_NOTICE, useValue: { refused: (s: string) => told.push(s) } }] : []),
            ],
        });
        prefs = TestBed.inject(UserPreferencesService);
        http = TestBed.inject(HttpTestingController);
    }

    beforeEach(() => localStorage.removeItem(KEY));
    afterEach(() => localStorage.removeItem(KEY));

    describe('one entry per grid', () => {
        it('keeps columns as shares of the width, replacing the older pixel widths (sent empty, as a reset sends them)', async () => {
            vi.useFakeTimers();
            build();
            prefs.setColumns('identity:groups', ['label', 'name']);
            prefs.setColumnWidth('identity:groups', 'label', 240);
            prefs.setColumnFractions('identity:groups', { label: 0.6, name: 0.4, bogus: 0, nan: Number.NaN });

            expect(prefs.getGridPref('identity:groups')).toEqual({ columns: ['label', 'name'], columnFractions: { label: 0.6, name: 0.4 } });
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { 'datagrid:identity:groups': {
                columns: ['label', 'name'], columnWidths: null, columnFractions: { label: 0.6, name: 0.4 },
            } } }]);
        });

        it('keeps a grid in its own datagrid:<id> entry, never under grids', async () => {
            vi.useFakeTimers();
            build();
            prefs.setColumns('navi:navi_nodes', ['title', 'slug']);
            prefs.setColumnWidth('navi:navi_nodes', 'title', 240);

            expect(local()['datagrid:navi:navi_nodes']).toEqual({ columns: ['title', 'slug'], columnWidths: { title: 240 } });
            expect('grids' in local()).toBe(false);
            expect(prefs.getGridPref('navi:navi_nodes')).toEqual({ columns: ['title', 'slug'], columnWidths: { title: 240 } });
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { 'datagrid:navi:navi_nodes': { columns: ['title', 'slug'], columnWidths: { title: 240 } } } }]);
        });

        it('moves the old nested grids entry to one entry per grid on load, and sends those entries only', async () => {
            vi.useFakeTimers();
            seed({
                grids: { users: { columns: ['email'] }, 'navi:navi_nodes': { columnWidths: { title: 200 } } },
                panel: { left: { width: 300, collapsed: false } },
                'datagrid:users': { columns: ['name'] },
            });
            build();

            expect(prefs.getGridPref('users'), 'its own entry wins over the nested one').toEqual({ columns: ['name'] });
            expect(prefs.getGridPref('navi:navi_nodes')).toEqual({ columnWidths: { title: 200 } });
            expect(Object.keys(local()).sort()).toEqual(['datagrid:navi:navi_nodes', 'datagrid:users', 'panel']);
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { 'datagrid:navi:navi_nodes': { columnWidths: { title: 200 } } } }]);
        });

        it('does not take a host\'s own entry for a grid, though it has column widths', async () => {
            vi.useFakeTimers();
            seed({ 'admin:mail:panes': { columnWidths: { folders: 230, list: 340 } } });
            build();

            expect(prefs.getGridPref('admin:mail:panes')).toBeNull();
            expect(local()).toEqual({ 'admin:mail:panes': { columnWidths: { folders: 230, list: 340 } } });
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([]);
        });

        it('a reset sends the grid\'s fields empty at once, and the grid reads as having none', () => {
            seed({ 'datagrid:users': { columns: ['email'], columnWidths: { email: 200 } } });
            build();
            prefs.resetGrid('users');

            expect(sent()).toEqual([{ uiPrefs: { 'datagrid:users': { columns: null, columnWidths: null, columnFractions: null } } }]);
            expect(prefs.getGridPref('users')).toBeNull();
            prefs.loadFromServer({ 'datagrid:users': { columns: null, columnWidths: null } });
            expect(prefs.getGridPref('users'), 'as the server answers it after the reset').toBeNull();
        });
    });

    describe('only the entries that changed are sent', () => {
        it('one PATCH, after the debounce, naming the changed entries and no other', async () => {
            vi.useFakeTimers();
            seed({
                terminal: { height: 100 },
                panel: { left: { width: 300, collapsed: false } },
                'datagrid:users': { columns: ['email'] },
                'admin:mail:panes': { columnWidths: { folders: 230, list: 340 } },
            });
            build();
            prefs.setTerminalHeight(320.4);
            prefs.setColumnWidth('orders', 'total', 90);
            await vi.advanceTimersByTimeAsync(1000);
            expect(sent(), 'debounced').toEqual([]);
            prefs.setTerminalHeight(330);
            await vi.advanceTimersByTimeAsync(2000);

            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 330 }, 'datagrid:orders': { columnWidths: { total: 90 } } } }]);
            await vi.advanceTimersByTimeAsync(5000);
            expect(sent(), 'nothing more').toEqual([]);
        });

        it('a failed send that is not a refusal goes again with the next change', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            http.expectOne(URL).flush(null, { status: 503, statusText: 'Unavailable' });
            prefs.setPanelState('left', 280, false);
            await vi.advanceTimersByTimeAsync(2000);

            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 300 }, panel: { left: { width: 280, collapsed: false } } } }]);
        });
    });

    describe('a failed send that is not a refusal is tried again', () => {
        const fail = (): void => http.expectOne(URL).flush(null, { status: 503, statusText: 'Unavailable' });
        const ok = (): void => http.expectOne(URL).flush({});

        beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => undefined); });

        it('a 503 then a success: the entries go again at 5 s, and once only', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            await vi.advanceTimersByTimeAsync(4999);
            expect(sent(), 'not before 5 s').toEqual([]);
            await vi.advanceTimersByTimeAsync(1);
            const again = http.expectOne(URL);
            expect(withoutAt((again.request.body as { uiPrefs: Record<string, unknown> }).uiPrefs)).toEqual({ terminal: { height: 300 } });
            expect(Object.keys((again.request.body as { uiPrefs: { _at: object } }).uiPrefs._at), 'its time goes again with it').toEqual(['terminal']);
            again.flush({});
            await vi.advanceTimersByTimeAsync(600_000);
            expect(sent(), 'nothing more after the success').toEqual([]);
        });

        it('repeated failures wait 5 s, 30 s, 120 s, then 120 s again', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            for (const wait of [5_000, 30_000, 120_000, 120_000]) {
                await vi.advanceTimersByTimeAsync(wait - 1);
                expect(sent(), `not before ${wait} ms`).toEqual([]);
                await vi.advanceTimersByTimeAsync(1);
                fail();
            }
            await vi.advanceTimersByTimeAsync(120_000);
            ok();
        });

        it('a change made while a try again is scheduled goes with the next send', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            prefs.setPanelState('left', 280, false);
            await vi.advanceTimersByTimeAsync(2000);
            const next = http.expectOne(URL);
            expect(withoutAt((next.request.body as { uiPrefs: Record<string, unknown> }).uiPrefs)).toEqual({ terminal: { height: 300 }, panel: { left: { width: 280, collapsed: false } } });
            expect(Object.keys((next.request.body as { uiPrefs: { _at: object } }).uiPrefs._at).sort(), 'both times go').toEqual(['panel', 'terminal']);
            next.flush({});
            await vi.advanceTimersByTimeAsync(600_000);
            expect(sent(), 'the scheduled try again went with it').toEqual([]);
        });

        it('goes at once when the browser comes back online', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            await vi.advanceTimersByTimeAsync(1000);
            window.dispatchEvent(new Event('online'));
            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 300 } } }]);
            await vi.advanceTimersByTimeAsync(600_000);
            expect(sent(), 'the 5 s try again was dropped').toEqual([]);
        });

        it('goes when the tab is hidden, by a request that outlives the page, and not again when it is shown', async () => {
            vi.useFakeTimers();
            build();
            const fetched = vi.spyOn(window, 'fetch').mockReturnValue(Promise.resolve(new Response(null, { status: 204 })));
            const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            document.dispatchEvent(new Event('visibilitychange'));
            expect(fetched).toHaveBeenCalledTimes(1);
            expect(fetched.mock.lastCall![1]?.keepalive).toBe(true);
            expect(JSON.parse(String(fetched.mock.lastCall![1]?.body)).uiPrefs.terminal).toEqual({ height: 300 });
            state.mockReturnValue('visible');
            document.dispatchEvent(new Event('visibilitychange'));
            expect(sent(), 'already gone, not sent twice').toEqual([]);
            await vi.advanceTimersByTimeAsync(600_000);
        });

        it('an online event with nothing waiting sends nothing', async () => {
            vi.useFakeTimers();
            build();
            window.dispatchEvent(new Event('online'));
            expect(sent()).toEqual([]);
        });

        it('a 422 is never tried again', async () => {
            vi.useFakeTimers();
            build();
            prefs.setColumns('users', ['email']);
            await vi.advanceTimersByTimeAsync(2000);
            http.expectOne(URL).flush({ detail: 'too big' }, { status: 422, statusText: 'Unprocessable Content' });
            await vi.advanceTimersByTimeAsync(600_000);
            window.dispatchEvent(new Event('online'));
            expect(sent()).toEqual([]);
        });

        it('after a success, the next failure waits 5 s again', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            await vi.advanceTimersByTimeAsync(5000);
            fail();
            await vi.advanceTimersByTimeAsync(30_000);
            ok();
            prefs.setTerminalHeight(310);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            await vi.advanceTimersByTimeAsync(4999);
            expect(sent(), 'not before 5 s').toEqual([]);
            await vi.advanceTimersByTimeAsync(1);
            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 310 } } }]);
        });

        it('a scheduled try again is dropped when the service is destroyed', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            fail();
            TestBed.resetTestingModule();
            await vi.advanceTimersByTimeAsync(600_000);
            expect(http.match(() => true)).toEqual([]);
        });
    });

    describe('a refusal (422)', () => {
        const refusal = {
            type: '/errors/identity/preferences-refused',
            title: 'Preferences not stored',
            status: 422,
            detail: 'The preferences entry "datagrid:users" would take 17000 bytes; an entry takes at most 16384. Nothing was stored.',
        };

        it('is shown to the person in the server\'s words, not only written to the console, and not sent again', async () => {
            vi.useFakeTimers();
            build();
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            prefs.setColumns('users', ['email']);
            await vi.advanceTimersByTimeAsync(2000);
            http.expectOne(URL).flush(refusal, { status: 422, statusText: 'Unprocessable Content' });

            expect(told).toEqual([
                'Your preferences could not be saved: The preferences entry "datagrid:users" would take 17000 bytes; an entry takes at most 16384. Nothing was stored.',
            ]);
            expect(warn).not.toHaveBeenCalled();
            prefs.setTerminalHeight(300);
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent(), 'the refused entry is not sent again').toEqual([{ uiPrefs: { terminal: { height: 300 } } }]);
        });
    });

    describe('on load', () => {
        it('the server\'s value wins over the local one for every entry it has; one only this browser has stays', () => {
            seed({
                terminal: { height: 100 },
                panel: { left: { width: 300, collapsed: false } },
                'datagrid:users': { columns: ['local'] },
            });
            build();
            prefs.loadFromServer({
                terminal: { height: 400 },
                'datagrid:users': { columns: ['server'] },
                'admin:mail:panes': { columnWidths: { folders: 250, list: 360 } },
            });

            expect(prefs.getTerminalHeight()).toBe(400);
            expect(prefs.getGridPref('users')).toEqual({ columns: ['server'] });
            expect(prefs.getPanelState('left')).toEqual({ width: 300, collapsed: false });
            expect(local()['admin:mail:panes']).toEqual({ columnWidths: { folders: 250, list: 360 } });
            expect(sent(), 'a load sends nothing').toEqual([]);
        });

        it('the server\'s old nested grids give a grid an entry only where neither side has one', async () => {
            vi.useFakeTimers();
            seed({ 'datagrid:local': { columns: ['mine'] } });
            build();
            prefs.loadFromServer({
                grids: { users: { columns: ['old'] }, local: { columns: ['old'] }, orders: { columns: ['old'] } },
                'datagrid:users': { columns: ['new'] },
            });

            expect(prefs.getGridPref('users')).toEqual({ columns: ['new'] });
            expect(prefs.getGridPref('local')).toEqual({ columns: ['mine'] });
            expect(prefs.getGridPref('orders')).toEqual({ columns: ['old'] });
            expect('grids' in local()).toBe(false);
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { 'datagrid:orders': { columns: ['old'] } } }]);
        });

        it('an entry changed here and not yet sent keeps its local value', async () => {
            vi.useFakeTimers();
            build();
            prefs.setTerminalHeight(500);
            prefs.loadFromServer({ terminal: { height: 100 }, panel: { left: { width: 260, collapsed: true } } });

            expect(prefs.getTerminalHeight()).toBe(500);
            expect(prefs.getPanelState('left')).toEqual({ width: 260, collapsed: true });
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 500 } } }]);
        });
    });

    describe("the entries kept here are one person's", () => {
        const NEWER = 9_000_000_000_000;

        it("another person begins with their own: nothing of the first is shown to them or sent to their account", async () => {
            seed({ _of: 'first', terminal: { height: 100 }, page: { nav: { lastRoute: '/vfs?path=/first' } }, _at: { terminal: NEWER, page: NEWER } });
            build();
            prefs.loadFromServer({ terminal: { height: 400 } }, 'second');

            expect(prefs.getTerminalHeight()).toBe(400);
            expect(prefs.getPageState('nav'), "the first person's last page").toBeNull();
            await new Promise(resolve => setTimeout(resolve, 2100));
            expect(sent()).toEqual([]);
        });

        it.each([[{}], [[]], [undefined]])("also when the server keeps nothing for them yet (%j)", nothing => {
            seed({ _of: 'first', terminal: { height: 100 } });
            build();
            prefs.loadFromServer(nothing, 'second');
            expect(prefs.getTerminalHeight()).toBeNull();
        });

        it("what the first person changed and was not sent yet is not sent to the second", async () => {
            build();
            prefs.loadFromServer({}, 'first');
            prefs.setTerminalHeight(100);
            prefs.loadFromServer({}, 'second');
            await new Promise(resolve => setTimeout(resolve, 2100));
            expect(sent()).toEqual([]);
        });

        it("the same person keeps theirs, and so does whoever signs in first after entries were kept without a name", () => {
            seed({ terminal: { height: 100 } });
            build();
            prefs.loadFromServer({}, 'first');
            expect(prefs.getTerminalHeight(), 'kept without a name').toBe(100);
            prefs.loadFromServer({}, 'first');
            expect(prefs.getTerminalHeight(), 'named').toBe(100);
            prefs.loadFromServer({}, 'second');
            expect(prefs.getTerminalHeight(), 'another').toBeNull();
        });

        it('a send of the first person that fails after the second was named is not taken back', async () => {
            vi.useFakeTimers();
            build();
            prefs.loadFromServer({}, 'first');
            prefs.setTerminalHeight(100);
            await vi.advanceTimersByTimeAsync(2000);
            const late = http.expectOne(URL);
            prefs.loadFromServer({}, 'second');
            late.flush(null, { status: 503, statusText: 'Unavailable' });
            await vi.advanceTimersByTimeAsync(600_000);
            expect(sent()).toEqual([]);
        });

        it('another tab has named the entries already: what waits in this one is dropped all the same', async () => {
            vi.useFakeTimers();
            build();
            prefs.loadFromServer({}, 'first');
            prefs.setTerminalHeight(100);
            seed({ _of: 'second' });
            prefs.continueAs('second');
            await vi.advanceTimersByTimeAsync(600_000);
            expect(sent()).toEqual([]);
        });
    });

    describe('between two sessions', () => {
        const user = (id: string): UserDto => ({ id, email: `${id}@example.test`, roles: [], uiPrefs: {} }) as unknown as UserDto;
        let named: Subject<UserDto>;
        let store: Store;

        /** The real sign-in state over a server that names the person only when `named` says so. */
        function signedIn(): void {
            vi.useFakeTimers();
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [
                    provideHttpClient(),
                    provideHttpClientTesting(),
                    provideStore([AuthState, AppConfigState]),
                    { provide: IdentityApiClient, useValue: {
                        login: () => of({ accessToken: 'a', refreshToken: 'r', expiresAt: '2099-01-01T00:00:00Z' }),
                        me: () => (named = new Subject<UserDto>()),
                    } },
                ],
            });
            store = TestBed.inject(Store);
            vi.spyOn(store, 'selectSnapshot').mockReturnValue({ auth: { preferencesUrl: URL } });
            prefs = TestBed.inject(UserPreferencesService);
            http = TestBed.inject(HttpTestingController);
            signIn('first');
        }

        function signIn(id: string): void {
            store.dispatch(new Login('x@example.test', 'x'));
            named.next(user(id));
            named.complete();
        }

        afterEach(() => localStorage.removeItem('coolms_token'));

        it("the wait of the first person that ends between the second's sign-in and their name sends nothing", async () => {
            signedIn();
            prefs.setTerminalHeight(100);
            store.dispatch(new Login('y@example.test', 'x'));
            await vi.advanceTimersByTimeAsync(600_000);
            window.dispatchEvent(new Event('online'));
            const fetched = vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
            window.dispatchEvent(new Event('pagehide'));
            named.next(user('second'));
            await vi.advanceTimersByTimeAsync(600_000);
            expect([sent(), fetched.mock.calls]).toEqual([[], []]);
            expect(prefs.getTerminalHeight()).toBeNull();
        });

        it('what is changed before anybody is named waits, also when the page is left, and never goes to another', async () => {
            signedIn();
            store.dispatch(new Login('y@example.test', 'x'));
            prefs.setTerminalHeight(100);
            await vi.advanceTimersByTimeAsync(5000);
            const fetched = vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
            window.dispatchEvent(new Event('pagehide'));
            named.error(new Error('no answer'));
            await vi.advanceTimersByTimeAsync(600_000);
            expect([sent(), fetched.mock.calls]).toEqual([[], []]);
        });

        it('the same person signing in again finds the last change here, and it goes to the server', async () => {
            signedIn();
            prefs.setTerminalHeight(100);
            store.dispatch(new Logout());
            await vi.advanceTimersByTimeAsync(5000);
            expect(sent(), 'signed out').toEqual([]);
            signIn('first');
            expect(prefs.getTerminalHeight()).toBe(100);
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 100 } } }]);
        });

        it('a token renewed for the same person leaves what waits; one of another person, told by a second tab, drops it', async () => {
            signedIn();
            const token = { accessToken: 'b', refreshToken: 's', expiresAt: '2099-01-01T00:00:00Z' };
            prefs.setTerminalHeight(100);
            store.dispatch(new SetTokens(token));
            store.dispatch(new SetTokens({ ...token, user: user('first') }));
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent()).toEqual([{ uiPrefs: { terminal: { height: 100 } } }]);
            prefs.setTerminalHeight(200);
            store.dispatch(new SetTokens({ ...token, user: user('second') }));
            await vi.advanceTimersByTimeAsync(600_000);
            expect(sent()).toEqual([]);
        });
    });

    describe('a change survives a reload within the send delay', () => {
        it('reloaded before it was sent: the newer local value wins over the server copy, and goes to the server', async () => {
            vi.useFakeTimers();
            build();
            prefs.setPageState('editorDialogs', { documents: true });
            // The page is reloaded before the 2 s send: a new service, the same browser storage, the server's old copy.
            TestBed.resetTestingModule();
            build();
            prefs.loadFromServer({ page: { editorDialogs: { documents: false } }, _at: { page: Date.now() - 60_000 } });

            expect(prefs.getPageState<{ documents: boolean }>('editorDialogs')?.documents, 'the choice is kept').toBe(true);
            await vi.advanceTimersByTimeAsync(2000);
            const body = sentRaw();
            expect(body.length).toBe(1);
            expect((body[0].uiPrefs['page'] as Record<string, unknown>)['editorDialogs']).toEqual({ documents: true });
            expect(Object.keys(body[0].uiPrefs['_at'] as object)).toEqual(['page']);
        });

        it('the server copy changed later (another device): the server wins', async () => {
            vi.useFakeTimers();
            build();
            prefs.setPageState('editorDialogs', { documents: true });
            await vi.advanceTimersByTimeAsync(2000);
            sentRaw();
            TestBed.resetTestingModule();
            build();
            prefs.loadFromServer({ page: { editorDialogs: { documents: false } }, _at: { page: Date.now() + 60_000 } });

            expect(prefs.getPageState<{ documents: boolean }>('editorDialogs')?.documents).toBe(false);
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent(), 'nothing to send back').toEqual([]);
        });

        it('leaving the page sends what is pending at once, with keepalive', async () => {
            vi.useFakeTimers();
            build();
            const fetched = vi.spyOn(window, 'fetch').mockReturnValue(Promise.resolve(new Response(null, { status: 204 })));
            prefs.setPageState('editorDialogs', { documents: true });
            window.dispatchEvent(new Event('pagehide'));

            expect(fetched).toHaveBeenCalledTimes(1);
            const [url, init] = fetched.mock.lastCall! as [string, RequestInit];
            expect(url).toBe(URL);
            expect(init.method).toBe('PATCH');
            expect(init.keepalive).toBe(true);
            const body = JSON.parse(String(init.body)) as { uiPrefs: Record<string, unknown> };
            expect((body.uiPrefs['page'] as Record<string, unknown>)['editorDialogs']).toEqual({ documents: true });
            expect(typeof (body.uiPrefs['_at'] as Record<string, unknown>)['page']).toBe('number');
            await vi.advanceTimersByTimeAsync(2000);
            expect(sent(), 'not sent twice').toEqual([]);
        });
    });
});

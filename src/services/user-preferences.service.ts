import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Store } from '@ngxs/store';
import { Subject, debounceTime, filter, fromEvent, merge } from 'rxjs';
import { AppConfigState } from '../state/app-config.state';
import { BACKGROUND_REQUEST } from '../auth/elevation.service';
import { ErrorHandlerService } from '../errors/error-handler.service';
import { PREFERENCES_NOTICE } from './preferences-notice.port';
import { type DataGridPreference } from './user-preferences.types';

/** The prefix of a grid's own entry: `datagrid:<gridId>`. */
export const DATAGRID_ENTRY_PREFIX = 'datagrid:';

/** The entry a grid's preferences are kept in. */
export function datagridEntry(gridId: string): string {
    return DATAGRID_ENTRY_PREFIX + gridId;
}

/** Entries kept under these ids before grids had entries of their own; never taken for a grid. */
const NAMESPACES = new Set(['grids', 'panel', 'page', 'terminal', 'nav']);

function isObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A grid entry's columns and widths, without the fields a reset left empty (null); null when it has neither. */
function gridPrefOf(entry: unknown): DataGridPreference | null {
    if (!isObject(entry)) return null;
    const pref: DataGridPreference = {};
    if (Array.isArray(entry['columns'])) pref.columns = entry['columns'] as string[];
    if (isObject(entry['columnWidths'])) pref.columnWidths = entry['columnWidths'] as Record<string, number>;
    if (isObject(entry['columnFractions'])) pref.columnFractions = entry['columnFractions'] as Record<string, number>;
    return pref.columns === undefined && pref.columnWidths === undefined && pref.columnFractions === undefined ? null : pref;
}

/**
 * The person's interface preferences: one localStorage key (`coolms_ui_prefs`) holding the entries the server keeps
 * (PATCH /auth/me/preferences, read back from GET /auth/me's uiPrefs), each an object of fields, by id:
 *
 *   datagrid:{gridId}         { columns, columnWidths, columnFractions }   one entry per grid
 *   panel                     { {persistKey}: { width, collapsed } }
 *   page                      { vfs: {...}, media: {...}, nav: { lastRoute } }
 *   terminal                  { height }
 *
 * A change is written locally at once and sent, debounced, as the entries that changed only; the server merges each
 * entry field by field and leaves every other entry as it was. A refusal (422) is shown to the person through
 * {@link PREFERENCES_NOTICE}; any other failure is tried again after 5 s, 30 s, then every 2 min, and at once when
 * the browser comes back online or the tab is shown again. On load the server's value wins for every entry it has.
 * The entries kept here are one person's: another person signing in on this browser begins with their own.
 */
@Injectable({ providedIn: 'root' })
export class UserPreferencesService {
    private readonly http       = inject(HttpClient);
    private readonly store      = inject(Store);
    private readonly destroyRef = inject(DestroyRef);
    private readonly errors     = inject(ErrorHandlerService);
    private readonly notice     = inject(PREFERENCES_NOTICE, { optional: true });
    private readonly document   = inject(DOCUMENT);

    private readonly STORAGE_KEY = 'coolms_ui_prefs';
    /** The entry that records when each other entry last changed (ms since the epoch), here and on the server. */
    private readonly CHANGED_AT  = '_at';
    /** Whose entries these are: the account's id, kept here only. */
    private readonly PERSON      = '_of';
    private readonly SYNC_DELAY  = 2000; // ms
    /** The waits before each try again after a failed send, in ms; the last one repeats. */
    private readonly RETRY_DELAYS = [5_000, 30_000, 120_000];

    /** The entries changed since the last send, by id, with the value to send. */
    private readonly pending = new Map<string, unknown>();
    private readonly syncSubject = new Subject<void>();
    /** Failed sends since the last one that succeeded; picks the wait before the next try. */
    private failures = 0;
    /** The one try again scheduled after a failed send, if any. */
    private retryTimer: ReturnType<typeof setTimeout> | null = null;
    /** Whose changes these are, as far as this page has been told. */
    private person: string | null = null;
    /** A session ended or began and nobody has been named since: what changes now waits, whoever makes it. */
    private unnamed = false;
    /** Goes up when what waited is dropped: a send of before that fails later is not taken back. */
    private round = 0;

    constructor() {
        // Debounced sync to server -- batches rapid changes (e.g. live resize)
        this.syncSubject.pipe(
            debounceTime(this.SYNC_DELAY),
            takeUntilDestroyed(this.destroyRef),
        ).subscribe(() => this.flush());

        // A scheduled try again goes at once when the browser is back online or the tab is shown again.
        const win = this.document.defaultView;
        if (win) {
            merge(
                fromEvent(win, 'online'),
                fromEvent(this.document, 'visibilitychange').pipe(
                    filter(() => this.document.visibilityState === 'visible'),
                ),
            ).pipe(
                filter(() => this.retryTimer !== null),
                takeUntilDestroyed(this.destroyRef),
            ).subscribe(() => this.flush());
        }
        this.destroyRef.onDestroy(() => this.cancelRetry());

        // Leaving or hiding the page sends what is pending at once, by a request that outlives the page: a reload
        // within the send delay keeps the change.
        if (win) {
            merge(
                fromEvent(win, 'pagehide'),
                fromEvent(this.document, 'visibilitychange').pipe(filter(() => this.document.visibilityState === 'hidden')),
            ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.flushOnLeave());
        }
    }

    /** Sends the pending entries with fetch keepalive, which completes after the page is gone; best effort. */
    private flushOnLeave(): void {
        if (this.unnamed || this.pending.size === 0) return;
        const url = this.store.selectSnapshot(AppConfigState.manifest)?.auth?.preferencesUrl;
        const view = this.document.defaultView;
        if (!url || !view || typeof view.fetch !== 'function') return;
        const entries = Object.fromEntries(this.pending);
        this.pending.clear();
        this.cancelRetry();
        // The sign-in token as the auth interceptor adds it (read by state name: the auth state depends on this service).
        const token = this.store.selectSnapshot((state: { auth?: { accessToken?: string | null } }) => state.auth?.accessToken ?? null);
        void view.fetch(url, {
            method: 'PATCH',
            keepalive: true,
            credentials: 'include',
            headers: { 'Content-Type': 'application/merge-patch+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ uiPrefs: entries }),
        }).catch(() => undefined);
    }

    // -- Core helpers ---------------------------------------------------------

    /**
     * Writes all entries locally, stamped with when they changed, and schedules a debounced send of the entries
     * named (and their times). Sent sooner when the page is hidden or left.
     */
    private save(all: Record<string, unknown>, ...changed: string[]): void {
        const now = Date.now();
        const at = { ...this.changedAt(all) };
        for (const id of changed) at[id] = now;
        all[this.CHANGED_AT] = at;
        this.write(all);
        for (const id of changed) {
            this.pending.set(id, all[id] ?? {});
        }
        this.pendingAt(Object.fromEntries(changed.map((id) => [id, now])));
        this.syncSubject.next();
    }

    /** Adds times to the pending record of when entries changed; the times already pending stay. */
    private pendingAt(at: Record<string, number>): void {
        const before = this.pending.get(this.CHANGED_AT);
        this.pending.set(this.CHANGED_AT, { ...(isObject(before) ? before : {}), ...at });
    }

    /** When each entry last changed, as recorded in the entries given. */
    private changedAt(all: Record<string, unknown>): Record<string, number> {
        const at = all[this.CHANGED_AT];
        return isObject(at) ? (at as Record<string, number>) : {};
    }

    private write(all: Record<string, unknown>): void {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
        } catch {
            /* storage denied -- the server keeps the entries */
        }
    }

    private readLocal(): Record<string, unknown> {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            const all: unknown = raw ? JSON.parse(raw) : {};
            return isObject(all) ? all : {};
        } catch {
            return {};
        }
    }

    /**
     * Read the entire prefs object from localStorage, applying legacy key
     * migration on the first read after an upgrade.
     */
    private load(): Record<string, unknown> {
        const all = this.readLocal();
        if (this.migrate(all)) {
            this.write(all);
        }
        return all;
    }

    /**
     * Older shapes, moved to today's in place; true when something moved. Each grid gets its own `datagrid:<id>`
     * entry -- from the nested `grids` entry, or a flat grid key older still -- unless it already has one; a moved
     * grid's entry is queued to be sent, so the server keeps the same shape.
     */
    private migrate(all: Record<string, unknown>): boolean {
        let dirty = false;

        // terminal_height -> terminal.height
        if (typeof all['terminal_height'] === 'number') {
            const terminal = (isObject(all['terminal']) ? all['terminal'] : {});
            terminal['height'] = all['terminal_height'];
            all['terminal'] = terminal;
            delete all['terminal_height'];
            dirty = true;
        }

        // media_view_mode -> page.media.viewMode
        if (typeof all['media_view_mode'] === 'string') {
            const page  = (isObject(all['page']) ? all['page'] : {});
            const media = (isObject(page['media']) ? page['media'] : {});
            media['viewMode'] = all['media_view_mode'];
            page['media'] = media;
            all['page'] = page;
            delete all['media_view_mode'];
            dirty = true;
        }

        // media_collections_panel -> panel.media_panel_left  (matches persistKey in media-library.yaml)
        if (isObject(all['media_collections_panel'])) {
            const panel = (isObject(all['panel']) ? all['panel'] : {});
            panel['media_panel_left'] = all['media_collections_panel'];
            all['panel'] = panel;
            delete all['media_collections_panel'];
            dirty = true;
        }

        // An entry is an object of fields. The server serialises an empty one as [] (PHP writes an empty
        // associative array as a JSON array), and an array silently swallows named-property writes.
        for (const id of Object.keys(all)) {
            if (Array.isArray(all[id])) {
                all[id] = {};
                dirty = true;
            }
        }

        const moved: string[] = [];
        const toEntry = (gridId: string, pref: unknown): void => {
            const id = datagridEntry(gridId);
            if (isObject(pref) && !(id in all)) {
                all[id] = pref;
                moved.push(id);
            }
        };

        // Flat grid keys, older than the nested shape: a top-level object with `columns` or `columnWidths` whose id
        // is not an entry id (entry ids carry a colon, `admin:mail:panes`).
        for (const key of Object.keys(all)) {
            if (NAMESPACES.has(key) || key.includes(':') || !isObject(all[key])) continue;
            const obj = all[key];
            if ('columns' in obj || 'columnWidths' in obj) {
                toEntry(key, obj);
                delete all[key];
                dirty = true;
            }
        }

        // grids.{gridId} -> datagrid:{gridId}
        if ('grids' in all) {
            const grids = all['grids'];
            if (isObject(grids)) {
                for (const [gridId, pref] of Object.entries(grids)) {
                    toEntry(gridId, pref);
                }
            }
            delete all['grids'];
            dirty = true;
        }

        if (moved.length > 0) {
            for (const id of moved) {
                this.pending.set(id, all[id]);
            }
            this.syncSubject.next();
        }

        return dirty;
    }

    // -- Server sync ----------------------------------------------------------

    /**
     * Takes the server's preferences (GET /auth/me's uiPrefs), after sign-in and on every load: for every entry the
     * server has, its value wins over the local one; an entry only this browser has is kept. An entry changed here
     * and not yet sent keeps its local value: it is newer, and on its way. The server's nested `grids` entry gives a
     * grid its own entry only where neither side has one.
     *
     * `person` is the account they belong to. What another account left here, and what of theirs still waits to be sent,
     * is dropped first, also when the server has nothing yet. Entries kept before the account was named are taken as
     * this person's.
     */
    loadFromServer(uiPrefs: unknown, person?: string): void {
        if (person !== undefined) this.belongTo(person);
        this.named();
        if (!isObject(uiPrefs) || Object.keys(uiPrefs).length === 0) return;
        const all = this.readLocal();
        const localAt = this.changedAt(all);
        const serverAt = this.changedAt(uiPrefs);
        const at = { ...localAt };
        const newerHere: string[] = [];
        const oldGrids = isObject(uiPrefs['grids']) ? { ...uiPrefs['grids'] } : null;
        for (const [id, value] of Object.entries(uiPrefs)) {
            if (id === 'grids' || id === this.CHANGED_AT || id === this.PERSON || this.pending.has(id)) continue;
            // Changed here after the server's copy (a change sent too late to arrive before a reload): ours stays,
            // and goes to the server now.
            if ((localAt[id] ?? 0) > (serverAt[id] ?? 0) && id in all) {
                newerHere.push(id);
                continue;
            }
            all[id] = value;
            if (serverAt[id] !== undefined) at[id] = serverAt[id];
        }
        all[this.CHANGED_AT] = at;
        if (oldGrids !== null) {
            // Merged under the local nested entry, if one is still there: either becomes a grid's entry only
            // where the grid has none.
            all['grids'] = { ...oldGrids, ...(isObject(all['grids']) ? all['grids'] : {}) };
        }
        this.migrate(all);
        this.write(all);
        if (newerHere.length > 0) {
            for (const id of newerHere) this.pending.set(id, all[id] ?? {});
            this.pendingAt(Object.fromEntries(newerHere.map((id) => [id, localAt[id]])));
            this.syncSubject.next();
        }
    }

    /**
     * The session ends, or another begins: nothing is sent until somebody is named, so that it cannot go with the next
     * person's token. What waits goes when the same person is named again, and is dropped when it is another.
     */
    awaitPerson(): void {
        this.unnamed = true;
    }

    /** The person is named without their preferences: another tab has signed in. */
    continueAs(person: string): void {
        this.belongTo(person);
        this.named();
    }

    /** What waited for a name goes now. */
    private named(): void {
        if (!this.unnamed) return;
        this.unnamed = false;
        if (this.pending.size > 0) this.syncSubject.next();
    }

    private dropWaiting(): void {
        this.pending.clear();
        this.cancelRetry();
        this.failures = 0;
        this.round++;
    }

    /** Names the account the entries kept here belong to; entries of another account go, sent or not. */
    private belongTo(person: string): void {
        // Another tab may have named the entries already; what waits in this one is still the first person's.
        if (this.person !== null && this.person !== person) this.dropWaiting();
        this.person = person;
        const all = this.readLocal();
        const before = all[this.PERSON];
        if (before === person) return;
        if (before === undefined) {
            this.write({ ...all, [this.PERSON]: person });
            return;
        }
        this.dropWaiting();
        this.write({ [this.PERSON]: person });
    }

    /** Sends the entries changed since the last send, those only. */
    private flush(): void {
        // This send carries every pending entry, so a scheduled try again has nothing left of its own.
        this.cancelRetry();
        if (this.unnamed || this.pending.size === 0) return;
        const entries = Object.fromEntries(this.pending);
        this.pending.clear();
        this.syncToServer(entries);
    }

    private syncToServer(entries: Record<string, unknown>): void {
        const manifest = this.store.selectSnapshot(AppConfigState.manifest);
        const url      = manifest?.auth?.preferencesUrl;
        if (!url) return;
        const round = this.round;

        this.http.patch(url, { uiPrefs: entries }, {
            headers: { 'Content-Type': 'application/merge-patch+json' },
            // Sent on the way, by no one's action.
            context: new HttpContext().set(BACKGROUND_REQUEST, true),
        }).subscribe({
            next: () => { if (round === this.round) this.failures = 0; },
            error: (err: unknown) => { if (round === this.round) this.refused(err, entries); },
        });
    }

    /** Schedules the one try again of the pending entries, after the wait the failures so far call for. */
    private scheduleRetry(): void {
        if (this.retryTimer !== null) return;
        const delay = this.RETRY_DELAYS[Math.min(this.failures, this.RETRY_DELAYS.length) - 1];
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            this.flush();
        }, delay);
    }

    private cancelRetry(): void {
        if (this.retryTimer !== null) {
            clearTimeout(this.retryTimer);
            this.retryTimer = null;
        }
    }

    /**
     * A send that failed. A refusal (422) stored nothing and would be refused again: the person is told, in the
     * server's words. Any other failure keeps the entries (one changed since is newer) and schedules one try again; a
     * change made meanwhile goes with the next send.
     */
    private refused(err: unknown, entries: Record<string, unknown>): void {
        if (err instanceof HttpErrorResponse && err.status === 422) {
            const sentence = `Your preferences could not be saved: ${this.errors.humanize(err)}`;
            if (this.notice) {
                this.notice.refused(sentence);
            } else {
                console.warn(sentence);
            }
            return;
        }
        for (const [id, value] of Object.entries(entries)) {
            if (id === this.CHANGED_AT) continue;
            if (!this.pending.has(id)) {
                this.pending.set(id, value);
            }
        }
        const at = entries[this.CHANGED_AT];
        if (isObject(at)) {
            // A time recorded since is newer: it stays.
            const since = this.pending.get(this.CHANGED_AT);
            this.pending.set(this.CHANGED_AT, { ...(at as Record<string, number>), ...(isObject(since) ? since : {}) });
        }
        this.failures++;
        this.scheduleRetry();
        console.warn('Preferences sync failed:', err);
    }

    // -- Grids ----------------------------------------------------------------

    /**
     * Get stored preferences for a specific grid: its `datagrid:<gridId>` entry, without the fields a reset left
     * empty; null when it has none.
     */
    getGridPref(gridId: string): DataGridPreference | null {
        return gridPrefOf(this.load()[datagridEntry(gridId)]);
    }

    /**
     * Set visible column order for a grid.
     * Applies to localStorage instantly; server sync is debounced.
     */
    setColumns(gridId: string, columns: string[]): void {
        this.updateGrid(gridId, existing => ({ ...existing, columns }));
    }

    /**
     * Record a column width for a grid column.
     * Applies to localStorage instantly; server sync is debounced.
     */
    setColumnWidth(gridId: string, field: string, width: number): void {
        this.updateGrid(gridId, existing => ({
            ...existing,
            columnWidths: {
                ...(existing.columnWidths ?? {}),
                [field]: Math.max(60, width),
            },
        }));
    }

    /**
     * Record the visible columns' shares of a grid's width (each in (0, 1], summing to 1), replacing any pixel widths:
     * those were the older record, and a share keeps its proportion when the window changes.
     * Applies to localStorage instantly; server sync is debounced.
     */
    setColumnFractions(gridId: string, fractions: Record<string, number>): void {
        const clean: Record<string, number> = {};
        for (const [field, share] of Object.entries(fractions)) {
            if (Number.isFinite(share) && share > 0) clean[field] = Math.min(1, share);
        }
        // The pixel widths are sent empty (null), as a reset sends them: merged over the stored entry, an absent field
        // would keep the old one, and the server keeps what it was once sent.
        this.updateGrid(gridId, existing => ({ ...existing, columnFractions: clean, columnWidths: null }) as unknown as DataGridPreference);
    }

    /**
     * Remove all preferences for a specific grid, and send at once: the server keeps an entry it was once sent,
     * so the grid's fields are sent empty (null), which it stores as they come.
     */
    resetGrid(gridId: string): void {
        const id  = datagridEntry(gridId);
        const all = this.load();
        delete all[id];
        this.write(all);
        this.pending.set(id, { columns: null, columnWidths: null, columnFractions: null });
        this.flush();
    }

    private updateGrid(
        gridId: string,
        updater: (existing: DataGridPreference) => DataGridPreference,
    ): void {
        const id  = datagridEntry(gridId);
        const all = this.load();
        const entry = isObject(all[id]) ? all[id] : {};
        all[id] = { ...entry, ...updater(gridPrefOf(entry) ?? {}) };
        this.save(all, id);
    }

    // -- Terminal -------------------------------------------------------------

    /**
     * Get persisted terminal panel height.
     */
    getTerminalHeight(): number | null {
        const all      = this.load();
        const terminal = all['terminal'] as Record<string, unknown> | undefined;
        return typeof terminal?.['height'] === 'number' ? terminal['height'] : null;
    }

    /**
     * Persist terminal panel height.
     */
    setTerminalHeight(height: number): void {
        const all      = this.load();
        const terminal = (isObject(all['terminal']) ? all['terminal'] : {});
        terminal['height'] = Math.round(height);
        all['terminal'] = terminal;
        this.save(all, 'terminal');
    }

    // -- Panel ----------------------------------------------------------------

    /**
     * Get persisted state for a resizable panel identified by key.
     * Used by ExplorerLayoutComponent to persist panel widths across sessions.
     */
    getPanelState(key: string): { width: number; collapsed: boolean } | null {
        try {
            const all   = this.load();
            const panel = all['panel'] as Record<string, unknown> | undefined;
            if (!panel) return null;
            const p = panel[key];
            if (!p || typeof p !== 'object') return null;
            const { width, collapsed } = p as Record<string, unknown>;
            return typeof width === 'number' && typeof collapsed === 'boolean'
                ? { width, collapsed }
                : null;
        } catch { return null; }
    }

    /**
     * Persist generic panel state by key.
     * Applies to localStorage instantly; server sync is debounced.
     */
    setPanelState(key: string, width: number, collapsed: boolean): void {
        const all   = this.load();
        const panel = (isObject(all['panel']) ? all['panel'] : {});
        panel[key]  = { width: Math.round(width), collapsed };
        all['panel'] = panel;
        this.save(all, 'panel');
    }

    // -- Page state -----------------------------------------------------------

    /**
     * Get all persisted state for a page namespace (e.g. 'vfs', 'media', 'nav').
     */
    getPageState<T>(pageKey: string): T | null {
        try {
            const all  = this.load();
            const page = all['page'] as Record<string, unknown> | undefined;
            if (!page) return null;
            return (page[pageKey] as T) ?? null;
        } catch { return null; }
    }

    /**
     * Merge partial state into a page namespace.
     * Existing keys in the namespace are preserved; only provided keys are updated.
     * Applies to localStorage instantly; server sync is debounced.
     */
    setPageState(pageKey: string, state: Record<string, unknown>): void {
        const all  = this.load();
        const page = (isObject(all['page']) ? all['page'] : {});
        page[pageKey] = { ...(isObject(page[pageKey]) ? page[pageKey] : {}), ...state };
        all['page'] = page;
        this.save(all, 'page');
    }

    // -- Media (legacy pass-through -- kept for compatibility) -----------------

    /** @deprecated Use getPageState('media') instead */
    getMediaViewMode(): string | null {
        return this.getPageState<{ viewMode?: string }>('media')?.viewMode ?? null;
    }

    /** @deprecated Use setPageState('media', ...) instead */
    setMediaViewMode(mode: string): void {
        this.setPageState('media', { viewMode: mode });
    }

    /** @deprecated Use getPanelState('media_panel_left') instead */
    getMediaCollectionsPanel(): { width: number; collapsed: boolean } | null {
        return this.getPanelState('media_panel_left');
    }

    /** @deprecated Use setPanelState('media_panel_left', ...) instead */
    setMediaCollectionsPanel(width: number, collapsed: boolean): void {
        this.setPanelState('media_panel_left', width, collapsed);
    }
}

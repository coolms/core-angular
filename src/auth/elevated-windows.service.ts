import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, switchMap, type Observable } from 'rxjs';
import { ElevationService } from './elevation.service';

/** A window open on something only an elevated session may see or change: a property dialog, an editor. */
export interface ElevatedWindow {
    /** Whether the window holds changes not saved yet. */
    dirty(): boolean;
    /** Closes the window, as its own Close does (nothing is left to ask: it holds no changes). */
    close(): void;
}

/** How long before an elevation ends the bar that offers to extend it is shown, in milliseconds. */
export const ELEVATION_ENDING_WARNING_MS = 60_000;

/**
 * The one rule for every elevated window in the admin, when the elevation ends (it lapsed, or it was ended): a window
 * holding no changes closes with its page, which then shows its own lock; a window holding changes stays with them
 * intact, and its Save asks to elevate first (the save itself, refused for want of elevation, is answered by the
 * prompt and sent again by the elevation interceptor). A window registers while it is open.
 */
@Injectable({ providedIn: 'root' })
export class ElevatedWindows {
    private readonly elevation = inject(ElevationService);
    private readonly open = new Set<ElevatedWindow>();

    constructor() {
        this.elevation.changes$
            .pipe(filter(change => change.kind === 'dropped' || change.kind === 'expired'), takeUntilDestroyed(inject(DestroyRef)))
            .subscribe(() => this.ended());
    }

    /** Registers an open window; the function returned takes it off (call it when the window closes). */
    register(window: ElevatedWindow): () => void {
        this.open.add(window);
        return () => this.open.delete(window);
    }

    /** The words of a window's Save: as given while the session is elevated, else that it asks to elevate first. */
    saveLabel(label = 'Save'): string {
        return this.elevation.elevated() ? label : `Elevate and ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
    }

    /**
     * Extends an elevation about to end: the prompt again (password and second factor), over whatever is open, and a
     * new grant from the server. Resolves to whether the session is elevated afterwards.
     */
    extend(): Observable<boolean> {
        return this.elevation.refresh().pipe(switchMap(state => this.elevation.requestElevation({ state })));
    }

    private ended(): void {
        for (const window of [...this.open]) {
            if (!window.dirty()) {
                this.open.delete(window);
                window.close();
            }
        }
    }
}

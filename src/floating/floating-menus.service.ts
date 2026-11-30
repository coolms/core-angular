import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';

/**
 * One floating menu open in the whole app at a time: a dropdown, a picker's results, a menu, a date picker. Opening one
 * closes the one open before it, without moving the focus, wherever the two were opened.
 */
@Injectable({ providedIn: 'root' })
export class FloatingMenus {
    private current: (() => void) | null = null;

    /** This menu has opened: the one open before it, if another, closes. */
    claim(close: () => void): void {
        const before = this.current;
        this.current = close;
        if (before !== null && before !== close) {
            before();
        }
    }

    /** This menu has closed. */
    release(close: () => void): void {
        if (this.current === close) {
            this.current = null;
        }
    }

    /**
     * Follow a menu's open state from an injection context (a component's or a service's field or constructor): when
     * it opens it claims the app's one floating menu, and `close` closes it when another opens. `close` must not move
     * the focus. Gives back the release, which the owner's destruction also runs.
     */
    track(open: () => boolean, close: () => void): () => void {
        effect(() => {
            if (open()) {
                untracked(() => this.claim(close));
            } else {
                this.release(close);
            }
        });
        const release = (): void => this.release(close);
        inject(DestroyRef).onDestroy(release);
        return release;
    }
}

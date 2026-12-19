import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ElevatedWindows, ELEVATION_ENDING_WARNING_MS } from './elevated-windows.service';
import { ElevationService } from './elevation.service';

/**
 * A thin bar for the last minute of an elevation: "Elevation ends in 0:59", and Extend, which asks for elevation again in
 * place (over whatever is open). The countdown only shows the time the server's `expiresAt` leaves; whether the
 * elevation has ended is still the server's answer alone.
 */
@Component({
    selector: 'cms-elevation-ending-bar',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (left(); as ms) {
            <div class="cms-elevation-ending" role="status" data-test="elevation-ending">
                <i class="bi bi-shield-lock" aria-hidden="true"></i>
                <span>Elevation ends in {{ clock(ms) }}</span>
                <button type="button" class="cms-btn cms-btn-sm" data-test="elevation-extend" [disabled]="extending()" (click)="extend()">Extend</button>
            </div>
        }
    `,
    styles: [`
        .cms-elevation-ending {
            display: flex; align-items: center; justify-content: center; gap: var(--cms-space-2, 8px);
            padding: 2px var(--cms-space-3, 12px); font-size: var(--cms-font-size-meta, .8rem);
            background: var(--cms-warning-light, #fffbeb); color: var(--cms-warning-text, var(--cms-text));
            border-bottom: 1px solid var(--cms-border);
        }
        .cms-elevation-ending .cms-btn { padding: 0 var(--cms-space-2, 8px); }
    `],
})
export class ElevationEndingBarComponent {
    private readonly elevation = inject(ElevationService);
    private readonly windows = inject(ElevatedWindows);
    private readonly now = signal(Date.now());
    protected readonly extending = signal(false);
    private timer: ReturnType<typeof setTimeout> | null = null;

    /** What is left of the elevation in its last minute, in milliseconds; null outside it. */
    protected readonly left = computed((): number | null => {
        const ends = this.elevation.elevated() ? this.elevation.expiresAt() : null;
        if (ends === null) return null;
        const left = ends.getTime() - this.now();
        return left > 0 && left <= ELEVATION_ENDING_WARNING_MS ? left : null;
    });

    constructor() {
        // Armed again whenever the end the server says changes; the timer then keeps itself going (one tick a second in
        // the last minute, one tick when the last minute begins), with no change detection needed in between.
        effect(() => {
            const ends = this.elevation.elevated() ? this.elevation.expiresAt() : null;
            this.arm(ends);
        });
        inject(DestroyRef).onDestroy(() => this.clear());
    }

    protected clock(ms: number): string {
        const seconds = Math.ceil(ms / 1000);
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    }

    protected extend(): void {
        this.extending.set(true);
        this.windows.extend().subscribe({ complete: () => this.extending.set(false), error: () => this.extending.set(false) });
    }

    private arm(ends: Date | null): void {
        this.clear();
        if (ends === null) return;
        const left = ends.getTime() - Date.now();
        if (left <= 0) return;
        const wait = left > ELEVATION_ENDING_WARNING_MS ? left - ELEVATION_ENDING_WARNING_MS : Math.min(1000, left);
        this.timer = setTimeout(() => {
            this.now.set(Date.now());
            this.arm(ends);
        }, wait);
    }

    private clear(): void {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
    }
}

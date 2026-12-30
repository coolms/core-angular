import { createGlobalPositionStrategy, createOverlayRef, type OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import {
    ChangeDetectionStrategy, Component, DestroyRef, Injector, type TemplateRef, ViewContainerRef, computed, effect, inject, signal, viewChild,
} from '@angular/core';
import { ElevatedWindows, ELEVATION_ENDING_WARNING_MS } from './elevated-windows.service';
import { ElevationService } from './elevation.service';

/**
 * The notice of an elevation's last minute: "Elevation ends in 0:59", and Extend, which asks for elevation again in place.
 * It is drawn in the overlay layer, at the top of the screen and above every open window and its backdrop, also one
 * opened after it, so a person working in a form sees it and can press Extend. The countdown only shows the time the server's `expiresAt` leaves; whether the
 * elevation has ended is still the server's answer alone.
 */
@Component({
    selector: 'cms-elevation-ending-bar',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <ng-template #notice>
            <div class="cms-elevation-ending" role="status" data-test="elevation-ending">
                <i class="bi bi-shield-lock" aria-hidden="true"></i>
                <span>Elevation ends in {{ clock(left() ?? 0) }}</span>
                <button type="button" class="cms-btn cms-btn-sm" data-test="elevation-extend" [disabled]="extending()" (click)="extend()">Extend</button>
            </div>
        </ng-template>
    `,
    styles: [`
        .cms-elevation-ending {
            display: flex; align-items: center; justify-content: center; gap: var(--cms-space-2, 8px);
            padding: 4px var(--cms-space-3, 12px); font-size: var(--cms-font-size-meta, .8rem); white-space: nowrap;
            background: var(--cms-warning-light, #fffbeb); color: var(--cms-warning-text, var(--cms-text));
            border: 1px solid var(--cms-border); border-radius: var(--cms-radius, 6px);
            box-shadow: var(--cms-shadow-md, 0 4px 12px rgba(0, 0, 0, .15));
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
    private readonly notice = viewChild<TemplateRef<unknown>>('notice');
    private readonly injector = inject(Injector);
    private readonly views = inject(ViewContainerRef);
    private shown: OverlayRef | null = null;
    private readonly ending = computed(() => this.left() !== null);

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
        effect(() => {
            const notice = this.notice();
            if (this.ending() && notice !== undefined) this.show(notice);
            else this.hide();
        });
        inject(DestroyRef).onDestroy(() => { this.clear(); this.hide(); });
    }

    protected clock(ms: number): string {
        const seconds = Math.ceil(ms / 1000);
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    }

    protected extend(): void {
        this.extending.set(true);
        this.windows.extend().subscribe({ complete: () => this.extending.set(false), error: () => this.extending.set(false) });
    }

    private show(notice: TemplateRef<unknown>): void {
        if (this.shown !== null) return;
        const ref = createOverlayRef(this.injector, {
            positionStrategy: createGlobalPositionStrategy(this.injector).top('4px').centerHorizontally(),
        });
        // One above the layer all windows share, so one opened during the last minute does not cover it.
        ref.hostElement.style.zIndex = '1001';
        ref.attach(new TemplatePortal(notice, this.views));
        this.shown = ref;
    }

    private hide(): void {
        this.shown?.dispose();
        this.shown = null;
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

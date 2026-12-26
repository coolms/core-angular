import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { canStepZoom, isNamedZoom, stepZoom, zoomChoices, zoomPercent, type ZoomRange } from '@coolms/ui-client';

/**
 * An editor's bottom bar, the same in the Word and the spreadsheet editors: at its start what the editor puts there
 * (Word: the pages; the spreadsheet: its sheet tabs), the mode where the editor has one (Ready or Edit), at its end
 * what the editor adds (Word: the view) and the zoom: a step down, the named zooms (and Fit, where the editor fits a
 * page to its pane), a step up. Steps, the list and the limits come from @coolms/ui-client's zoom steps, so both
 * editors zoom alike. It holds no zoom of its own: it draws the host's and says what the person chose.
 *
 *     <cms-editor-statusbar [zoom]="zoom()" [range]="{ min: 0.5, max: 2 }" mode="Ready" (zoomChange)="setZoom($event)">
 *         <div cmsStatusStart>...sheet tabs...</div>
 *     </cms-editor-statusbar>
 */
@Component({
    selector: 'cms-editor-statusbar',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <footer class="cms-editor-statusbar" data-test="cms-editor-statusbar">
            <div class="cms-editor-statusbar__start"><ng-content select="[cmsStatusStart]" /></div>
            @if (mode()) {
                <span class="cms-editor-statusbar__mode" data-test="cms-editor-statusbar-mode">{{ mode() }}</span>
            }
            <div class="cms-editor-statusbar__end">
                <ng-content select="[cmsStatusEnd]" />
                <div class="cms-editor-statusbar__zoom" role="group" [attr.aria-label]="zoomLabel()">
                    <button type="button" class="cms-editor-statusbar__step" data-test="cms-editor-statusbar-zoom-out"
                            [attr.aria-label]="zoomOutLabel()" [attr.title]="zoomOutLabel()"
                            [disabled]="!canStepZoom(zoom(), 'out', range())" (click)="step('out')">
                        <i class="bi bi-dash-lg" aria-hidden="true"></i>
                    </button>
                    <select class="cms-editor-statusbar__zoom-select" data-test="cms-editor-statusbar-zoom"
                            [attr.aria-label]="zoomLabel()" (change)="choose($any($event.target).value)">
                        @if (fitOffered()) {
                            <option value="fit" [selected]="fitted()">{{ fitLabel() }}</option>
                        }
                        @if (custom()) {
                            <option value="custom" selected disabled>{{ percent() }}%</option>
                        }
                        @for (choice of choices(); track choice) {
                            <option [value]="choice" [selected]="!fitted() && choice === percent()">{{ choice }}%</option>
                        }
                    </select>
                    <button type="button" class="cms-editor-statusbar__step" data-test="cms-editor-statusbar-zoom-in"
                            [attr.aria-label]="zoomInLabel()" [attr.title]="zoomInLabel()"
                            [disabled]="!canStepZoom(zoom(), 'in', range())" (click)="step('in')">
                        <i class="bi bi-plus-lg" aria-hidden="true"></i>
                    </button>
                </div>
            </div>
        </footer>
    `,
    styles: [`
        :host { display: block; }
        .cms-editor-statusbar {
            display: flex;
            align-items: center;
            gap: var(--cms-space-3);
            min-height: var(--cms-row-height);
            padding: 0 var(--cms-space-2);
            border-top: 1px solid var(--cms-border);
            background: var(--cms-surface);
            color: var(--cms-text-secondary);
        }
        .cms-editor-statusbar__start { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; overflow: hidden; }
        .cms-editor-statusbar__mode { flex: none; color: var(--cms-text-muted); }
        .cms-editor-statusbar__end { flex: none; display: flex; align-items: center; gap: var(--cms-space-2); }
        .cms-editor-statusbar__zoom { display: flex; align-items: center; gap: var(--cms-space-1); }
        .cms-editor-statusbar__step {
            min-width: var(--cms-touch-target-min);
            min-height: var(--cms-touch-target-min);
            border: 0;
            border-radius: var(--cms-radius-control);
            background: transparent;
            color: var(--cms-text);
        }
        .cms-editor-statusbar__step:hover:not(:disabled) { background: var(--cms-surface-hover); }
        .cms-editor-statusbar__step:disabled { color: var(--cms-text-muted); }
        .cms-editor-statusbar__zoom-select { font-variant-numeric: tabular-nums; }
    `],
})
export class CmsEditorStatusbarComponent {
    /** The zoom as the host draws it, as a scale (1 is 100%). */
    readonly zoom = input.required<number>();
    /** The smallest and largest zoom this editor offers. */
    readonly range = input<ZoomRange>({ min: 0.25, max: 4 });
    /** Whether Fit is offered (an editor that fits a page to its pane) ... */
    readonly fitOffered = input<boolean>(false);
    /** ... and whether the zoom follows the fit right now. */
    readonly fitted = input<boolean>(false);
    /** The editor's mode, said as it is: "Ready", "Edit". None for an editor without one. */
    readonly mode = input<string | null>(null);
    readonly zoomLabel = input<string>('Zoom');
    readonly zoomOutLabel = input<string>('Zoom out');
    readonly zoomInLabel = input<string>('Zoom in');
    readonly fitLabel = input<string>('Fit');

    /** A zoom the person chose: a step, or a named zoom. */
    readonly zoomChange = output<number>();
    /** The person chose Fit. */
    readonly fitChosen = output<void>();

    protected readonly canStepZoom = canStepZoom;
    protected readonly choices = computed(() => zoomChoices(this.range()));
    protected readonly percent = computed(() => zoomPercent(this.zoom()));
    /** A zoom no named step says and that is not the fit: shown as it is, above the list. */
    protected readonly custom = computed(() => !this.fitted() && !isNamedZoom(this.zoom(), this.range()));

    protected step(direction: 'in' | 'out'): void {
        this.zoomChange.emit(stepZoom(this.zoom(), direction, this.range()));
    }

    protected choose(value: string): void {
        if (value === 'fit') {
            this.fitChosen.emit();
            return;
        }
        const percent = Number.parseFloat(value);
        if (Number.isFinite(percent) && percent > 0) this.zoomChange.emit(percent / 100);
    }
}

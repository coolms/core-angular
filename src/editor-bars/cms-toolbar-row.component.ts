import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    Directive,
    type ElementRef,
    inject,
    Injector,
    input,
    signal,
    TemplateRef,
    untracked,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { CdkConnectedOverlay, CdkOverlayOrigin, Overlay } from '@angular/cdk/overlay';
import { FloatingMenus } from '../floating/floating-menus.service';
import { fittingEntries } from '@coolms/ui-client';
import { FLOATING_BELOW_THEN_ABOVE_END } from '../floating/floating-positions';

/**
 * One entry of a toolbar row, written as a template so the row can draw it in the row or, where the row has no room,
 * in its "..." menu, the same control either way: a button, a select, a colour picker, a split button. Entries of one
 * group stay together where the row allows, with a separator before each new group.
 *
 *     <cms-toolbar-row label="Format">
 *         <ng-template cmsToolbarEntry="text"><button ...>B</button></ng-template>
 *         <ng-template cmsToolbarEntry="paragraph"><select ...></select></ng-template>
 *     </cms-toolbar-row>
 */
@Directive({ selector: 'ng-template[cmsToolbarEntry]', standalone: true })
export class CmsToolbarEntryDirective {
    /** The entry's group. */
    readonly group = input<string>('', { alias: 'cmsToolbarEntry' });
    readonly template = inject(TemplateRef);
}

/**
 * One toolbar row, never two, for every editor (Word, the spreadsheet, the chat's format bar): as many entries as fit
 * the row's width, in order, cut at the end of a group (fittingEntries in @coolms/ui-client), and the rest in a "..."
 * menu at the row's end. A contextual row (a table's tools while the caret is in one) is a second row of the same kind.
 *
 * It also draws the tools alike in every editor. The editor puts a class on each: `cms-tool` on a button (with
 * `cms-tool--words` when it has words beside its picture), `cms-tool-field` on a select or an input, `cms-tool-colour` on
 * a colour input. A button that is pressed or has its menu open says so with `aria-pressed` or `aria-expanded` and looks
 * so by that; one whose words change with its state takes `cms-tool--on` instead. In a row as narrow as a phone, and in
 * the menu, they are a finger's size.
 *
 * Measured on the row's own WIDTH (a ResizeObserver), never the window's and never its height: an entry behind the
 * menu keeps its width in the row, out of sight, so the cut never changes what it measures, and nothing here can
 * answer its own redraw.
 */
@Component({
    selector: 'cms-toolbar-row',
    standalone: true,
    imports: [NgTemplateOutlet, CdkConnectedOverlay, CdkOverlayOrigin],
    changeDetection: ChangeDetectionStrategy.OnPush,
    // The tools are the editor's own elements, and the menu is drawn in the overlay: scoped styles would reach neither.
    encapsulation: ViewEncapsulation.None,
    template: `
        <div class="cms-toolbar-row" role="toolbar" [attr.aria-label]="label()" data-test="cms-toolbar-row" #row
             (mousedown)="keepCaret($event)">
            @for (entry of entries(); track entry; let i = $index) {
                <div class="cms-toolbar-row__entry"
                     [class.cms-toolbar-row__entry--group-start]="groupStart(i)"
                     [class.cms-toolbar-row__entry--away]="away(i)"
                     [attr.aria-hidden]="away(i) ? 'true' : null"
                     [attr.inert]="away(i) ? '' : null"
                     [attr.data-group]="entry.group()">
                    <ng-container [ngTemplateOutlet]="entry.template" />
                </div>
            }
            <button type="button" class="cms-toolbar-row__more" #more
                    [class.cms-toolbar-row__more--unneeded]="!overflowing()"
                    [attr.aria-hidden]="overflowing() ? null : 'true'"
                    [attr.tabindex]="overflowing() ? null : -1"
                    [attr.aria-expanded]="open()" aria-haspopup="true"
                    [attr.aria-label]="moreLabel()" [attr.title]="moreLabel()"
                    data-test="cms-toolbar-row-more"
                    cdkOverlayOrigin #anchor="cdkOverlayOrigin"
                    (click)="open.set(!open())">
                <i class="bi bi-three-dots" aria-hidden="true"></i>
            </button>
            <ng-template cdkConnectedOverlay
                         [cdkConnectedOverlayOrigin]="anchor"
                         [cdkConnectedOverlayOpen]="open() && overflowing()"
                         [cdkConnectedOverlayPositions]="floatingPositions"
                         [cdkConnectedOverlayScrollStrategy]="reposition"
                         [cdkConnectedOverlayPush]="true"
                         (overlayOutsideClick)="open.set(false)"
                         (overlayKeydown)="onMenuKey($event)"
                         (detach)="open.set(false)">
                <div class="cms-toolbar-row__menu" role="group" [attr.aria-label]="moreLabel()" data-test="cms-toolbar-row-menu"
                     (mousedown)="keepCaret($event)">
                    @for (entry of entries(); track entry; let i = $index) {
                        @if (away(i)) {
                            <div class="cms-toolbar-row__menu-entry" [attr.data-group]="entry.group()">
                                <ng-container [ngTemplateOutlet]="entry.template" [ngTemplateOutletInjector]="inMenu" />
                            </div>
                        }
                    }
                </div>
            </ng-template>
        </div>
    `,
    styles: [`
        cms-toolbar-row { display: block; min-width: 0; }
        .cms-toolbar-row {
            position: relative;
            container: cms-toolbar-row / inline-size;
            display: flex;
            flex-wrap: nowrap;
            align-items: center;
            gap: var(--cms-space-1);
            min-height: var(--cms-row-height);
            overflow: hidden;
        }
        .cms-toolbar-row__entry { flex: none; display: flex; align-items: center; }
        .cms-toolbar-row__entry--group-start {
            margin-inline-start: var(--cms-space-2);
            padding-inline-start: var(--cms-space-2);
            border-inline-start: 1px solid var(--cms-border);
        }
        /* Behind the menu: out of the row's flow and out of sight, but still as wide as it is, so the next cut reads
           the same widths. */
        .cms-toolbar-row__entry--away {
            position: absolute;
            visibility: hidden;
            pointer-events: none;
        }
        .cms-toolbar-row__more {
            flex: none;
            margin-inline-start: auto;
            min-width: var(--cms-touch-target-min);
            min-height: var(--cms-touch-target-min);
            border: 0;
            border-radius: var(--cms-radius-control);
            background: transparent;
            color: var(--cms-text);
        }
        .cms-toolbar-row__more:hover { background: var(--cms-surface-hover); }
        .cms-toolbar-row__more--unneeded { position: absolute; visibility: hidden; pointer-events: none; }
        .cms-toolbar-row__menu {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: var(--cms-space-1);
            max-width: min(90vw, 28rem);
            padding: var(--cms-space-2);
            border: 1px solid var(--cms-border);
            border-radius: var(--cms-radius-md);
            background: var(--cms-surface);
            box-shadow: var(--cms-shadow-md);
        }
        .cms-toolbar-row__menu-entry { display: flex; align-items: center; }

        .cms-tool, .cms-tool-field, .cms-tool-colour {
            box-sizing: border-box;
            flex: none;
            height: 28px;
            border: 1px solid var(--cms-border);
            border-radius: var(--cms-radius-sm);
            font: inherit;
        }
        .cms-tool {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: var(--cms-space-1);
            min-width: 28px;
            padding: 0;
            border-color: transparent;
            background: transparent;
            color: var(--cms-text-secondary);
            font-size: .875rem;
            line-height: 1;
            white-space: nowrap;
            cursor: pointer;
            transition: background .1s, color .1s, border-color .1s;
        }
        .cms-tool--words { padding: 0 6px; font-size: .8125rem; }
        .cms-tool:hover:not(:disabled) { background: var(--cms-border-light); color: var(--cms-text); }
        .cms-tool:is(.cms-tool--on, [aria-pressed="true"], [aria-expanded="true"]) {
            border-color: var(--cms-selected);
            background: var(--cms-selected-light);
            color: var(--cms-selected-text);
        }
        .cms-tool-field {
            padding: 0 4px;
            background: var(--cms-input-bg);
            color: var(--cms-text);
            font-size: .8125rem;
        }
        /* A browser draws a colour input as tall as it likes: stripped back to the colour. */
        .cms-tool-colour { width: 28px; padding: 0; background: none; cursor: pointer; }
        .cms-tool-colour::-webkit-color-swatch-wrapper { padding: 2px; }
        .cms-tool-colour::-webkit-color-swatch { border: 0; border-radius: 2px; }
        :is(.cms-tool, .cms-tool-field, .cms-tool-colour):disabled { opacity: .45; cursor: not-allowed; }
        /* Inside the edge: the row cuts off what stands over it. */
        :is(.cms-tool, .cms-tool-field, .cms-tool-colour):focus-visible { outline: 2px solid var(--cms-focus-ring); outline-offset: -2px; }

        .cms-toolbar-row__menu :is(.cms-tool, .cms-tool-field, .cms-tool-colour) { min-width: 40px; height: 40px; }
        .cms-toolbar-row__menu .cms-tool { font-size: 1.0625rem; }
        .cms-toolbar-row__menu :is(.cms-tool--words, .cms-tool-field) { font-size: 1rem; }
        @container cms-toolbar-row (max-width: 639.98px) {
            .cms-toolbar-row :is(.cms-tool, .cms-tool-field, .cms-tool-colour) { min-width: 40px; height: 40px; }
            .cms-toolbar-row .cms-tool { font-size: 1.0625rem; }
            .cms-toolbar-row :is(.cms-tool--words, .cms-tool-field) { font-size: 1rem; }
        }
    `],
})
export class CmsToolbarRowComponent {
    /** The row's accessible name: "Format", "Table". */
    readonly label = input<string>('Toolbar');
    /** The "..." button's name. */
    readonly moreLabel = input<string>('More tools');

    protected readonly entries = contentChildren(CmsToolbarEntryDirective);
    /** How many entries, from the first, stay in the row; null until measured (all are drawn). */
    protected readonly fitting = signal<number | null>(null);
    protected readonly open = signal(false);
    protected readonly overflowing = computed(() => {
        const fit = this.fitting();
        return fit !== null && fit < this.entries().length;
    });
    protected readonly floatingPositions = FLOATING_BELOW_THEN_ABOVE_END;
    protected readonly reposition = inject(Overlay).scrollStrategies.reposition();
    /** One floating menu open in the whole app: opening another closes this one, the focus left where it is. */
    protected readonly releaseFloating = inject(FloatingMenus).track(
        () => this.open() && this.overflowing(), () => this.open.set(false));
    /**
     * For the tools drawn in the menu: a list or a palette one of them opens stands on this menu, so it takes its turn
     * among the menu's own, and closes neither the menu nor, with it, itself. All go when the menu closes.
     */
    protected readonly inMenu = Injector.create({
        parent: inject(Injector),
        providers: [{ provide: FloatingMenus, useFactory: () => new FloatingMenus(), deps: [] }],
    });

    private readonly row = viewChild.required<ElementRef<HTMLElement>>('row');
    private readonly more = viewChild.required<ElementRef<HTMLElement>>('more');
    private watch: ResizeObserver | null = null;

    constructor() {
        inject(DestroyRef).onDestroy(() => this.watch?.disconnect());
        // After every render that changes the entries: watch the row and each entry (a select whose shown value
        // changes changes what fits), then cut. The cut changes only what the widths say, so a redraw that follows
        // it measures the same and changes nothing.
        afterRenderEffect(() => {
            this.entries();
            const row = this.row().nativeElement;
            if (this.watch === null && typeof ResizeObserver !== 'undefined') {
                this.watch = new ResizeObserver(() => this.measure());
            }
            if (this.watch !== null) {
                this.watch.disconnect();
                this.watch.observe(row);
                for (const entry of Array.from(row.querySelectorAll(':scope > .cms-toolbar-row__entry'))) this.watch.observe(entry);
            }
            // Untracked: the cut it sets must not wake this effect again.
            untracked(() => this.measure());
        });
    }

    /** Whether the entry at this index is behind the menu. */
    protected away(index: number): boolean {
        const fit = this.fitting();
        return fit !== null && index >= fit;
    }

    /** Whether the entry at this index opens a group after another one: a separator is drawn before it. */
    protected groupStart(index: number): boolean {
        const list = this.entries();
        return index > 0 && list[index]?.group() !== list[index - 1]?.group();
    }

    /**
     * A press on a tool leaves the caret and the selection in the document, which the tool then acts on: in the row, on
     * "..." and in its menu, which is drawn in the overlay, out of reach of a guard on the editor's own bar. A field
     * still takes its press: a select opens and a text field takes the caret by it.
     */
    protected keepCaret(event: MouseEvent): void {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest('select, input, textarea, [contenteditable]:not([contenteditable="false"])') == null) event.preventDefault();
    }

    protected onMenuKey(event: KeyboardEvent): void {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        this.open.set(false);
        this.more().nativeElement.focus();
    }

    /** Reads the widths as drawn and cuts the row. */
    private measure(): void {
        const row = this.row().nativeElement;
        const width = row.clientWidth;
        const items = Array.from(row.querySelectorAll<HTMLElement>(':scope > .cms-toolbar-row__entry'));
        if (items.length === 0 || width <= 0) return;
        const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
        // A group's start carries its separator: its margin (outside its box) and its padding and rule (inside it)
        // are the room between two groups, so they are the group gap and come off the entry's own width.
        const start = items.find((item) => item.classList.contains('cms-toolbar-row__entry--group-start'));
        const startStyle = start === undefined ? null : getComputedStyle(start);
        const inside = startStyle === null ? 0
            : (Number.parseFloat(startStyle.paddingInlineStart) || 0) + (Number.parseFloat(startStyle.borderInlineStartWidth) || 0);
        const separator = inside + (startStyle === null ? 0 : Number.parseFloat(startStyle.marginInlineStart) || 0);
        const widths = items.map((item) => item.getBoundingClientRect().width
            - (item.classList.contains('cms-toolbar-row__entry--group-start') ? inside : 0));
        const fit = fittingEntries({
            widths,
            groups: this.entries().map((entry) => entry.group()),
            row: width,
            more: this.more().nativeElement.getBoundingClientRect().width,
            gap,
            groupGap: gap + separator,
        });
        if (fit !== this.fitting()) this.fitting.set(fit);
        if (fit >= items.length) this.open.set(false);
    }
}

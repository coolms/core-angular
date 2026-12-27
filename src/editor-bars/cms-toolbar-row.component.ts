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
import { CMS_TOOL_STYLES } from './cms-tool-styles';
import { stayingEntries } from '@coolms/ui-client';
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
    /** What the menu says beside an entry whose tool cannot say it there: a list, a colour. A button says its own `title`. */
    readonly cmsToolbarEntryLabel = input<string>('');
    readonly template = inject(TemplateRef);
}

/**
 * One toolbar row, never two, for every editor (Word, the spreadsheet, the chat's format bar): as many entries as fit
 * the row's width, whole groups, and the rest in a "..." menu at the row's end (stayingEntries in @coolms/ui-client).
 * Which groups go first is said by `leaves`; without it they go from the end. A row that `scrolls` keeps them all and is
 * drawn sideways by a finger, as on a phone. Under tabs, `cms-toolbar-tabs` draws it and gives it the entries.
 *
 * It also draws the tools alike in every editor. The editor puts a class on each: `cms-tool` on a button (with
 * `cms-tool--words` when it has words beside its picture), `cms-tool-field` on a select or an input, `cms-tool-colour` on
 * a colour input. A button that is pressed or has its menu open says so with `aria-pressed` or `aria-expanded` and looks
 * so by that; one whose words change with its state takes `cms-tool--on` instead. In a row as narrow as a phone, and in
 * the menu, they are a finger's size. In the menu each stands with its name: a button's is its `title`, and an entry with a
 * field in it says it by `cmsToolbarEntryLabel`.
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
        <div class="cms-toolbar-row" [class.cms-toolbar-row--scrolls]="scrolls()" role="toolbar" [attr.aria-label]="label()" data-test="cms-toolbar-row" #row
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
                    (click)="open() ? close() : open.set(true)">
                <i class="bi bi-three-dots" aria-hidden="true"></i>
            </button>
            <ng-template cdkConnectedOverlay
                         [cdkConnectedOverlayOrigin]="anchor"
                         [cdkConnectedOverlayOpen]="open() && overflowing()"
                         [cdkConnectedOverlayPositions]="floatingPositions"
                         [cdkConnectedOverlayScrollStrategy]="reposition"
                         [cdkConnectedOverlayPush]="true"
                         (overlayOutsideClick)="close()"
                         (overlayKeydown)="onMenuKey($event)"
                         (detach)="open.set(false)">
                <div class="cms-toolbar-row__menu" role="group" [attr.aria-label]="moreLabel()" data-test="cms-toolbar-row-menu" #menu
                     (mousedown)="keepCaret($event)">
                    @for (entry of entries(); track entry; let i = $index) {
                        @if (away(i)) {
                            <div class="cms-toolbar-row__menu-entry" [attr.data-group]="entry.group()">
                                <ng-container [ngTemplateOutlet]="entry.template" [ngTemplateOutletInjector]="inMenu" />
                                @if (entry.cmsToolbarEntryLabel(); as says) { <span class="cms-toolbar-row__menu-label" aria-hidden="true">{{ says }}</span> }
                            </div>
                        }
                    }
                </div>
            </ng-template>
        </div>
    `,
    styles: [CMS_TOOL_STYLES, `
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
        .cms-toolbar-row--scrolls { overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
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
        /* As high as a tool: higher than the row it would push down what is under it, in one tab and not in the next. */
        .cms-toolbar-row__more {
            flex: none;
            margin-inline-start: auto;
            min-width: 28px;
            height: 28px;
            padding: 0;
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
        .cms-toolbar-row__menu-entry { display: flex; align-items: center; gap: var(--cms-space-1); }
        .cms-toolbar-row__menu-label { padding-inline-end: var(--cms-space-2); color: var(--cms-text-secondary); font-size: .875rem; white-space: nowrap; }
        /* In the row a tool is its picture and a hint; in the menu there is room for its name beside the picture. */
        .cms-toolbar-row__menu .cms-tool:not(.cms-tool--words)[title]::after { content: attr(title); font-size: .875rem; }
        .cms-toolbar-row__menu .cms-tool:not(.cms-tool--words)[title] { gap: var(--cms-space-2); padding: 0 var(--cms-space-2); }

        .cms-toolbar-row__menu :is(.cms-tool, .cms-tool-field, .cms-tool-colour) { min-width: 40px; height: 40px; }
        .cms-toolbar-row__menu .cms-tool { font-size: 1.0625rem; }
        .cms-toolbar-row__menu :is(.cms-tool--words, .cms-tool-field) { font-size: 1rem; }
        @container cms-toolbar-row (max-width: 639.98px) {
            .cms-toolbar-row__more { min-width: var(--cms-touch-target-min); height: var(--cms-touch-target-min); }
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
    /** The groups that leave for the "..." menu when there is no room, the first one first; what is not named goes last. */
    readonly leaves = input<readonly string[]>([]);
    /** All entries stay and the row is drawn sideways; there is no "..." menu then. */
    readonly scrolls = input<boolean>(false);
    /** The entries, where something else holds them than this row's own content. */
    readonly given = input<readonly CmsToolbarEntryDirective[] | null>(null);

    private readonly own = contentChildren(CmsToolbarEntryDirective);
    protected readonly entries = computed<readonly CmsToolbarEntryDirective[]>(() => this.given() ?? this.own());
    /** For each entry whether it stays in the row; null until measured (all are drawn). */
    private readonly staying = signal<readonly boolean[] | null>(null, { equal: (a, b) => a === b || (a !== null && b !== null && a.join() === b.join()) });
    protected readonly open = signal(false);
    protected readonly overflowing = computed(() => this.entries().some((_entry, i) => this.away(i)));
    protected readonly floatingPositions = FLOATING_BELOW_THEN_ABOVE_END;
    protected readonly reposition = inject(Overlay).scrollStrategies.reposition();
    /** One floating menu open in the whole app: opening another closes this one, the focus left where it is. */
    protected readonly releaseFloating = inject(FloatingMenus).track(
        () => this.open() && this.overflowing(), () => this.close());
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
    private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
    private watch: ResizeObserver | null = null;
    /** The room between two groups, as last drawn: where the cut leaves one group alone nothing shows it. */
    private separator = 0;

    constructor() {
        inject(DestroyRef).onDestroy(() => this.watch?.disconnect());
        // After every render that changes the entries: watch the row and each entry (a select whose shown value
        // changes changes what fits), then cut. The cut changes only what the widths say, so a redraw that follows
        // it measures the same and changes nothing.
        afterRenderEffect(() => {
            this.entries();
            this.leaves();
            this.scrolls();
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
        return this.staying()?.[index] === false;
    }

    /** Whether the entry at this index opens a group after another one: a separator is drawn before it, not before the first that stays. */
    protected groupStart(index: number): boolean {
        const list = this.entries();
        if (index === 0 || list[index]?.group() === list[index - 1]?.group()) return false;
        return this.away(index) || list.slice(0, index).some((_entry, i) => !this.away(i));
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
        this.close();
        this.more().nativeElement.focus();
    }

    /** A press on a tool or on the name of a tab takes no focus, so a field in the menu would go while a person is in it: it is left first and tells what was typed. */
    protected close(): void {
        const at = document.activeElement;
        if (at instanceof HTMLElement && this.menu()?.nativeElement.contains(at)) at.blur();
        this.open.set(false);
    }

    /** Reads the widths as drawn and cuts the row. */
    private measure(): void {
        const row = this.row().nativeElement;
        const width = row.clientWidth;
        const items = Array.from(row.querySelectorAll<HTMLElement>(':scope > .cms-toolbar-row__entry'));
        if (items.length === 0 || width <= 0) return;
        if (this.scrolls()) {
            this.staying.set(null);
            this.close();
            return;
        }
        const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
        // A group's start carries its separator: its margin (outside its box) and its padding and rule (inside it)
        // are the room between two groups, so they are the group gap and come off the entry's own width.
        const start = items.find((item) => item.classList.contains('cms-toolbar-row__entry--group-start'));
        const startStyle = start === undefined ? null : getComputedStyle(start);
        const inside = startStyle === null ? 0
            : (Number.parseFloat(startStyle.paddingInlineStart) || 0) + (Number.parseFloat(startStyle.borderInlineStartWidth) || 0);
        if (startStyle !== null) this.separator = inside + (Number.parseFloat(startStyle.marginInlineStart) || 0);
        const widths = items.map((item) => item.getBoundingClientRect().width
            - (item.classList.contains('cms-toolbar-row__entry--group-start') ? inside : 0));
        this.staying.set(stayingEntries({
            widths,
            groups: this.entries().map((entry) => entry.group()),
            leaves: this.leaves(),
            row: width,
            // The cut keeps the room between two groups before "...", too; no separator is drawn there, so a gap is enough.
            more: this.more().nativeElement.getBoundingClientRect().width - this.separator,
            gap,
            groupGap: gap + this.separator,
        }));
        if (!this.overflowing()) this.close();
    }
}

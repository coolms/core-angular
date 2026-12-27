import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    Injector,
    input,
    linkedSignal,
    model,
    output,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
    entryByKey,
    findEntries,
    groupEntries,
    SIDE_PANEL_MODES,
    SIDE_PANEL_RANGE,
    type SidePanelEntry,
    type SidePanelMode,
    type SidePanelRange,
    type SidePanelState,
    shownMode,
    shownWidth,
    standsBeside,
    widthByKey,
} from '@coolms/ui-client';
import { FloatingMenus } from '../floating/floating-menus.service';

/** The three modes' names, for the switch at the panel's top. */
export type SidePanelModeNames = Readonly<Record<SidePanelMode, string>>;

const MODE_ICONS: Readonly<Record<SidePanelMode, string>> = { tiles: 'bi-grid', list: 'bi-list-ul', icons: 'bi-grid-3x3-gap' };

/**
 * What stands for an entry in the panel, a sample or an icon, drawn by the editor: large in a tile, small in the list and
 * in the column of icons. It is a picture beside the entry's name, so it is not read out.
 *
 *     <ng-template cmsSidePanelPicture let-style let-mode="mode"><span [style.font-weight]="style.weight">Aa</span></ng-template>
 */
@Directive({ selector: 'ng-template[cmsSidePanelPicture]', standalone: true })
export class CmsSidePanelPictureDirective {
    readonly template = inject(TemplateRef);
}

/**
 * An editor's page with the side panel beside it: what a person picks from while writing (the styles of a text, the
 * functions of a spreadsheet, the tools of a picture). One panel for every editor: the editor puts its page inside, says
 * what stands in the panel and answers a press; the panel knows nothing of styles or functions.
 *
 *     <cms-side-panel title="Styles" [entries]="styles()" [current]="styleAtCaret()" [(state)]="panel" (picked)="apply($event)">
 *         <ng-template cmsSidePanelPicture let-style>...</ng-template>
 *         <the-page />
 *     </cms-side-panel>
 *
 * Tiles, a list or icons only, by the switch at its top. Its inner edge is dragged, or moved with the arrow keys. Where the
 * page would have too little left beside it, as on a phone, it is a sheet under the page and a list. `state` is all a host
 * keeps for the person (`SidePanelKeeper`). The button that opens it is the editor's, in its toolbar row, and calls `toggle`;
 * opening and picking leave the caret in the document.
 *
 * Its room is read from this element's WIDTH alone, which nothing inside it changes, so the panel never answers its own
 * redraw.
 */
@Component({
    selector: 'cms-side-panel',
    standalone: true,
    imports: [NgTemplateOutlet],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="cms-side-panel" [class.cms-side-panel--below]="!beside()">
            <div class="cms-side-panel__page"><ng-content /></div>
            @if (state().open) {
                <aside #side class="cms-side-panel__side" [attr.aria-label]="title()" [style.width.px]="beside() ? width() : null"
                       [attr.data-mode]="mode()" data-test="cms-side-panel" (keydown)="onKey($event)">
                    @if (beside() && mode() !== 'icons') {
                        <div class="cms-side-panel__edge" role="separator" aria-orientation="vertical" tabindex="0"
                             [attr.aria-label]="resizeLabel()" [attr.aria-valuemin]="range().min" [attr.aria-valuemax]="range().max"
                             [attr.aria-valuenow]="width()" data-test="cms-side-panel-edge"
                             (pointerdown)="startDrag($event)" (pointermove)="drag($event)"
                             (pointerup)="endDrag($event)" (pointercancel)="endDrag($event)"
                             (keydown)="onEdgeKey($event)" (dblclick)="setWidth(range().start)"></div>
                    }
                    <div class="cms-side-panel__head">
                        @if (mode() !== 'icons') { <h2 class="cms-side-panel__title">{{ title() }}</h2> }
                        @if (beside()) {
                            <div class="cms-side-panel__modes" role="group" [attr.aria-label]="modesLabel()">
                                @for (one of modes; track one) {
                                    <button type="button" class="cms-side-panel__button" [attr.aria-pressed]="mode() === one"
                                            [attr.aria-label]="modeNames()[one]" [attr.title]="modeNames()[one]"
                                            [attr.data-test]="'cms-side-panel-' + one"
                                            (mousedown)="$event.preventDefault()" (click)="setMode(one)">
                                        <i [class]="'bi ' + modeIcons[one]" aria-hidden="true"></i>
                                    </button>
                                }
                            </div>
                        }
                        <button type="button" class="cms-side-panel__button" [attr.aria-label]="closeLabel()" [attr.title]="closeLabel()"
                                data-test="cms-side-panel-close" (mousedown)="$event.preventDefault()" (click)="close()">
                            <i class="bi bi-x-lg" aria-hidden="true"></i>
                        </button>
                    </div>
                    @if (searches()) {
                        <input #field type="search" class="cms-side-panel__search" autocomplete="off" spellcheck="false"
                               [attr.aria-label]="searchLabel()" [attr.placeholder]="searchLabel()" [value]="search()"
                               data-test="cms-side-panel-search"
                               (input)="search.set($any($event.target).value)" (keydown)="onSearchKey($event)">
                    }
                    <div #list class="cms-side-panel__entries" (keydown)="onEntryKey($event)" (mousedown)="$event.preventDefault()">
                        @for (part of groups(); track part.group) {
                            <div role="group" [attr.aria-label]="part.group ?? title()">
                                @if (part.group !== null && mode() !== 'icons') {
                                    <div class="cms-side-panel__heading" aria-hidden="true">{{ part.group }}</div>
                                }
                                <div [class]="'cms-side-panel__drawn cms-side-panel__drawn--' + mode()">
                                    @for (entry of part.entries; track entry.id) {
                                        <button type="button" class="cms-side-panel__entry" [attr.data-entry]="entry.id"
                                                [attr.tabindex]="entry.id === tabStop() ? 0 : -1"
                                                [attr.aria-current]="entry.id === current() ? 'true' : null"
                                                [attr.aria-label]="mode() === 'icons' ? entry.name : null" [attr.title]="tip(entry)"
                                                (focus)="reached.set(entry.id)" (click)="picked.emit(entry)">
                                            <span class="cms-side-panel__picture" aria-hidden="true">
                                                @if (picture(); as drawn) {
                                                    <ng-container [ngTemplateOutlet]="drawn.template" [ngTemplateOutletContext]="{ $implicit: entry, mode: mode() }" />
                                                } @else { {{ entry.name.slice(0, 1) }} }
                                            </span>
                                            @if (mode() !== 'icons') {
                                                <span class="cms-side-panel__words">
                                                    <span class="cms-side-panel__name">{{ entry.name }}</span>
                                                    @if (mode() === 'list' && entry.says) { <span class="cms-side-panel__says">{{ entry.says }}</span> }
                                                </span>
                                            }
                                        </button>
                                    }
                                </div>
                            </div>
                        } @empty {
                            <p class="cms-side-panel__none" role="status">{{ noneLabel() }}</p>
                        }
                    </div>
                </aside>
            }
        </div>
    `,
    styles: [`
        :host { display: block; min-width: 0; min-height: 0; height: 100%; }
        .cms-side-panel { display: flex; height: 100%; min-height: 0; }
        .cms-side-panel--below { flex-direction: column; }
        .cms-side-panel__page { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
        .cms-side-panel__side {
            position: relative;
            flex: none;
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
            min-height: 0;
            border-inline-start: 1px solid var(--cms-border);
            background: var(--cms-surface);
            color: var(--cms-text);
        }
        /* The page keeps more than half: what is picked is seen in it. */
        .cms-side-panel--below > .cms-side-panel__side {
            width: 100%;
            max-height: 45%;
            border-inline-start: 0;
            border-top: 1px solid var(--cms-border);
        }
        .cms-side-panel__edge {
            position: absolute;
            top: 0;
            bottom: 0;
            inset-inline-start: -4px;
            width: 8px;
            z-index: 1;
            cursor: col-resize;
            touch-action: none;
        }
        .cms-side-panel__edge:hover, .cms-side-panel__edge:active {
            background: linear-gradient(to right, transparent 3px, var(--cms-accent) 3px, var(--cms-accent) 5px, transparent 5px);
        }
        .cms-side-panel__head { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; padding: var(--cms-space-1) var(--cms-space-2); }
        .cms-side-panel__title {
            flex: 1 1 0;
            min-width: 0;
            margin: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: var(--cms-font-size-body);
            font-weight: var(--cms-font-weight-semibold);
        }
        .cms-side-panel__modes { flex: none; display: flex; }
        /* One column, however wide the names of the editor make it: the cross, then the switch. */
        .cms-side-panel__side[data-mode=icons] .cms-side-panel__head { flex-direction: column; }
        .cms-side-panel__side[data-mode=icons] .cms-side-panel__modes { flex-direction: column; order: 1; }
        .cms-side-panel__button {
            flex: none;
            width: 32px;
            height: 32px;
            padding: 0;
            border: 0;
            border-radius: var(--cms-radius);
            background: transparent;
            color: var(--cms-text-secondary);
        }
        .cms-side-panel__button:hover { background: var(--cms-surface-hover); }
        .cms-side-panel__button[aria-pressed=true] { background: var(--cms-selected-light); color: var(--cms-selected-text); }
        .cms-side-panel__search {
            flex: none;
            box-sizing: border-box;
            height: var(--cms-row-height);
            margin: 0 var(--cms-space-2) var(--cms-space-2);
            padding: 0 var(--cms-space-2);
            border: 1px solid var(--cms-border-input);
            border-radius: var(--cms-radius);
            background: var(--cms-surface);
            color: var(--cms-text);
            font-size: var(--cms-font-size-body);
        }
        .cms-side-panel__entries { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 var(--cms-space-2) var(--cms-space-2); }
        /* One narrow column: what stands for an entry has all of it, and as many lines as it needs. */
        .cms-side-panel__side[data-mode=icons] .cms-side-panel__entries { padding-inline: var(--cms-space-1); overflow-x: hidden; scrollbar-width: thin; }
        .cms-side-panel__heading { padding: var(--cms-space-2) 0 var(--cms-space-1); color: var(--cms-text-muted); font-size: var(--cms-font-size-label); }
        .cms-side-panel__drawn { display: grid; gap: var(--cms-space-1); }
        .cms-side-panel__drawn--tiles { grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); }
        .cms-side-panel__drawn--list, .cms-side-panel__drawn--icons { grid-template-columns: minmax(0, 1fr); }
        .cms-side-panel__entry {
            display: flex;
            align-items: center;
            gap: var(--cms-space-2);
            min-width: 0;
            min-height: var(--cms-row-height);
            padding: var(--cms-space-1);
            border: 1px solid transparent;
            border-radius: var(--cms-radius);
            background: transparent;
            color: var(--cms-text);
            font-size: var(--cms-font-size-meta);
            text-align: start;
        }
        .cms-side-panel__drawn--tiles > .cms-side-panel__entry { flex-direction: column; justify-content: flex-start; border-color: var(--cms-border); text-align: center; }
        .cms-side-panel__drawn--icons > .cms-side-panel__entry { justify-content: center; padding-inline: 0; }
        .cms-side-panel__entry:hover { background: var(--cms-surface-hover); }
        .cms-side-panel__entry[aria-current=true] { border-color: var(--cms-selected-text); background: var(--cms-selected-light); }
        .cms-side-panel__picture { flex: none; display: flex; align-items: center; justify-content: center; width: 32px; height: 28px; overflow: hidden; }
        .cms-side-panel__drawn--tiles .cms-side-panel__picture { width: 100%; height: 44px; }
        .cms-side-panel__drawn--icons .cms-side-panel__picture { width: 100%; height: auto; min-height: 28px; }
        .cms-side-panel__words { min-width: 0; max-width: 100%; }
        .cms-side-panel__name { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .cms-side-panel__says { display: block; color: var(--cms-text-muted); font-size: var(--cms-font-size-label); }
        .cms-side-panel__none { margin: var(--cms-space-2) 0; color: var(--cms-text-muted); }
        :is(.cms-side-panel__edge, .cms-side-panel__button, .cms-side-panel__search, .cms-side-panel__entry):focus-visible {
            outline: 2px solid var(--cms-focus-ring);
            outline-offset: -2px;
        }
        /* A finger's size, and letters a phone does not zoom the page for when the field is entered. */
        @media (pointer: coarse) {
            .cms-side-panel__button { width: var(--cms-touch-target-min); height: var(--cms-touch-target-min); }
            .cms-side-panel__entry { min-height: var(--cms-touch-target-min); }
            .cms-side-panel__search { height: var(--cms-touch-target-min); font-size: 16px; }
        }
    `],
})
export class CmsSidePanelComponent<E extends SidePanelEntry = SidePanelEntry> {
    /** What the panel holds: "Styles", "Functions". */
    readonly title = input.required<string>();
    readonly entries = input.required<readonly E[]>();
    /** The entry that holds where the caret is, by id; null for none. */
    readonly current = input<string | null>(null);
    /** Whether a search stands over the entries. */
    readonly searchable = input(false);
    readonly range = input<SidePanelRange>(SIDE_PANEL_RANGE);
    /** Open or not, the mode and the width: as the person left it (`readSidePanel`), and what the host keeps when it changes. */
    readonly state = model.required<SidePanelState>();

    readonly modesLabel = input('View');
    readonly modeNames = input<SidePanelModeNames>({ tiles: 'Tiles', list: 'List', icons: 'Icons only' });
    readonly closeLabel = input('Close panel');
    readonly resizeLabel = input('Resize panel');
    readonly searchLabel = input('Search');
    readonly noneLabel = input('Nothing found');

    /** The entry a person pressed. */
    readonly picked = output<E>();
    /** The person goes back to the document: by Escape, which leaves the panel open, or by closing it from inside. */
    readonly left = output<void>();

    protected readonly picture = contentChild(CmsSidePanelPictureDirective);
    protected readonly modes = SIDE_PANEL_MODES;
    protected readonly modeIcons = MODE_ICONS;

    /** This element's width; null until it is laid out. */
    private readonly room = signal<number | null>(null);
    /** The width while the edge is dragged; the state has it when the edge is let go. */
    private readonly dragged = signal<number | null>(null);
    private dragging: { readonly pointerId: number; readonly startX: number; readonly startWidth: number } | null = null;

    protected readonly beside = computed(() => {
        const room = this.room();
        return room === null || standsBeside(room, this.range());
    });
    protected readonly mode = computed(() => shownMode(this.state(), this.beside()));
    protected readonly width = computed(() =>
        shownWidth({ ...this.state(), width: this.dragged() ?? this.state().width }, this.room() ?? Number.POSITIVE_INFINITY, this.range()));

    /** What is searched for; a panel opened again starts with everything. */
    protected readonly search = linkedSignal({ source: () => this.state().open, computation: () => '' });
    protected readonly searches = computed(() => this.searchable() && this.mode() !== 'icons');
    private readonly searching = computed(() => this.searches() && this.search().trim() !== '');
    /** Under their headings; while something is searched for the likeliest first, without them. */
    protected readonly groups = computed(() => {
        if (!this.searching()) return groupEntries(this.entries());
        const found = findEntries(this.entries(), this.search());
        return found.length === 0 ? [] : [{ group: null, entries: found }];
    });
    private readonly shown = computed(() => this.groups().flatMap((part) => part.entries));

    /** The entry the keys last stood on; the one at the caret to begin with. */
    protected readonly reached = linkedSignal(() => this.current());
    /** The one entry the Tab key stops at. */
    protected readonly tabStop = computed(() => {
        const shown = this.shown();
        return (shown.find((entry) => entry.id === this.reached()) ?? shown[0])?.id ?? null;
    });

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    private readonly document = inject(DOCUMENT);
    private readonly floating = inject(FloatingMenus);
    private readonly side = viewChild<ElementRef<HTMLElement>>('side');
    private readonly list = viewChild<ElementRef<HTMLElement>>('list');
    private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

    constructor() {
        let watch: ResizeObserver | null = null;
        inject(DestroyRef).onDestroy(() => watch?.disconnect());
        afterNextRender(() => {
            const read = (): void => {
                const width = this.host.nativeElement.clientWidth;
                if (width > 0) this.room.set(width);
            };
            read();
            if (typeof ResizeObserver === 'undefined') return;
            watch = new ResizeObserver(read);
            watch.observe(this.host.nativeElement);
        });
    }

    /**
     * For the button that opens the panel, which closes it as well. Opened with the mouse it leaves the caret where it is;
     * opened by a key it takes the focus, for the Tab key does not lead out of a page that is written in.
     */
    toggle(event: MouseEvent): void {
        const open = !this.state().open;
        this.state.update((state) => ({ ...state, open }));
        if (event.target instanceof Element && event.target.closest('.cms-toolbar-row__menu') !== null) {
            // Pressed in the toolbar's menu of what the row has no room for: the menu goes, or it stands over the panel.
            const gone = (): void => undefined;
            this.floating.claim(gone);
            this.floating.release(gone);
        }
        if (!open || event.detail !== 0) return;
        afterNextRender(() => {
            const at = this.buttons().find((button) => button.tabIndex === 0);
            (this.field()?.nativeElement ?? at)?.focus();
        }, { injector: this.injector });
    }

    /** What pointing at an entry says: more about it, or what the mode does not show. */
    protected tip(entry: E): string {
        if (this.mode() === 'icons') return entry.says === undefined ? entry.name : `${entry.name}: ${entry.says}`;
        return entry.hint ?? (this.mode() === 'tiles' ? entry.says : undefined) ?? entry.name;
    }

    protected setMode(mode: SidePanelMode): void {
        if (mode !== this.state().mode) this.state.update((state) => ({ ...state, mode }));
    }

    protected setWidth(width: number): void {
        if (width !== this.state().width) this.state.update((state) => ({ ...state, width }));
    }

    /** The person goes back to the document only from inside the panel: a press leaves the caret, and a phone's keyboard, as they were. */
    protected close(): void {
        const inside = this.side()?.nativeElement.contains(this.document.activeElement) === true;
        this.state.update((state) => ({ ...state, open: false }));
        if (inside) this.left.emit();
    }

    /** Escape clears the search first, where one is drawn, then leaves for the document; no window around the editor closes by it. */
    protected onKey(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || event.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        if (this.searches() && this.search() !== '') this.search.set('');
        else this.left.emit();
    }

    /** Down goes to the entries, Enter takes the likeliest. */
    protected onSearchKey(event: KeyboardEvent): void {
        if (event.isComposing) return;
        const first = this.shown()[0];
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (first !== undefined) this.focusEntry(0);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (first !== undefined && this.searching()) this.picked.emit(first);
        }
    }

    protected onEntryKey(event: KeyboardEvent): void {
        const buttons = this.buttons();
        const at = buttons.findIndex((button) => button === event.target);
        if (at < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
        const to = entryByKey(event.key, at, buttons.map((button) => button.offsetTop));
        if (to === null) return;
        event.preventDefault();
        event.stopPropagation();
        // Up from the first entry goes back to the search it stands under.
        if (to === at && event.key === 'ArrowUp' && this.searches()) this.field()?.nativeElement.focus();
        else this.focusEntry(to);
    }

    protected onEdgeKey(event: KeyboardEvent): void {
        const width = widthByKey(event.key, this.width(), 'right', this.range());
        if (width === null) return;
        event.preventDefault();
        event.stopPropagation();
        this.setWidth(width);
    }

    protected startDrag(event: PointerEvent): void {
        if (event.button !== 0) return;
        event.preventDefault();
        this.dragging = { pointerId: event.pointerId, startX: event.clientX, startWidth: this.width() };
        (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    }

    /** The edge dragged towards the page widens the panel. */
    protected drag(event: PointerEvent): void {
        if (this.dragging === null || event.pointerId !== this.dragging.pointerId) return;
        this.dragged.set(this.dragging.startWidth - (event.clientX - this.dragging.startX));
    }

    protected endDrag(event: PointerEvent): void {
        if (this.dragging === null || event.pointerId !== this.dragging.pointerId) return;
        this.dragging = null;
        (event.target as HTMLElement).releasePointerCapture?.(event.pointerId);
        // As drawn, so within the range and the room.
        if (this.dragged() !== null) this.setWidth(this.width());
        this.dragged.set(null);
    }

    private buttons(): HTMLElement[] {
        return Array.from(this.list()?.nativeElement.querySelectorAll<HTMLElement>('[data-entry]') ?? []);
    }

    private focusEntry(index: number): void {
        this.buttons()[index]?.focus();
    }
}

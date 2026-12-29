import {
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    type ElementRef,
    inject,
    type Injector,
    input,
    type InputSignal,
    linkedSignal,
    model,
    signal,
    type Type,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { tabIds, tabInUse, tabKey } from '@coolms/ui-client';
import { CMS_TOOL_STYLES } from './cms-tool-styles';
import { CmsToolbarEntryDirective, CmsToolbarRowComponent } from './cms-toolbar-row.component';

/** An editor narrower than this many pixels is a phone: its tabs stand at the bottom and its tools are drawn sideways. */
const NARROW_PX = 640;

let count = 0;

/**
 * One tab of an editor's tools, declared inside `cms-toolbar-tabs`: its name, its tools as entries of a toolbar row, and the
 * order in which they leave the row when it has no room. It draws nothing itself. A tab that comes with what is selected (a
 * table, a picture) is `contextual`: declared inside an `@if`, marked by its colour. Tools that are a component of their own,
 * with a row of its own, are given as `tools`; that component has an input `scrolls` and passes it on to its row.
 */
@Component({
    selector: 'cms-toolbar-tab',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '',
})
export class CmsToolbarTabComponent {
    readonly name = input.required<string>();
    readonly label = input.required<string>();
    readonly contextual = input(false, { transform: booleanAttribute });
    /** The groups of entries that leave for the "..." menu first; what is used most is not named. */
    readonly leaves = input<readonly string[]>([]);
    readonly tools = input<Type<{ readonly scrolls: InputSignal<boolean> }> | null>(null);
    readonly toolsInjector = input<Injector | undefined>(undefined);
    readonly entries = contentChildren(CmsToolbarEntryDirective);
}

/**
 * The tools of an editor as tabs, as in Word and Excel: a thin row of names and under it one row with the tools of the tab in
 * use, never two. The editor declares its tabs and what stands on them; everything else is here, the same for every editor.
 *
 *     <cms-toolbar-tabs label="Document tools" [(chosen)]="tab" [(folded)]="folded">
 *         <cms-toolbar-tab name="home" label="Home" [leaves]="['colour', 'list']">
 *             <ng-template cmsToolbarEntry="text"><button class="cms-tool" ...></button></ng-template>
 *         </cms-toolbar-tab>
 *         @if (inTable()) { <cms-toolbar-tab name="table" label="Table" contextual [tools]="tableTools" /> }
 *     </cms-toolbar-tabs>
 *
 * A tab that comes with a selection leaves the tab in use where it is; only when a person chose that very tab last is it shown
 * again, as a table finds its tools the way the table before left them. When it goes, the tab before it is shown. The tools can
 * be hidden; a press on a tab shows them. What is marked `cmsToolbarTabsEnd` stands at the end of the names, whichever tab is in
 * use (the selected cell of a spreadsheet). On a phone the names stand at the bottom of the editor and the tools are drawn
 * sideways: for that the editor is a column (`display: flex`), and this element is one of its own children.
 */
@Component({
    selector: 'cms-toolbar-tabs',
    standalone: true,
    imports: [NgComponentOutlet, CmsToolbarRowComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { '[class.cms-toolbar-tabs--narrow]': 'narrow()' },
    template: `
        <div class="cms-toolbar-tabs__names" data-test="cms-toolbar-tabs" (mousedown)="$event.preventDefault()" #names>
            <div class="cms-toolbar-tabs__list" role="tablist" [attr.aria-label]="label()" (keydown)="onKey($event)" #list>
                @for (tab of tabs(); track tab.name()) {
                    <button type="button" role="tab" class="cms-toolbar-tabs__name"
                            [class.cms-toolbar-tabs__name--contextual]="tab.contextual()"
                            [id]="ids(tab).tab"
                            [attr.data-tab]="tab.name()"
                            [attr.aria-selected]="tab === shown()"
                            [attr.aria-controls]="tab === shown() && !folded() ? ids(tab).panel : null"
                            [attr.tabindex]="tab === shown() ? 0 : -1"
                            (click)="choose(tab)">{{ tab.label() }}</button>
                }
            </div>
            <ng-content select="[cmsToolbarTabsEnd]" />
            <button type="button" class="cms-toolbar-tabs__fold" data-test="cms-toolbar-tabs-fold"
                    [attr.aria-expanded]="!folded()"
                    [title]="folded() ? showLabel() : hideLabel()" [attr.aria-label]="folded() ? showLabel() : hideLabel()"
                    (click)="fold()">
                <i class="bi" [class.bi-chevron-up]="!folded()" [class.bi-chevron-down]="folded()" aria-hidden="true"></i>
            </button>
        </div>
        @if (!folded() && shown(); as tab) {
            <div class="cms-toolbar-tabs__tools" role="tabpanel" [id]="ids(tab).panel" [attr.aria-labelledby]="ids(tab).tab">
                @if (tab.tools(); as tools) {
                    <ng-container *ngComponentOutlet="tools; injector: tab.toolsInjector(); inputs: { scrolls: narrow() }" />
                } @else {
                    <cms-toolbar-row [label]="tab.label()" [moreLabel]="moreLabel()" [given]="tab.entries()" [leaves]="tab.leaves()" [scrolls]="narrow()" />
                }
            </div>
        }
    `,
    styles: [CMS_TOOL_STYLES, `
        cms-toolbar-tabs { display: contents; }
        .cms-toolbar-tabs__names { flex: none; display: flex; align-items: stretch; min-width: 0; height: 28px; padding: 0 var(--cms-space-1); border-bottom: 1px solid var(--cms-border); background: var(--cms-bg); }
        .cms-toolbar-tabs__list { flex: 1 1 auto; display: flex; min-width: 0; overflow-x: auto; scrollbar-width: none; }
        .cms-toolbar-tabs__name, .cms-toolbar-tabs__fold {
            flex: none;
            box-sizing: border-box;
            padding: 0 var(--cms-space-3);
            border: 0;
            border-bottom: 2px solid transparent;
            background: transparent;
            color: var(--cms-text-secondary);
            font: inherit;
            font-size: .8125rem;
            line-height: 1;
            white-space: nowrap;
            cursor: pointer;
        }
        .cms-toolbar-tabs__fold { padding: 0 var(--cms-space-2); }
        :is(.cms-toolbar-tabs__name, .cms-toolbar-tabs__fold):hover { background: var(--cms-surface-hover); color: var(--cms-text); }
        :is(.cms-toolbar-tabs__name, .cms-toolbar-tabs__fold):focus-visible { outline: 2px solid var(--cms-focus-ring); outline-offset: -2px; }
        .cms-toolbar-tabs__name[aria-selected="true"] { border-bottom-color: var(--cms-selected); color: var(--cms-text); font-weight: 600; }
        .cms-toolbar-tabs__name--contextual, .cms-toolbar-tabs__name--contextual[aria-selected="true"] { color: var(--cms-accent-text); }
        .cms-toolbar-tabs__name--contextual { box-shadow: inset 0 2px 0 var(--cms-accent); }
        .cms-toolbar-tabs__name--contextual[aria-selected="true"] { border-bottom-color: var(--cms-accent); }
        .cms-toolbar-tabs__tools { flex: none; min-width: 0; padding: 0 var(--cms-space-2); border-bottom: 1px solid var(--cms-border); background: var(--cms-bg); }

        /* A phone: the names are a switch at the bottom of the editor, as large as a finger. */
        .cms-toolbar-tabs--narrow > .cms-toolbar-tabs__names { order: 1; height: var(--cms-touch-target-min); border-top: 1px solid var(--cms-border); border-bottom: 0; }
        .cms-toolbar-tabs--narrow .cms-toolbar-tabs__name { flex: 1 0 auto; padding: 0 var(--cms-space-1); font-size: .875rem; }
        .cms-toolbar-tabs--narrow .cms-toolbar-tabs__fold { min-width: var(--cms-touch-target-min); }
    `],
})
export class CmsToolbarTabsComponent {
    /** The accessible name of the row of names: "Document tools". */
    readonly label = input<string>('Tools');
    readonly moreLabel = input<string>('More tools');
    readonly hideLabel = input<string>('Hide tools');
    readonly showLabel = input<string>('Show tools');
    /** The tab a person chose last, by its name; null for the first one. It may have gone with what was selected. */
    readonly chosen = model<string | null>(null);
    /** Whether the tools are hidden and only the names stand there. */
    readonly folded = model<boolean>(false);

    private readonly id = `cms-toolbar-tabs-${++count}`;
    protected readonly ids = (tab: CmsToolbarTabComponent): { readonly tab: string; readonly panel: string } => tabIds(this.id, tab.name());
    protected readonly tabs = contentChildren(CmsToolbarTabComponent);
    /** The lasting tab in use before a contextual one was chosen. */
    private readonly before = linkedSignal<string | null, string | null>({
        source: this.chosen,
        computation: (chosen, last) => {
            const tab = this.tabs().find((one) => one.name() === chosen);
            return tab === undefined || tab.contextual() ? last?.value ?? null : chosen;
        },
    });
    protected readonly shown = computed<CmsToolbarTabComponent | null>(() => {
        const tabs = this.tabs();
        const name = tabInUse(tabs.map((tab) => ({ name: tab.name(), contextual: tab.contextual() })), this.chosen(), this.before());
        return tabs.find((tab) => tab.name() === name) ?? null;
    });
    protected readonly narrow = signal(false);

    private readonly names = viewChild.required<ElementRef<HTMLElement>>('names');
    private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
    /** The names as last drawn: one that is not among them has come. */
    private drawn: readonly string[] = [];
    private watch: ResizeObserver | null = null;

    constructor() {
        inject(DestroyRef).onDestroy(() => this.watch?.disconnect());
        afterRenderEffect(() => {
            const names = this.names().nativeElement;
            if (this.watch !== null || typeof ResizeObserver === 'undefined') return;
            this.watch = new ResizeObserver(() => { if (names.clientWidth > 0) this.narrow.set(names.clientWidth < NARROW_PX); });
            this.watch.observe(names);
        });
        // A row of names fuller than the editor is wide: a tab that comes stands at its end, out of sight, and is the one to be noticed.
        afterRenderEffect(() => {
            const names = this.tabs().map((tab) => tab.name()), shown = this.shown()?.name();
            this.narrow();
            const come = this.drawn.length === 0 ? [] : names.filter((name) => !this.drawn.includes(name));
            this.drawn = names;
            for (const name of come.length > 0 || shown === undefined ? come : [shown]) this.bringIntoSight(name);
        });
    }

    /** Draws the row of names sideways as far as this one needs, and nothing around it. */
    private bringIntoSight(name: string): void {
        const list = this.list().nativeElement, its = this.nameOf(name)?.getBoundingClientRect(), box = list.getBoundingClientRect();
        if (its === undefined) return;
        if (its.right > box.right) list.scrollLeft += Math.ceil(its.right - box.right);
        else if (its.left < box.left) list.scrollLeft -= Math.ceil(box.left - its.left);
    }

    private nameOf(name: string): HTMLElement | null {
        return this.list().nativeElement.querySelector<HTMLElement>(`[data-tab="${CSS.escape(name)}"]`);
    }

    protected choose(tab: CmsToolbarTabComponent): void {
        this.leaveTools();
        this.chosen.set(tab.name());
        this.folded.set(false);
    }

    protected fold(): void {
        this.leaveTools();
        this.folded.set(!this.folded());
    }

    /** A press on a name takes no focus, so a field of the tools would go while a person is in it: it is left first and tells what was typed. */
    private leaveTools(): void {
        const at = document.activeElement;
        if (at instanceof HTMLElement && this.names().nativeElement.parentElement?.querySelector('.cms-toolbar-tabs__tools')?.contains(at)) at.blur();
    }

    /** The keys go from tab to tab as in any row of tabs; Enter and Space are left to the button, whose press shows hidden tools too. */
    protected onKey(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === ' ') return;
        const on = this.shown()?.name() ?? null, tabs = this.tabs().map((tab) => ({ id: tab.name(), label: tab.label() }));
        const { state, handled } = tabKey({ tabs, selected: on, focused: on, followFocus: true }, event.key);
        if (!handled || state.selected === null) return;
        event.preventDefault();
        this.chosen.set(state.selected);
        this.nameOf(state.selected)?.focus();
    }
}

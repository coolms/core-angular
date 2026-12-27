import { Component, inject, input, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FloatingMenus } from '../floating/floating-menus.service';
import { CmsToolbarEntryDirective, CmsToolbarRowComponent } from './cms-toolbar-row.component';
import { CmsToolbarTabComponent, CmsToolbarTabsComponent } from './cms-toolbar-tabs.component';

/** A tool that opens something of its own, as a colour picker does. */
@Component({
    selector: 'app-palette-tool',
    standalone: true,
    template: `<button type="button" class="palette" [attr.data-name]="name()" [attr.aria-expanded]="open()" (click)="open.set(!open())"></button>`,
})
class PaletteToolComponent {
    readonly name = input('');
    readonly open = signal(false);
    readonly release = inject(FloatingMenus).track(() => this.open(), () => this.open.set(false));
}

@Component({
    standalone: true,
    imports: [CmsToolbarRowComponent, CmsToolbarEntryDirective, PaletteToolComponent],
    template: `
        <div [style.width.px]="width()">
            <cms-toolbar-row label="Format" moreLabel="More tools">
                @for (entry of entries; track entry.name) {
                    <ng-template [cmsToolbarEntry]="entry.group">
                        <button type="button" class="tool" [attr.data-name]="entry.name" style="width: 60px; padding: 0; border: 0">{{ entry.name }}</button>
                    </ng-template>
                }
                <ng-template cmsToolbarEntry="view">
                    <select class="field" style="width: 60px"><option>100%</option></select>
                </ng-template>
                <ng-template cmsToolbarEntry="colour">
                    <app-palette-tool name="ink" /><app-palette-tool name="ground" />
                </ng-template>
            </cms-toolbar-row>
        </div>
        <div class="document" contenteditable="true">some words</div>
        <app-palette-tool name="elsewhere" />
    `,
})
class RowHostComponent {
    readonly width = signal(1000);
    readonly entries = [
        { name: 'bold', group: 'text' }, { name: 'italic', group: 'text' },
        { name: 'left', group: 'align' }, { name: 'right', group: 'align' },
        { name: 'list', group: 'list' }, { name: 'numbers', group: 'list' },
    ];
}

@Component({
    standalone: true,
    imports: [CmsToolbarRowComponent, CmsToolbarEntryDirective],
    template: `
        <div [style.width.px]="width()" style="--cms-selected: rgb(1, 2, 3); --cms-selected-light: rgb(4, 5, 6); --cms-border: rgb(7, 8, 9)">
            <cms-toolbar-row>
                <ng-template cmsToolbarEntry="tools">
                    <button type="button" class="cms-tool" data-name="plain"><i class="bi">B</i></button>
                    <button type="button" class="cms-tool" data-name="pressed" [attr.aria-pressed]="pressed()"><i class="bi">I</i></button>
                    <button type="button" class="cms-tool" data-name="opened" aria-expanded="true"><i class="bi">O</i></button>
                    <button type="button" class="cms-tool cms-tool--words cms-tool--on" data-name="words"><i class="bi">U</i>Unmerge</button>
                </ng-template>
                <ng-template cmsToolbarEntry="fields">
                    <select class="cms-tool-field" data-name="field"><option>Calibri</option></select>
                    <input class="cms-tool-colour" data-name="colour" type="color" />
                </ng-template>
                <ng-template cmsToolbarEntry="more"><button type="button" class="cms-tool" data-name="last"><i class="bi">L</i></button></ng-template>
                <ng-template cmsToolbarEntry="more"><button type="button" class="cms-tool" data-name="hinted" title="Find and replace"><i class="bi">F</i></button></ng-template>
                <ng-template cmsToolbarEntry="more" cmsToolbarEntryLabel="Number format"><select class="cms-tool-field" data-name="labelled"><option>1.0</option></select></ng-template>
            </cms-toolbar-row>
        </div>
    `,
})
class ToolsHostComponent {
    readonly width = signal(1000);
    readonly pressed = signal(true);
}

/** The tools of a table, a component with a row of its own. */
@Component({
    selector: 'app-table-tools',
    standalone: true,
    imports: [CmsToolbarRowComponent, CmsToolbarEntryDirective],
    template: `<cms-toolbar-row label="Table" [scrolls]="scrolls()"><ng-template cmsToolbarEntry="rows"><button type="button" class="cms-tool tool" data-name="row">R</button></ng-template></cms-toolbar-row>`,
})
class TableToolsComponent {
    readonly scrolls = input(false);
}

/** An editor: its tabs, and under them the page, in a column of a given width. */
@Component({
    standalone: true,
    imports: [CmsToolbarTabsComponent, CmsToolbarTabComponent, CmsToolbarEntryDirective],
    template: `
        <div class="editor" style="display: flex; flex-direction: column; height: 400px" [style.width.px]="width()">
            <cms-toolbar-tabs label="Document tools" [(chosen)]="chosen" [(folded)]="folded">
                <cms-toolbar-tab name="home" label="Home" [leaves]="['colour', 'style']">
                    @for (tool of home; track tool.name) {
                        <ng-template [cmsToolbarEntry]="tool.group"><button type="button" class="tool" [attr.data-name]="tool.name" style="width: 60px; padding: 0; border: 0">{{ tool.name }}</button></ng-template>
                    }
                </cms-toolbar-tab>
                <cms-toolbar-tab name="insert" label="Insert">
                    <ng-template cmsToolbarEntry="insert"><button type="button" class="tool" data-name="picture">P</button></ng-template>
                </cms-toolbar-tab>
                @if (inTable()) { <cms-toolbar-tab name="table" label="Table" contextual [tools]="table" /> }
                <span cmsToolbarTabsEnd class="cell">B2</span>
            </cms-toolbar-tabs>
            <div class="page" style="flex: 1; min-height: 0">the page</div>
        </div>
    `,
})
class TabsHostComponent {
    readonly width = signal(1000);
    readonly inTable = signal(false);
    readonly chosen = signal<string | null>(null);
    readonly folded = signal(false);
    readonly table = TableToolsComponent;
    readonly home = [
        { name: 'undo', group: 'history' }, { name: 'style', group: 'style' }, { name: 'bold', group: 'text' }, { name: 'italic', group: 'text' },
        { name: 'ink', group: 'colour' }, { name: 'list', group: 'list' },
    ];
}

/** One toolbar row for every editor: what fits stays, cut at a group's end, and the rest is in the "..." menu. */
describe('cms-toolbar-row', () => {
    let fixture: ComponentFixture<RowHostComponent>;

    beforeEach(async () => {
        fixture = TestBed.createComponent(RowHostComponent);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();
        await settle();
    });
    afterEach(() => {
        (fixture.nativeElement as HTMLElement).remove();
        document.querySelectorAll('.cdk-overlay-container').forEach((c) => c.replaceChildren());
    });

    async function settle(): Promise<void> {
        for (let i = 0; i < 4; i++) {
            await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
            fixture.detectChanges();
        }
    }
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const shown = (): string[] => [...root().querySelectorAll<HTMLElement>('.cms-toolbar-row__entry:not(.cms-toolbar-row__entry--away) .tool')]
        .map((b) => b.dataset['name'] ?? '');
    const more = (): HTMLButtonElement => root().querySelector('[data-test="cms-toolbar-row-more"]') as HTMLButtonElement;
    const menu = (): HTMLElement | null => document.querySelector('[data-test="cms-toolbar-row-menu"]');

    it('keeps every entry in the row while they fit, with no "..." to reach', () => {
        expect(shown()).toEqual(['bold', 'italic', 'left', 'right', 'list', 'numbers']);
        expect(getComputedStyle(more()).visibility).toBe('hidden');
        expect(more().getAttribute('tabindex')).toBe('-1');
        expect(root().querySelector('[role="toolbar"]')?.getAttribute('aria-label')).toBe('Format');
    });

    it('cuts at the end of a group when it narrows, and holds the rest in the "..." menu as the same controls', async () => {
        // Four 60px entries, a gap between each and a separator between groups need about 290px; the "..." button
        // must fit too, so at 300px only the first group and the second stay.
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        expect(shown()).toEqual(['bold', 'italic', 'left', 'right'].slice(0, shown().length));
        expect(shown().length % 2, 'never half a group').toBe(0);
        expect(shown().length).toBeLessThan(6);
        expect(getComputedStyle(more()).visibility).toBe('visible');
        const away = root().querySelectorAll('.cms-toolbar-row__entry--away');
        expect([...away].every((e) => e.getAttribute('aria-hidden') === 'true' && e.hasAttribute('inert'))).toBe(true);

        more().click();
        fixture.detectChanges();
        await settle();
        const inMenu = [...(menu()?.querySelectorAll<HTMLElement>('.tool') ?? [])].map((b) => b.dataset['name']);
        expect(inMenu).toEqual(['bold', 'italic', 'left', 'right', 'list', 'numbers'].slice(shown().length));
        expect(more().getAttribute('aria-expanded')).toBe('true');

        menu()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        fixture.detectChanges();
        await settle();
        expect(menu()).toBeNull();
        expect(document.activeElement).toBe(more());
    });

    it('keeps "..." where it is, open and closed, and the row one row: the menu opens over what is below', async () => {
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        const row = root().querySelector('[role="toolbar"]') as HTMLElement;
        const closed = more().getBoundingClientRect();
        const rowHeight = row.getBoundingClientRect().height;
        more().click();
        fixture.detectChanges();
        await settle();
        expect(menu()).not.toBeNull();
        const open = more().getBoundingClientRect();
        expect([open.left, open.top, open.width, open.height]).toEqual([closed.left, closed.top, closed.width, closed.height]);
        expect(row.getBoundingClientRect().height, 'no second row').toBe(rowHeight);
        expect(row.contains(menu()), 'the menu is in the overlay, not in the row').toBe(false);
    });

    it('leaves the caret and the selection in the document when a tool is pressed, in the row, on "..." and in its menu', async () => {
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        const doc = root().querySelector('.document') as HTMLElement;
        doc.focus();
        getSelection()?.setBaseAndExtent(doc.firstChild as Node, 0, doc.firstChild as Node, 4);
        // As a browser does: a press nobody prevents takes the focus, and the selection with it, from the document.
        const press = (on: Element): boolean => {
            const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
            on.dispatchEvent(event);
            if (!event.defaultPrevented) { doc.blur(); getSelection()?.removeAllRanges(); }
            return !event.defaultPrevented;
        };
        const kept = (): [boolean, string] => [document.activeElement === doc, String(getSelection())];

        press(root().querySelector('.tool') as Element);
        expect(kept(), 'a tool in the row').toEqual([true, 'some']);
        press(more().querySelector('i') as Element);
        expect(kept(), 'the "..." button, by its icon').toEqual([true, 'some']);
        more().click();
        fixture.detectChanges();
        await settle();
        press(menu()?.querySelector('.tool') as Element);
        expect(kept(), 'a tool in the menu').toEqual([true, 'some']);
        expect(press(menu()?.querySelector('.field') as Element), 'a field takes its press').toBe(true);
    });

    /** The palette of this name that a person can reach: in the menu, or outside the row. */
    const palette = (name: string): HTMLButtonElement =>
        [...document.querySelectorAll<HTMLButtonElement>(`.palette[data-name="${name}"]`)].find((b) => b.closest('[inert]') === null)!;
    const isOpen = (name: string): boolean => palette(name).getAttribute('aria-expanded') === 'true';
    async function press(button: HTMLElement): Promise<void> {
        button.click();
        fixture.detectChanges();
        await settle();
    }

    it('is one floating menu among the app\'s: opening it closes another, and another closes it', async () => {
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        await press(palette('elsewhere'));
        expect(isOpen('elsewhere')).toBe(true);
        await press(more());
        expect([menu() !== null, isOpen('elsewhere')]).toEqual([true, false]);
        await press(palette('elsewhere'));
        expect([menu() !== null, isOpen('elsewhere')]).toEqual([false, true]);
    });

    it('stays open under what a tool in it opens, one of those at a time', async () => {
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        await press(more());
        await press(palette('ink'));
        expect([menu() !== null, isOpen('ink')]).toEqual([true, true]);
        await press(palette('ground'));
        expect([menu() !== null, isOpen('ink'), isOpen('ground')]).toEqual([true, false, true]);
        await press(palette('elsewhere'));
        expect([menu() !== null, isOpen('elsewhere')], 'all of it closes for one elsewhere').toEqual([false, true]);
    });

    it('gives every entry back when it widens again, and the menu closes', async () => {
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        more().click();
        fixture.detectChanges();
        fixture.componentInstance.width.set(1000);
        fixture.detectChanges();
        await settle();
        expect(shown()).toEqual(['bold', 'italic', 'left', 'right', 'list', 'numbers']);
        expect(menu()).toBeNull();
    });

    it('settles: once cut, nothing changes in the frames that follow', async () => {
        fixture.componentInstance.width.set(300);
        fixture.detectChanges();
        await settle();
        const cut = shown();
        const seen: string[][] = [];
        for (let i = 0; i < 10; i++) {
            await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
            fixture.detectChanges();
            seen.push(shown());
        }
        expect(seen.every((s) => s.join() === cut.join())).toBe(true);
    });
});

/** The tools themselves: one look for every editor, by a class the editor puts on. */
describe('the tools of a cms-toolbar-row', () => {
    let fixture: ComponentFixture<ToolsHostComponent>;

    beforeEach(async () => {
        fixture = TestBed.createComponent(ToolsHostComponent);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        await settle();
    });
    afterEach(() => {
        (fixture.nativeElement as HTMLElement).remove();
        document.querySelectorAll('.cdk-overlay-container').forEach((c) => c.replaceChildren());
    });

    async function settle(): Promise<void> {
        for (let i = 0; i < 4; i++) {
            fixture.detectChanges();
            await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        }
    }
    const NAMES = ['plain', 'pressed', 'opened', 'words', 'field', 'colour'];
    const tool = (name: string, within: Element | null = fixture.nativeElement as HTMLElement): HTMLElement =>
        within!.querySelector(`[data-name="${name}"]`) as HTMLElement;
    const high = (name: string, within?: Element | null): number => Math.round(tool(name, within).getBoundingClientRect().height);
    const frame = (name: string): string => getComputedStyle(tool(name)).borderTopColor;

    it('are flat and of one height, and a pressed one, or one whose menu is open, is marked', async () => {
        expect(NAMES.map((name) => high(name))).toEqual([28, 28, 28, 28, 28, 28]);
        expect(tool('plain').getBoundingClientRect().width, 'a picture alone is a square').toBe(28);
        expect(frame('plain'), 'no frame').toBe('rgba(0, 0, 0, 0)');
        expect(['pressed', 'opened', 'words'].map(frame)).toEqual(['rgb(1, 2, 3)', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
        expect(['field', 'colour'].map(frame)).toEqual(['rgb(7, 8, 9)', 'rgb(7, 8, 9)']);

        fixture.componentInstance.pressed.set(false);
        fixture.detectChanges();
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(frame('pressed'), 'aria-pressed="false" is not pressed').toBe('rgba(0, 0, 0, 0)');
    });

    it('are a finger\'s size in a row as narrow as a phone, and in the menu', async () => {
        fixture.componentInstance.width.set(360);
        await settle();
        expect(NAMES.slice(0, 4).map((name) => high(name))).toEqual([40, 40, 40, 40]);
        const more = (fixture.nativeElement as HTMLElement).querySelector('[data-test="cms-toolbar-row-more"]') as HTMLButtonElement;
        expect(getComputedStyle(more).visibility, 'the row has no room for all').toBe('visible');
        more.click();
        await settle();
        const menu = document.querySelector('[data-test="cms-toolbar-row-menu"]');
        const last = tool('last', menu).getBoundingClientRect();
        expect([last.width, last.height]).toEqual([40, 40]);
    });

    it('say their names in the menu, and are pictures alone in the row', async () => {
        const name = (within?: Element | null): string => getComputedStyle(tool('hinted', within), '::after').content;
        expect([name(), tool('hinted').getBoundingClientRect().width]).toEqual(['none', 28]);
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Number format');
        fixture.componentInstance.width.set(360);
        await settle();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-test="cms-toolbar-row-more"]')!.click();
        await settle();
        const menu = document.querySelector('[data-test="cms-toolbar-row-menu"]')!;
        expect(name(menu)).toBe('"Find and replace"');
        expect(tool('hinted', menu).getBoundingClientRect().width).toBeGreaterThan(100);
        expect(tool('labelled', menu).parentElement!.textContent, 'a field has its name beside it').toContain('Number format');
    });
});

/** The tools as tabs, as in Word: names, and under them one row with the tools of the tab in use. */
describe('cms-toolbar-tabs', () => {
    let fixture: ComponentFixture<TabsHostComponent>;

    beforeEach(async () => {
        fixture = TestBed.createComponent(TabsHostComponent);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        await settle();
    });
    afterEach(() => {
        (fixture.nativeElement as HTMLElement).remove();
        document.querySelectorAll('.cdk-overlay-container').forEach((c) => c.replaceChildren());
    });

    async function settle(): Promise<void> {
        for (let i = 0; i < 4; i++) {
            fixture.detectChanges();
            await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        }
    }
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const tabs = (): HTMLElement[] => [...root().querySelectorAll<HTMLElement>('[role="tab"]')];
    const inUse = (): string | undefined => tabs().find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent?.trim();
    const shown = (): string => [...root().querySelectorAll<HTMLElement>('.cms-toolbar-row__entry:not(.cms-toolbar-row__entry--away) .tool')].map((b) => b.dataset['name']).join(' ');
    const page = (): DOMRect => root().querySelector('.page')!.getBoundingClientRect();
    async function press(what: HTMLElement): Promise<void> {
        what.click();
        await settle();
    }
    const tab = (label: string): HTMLElement => tabs().find((one) => one.textContent?.trim() === label)!;
    const fold = (): HTMLElement => root().querySelector<HTMLElement>('[data-test="cms-toolbar-tabs-fold"]')!;

    it('shows the tools of the first tab, and of another when it is pressed, always in one row', async () => {
        expect(tabs().map((one) => one.textContent?.trim())).toEqual(['Home', 'Insert']);
        expect([inUse(), shown()]).toEqual(['Home', 'undo style bold italic ink list']);
        const top = page().top;
        await press(tab('Insert'));
        expect([inUse(), shown(), page().top]).toEqual(['Insert', 'picture', top]);
        expect(fixture.componentInstance.chosen()).toBe('insert');
        expect(root().querySelector('[role="tabpanel"]')!.getAttribute('aria-labelledby')).toBe(tab('Insert').id);
    });

    it('lets the tab of a table come without taking the place of the one in use, and goes back to that one', async () => {
        await press(tab('Insert'));
        const top = page().top;
        fixture.componentInstance.inTable.set(true);
        await settle();
        expect([inUse(), page().top], 'the page does not move').toEqual(['Insert', top]);
        expect(tab('Table').classList.contains('cms-toolbar-tabs__name--contextual')).toBe(true);
        await press(tab('Table'));
        expect([inUse(), shown(), page().top], 'its tools are a component of their own').toEqual(['Table', 'row', top]);
        fixture.componentInstance.inTable.set(false);
        await settle();
        expect([inUse(), shown()]).toEqual(['Insert', 'picture']);
        fixture.componentInstance.inTable.set(true);
        await settle();
        expect(inUse(), 'the next table finds its tools as they were left').toBe('Table');
    });

    it('is as high with "..." as without it: the page does not move from a tab that is full to one that is not', async () => {
        const more = (): string => getComputedStyle(root().querySelector('[data-test="cms-toolbar-row-more"]')!).visibility;
        // So much room between two groups that Home does not fit an editor as wide as a window.
        root().style.setProperty('--cms-space-2', '150px');
        await settle();
        expect(more(), 'the subject: Home is full').toBe('visible');
        const top = page().top;
        await press(tab('Insert'));
        expect(more()).toBe('hidden');
        expect(page().top).toBe(top);
    });

    it('hides the tools and leaves the names; a press on a tab shows them again', async () => {
        expect(fold().title).toBe('Hide tools');
        const top = page().top;
        await press(fold());
        expect([shown(), tabs().length, fold().title]).toEqual(['', 2, 'Show tools']);
        expect(page().top).toBeLessThan(top);
        await press(tab('Insert'));
        expect([shown(), fixture.componentInstance.folded(), page().top]).toEqual(['picture', false, top]);
    });

    it('draws a tool that stands beside the page as before while the tools are hidden', async () => {
        const colour = Object.assign(document.createElement('input'), { type: 'color', className: 'cms-tool-colour' });
        root().appendChild(colour);
        const size = (): number[] => [colour.offsetWidth, colour.offsetHeight];
        expect(size()).toEqual([28, 28]);
        await press(fold());
        expect([root().querySelector('.cms-toolbar-row'), size()]).toEqual([null, [28, 28]]);
    });

    it('lets the tools leave in the order the tab says, from wherever they stand, and settles', async () => {
        // Undo stands alone at one point of this way down: nothing in the row shows the room between groups then.
        for (const [width, stays] of [[700, 'undo style bold italic ink list'], [440, 'undo style bold italic list'], [420, 'undo style bold italic list'], [360, 'undo bold italic list']] as const) {
            // The editor itself stays wider than a phone, where the tools are drawn sideways and none leaves; the row alone gets narrow.
            fixture.componentInstance.width.set(Math.max(width, 641));
            await settle();
            root().querySelector<HTMLElement>('cms-toolbar-row')!.style.width = `${width}px`;
            await settle();
            expect(shown(), String(width)).toBe(stays);
            // At 420 they fill the row up to the "..." and a gap, and not one lies under it.
            const more = root().querySelector<HTMLElement>('[data-test="cms-toolbar-row-more"]')!;
            const last = Math.max(...[...root().querySelectorAll('.cms-toolbar-row__entry:not(.cms-toolbar-row__entry--away)')].map((e) => e.getBoundingClientRect().right));
            if (getComputedStyle(more).visibility === 'visible') expect(last, String(width)).toBeLessThanOrEqual(more.getBoundingClientRect().left);
        }
        root().querySelector<HTMLElement>('cms-toolbar-row')!.style.width = '130px';
        await settle();
        const seen = new Set<string>();
        for (let i = 0; i < 10; i++) { await new Promise((resolve) => requestAnimationFrame(resolve)); fixture.detectChanges(); seen.add(shown()); }
        expect([...seen]).toEqual(['undo']);
        await press(root().querySelector<HTMLElement>('[data-test="cms-toolbar-row-more"]')!);
        const menu = [...document.querySelectorAll<HTMLElement>('[data-test="cms-toolbar-row-menu"] .tool')].map((b) => b.dataset['name']);
        expect(menu, 'each of the others is in the menu, once').toEqual(['style', 'bold', 'italic', 'ink', 'list']);
    });

    it('on a phone puts the names under the page and draws the tools sideways, all of them', async () => {
        fixture.componentInstance.width.set(320);
        await settle();
        const names = root().querySelector('[data-test="cms-toolbar-tabs"]')!.getBoundingClientRect(), row = root().querySelector<HTMLElement>('.cms-toolbar-row')!;
        expect(names.top).toBeGreaterThanOrEqual(page().bottom);
        expect(tab('Home').getBoundingClientRect().height, 'a finger hits it').toBeGreaterThanOrEqual(40);
        expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(page().top + 1);
        expect([shown(), row.scrollWidth > row.clientWidth]).toEqual(['undo style bold italic ink list', true]);
        expect(getComputedStyle(root().querySelector('[data-test="cms-toolbar-row-more"]')!).visibility).toBe('hidden');
        fixture.componentInstance.inTable.set(true);
        await settle();
        await press(tab('Table'));
        expect(root().querySelector('.cms-toolbar-row--scrolls [data-name="row"]'), 'so are the tools that are a component of their own').not.toBeNull();
    });

    it('keeps what its editor puts at the end of the names, whichever tab is in use', async () => {
        const cell = (): DOMRect => root().querySelector('.cell')!.getBoundingClientRect();
        const before = cell();
        expect(before.right).toBeLessThanOrEqual(fold().getBoundingClientRect().left);
        expect(before.left).toBeGreaterThan(tab('Insert').getBoundingClientRect().right);
        await press(tab('Insert'));
        await press(fold());
        expect(cell()).toEqual(before);
    });

    it('leaves a field of the tools before its row goes, so what was typed in it is told', async () => {
        const at = fixture.componentInstance, heard: unknown[] = [];
        const typing = (): void => {
            const field = document.createElement('input');
            field.addEventListener('blur', () => heard.push([at.chosen(), at.folded(), field.isConnected]));
            root().querySelector('[data-name="bold"]')!.after(field);
            field.focus();
        };
        typing();
        await press(tab('Insert'));
        expect(heard).toEqual([[null, false, true]]);
        await press(tab('Home'));
        typing();
        await press(fold());
        expect(heard.slice(1)).toEqual([['home', false, true]]);
    });

    it('leaves a field in the "..." menu before the menu goes, by a name, by "Hide tools" and by "..." itself', async () => {
        const heard: unknown[] = [];
        const more = (): HTMLElement => root().querySelector<HTMLElement>('[data-test="cms-toolbar-row-more"]')!;
        const typing = async (): Promise<void> => {
            root().querySelector<HTMLElement>('cms-toolbar-row')!.style.width = '130px';
            await settle();
            await press(more());
            const field = document.createElement('input');
            field.addEventListener('blur', () => heard.push(field.isConnected));
            document.querySelector('[data-test="cms-toolbar-row-menu"] .tool')!.after(field);
            field.focus();
            expect(document.activeElement, 'the subject: a person is in the field').toBe(field);
        };
        await typing();
        await press(tab('Insert'));
        expect([inUse(), heard]).toEqual(['Insert', [true]]);
        await press(tab('Home'));
        await typing();
        await press(fold());
        expect(heard).toEqual([true, true]);
        await press(fold());
        await typing();
        await press(more());
        expect([heard, document.querySelector('[data-test="cms-toolbar-row-menu"]')]).toEqual([[true, true, true], null]);
    });

    it('brings a tab that comes into sight when the names are more than the editor is wide, and the page stays', async () => {
        // As wide as names are in another language: two of them fill the row.
        root().style.setProperty('--cms-space-1', '50px');
        fixture.componentInstance.width.set(320);
        await settle();
        const list = root().querySelector<HTMLElement>('[role="tablist"]')!, top = page().top;
        const seen = (label: string): boolean => {
            const its = tab(label).getBoundingClientRect(), box = list.getBoundingClientRect();
            return its.left >= box.left - 1 && its.right <= box.right + 1;
        };
        expect([list.scrollWidth > list.clientWidth, seen('Home'), seen('Insert')], 'the subject: a full row').toEqual([true, true, false]);
        fixture.componentInstance.inTable.set(true);
        await settle();
        expect([seen('Table'), inUse(), page().top]).toEqual([true, 'Home', top]);
        fixture.componentInstance.inTable.set(false);
        await settle();
        expect(seen('Home'), 'the tab in use is in sight again').toBe(true);
    });

    it('goes from tab to tab by the arrow keys', async () => {
        const key = async (name: string): Promise<boolean> => {
            const left = tabs().find((one) => one.tabIndex === 0)!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
            await settle();
            return left;
        };
        await key('ArrowRight');
        expect([inUse(), (document.activeElement as HTMLElement).textContent?.trim()]).toEqual(['Insert', 'Insert']);
        await key('ArrowRight');
        expect(inUse(), 'from the last to the first').toBe('Home');
        await key('End');
        expect(inUse()).toBe('Insert');
        expect(await key('ArrowLeft'), 'the page does not scroll by it').toBe(false);
        expect(inUse()).toBe('Home');
        // Their press is the button's own: it shows hidden tools as well.
        expect([await key('Enter'), await key(' '), await key('a')]).toEqual([true, true, true]);
        expect(inUse()).toBe('Home');
    });
});

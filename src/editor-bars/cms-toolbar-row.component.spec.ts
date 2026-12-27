import { Component, inject, input, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FloatingMenus } from '../floating/floating-menus.service';
import { CmsToolbarEntryDirective, CmsToolbarRowComponent } from './cms-toolbar-row.component';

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
            </cms-toolbar-row>
        </div>
    `,
})
class ToolsHostComponent {
    readonly width = signal(1000);
    readonly pressed = signal(true);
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
});

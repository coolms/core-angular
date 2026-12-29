import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { SidePanelEntry, SidePanelState } from '@coolms/ui-client';
import { UserPreferencesService } from '../services/user-preferences.service';
import { CmsSidePanelComponent, CmsSidePanelPictureDirective } from './cms-side-panel.component';
import { SidePanelKeeper } from './side-panel-keeper.service';

interface Tool extends SidePanelEntry { readonly sign: string }

const TOOLS: readonly Tool[] = [
    { id: 'SUM', name: 'SUM', says: 'Adds the numbers.', hint: 'SUM(number, ...)', group: 'Numbers', sign: '+' },
    { id: 'COUNT', name: 'COUNT', says: 'How many are numbers.', group: 'Numbers', sign: '#' },
    { id: 'IF', name: 'IF', says: 'One value when it holds, another when not.', group: 'Logic', sign: '?' },
    { id: 'SUMIF', name: 'SUMIF', says: 'Adds the cells that meet a condition.', group: 'Numbers', sign: '+?' },
];

@Component({
    standalone: true,
    imports: [CmsSidePanelComponent, CmsSidePanelPictureDirective],
    template: `
        <div style="height: 600px" [style.width.px]="room()">
            <button type="button" class="opens" (click)="side.toggle($event)">Functions</button>
            <cms-side-panel #side title="Functions" [entries]="tools" [current]="current()" [searchable]="true" [(state)]="state"
                            (picked)="picked.push($event.id)" (left)="left = left + 1">
                <ng-template cmsSidePanelPicture let-tool let-mode="mode"><b [attr.data-drawn]="mode">{{ tool.sign }}</b></ng-template>
                <div class="page" contenteditable="true">the page</div>
            </cms-side-panel>
        </div>
    `,
})
class PanelHostComponent {
    readonly tools = TOOLS;
    readonly current = signal<string | null>(null);
    readonly state = signal<SidePanelState>({ open: true, mode: 'list', width: 300 });
    readonly room = signal(1200);
    readonly picked: string[] = [];
    left = 0;
}

/** The side panel of the Word and the spreadsheet editor, beside the page that stands in it. */
describe('cms-side-panel', () => {
    let fixture: ComponentFixture<PanelHostComponent>;
    let host: PanelHostComponent;

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement>(test: string): T | null => root().querySelector<T>(`[data-test="${test}"]`);
    const entries = (): HTMLButtonElement[] => [...root().querySelectorAll<HTMLButtonElement>('[data-entry]')];
    const ids = (): string[] => entries().map((entry) => entry.dataset['entry'] ?? '');
    const press = (on: Element | null, key: string): KeyboardEvent => {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        on?.dispatchEvent(event);
        fixture.detectChanges();
        return event;
    };
    const type = (words: string): void => {
        const field = q<HTMLInputElement>('cms-side-panel-search')!;
        field.value = words;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();
    };

    beforeEach(() => {
        fixture = TestBed.createComponent(PanelHostComponent);
        host = fixture.componentInstance;
        document.body.appendChild(root());
        fixture.detectChanges();
        // The room is measured once the page is drawn.
        fixture.detectChanges();
    });
    afterEach(() => root().remove());

    it('stands beside the page it holds, and leaves it alone when it is closed', () => {
        const page = root().querySelector('.page');
        expect(q('cms-side-panel')?.style.width).toBe('300px');
        q('cms-side-panel-close')!.click();
        fixture.detectChanges();
        expect(q('cms-side-panel')).toBeNull();
        expect(root().querySelector('.page')).toBe(page);
        expect(host.state()).toEqual({ open: false, mode: 'list', width: 300 });
        expect(host.left, 'the focus was not in it').toBe(0);
        host.state.set({ open: true, mode: 'list', width: 300 });
        fixture.detectChanges();
        q('cms-side-panel-search')!.focus();
        q('cms-side-panel-close')!.click();
        expect(host.left, 'closed from inside, the document has the keys again').toBe(1);
    });

    it('draws the entries under their headings, with the editor\'s picture and what each does', () => {
        expect(ids()).toEqual(['SUM', 'COUNT', 'SUMIF', 'IF']);
        expect([...root().querySelectorAll('.cms-side-panel__heading')].map((e) => e.textContent)).toEqual(['Numbers', 'Logic']);
        expect(entries()[0]!.querySelector('[data-drawn=list]')?.textContent).toBe('+');
        expect(entries()[0]!.querySelector('.cms-side-panel__says')?.textContent).toBe('Adds the numbers.');
        expect(entries().map((entry) => entry.title)).toEqual(['SUM(number, ...)', 'COUNT', 'SUMIF', 'IF']);
    });

    it('is opened and closed by the editor\'s button: the mouse leaves the focus, a key brings it to the search', async () => {
        const button = root().querySelector<HTMLElement>('.opens')!;
        const click = async (detail: number): Promise<void> => {
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
            fixture.detectChanges();
            await fixture.whenStable();
        };
        button.focus();
        await click(1);
        expect([host.state().open, q('cms-side-panel')]).toEqual([false, null]);
        await click(1);
        expect([host.state().open, document.activeElement]).toEqual([true, button]);
        await click(0);
        await click(0);
        expect(document.activeElement).toBe(q('cms-side-panel-search'));
    });

    it('has the switch of the three modes at its top, whatever the mode, and tells the choice', () => {
        for (const mode of ['tiles', 'icons', 'list'] as const) {
            q(`cms-side-panel-${mode}`)!.click();
            fixture.detectChanges();
            expect(host.state().mode).toBe(mode);
            expect(q('cms-side-panel')?.dataset['mode']).toBe(mode);
            expect(q(`cms-side-panel-${mode}`)?.getAttribute('aria-pressed')).toBe('true');
            expect(entries()[0]!.querySelector(`[data-drawn=${mode}]`)).not.toBeNull();
        }
    });

    it('names an entry that shows its icon only, and has no search there', () => {
        type('if');
        q('cms-side-panel-icons')!.click();
        fixture.detectChanges();
        expect(q('cms-side-panel')?.style.width).toBe('56px');
        expect(q('cms-side-panel-search')).toBeNull();
        expect(ids()).toHaveLength(4);
        expect(entries()[0]!.getAttribute('aria-label')).toBe('SUM');
        expect(entries()[0]!.title).toBe('SUM: Adds the numbers.');
        for (const width of [56, 88]) {
            q('cms-side-panel')!.style.width = `${width}px`;
            const cross = q('cms-side-panel-close')!.getBoundingClientRect(), first = q('cms-side-panel-tiles')!.getBoundingClientRect();
            expect([cross.left, cross.bottom <= first.top], `the cross stands over the switch in ${width} pixels`).toEqual([first.left, true]);
        }
    });

    it('tells which entry was pressed, and leaves the caret where it is', () => {
        const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        entries()[1]!.dispatchEvent(down);
        entries()[1]!.click();
        expect(down.defaultPrevented).toBe(true);
        expect(host.picked).toEqual(['COUNT']);
    });

    it('marks the entry at the caret, and the Tab key stops there', () => {
        host.current.set('IF');
        fixture.detectChanges();
        expect(root().querySelector('[aria-current=true]')?.getAttribute('data-entry')).toBe('IF');
        expect(entries().filter((entry) => entry.tabIndex === 0).map((entry) => entry.dataset['entry'])).toEqual(['IF']);
    });

    it('finds an entry by its name and by what it does, the likeliest first; Enter takes it', () => {
        type('sum');
        expect(ids()).toEqual(['SUM', 'SUMIF']);
        expect(root().querySelector('.cms-side-panel__heading')).toBeNull();
        press(q('cms-side-panel-search'), 'Enter');
        expect(host.picked).toEqual(['SUM']);
        type('condition');
        expect(ids()).toEqual(['SUMIF']);
        type('nothing like it');
        expect(entries()).toHaveLength(0);
        expect(root().querySelector('[role=status]')?.textContent).toBe('Nothing found');
    });

    it('takes no entry by Enter when nothing is searched for', () => {
        press(q('cms-side-panel-search'), 'Enter');
        expect(host.picked).toEqual([]);
    });

    it('clears the search by Escape, then leaves for the document, and closes no window around it', () => {
        const outside = vi.fn();
        root().addEventListener('keydown', outside);
        type('sum');
        press(q('cms-side-panel-search'), 'Escape');
        expect(ids()).toHaveLength(4);
        expect(host.left).toBe(0);
        press(q('cms-side-panel-search'), 'Escape');
        expect(host.left).toBe(1);
        expect(host.state().open).toBe(true);
        expect(outside).not.toHaveBeenCalled();
    });

    it('leaves by the first Escape where a search typed before is not drawn, with icons only', () => {
        type('sum');
        q('cms-side-panel-icons')!.click();
        fixture.detectChanges();
        expect(ids()).toHaveLength(4);
        press(entries()[0], 'Escape');
        expect(host.left).toBe(1);
    });

    it('starts with everything when it is opened again', () => {
        type('sum');
        host.state.update((state) => ({ ...state, open: false }));
        fixture.detectChanges();
        host.state.update((state) => ({ ...state, open: true }));
        fixture.detectChanges();
        expect(ids()).toHaveLength(4);
    });

    it('is walked with the keys: from the search down, along the entries, and back up', () => {
        press(q('cms-side-panel-search'), 'ArrowDown');
        expect(document.activeElement).toBe(entries()[0]);
        press(document.activeElement, 'ArrowDown');
        expect(document.activeElement).toBe(entries()[1]);
        expect(entries()[1]!.tabIndex).toBe(0);
        press(document.activeElement, 'End');
        expect(document.activeElement).toBe(entries()[3]);
        press(document.activeElement, 'Home');
        press(document.activeElement, 'ArrowUp');
        expect(document.activeElement).toBe(q('cms-side-panel-search'));
    });

    it('goes by rows among tiles, as they are drawn', () => {
        q('cms-side-panel-tiles')!.click();
        fixture.detectChanges();
        const tops = entries().map((entry) => entry.offsetTop);
        expect(tops[0], 'two tiles beside each other').toBe(tops[1]);
        entries()[0]!.focus();
        press(document.activeElement, 'ArrowRight');
        expect(document.activeElement).toBe(entries()[1]);
        press(document.activeElement, 'End');
        press(document.activeElement, 'ArrowUp');
        expect((document.activeElement as HTMLElement).offsetTop).toBeLessThan(tops[3]!);
    });

    it('is made wider and narrower at its edge, by the keys and by dragging, and tells the width once', () => {
        const edge = q('cms-side-panel-edge')!;
        press(edge, 'ArrowLeft');
        expect(host.state().width).toBe(316);
        expect(edge.getAttribute('aria-valuenow')).toBe('316');
        const at = (kind: string, x: number): void => {
            const event = new MouseEvent(kind, { bubbles: true, cancelable: true, clientX: x, button: 0 });
            Object.defineProperty(event, 'pointerId', { value: 1 });
            edge.dispatchEvent(event);
            fixture.detectChanges();
        };
        at('pointerdown', 800); at('pointermove', 760);
        expect(q('cms-side-panel')?.style.width).toBe('356px');
        expect(host.state().width).toBe(316);
        at('pointerup', 760);
        expect(host.state().width).toBe(356);
        at('pointermove', 100);
        expect(host.state().width).toBe(356);
    });

    it('gives way to the page as the room shrinks, and is a sheet under it, and a list, where the page would have too little', async () => {
        const shrunk = async (room: number): Promise<void> => {
            host.room.set(room);
            fixture.detectChanges();
            await vi.waitFor(() => expect(root().querySelector('.cms-side-panel__page')!.getBoundingClientRect().width).toBeLessThanOrEqual(room));
            await new Promise((done) => setTimeout(done, 50));
            fixture.detectChanges();
        };
        host.state.set({ open: true, mode: 'tiles', width: 300 });
        await shrunk(720);
        expect(q('cms-side-panel')?.style.width).toBe('240px');
        await shrunk(390);
        expect(root().querySelector('.cms-side-panel--below')).not.toBeNull();
        const page = root().querySelector('.cms-side-panel__page')!.getBoundingClientRect(), sheet = q('cms-side-panel')!.getBoundingClientRect();
        expect([sheet.top >= page.bottom, sheet.width, page.height > sheet.height]).toEqual([true, 390, true]);
        expect(q('cms-side-panel')?.style.width).toBe('');
        expect(q('cms-side-panel')?.dataset['mode']).toBe('list');
        expect(q('cms-side-panel-tiles')).toBeNull();
        expect(q('cms-side-panel-edge')).toBeNull();
        expect(host.state().mode).toBe('tiles');
    });
});

/** What a person finds again when the editor is opened the next time. */
describe('how the side panel of an editor was left', () => {
    const kept = new Map<string, unknown>();
    const wide = (width: number) => vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);

    beforeEach(() => {
        kept.clear();
        TestBed.configureTestingModule({ providers: [{ provide: UserPreferencesService, useValue: {
            getPageState: (key: string) => kept.get(key) ?? null,
            setPageState: (key: string, state: unknown) => { kept.set(key, state); },
        } }] });
    });
    afterEach(() => vi.restoreAllMocks());

    it('is kept for each editor on its own', () => {
        wide(1440);
        const keeper = TestBed.inject(SidePanelKeeper);
        expect(keeper.read('sheet', 'list')).toMatchObject({ open: false, mode: 'list' });
        keeper.keep('sheet', { open: true, mode: 'icons', width: 333 });
        expect(keeper.read('sheet', 'list')).toEqual({ open: true, mode: 'icons', width: 333 });
        expect(keeper.read('word', 'tiles')).toMatchObject({ open: false, mode: 'tiles' });
    });

    it('never opens by itself on a phone, and nothing done there changes what is kept', () => {
        kept.set('editor.side.sheet', { open: true, mode: 'tiles', width: 300 });
        wide(390);
        const keeper = TestBed.inject(SidePanelKeeper);
        expect(keeper.read('sheet', 'list')).toEqual({ open: false, mode: 'tiles', width: 300 });
        keeper.keep('sheet', { open: false, mode: 'tiles', width: 300 });
        expect(kept.get('editor.side.sheet')).toMatchObject({ open: true });
    });
});

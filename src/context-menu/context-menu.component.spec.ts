import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { ErrorHandlerService } from '../errors/error-handler.service';

import { ContextMenuComponent } from './context-menu.component';
import { ContextMenuService } from './context-menu.service';

@Component({
    standalone: true,
    imports: [ContextMenuComponent],
    template: `<button type="button" data-test="opener">Open</button><coolms-context-menu />`,
})
class HostComponent {}

/** A menu opened from a button gives the focus once; moved into the window, it leaves it where the keys have taken it. */
describe('ContextMenuComponent -- the focus of a menu opened from a button', () => {
    let f: ComponentFixture<HostComponent>;
    let svc: ContextMenuService;
    const el = (): HTMLElement => f.nativeElement as HTMLElement;
    const opener = (): HTMLButtonElement => el().querySelector<HTMLButtonElement>('[data-test="opener"]')!;
    const focused = (): string => (document.activeElement?.textContent ?? '').trim();
    const settle = async (): Promise<void> => {
        f.detectChanges();
        await new Promise(r => setTimeout(r, 20));
        f.detectChanges();
    };
    /**
     * The menu as drawn once its opening animation has ended: it opens scaled to 0.97, so a rect read during it is
     * a few pixels short at every edge.
     */
    const steady = async (): Promise<void> => {
        const menu = el().querySelector<HTMLElement>('.ctx-menu');
        await Promise.all((menu?.getAnimations() ?? []).map(a => a.finished.catch(() => undefined)));
    };
    /**
     * Waits, change detection run between looks, until `ready` holds or a second has passed: the menu is placed (and
     * its first focus given) by a timer after it is drawn, which a loaded machine can run later than one settle.
     */
    const until = async (ready: () => boolean): Promise<void> => {
        for (let waited = 0; !ready() && waited < 1000; waited += 20) {
            await settle();
        }
    };
    /** The menu of a button at this place in the window, its first focus given. */
    async function open(place: 'corner' | 'top', focus: 'first' | 'last'): Promise<void> {
        opener().style.cssText = place === 'corner' ? 'position: fixed; right: 0; bottom: 0' : 'position: fixed; left: 0; top: 0';
        svc.openFrom(opener(), ['One', 'Two', 'Three'].map(label => ({ id: label, label })), () => undefined, { focus });
        await settle();
    }
    async function key(name: string): Promise<void> {
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
        await settle();
        await settle();
    }

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        f = TestBed.createComponent(HostComponent);
        svc = TestBed.inject(ContextMenuService);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
    });
    afterEach(() => {
        svc.close();
        el().remove();
    });

    it('where the menu is not moved: the first item, then Down to the second; the last item, then Up to the second', async () => {
        await open('top', 'first');
        expect(focused()).toBe('One');
        await key('ArrowDown');
        expect(focused()).toBe('Two');
        svc.close();
        await settle();
        await open('top', 'last');
        expect(focused()).toBe('Three');
        await key('ArrowUp');
        expect(focused()).toBe('Two');
    });

    it('moved into the window from its corner, opened at the first item: Down keeps the focus on the second', async () => {
        await open('corner', 'first');
        await until(() => svc.menu()!.y < opener().getBoundingClientRect().bottom);
        expect(svc.menu()!.y, 'moved up').toBeLessThan(opener().getBoundingClientRect().bottom);
        expect(focused()).toBe('One');
        await key('ArrowDown');
        expect(focused()).toBe('Two');
    });

    it('moved into the window from its corner, opened at the last item: Up keeps the focus on the second', async () => {
        await open('corner', 'last');
        await until(() => svc.menu()!.y < opener().getBoundingClientRect().bottom);
        expect(svc.menu()!.y, 'moved up').toBeLessThan(opener().getBoundingClientRect().bottom);
        expect(focused()).toBe('Three');
        await key('ArrowUp');
        expect(focused()).toBe('Two');
    });

    it('the same items opened again give the focus again', async () => {
        const items = ['One', 'Two'].map(label => ({ id: label, label }));
        svc.openFrom(opener(), items, () => undefined);
        await settle();
        expect(focused()).toBe('One');
        svc.close();
        await settle();
        expect(document.activeElement).toBe(opener());
        svc.openFrom(opener(), items, () => undefined);
        await settle();
        expect(focused()).toBe('One');
    });

    it('moving a menu keeps its items: the same array, at the new place', () => {
        svc.openFrom(opener(), [{ id: 'One', label: 'One' }], () => undefined);
        const items = svc.menu()!.items;
        svc.setPosition(3, 4);
        expect([svc.menu()!.x, svc.menu()!.y]).toEqual([3, 4]);
        expect(svc.menu()!.items).toBe(items);
    });

    it('a button with no room below or at the end opens its menu above it, ending at its end, never over it', async () => {
        await open('corner', 'first');
        await settle();
        await until(() => svc.menu()!.y < opener().getBoundingClientRect().top);
        await steady();
        const menu = el().querySelector<HTMLElement>('.ctx-menu')!;
        const m = menu.getBoundingClientRect();
        const b = opener().getBoundingClientRect();
        expect(m.bottom, 'above the button').toBeLessThanOrEqual(b.top);
        expect(Math.abs(m.right - b.right), 'ending at the button\'s end').toBeLessThanOrEqual(1);
        expect(m.top, 'whole in the window').toBeGreaterThanOrEqual(0);
    });

    it('Esc closes the menu and gives the focus back to the button that opened it', async () => {
        await open('top', 'first');
        expect(focused()).toBe('One');
        await key('Escape');
        expect(el().querySelector('.ctx-menu'), 'closed').toBeNull();
        expect(document.activeElement, 'the focus back on its button').toBe(opener());
    });

    it('never floats detached: opened from a button it follows the button on a scroll or a resize, and closes once the button has left the window', async () => {
        await open('top', 'first');
        const menu = (): HTMLElement | null => el().querySelector<HTMLElement>('.ctx-menu');
        menu()!.dispatchEvent(new Event('scroll'));
        await settle();
        expect(menu(), 'a scroll inside the menu keeps it').not.toBeNull();

        opener().style.top = '60px';
        document.dispatchEvent(new Event('scroll'));
        await settle();
        await settle();
        expect(menu(), 'still open, following').not.toBeNull();
        await steady();
        expect(Math.round(menu()!.getBoundingClientRect().top), 'under the moved button').toBe(Math.round(opener().getBoundingClientRect().bottom + 4));

        window.dispatchEvent(new Event('resize'));
        await settle();
        expect(menu(), 'a resize keeps it, placed again').not.toBeNull();

        opener().style.top = '-200px';
        document.dispatchEvent(new Event('scroll'));
        await settle();
        expect(menu(), 'the button has left the window: closed').toBeNull();
    });

    it('a reason every refused item shares is said once at the top, the items only dimmed; reasons that differ go under their own item', async () => {
        const READ_ONLY = 'This mailbox is shared with you to read only.';
        svc.openFrom(opener(), [
            { id: 'rename', label: 'Rename', disabled: true, refusal: READ_ONLY },
            { id: 'move', label: 'Move to', disabled: true, refusal: READ_ONLY },
            { id: 'open', label: 'Open' },
        ], () => undefined, { focus: 'first' });
        await settle();
        let note = el().querySelector('.ctx-reason');
        expect(note?.textContent?.trim(), 'said once, at the top').toBe(READ_ONLY);
        expect(el().querySelectorAll('.ctx-reason-line').length, 'not again under each item').toBe(0);
        expect(note!.compareDocumentPosition(el().querySelector('.ctx-item')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        svc.close();
        await settle();

        svc.openFrom(opener(), [
            { id: 'rename', label: 'Rename', disabled: true, refusal: READ_ONLY },
            { id: 'empty', label: 'Empty', disabled: true, refusal: 'Another action is running in this folder.' },
        ], () => undefined, { focus: 'first' });
        await settle();
        note = el().querySelector('.ctx-reason');
        expect(note, 'reasons differ: no shared note').toBeNull();
        const lines = Array.from(el().querySelectorAll('.ctx-item')).map(b => [b.querySelector('.ctx-label')?.textContent?.trim(), b.querySelector('.ctx-reason-line')?.textContent?.trim()]);
        expect(lines).toEqual([['Rename', READ_ONLY], ['Empty', 'Another action is running in this folder.']]);
        expect(getComputedStyle(el().querySelector('.ctx-label')!).whiteSpace, 'the label keeps one line').toBe('nowrap');
        svc.close();
        await settle();

        svc.openFrom(opener(), [
            { id: 'open', label: 'Open' },
            { id: 'rename', label: 'Rename', disabled: true, refusal: READ_ONLY },
        ], () => undefined, { focus: 'first' });
        await settle();
        expect(el().querySelector('.ctx-reason'), 'a lone reason: no shared note').toBeNull();
        expect(el().querySelector('.ctx-reason-line')?.textContent?.trim(), 'under its own item').toBe(READ_ONLY);
    });
});

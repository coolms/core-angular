import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { CmsEditorStatusbarComponent } from './cms-editor-statusbar.component';

@Component({
    standalone: true,
    imports: [CmsEditorStatusbarComponent],
    template: `
        <cms-editor-statusbar [zoom]="zoom()" [range]="range()" [fitOffered]="fitOffered()" [fitted]="fitted()" [mode]="mode()"
                              (zoomChange)="chosen.push($event); zoom.set($event)" (fitChosen)="fits = fits + 1">
            <div cmsStatusStart class="start">Sheet1</div>
            <button cmsStatusEnd type="button" class="view">Side by side</button>
        </cms-editor-statusbar>
    `,
})
class BarHostComponent {
    readonly zoom = signal(1);
    readonly range = signal({ min: 0.5, max: 2 });
    readonly fitOffered = signal(false);
    readonly fitted = signal(false);
    readonly mode = signal<string | null>('Ready');
    readonly chosen: number[] = [];
    fits = 0;
}

/** The Word and spreadsheet editors' bottom bar: their own start and end, the mode, and one zoom control. */
describe('cms-editor-statusbar', () => {
    let fixture: ComponentFixture<BarHostComponent>;
    let host: BarHostComponent;

    beforeEach(() => {
        fixture = TestBed.createComponent(BarHostComponent);
        host = fixture.componentInstance;
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();
    });
    afterEach(() => (fixture.nativeElement as HTMLElement).remove());

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement>(test: string): T => root().querySelector(`[data-test="${test}"]`) as T;
    const options = (): string[] => [...q<HTMLSelectElement>('cms-editor-statusbar-zoom').options].map((o) => o.textContent?.trim() ?? '');

    it('draws the editor\'s start and end, and its mode', () => {
        expect(root().querySelector('.cms-editor-statusbar__start .start')?.textContent).toBe('Sheet1');
        expect(root().querySelector('.cms-editor-statusbar__end .view')).not.toBeNull();
        expect(q('cms-editor-statusbar-mode').textContent?.trim()).toBe('Ready');
        host.mode.set(null);
        fixture.detectChanges();
        expect(q('cms-editor-statusbar-mode')).toBeNull();
    });

    it('offers the named zooms within the editor\'s range, and steps by a tenth up to its limit', () => {
        expect(options()).toEqual(['50%', '75%', '100%', '125%', '150%', '200%']);
        q<HTMLButtonElement>('cms-editor-statusbar-zoom-in').click();
        fixture.detectChanges();
        expect(host.chosen.at(-1)).toBeCloseTo(1.1, 10);
        host.zoom.set(2);
        fixture.detectChanges();
        expect(q<HTMLButtonElement>('cms-editor-statusbar-zoom-in').disabled).toBe(true);
        expect(q<HTMLButtonElement>('cms-editor-statusbar-zoom-out').disabled).toBe(false);
    });

    it('shows a zoom no step names as it is, and a choice from the list is the zoom chosen', () => {
        host.zoom.set(1.1);
        fixture.detectChanges();
        expect(options()[0]).toBe('110%');
        const select = q<HTMLSelectElement>('cms-editor-statusbar-zoom');
        select.value = '150';
        select.dispatchEvent(new Event('change'));
        expect(host.chosen.at(-1)).toBe(1.5);
    });

    it('offers Fit where the editor fits a page, and says when it is chosen', () => {
        host.fitOffered.set(true);
        host.fitted.set(true);
        host.range.set({ min: 0.25, max: 4 });
        host.zoom.set(0.613);
        fixture.detectChanges();
        expect(options()).toEqual(['Fit', '50%', '75%', '100%', '125%', '150%', '200%', '400%']);
        expect(q<HTMLSelectElement>('cms-editor-statusbar-zoom').value).toBe('fit');
        const select = q<HTMLSelectElement>('cms-editor-statusbar-zoom');
        select.value = 'fit';
        select.dispatchEvent(new Event('change'));
        expect(host.fits).toBe(1);
    });
});

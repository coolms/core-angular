import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ElevatedWindows } from './elevated-windows.service';
import { ElevationEndingBarComponent } from './elevation-ending-bar.component';
import { ElevationService } from './elevation.service';
import type { ElevationChange } from './elevation.types';

describe('elevated windows when the elevation ends', () => {
    let changes: Subject<ElevationChange>;
    let elevated: ReturnType<typeof signal<boolean>>;
    let ends: ReturnType<typeof signal<Date | null>>;
    let prompted: number;

    beforeEach(() => {
        changes = new Subject<ElevationChange>();
        elevated = signal(true);
        ends = signal<Date | null>(null);
        prompted = 0;
        TestBed.configureTestingModule({
            providers: [{
                provide: ElevationService,
                useValue: {
                    changes$: changes, elevated: () => elevated(), expiresAt: () => ends(), state: () => null,
                    refresh: () => of({ elevated: elevated() }),
                    requestElevation: () => { prompted++; return of(true); },
                },
            }],
        });
    });

    it('closes a window holding no changes, keeps one holding changes, and a window taken off is left alone', () => {
        const windows = TestBed.inject(ElevatedWindows);
        const clean = { dirty: () => false, close: vi.fn() };
        const changed = { dirty: () => true, close: vi.fn() };
        const gone = { dirty: () => false, close: vi.fn() };
        windows.register(clean); windows.register(changed);
        windows.register(gone)();
        changes.next({ kind: 'granted', state: {} as never });
        expect(clean.close).not.toHaveBeenCalled();
        changes.next({ kind: 'expired', state: {} as never });
        expect(clean.close).toHaveBeenCalledTimes(1);
        expect(changed.close).not.toHaveBeenCalled();
        expect(gone.close).not.toHaveBeenCalled();
        changes.next({ kind: 'dropped', state: {} as never });
        expect(clean.close).toHaveBeenCalledTimes(1);
    });

    it("a window's Save asks to elevate once the session is no longer elevated", () => {
        const windows = TestBed.inject(ElevatedWindows);
        expect(windows.saveLabel()).toBe('Save');
        elevated.set(false);
        expect(windows.saveLabel()).toBe('Elevate and save');
        expect(windows.saveLabel('Save changes')).toBe('Elevate and save changes');
    });

    it('shows the notice in the last minute only, above the windows, counting down, and Extend asks for elevation again in place', async () => {
        vi.useFakeTimers();
        try {
            ends.set(new Date(Date.now() + 90_000));
            const fixture = TestBed.createComponent(ElevationEndingBarComponent);
            fixture.detectChanges();
            const bar = (): HTMLElement | null => document.querySelector('.cdk-overlay-container [data-test=elevation-ending]');
            expect(bar()).toBeNull();
            await vi.advanceTimersByTimeAsync(31_000);
            fixture.detectChanges();
            expect(bar()!.textContent).toContain('Elevation ends in 0:59');
            expect((fixture.nativeElement as HTMLElement).textContent!.trim(), 'nothing of it in the page').toBe('');
            expect(bar()!.closest<HTMLElement>('.cdk-global-overlay-wrapper')!.style.zIndex, 'above the layer of the windows').toBe('1001');
            await vi.advanceTimersByTimeAsync(9_000);
            fixture.detectChanges();
            expect(bar()!.textContent).toContain('Elevation ends in 0:50');
            (bar()!.querySelector('[data-test=elevation-extend]') as HTMLButtonElement).click();
            expect(prompted).toBe(1);
            elevated.set(false);
            fixture.detectChanges();
            expect(bar()).toBeNull();
            elevated.set(true);
            fixture.detectChanges();
            expect(bar()).not.toBeNull();
            fixture.destroy();
            expect(bar(), 'gone with its page').toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });
});

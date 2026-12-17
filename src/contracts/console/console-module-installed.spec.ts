import { TestBed } from '@angular/core/testing';
import type { CanMatchFn, Route, UrlSegment } from '@angular/router';
import { Store } from '@ngxs/store';
import { firstValueFrom, of, type Observable } from 'rxjs';
import { AppInitService } from '../../bootstrap/app-init.service';
import { ConsoleAccessService } from '../../bootstrap/console-access.service';
import { ConsoleActivation, consoleModuleInstalled } from './console-host';

/** A module's mount exists where it is installed; for somebody not signed in it is there, so a link survives the sign-in. */
describe('consoleModuleInstalled', () => {
    async function answer(signedIn: boolean, installed: boolean): Promise<{ matches: boolean; asked: number }> {
        let asked = 0;
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                { provide: AppInitService, useValue: { ready$: of(undefined) } },
                { provide: Store, useValue: { selectSnapshot: () => signedIn } },
                { provide: ConsoleAccessService, useValue: { ensure: () => { asked++; return Promise.resolve('granted'); } } },
                { provide: ConsoleActivation, useValue: { isInstalled: () => installed } },
            ],
        });
        const can: CanMatchFn = consoleModuleInstalled('vfs');
        const result = TestBed.runInInjectionContext(() => can({} as Route, [] as UrlSegment[], {} as never)) as Observable<boolean>;
        return { matches: await firstValueFrom(result), asked };
    }

    it('signed in, follows what the console says is installed', async () => {
        expect(await answer(true, true)).toEqual({ matches: true, asked: 1 });
        expect(await answer(true, false)).toEqual({ matches: false, asked: 1 });
    });

    it('nobody signed in: the mount is there, and the console is not asked', async () => {
        expect(await answer(false, false)).toEqual({ matches: true, asked: 0 });
    });
});

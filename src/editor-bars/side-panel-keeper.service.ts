import { DOCUMENT, inject, Injectable } from '@angular/core';
import { readSidePanel, type SidePanelMode, type SidePanelRange, type SidePanelState, standsBeside } from '@coolms/ui-client';
import { UserPreferencesService } from '../services/user-preferences.service';

/**
 * How a person left the side panel of an editor, each editor on its own: open or not, the mode and the width, among the
 * person's preferences, which follow them to another browser.
 *
 * On a screen as narrow as a phone the panel is a sheet over part of the page: there it never opens by itself, and what is
 * done with it there says nothing about the panel beside a page, so it is not kept. How narrow it is, is read from the
 * window: a narrow editor in a wide window counts as a wide one here, though its panel is a sheet too.
 */
@Injectable({ providedIn: 'root' })
export class SidePanelKeeper {
    private readonly preferences = inject(UserPreferencesService);
    private readonly document = inject(DOCUMENT);

    /** `editor` names whose panel it is; `start` is the mode it has until the person chooses another. */
    read(editor: string, start: SidePanelMode, range?: SidePanelRange): SidePanelState {
        const state = readSidePanel(this.preferences.getPageState(keyOf(editor)), start, range);
        return this.roomy(range) ? state : { ...state, open: false };
    }

    keep(editor: string, state: SidePanelState, range?: SidePanelRange): void {
        if (this.roomy(range)) this.preferences.setPageState(keyOf(editor), { ...state });
    }

    private roomy(range?: SidePanelRange): boolean {
        const width = this.document.defaultView?.innerWidth;
        return width === undefined || standsBeside(width, range);
    }
}

const keyOf = (editor: string): string => `editor.side.${editor}`;

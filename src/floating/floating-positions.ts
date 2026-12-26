import type { ConnectedPosition } from '@angular/cdk/overlay';

/**
 * Where a floating element (a dropdown, autocomplete results, a menu, a date picker) opens against its field: below it,
 * its start edges aligned, and above it where there is no room below. Every floating element renders in the
 * overlay layer above the page with these positions, never inside a scrolling or clipping container, so a dialog's body
 * or a pane never cuts it off.
 */
export const FLOATING_BELOW_THEN_ABOVE: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 2 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -2 },
];

/** The same, its end edges aligned: a menu that hangs from the end of its row (a "more" button at the row's end). */
export const FLOATING_BELOW_THEN_ABOVE_END: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 2 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -2 },
];

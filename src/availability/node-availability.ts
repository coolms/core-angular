import { capabilityStateOf, refusalPhraseOf } from './capability-state';
import { UNWORDED_REASON } from '../context-menu/unworded-reason';
import { firstDisabling } from './disabled-by';
import { cardinalityRefusal } from './selection-cardinality';

/** Whether a declared condition holds for the context: the NaviGraph service's evaluation. */
export type Holds = (when: Record<string, unknown>) => boolean;

/** Whether an action may run now, and why not when it may not. */
export interface NodeAvailability {
    readonly disabled: boolean;
    /** Why it is disabled, in words: the server's sentence where it gives one, else the kit's; null when enabled. */
    readonly reason: string | null;
    /** Whether the node declares anything that could disable it (the bar draws an undeclared one as before). */
    readonly declared: boolean;
}

const condition = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

/**
 * Whether a bar node's action may run for this context, the one reading the bar, the row menu and the row keys share:
 * disabled by `meta.disabled`, a denied capability (with its refusal), its disabling conditions (the first of
 * `disabledBy`, then the `disabledWhen` triple, that holds, with its sentence), its `busyWhen` (an action already
 * running is not pressed twice) or the single-row rule (a single-row action with several rows selected). A disabled
 * action never runs, whichever of the three asks.
 */
export function nodeAvailability(meta: Readonly<Record<string, unknown>>, context: Readonly<Record<string, unknown>>, holds: Holds): NodeAvailability {
    const capability = capabilityStateOf(meta, context);
    const hit = firstDisabling(meta, holds);
    const busyWhen = condition(meta['busyWhen']);
    const busy = busyWhen !== null && holds(busyWhen);
    const oneOnly = cardinalityRefusal(meta, context);
    const declared = meta['disabled'] !== undefined || capability !== undefined || hit !== null || busyWhen !== null
        || oneOnly !== null || condition(meta['disabledWhen']) !== null || Array.isArray(meta['disabledBy']);

    if ('denied' === capability) {
        return { disabled: true, reason: refusalPhraseOf(meta, context), declared };
    }
    if (hit !== null) {
        return { disabled: true, reason: hit.reasonText ?? UNWORDED_REASON, declared };
    }
    if (oneOnly !== null) {
        return { disabled: true, reason: oneOnly, declared };
    }
    if (busy || meta['disabled'] === true) {
        return { disabled: true, reason: null, declared };
    }

    return { disabled: false, reason: null, declared };
}

/**
 * A declared action's disabling conditions (components contract 0.29.0, "Disabling conditions"): the node's
 * `disabledBy` entries in the order served, then its `disabledWhen` / `disabledReason` / `disabledReasonText` triple
 * last. The first condition that holds disables the action, and its sentence (`reasonText`) is said as given; the
 * reason code is never turned into words. The same reading as the workspace api-client's, so every host disables the
 * same action for the same reason.
 */
export interface DisablingCondition {
    readonly when: Record<string, unknown>;
    /** The reason's code, or null. */
    readonly reason: string | null;
    /** The server's sentence for it, or null (the host then says its own words for "not available"). */
    readonly reasonText: string | null;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);
const condition = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

/**
 * Every disabling condition the node's meta declares, in order: `disabledBy`'s entries that are objects with a
 * condition (`when`), as served, then the triple when `disabledWhen` is set. An entry without a condition, or not an
 * object, is dropped.
 */
export function disablingConditions(meta: Readonly<Record<string, unknown>>): DisablingCondition[] {
    const out: DisablingCondition[] = [];
    const listed = meta['disabledBy'];
    if (Array.isArray(listed)) {
        for (const entry of listed) {
            const e = condition(entry);
            const when = e === null ? null : condition(e['when']);
            if (e === null || when === null) continue;
            out.push({ when, reason: text(e['reason']), reasonText: text(e['reasonText']) });
        }
    }
    const when = condition(meta['disabledWhen']);
    if (when !== null) {
        out.push({ when, reason: text(meta['disabledReason']), reasonText: text(meta['disabledReasonText']) });
    }
    return out;
}

/**
 * The first of the node's disabling conditions that holds, or null: none does, or the node declares none (then its
 * static `disabled`, read by the caller, decides). `holds` answers a condition against the action's context.
 */
export function firstDisabling(
    meta: Readonly<Record<string, unknown>>,
    holds: (when: Record<string, unknown>) => boolean,
): DisablingCondition | null {
    return disablingConditions(meta).find(c => holds(c.when)) ?? null;
}

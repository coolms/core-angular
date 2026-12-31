/**
 * What a declared action comes to for the signed-in caller on one subject, as the server answers it --
 * a subject's own `capabilities` map, or GET /api/v1/capabilities: `allowed`, `elevate` (allowed once the
 * session is elevated) or `denied`.
 *
 * Every client of the server keeps the same contract for it, and this file is the Angular half of that
 * contract for a navi node that names a `capability`:
 *
 * - PRESENCE is the graph's. A node the server withholds never reaches a page; nothing here hides one.
 * - STATE is the subjects'. Across a selection the LEAST state wins (denied < elevate < allowed): one
 *   subject the caller may not touch makes the action unavailable for the selection.
 * - It is a snapshot. A page re-reads its subjects when elevation is granted, dropped or expires, and the
 *   refusal stays the last word: `allowed` is the permission answer, never a promise.
 */
export type CapabilityState = 'allowed' | 'elevate' | 'denied';

/**
 * The page-context key a page publishes its selection's states under -- the result of
 * {@link leastCapabilities} -- for the nodes that name a `capability` to read.
 */
export const CAPABILITIES_CONTEXT_KEY = '_capabilities';

/**
 * Set beside {@link CAPABILITIES_CONTEXT_KEY} when its states are the answers to some actions only, asked one by one:
 * an action without a state there was not asked about, and is not taken for a refused one.
 */
export const CAPABILITIES_PARTIAL_CONTEXT_KEY = '_capabilitiesPartial';

/** What a refused action says when the server gave no reason of its own: the server's words for a plain refusal. */
export const NO_ACCESS_REASON = 'You do not have access to do this.';

const RANK: Readonly<Record<CapabilityState, number>> = { denied: 0, elevate: 1, allowed: 2 };

function isPlainMap(value: unknown): value is Record<string, unknown> {
    return null !== value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * A subject's answer, or null when it carries none: no map, or an empty one. An empty map arrives as JSON
 * `[]` -- an ARRAY -- so the test is "an object with keys", never "an object". A subject with no answer is
 * one the refusal decides, as before the server answered at all.
 */
function answerOf(subject: { readonly capabilities?: unknown }): Record<string, unknown> | null {
    const map = subject.capabilities;

    return isPlainMap(map) && Object.keys(map).length > 0 ? map : null;
}

/**
 * One action's state in an answer. The server lists every declared action of the subject's kind, so a key
 * the answer lacks is `denied`; so is a value this client does not recognise -- a consistent no, rather
 * than an offer the server may refuse.
 */
function stateIn(answer: Record<string, unknown>, action: string): CapabilityState {
    const value = Object.prototype.hasOwnProperty.call(answer, action) ? answer[action] : undefined;

    return 'allowed' === value || 'elevate' === value || 'denied' === value ? value : 'denied';
}

/**
 * The least state of each action across the given subjects, or undefined when none of them carries an
 * answer. Subjects without one do not vote: their refusal, if any, comes when the action runs.
 */
export function leastCapabilities(
    subjects: ReadonlyArray<{ readonly capabilities?: unknown }>,
): Record<string, CapabilityState> | undefined {
    const answers = subjects.map(answerOf).filter((a): a is Record<string, unknown> => null !== a);
    if (0 === answers.length) {
        return undefined;
    }

    const actions = new Set<string>();
    for (const answer of answers) {
        Object.keys(answer).forEach(action => actions.add(action));
    }

    const least: Record<string, CapabilityState> = {};
    for (const action of actions) {
        least[action] = answers
            .map(answer => stateIn(answer, action))
            .reduce((a, b) => (RANK[b] < RANK[a] ? b : a));
    }

    return least;
}

/**
 * How many subjects of a selection refuse one action (`denied`), out of how many are selected -- the words
 * a disabled action shows, so the person knows it is the selection, not the action, that says no.
 */
export interface CapabilityRefusal {
    readonly refused: number;
    readonly of: number;
    /** The server's sentences for the refusals (each subject's `capabilityReasons[action]`), each once, in order. */
    readonly reasons?: readonly string[];
    /** The server's sentence when every refusal shares one (a bulk action's answer); else the count is said. */
    readonly reasonText?: string | null;
}

/** The server's sentence for a subject's answer to one action, or null when it sends none. */
function reasonIn(subject: { readonly capabilityReasons?: unknown }, action: string): string | null {
    const reasons = subject.capabilityReasons;
    if (!isPlainMap(reasons) || !Object.prototype.hasOwnProperty.call(reasons, action)) {
        return null;
    }
    const text = reasons[action];
    return typeof text === 'string' && '' !== text.trim() ? text.trim() : null;
}

/**
 * The action a node answers by: its `capability`, else its bulk block's `action` when the context carries a state
 * for that action (a bulk action the page asked the server about); undefined otherwise.
 */
function actionOfNode(meta: Readonly<Record<string, unknown>>, context: Readonly<Record<string, unknown>>): unknown {
    if (typeof meta['capability'] === 'string' && meta['capability'] !== '') {
        return meta['capability'];
    }
    const bulk = meta['bulk'];
    const action = bulk !== null && typeof bulk === 'object' ? (bulk as Record<string, unknown>)['action'] : undefined;
    const states = context[CAPABILITIES_CONTEXT_KEY];
    return typeof action === 'string' && isPlainMap(states) && Object.prototype.hasOwnProperty.call(states, action)
        ? action : undefined;
}

/**
 * The page-context key a page publishes its selection's refusals under -- the result of
 * {@link capabilityRefusals} -- beside {@link CAPABILITIES_CONTEXT_KEY}.
 */
export const CAPABILITY_REFUSALS_CONTEXT_KEY = '_capabilityRefusals';

/**
 * Per action, how many of the subjects answer `denied`, out of every subject selected; only the actions
 * at least one refuses. Undefined when none of them carries an answer. A subject without an answer is
 * counted in `of` but never in `refused`: it does not vote.
 */
export function capabilityRefusals(
    subjects: ReadonlyArray<{ readonly capabilities?: unknown; readonly capabilityReasons?: unknown }>,
): Record<string, CapabilityRefusal> | undefined {
    const answers = subjects.map(answerOf).filter((a): a is Record<string, unknown> => null !== a);
    if (0 === answers.length) {
        return undefined;
    }

    const actions = new Set<string>();
    for (const answer of answers) {
        Object.keys(answer).forEach(action => actions.add(action));
    }

    const refusals: Record<string, CapabilityRefusal> = {};
    for (const action of actions) {
        const refused = answers.filter(answer => 'denied' === stateIn(answer, action)).length;
        if (refused > 0) {
            const reasons = [...new Set(subjects
                .filter(subject => { const a = answerOf(subject); return null !== a && 'denied' === stateIn(a, action); })
                .map(subject => reasonIn(subject, action))
                .filter((text): text is string => null !== text))];
            refusals[action] = reasons.length > 0 ? { refused, of: subjects.length, reasons } : { refused, of: subjects.length };
        }
    }

    return refusals;
}

/**
 * The two context entries a page publishes for its selection, to spread into the context: the least state
 * of each action ({@link leastCapabilities}) and how many subjects refuse it ({@link capabilityRefusals}).
 */
export function capabilityContext(
    subjects: ReadonlyArray<{ readonly capabilities?: unknown; readonly capabilityReasons?: unknown }>,
): Record<string, unknown> {
    return {
        [CAPABILITIES_CONTEXT_KEY]:        leastCapabilities(subjects),
        [CAPABILITY_REFUSALS_CONTEXT_KEY]: capabilityRefusals(subjects),
    };
}

/**
 * Why a node naming a `capability` is disabled, in words: the server's sentence when it sent one (for one item, the
 * sentence alone; for several, how many refuse, then the sentence when they all share it). Without a sentence it says
 * how many of several refuse, or only that there is no access: never words of its own about one item.
 */
export function refusalPhraseOf(
    meta: Readonly<Record<string, unknown>>,
    context: Readonly<Record<string, unknown>>,
): string {
    const action = actionOfNode(meta, context);
    const refusals = context[CAPABILITY_REFUSALS_CONTEXT_KEY];
    const refusal = typeof action === 'string' && isPlainMap(refusals)
        && Object.prototype.hasOwnProperty.call(refusals, action)
        ? refusals[action] as Partial<CapabilityRefusal>
        : undefined;
    if (typeof refusal?.reasonText === 'string' && refusal.reasonText !== '') {
        return refusal.reasonText;
    }
    const refused = typeof refusal?.refused === 'number' ? refusal.refused : 0;
    const of = typeof refusal?.of === 'number' ? refusal.of : 0;
    const reasons = Array.isArray(refusal?.reasons) ? refusal.reasons.filter(r => typeof r === 'string' && '' !== r) : [];

    if (refused <= 0 || of <= 0) {
        return NO_ACCESS_REASON;
    }
    if (1 === of) {
        return reasons[0] ?? NO_ACCESS_REASON;
    }
    const count = `not allowed for ${refused} of ${of} selected items`;

    return 1 === reasons.length ? `${count}: ${reasons[0]}` : count;
}

/**
 * The state of a node that names a `capability`, under the page's context; undefined when the node names
 * none or the context carries no answer -- the node then behaves as it did before capabilities existed.
 */
export function capabilityStateOf(
    meta: Readonly<Record<string, unknown>>,
    context: Readonly<Record<string, unknown>>,
): CapabilityState | undefined {
    const action = actionOfNode(meta, context);
    if (typeof action !== 'string' || '' === action) {
        return undefined;
    }
    const states = context[CAPABILITIES_CONTEXT_KEY];
    if (!isPlainMap(states) || Object.keys(states).length === 0) {
        return undefined;
    }
    if (context[CAPABILITIES_PARTIAL_CONTEXT_KEY] === true && !Object.prototype.hasOwnProperty.call(states, action)) {
        return undefined;
    }

    return stateIn(states, action);
}

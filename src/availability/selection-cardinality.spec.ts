import { cardinalityRefusal, UNWORDED_SINGLE, lockTitle, lockWords } from './selection-cardinality';

const SELECTED = { field: '_selected', op: 'eq', value: true };

describe('an action\'s selection cardinality', () => {
    it('a single-row action is off with two or more rows selected, with its tree\'s sentence', () => {
        const edit = { action: 'edit', selection: 'single', selectionRefusalText: 'Select one group', showWhen: SELECTED };

        expect(cardinalityRefusal(edit, { _selected: true, _selectionCount: 1 })).toBeNull();
        expect(cardinalityRefusal(edit, { _selected: true, _selectionCount: 3 })).toBe('Select one group');
    });

    it('a row action that declares nothing is single (the safe default), in the kit\'s words', () => {
        expect(cardinalityRefusal({ action: 'role-grants', showWhen: SELECTED }, { _selectionCount: 2 })).toBe(UNWORDED_SINGLE);
    });

    it('a multiple-row action the kit runs per row stays on for any selection; one no selection brings is never refused', () => {
        const perRow = { selection: 'multiple', bulk: { resource: 'DELETE /api/v1/auth/groups/{id}', noun: 'group' } };
        expect(cardinalityRefusal({ action: 'delete', ...perRow, showWhen: SELECTED }, { _selectionCount: 3 })).toBeNull();
        expect(cardinalityRefusal({ action: 'reload' }, { _selectionCount: 3 })).toBeNull();
        expect(cardinalityRefusal({ action: 'create', position: 'header' }, { _selectionCount: 3 })).toBeNull();
    });

    it("a multiple without a route to run per row counts as single: the page's handler would act on one row only", () => {
        expect(cardinalityRefusal({ action: 'delete', selection: 'multiple', showWhen: SELECTED }, { _selectionCount: 3 })).toBe(UNWORDED_SINGLE);
        expect(cardinalityRefusal({ action: 'delete', selection: 'multiple', showWhen: SELECTED }, { _selectionCount: 1 })).toBeNull();
    });
});

/** A locked action says what elevating is for, in the action's own word. */
describe('the words of a lock', () => {
    it('an action named by a verb says it: Elevate to edit', () => {
        expect(lockTitle('Edit', 'needs an elevated session')).toBe('Elevate to edit');
        expect(lockTitle('Save as template', null)).toBe('Elevate to save as template');
        expect(lockWords('Delete', undefined)).toBe('Elevate to delete');
    });
    it('the server\'s sentence stays, after the name; a name that is no verb keeps the general words', () => {
        expect(lockTitle('Edit', 'Only administrators edit this.')).toBe('Edit: Only administrators edit this.');
        expect(lockTitle('Permissions', null)).toBe('Permissions: needs an elevated session');
    });
});

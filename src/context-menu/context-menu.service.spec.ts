import { TestBed } from '@angular/core/testing';
import { disablingConditions, firstDisabling } from '../availability/disabled-by';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { NaviGraphNode } from '../navi-graph/navi-graph.types';
import { ErrorHandlerService } from '../errors/error-handler.service';
import { ContextMenuItem, ContextMenuService, UNWORDED_REASON } from './context-menu.service';

/**
 * The right-click menu reads a node's `capability` as the toolbar does (capability-state.ts):
 * the same node is one declaration on two surfaces, and they must not disagree about it. The visibility
 * evaluator runs for real; only the click event is synthetic.
 */
function node(path: string, meta: Record<string, unknown>): NaviGraphNode {
    return {
        id:        path,
        path,
        title:     'Title for ' + path,
        parentId:  null,
        sortOrder: 0,
        isActive:  true,
        isVisible: true,
        meta,
        children:  [],
    } as NaviGraphNode;
}

describe('ContextMenuService capability state', () => {
    function itemsFor(record: Record<string, unknown>): ContextMenuItem[] {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        const svc = TestBed.inject(ContextMenuService);
        svc.openFromNodes(
            new MouseEvent('contextmenu', { clientX: 10, clientY: 20 }),
            [
                node('/chmod', { action: 'VfsChmod', capability: 'vfs.node.chmod' }),
                node('/open', { action: 'VfsOpen' }),
            ],
            record,
            () => undefined,
        );

        return svc.menu()?.items ?? [];
    }

    it('disables a denied item and keeps it in the menu', () => {
        const [chmod] = itemsFor({ _capabilities: { 'vfs.node.chmod': 'denied' } });

        expect(chmod.id).toBe('VfsChmod');
        expect(chmod.disabled).toBe(true);
        expect(chmod.locked).toBeUndefined();
        expect(chmod.refusal).toBe('You do not have access to do this.');
    });

    it('says on a denied item how many of the selection refuse it', () => {
        const [chmod, open] = itemsFor({
            _capabilities:       { 'vfs.node.chmod': 'denied' },
            _capabilityRefusals: { 'vfs.node.chmod': { refused: 3, of: 4 } },
        });

        expect(chmod.disabled).toBe(true);
        expect(chmod.refusal).toBe('not allowed for 3 of 4 selected items');
        expect(open.refusal).toBeUndefined();
    });

    it('locks an item allowed once elevated, and leaves it enabled', () => {
        const [chmod] = itemsFor({ _capabilities: { 'vfs.node.chmod': 'elevate' } });

        expect(chmod.disabled).toBe(false);
        expect(chmod.locked).toBe(true);
        expect(chmod.refusal).toBeUndefined();
    });

    it('leaves an allowed item, and every item naming no capability, as they were', () => {
        const [chmod, open] = itemsFor({ _capabilities: { 'vfs.node.chmod': 'allowed' } });

        expect(chmod.disabled).toBe(false);
        expect(chmod.locked).toBeUndefined();
        expect(open.disabled).toBe(false);
        expect(open.locked).toBeUndefined();
    });

    it('leaves the item as it was when the record carries no answer', () => {
        for (const record of [{}, { _capabilities: [] }]) {
            const [chmod] = itemsFor(record);

            expect(chmod.disabled).toBe(false);
            expect(chmod.locked).toBeUndefined();
        }
    });
});

describe('ContextMenuService disabled for a reason', () => {
    function itemsFor(meta: Record<string, unknown>, record: Record<string, unknown>): ContextMenuItem[] {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        const svc = TestBed.inject(ContextMenuService);
        svc.openFromNodes(new MouseEvent('contextmenu', { clientX: 10, clientY: 20 }), [node('archive', { action: 'archive', ...meta })], record, () => undefined);
        return svc.menu()?.items ?? [];
    }
    const SENTENCE = 'Archive needs All Mail shown over IMAP.';
    const ARCHIVE = { disabledWhen: { field: '_archive', op: 'eq', value: 'blocked' }, disabledReason: 'all-mail-hidden', disabledReasonText: SENTENCE };

    it('draws an item whose disabledWhen holds disabled, kept, saying the server\'s sentence as given', () => {
        const [item] = itemsFor(ARCHIVE, { _archive: 'blocked' });
        expect(item.disabled).toBe(true);
        expect(item.refusal).toBe(SENTENCE);
    });

    it('a node that gives no sentence says the one generic reason, whatever its code', () => {
        expect(itemsFor({ ...ARCHIVE, disabledReasonText: undefined }, { _archive: 'blocked' })[0].refusal).toBe(UNWORDED_REASON);
        expect(itemsFor({ ...ARCHIVE, disabledReasonText: '  ' }, { _archive: 'blocked' })[0].refusal).toBe('Not available right now');
    });

    it('leaves the item as it was while its disabledWhen does not hold', () => {
        const [item] = itemsFor(ARCHIVE, { _archive: 'can' });
        expect(item.disabled).toBe(false);
        expect(item.refusal).toBeUndefined();
    });

    // disabledBy (components contract 0.29.0): a mailbox shared read only, on Archive's node beside its own triple.
    const READ_ONLY = 'This mailbox is shared with you to read only.';
    const SHARED = { ...ARCHIVE, disabledBy: [{ when: { field: '_mailboxReadOnly', op: 'eq', value: true }, reason: 'mailbox-read-only', reasonText: READ_ONLY }] };

    it('disabledBy first: read only and Archive blocked says the read-only sentence', () => {
        const [item] = itemsFor(SHARED, { _mailboxReadOnly: true, _archive: 'blocked' });
        expect(item.disabled).toBe(true);
        expect(item.refusal).toBe(READ_ONLY);
    });

    it('then the triple: not read only, Archive blocked says its own sentence; neither holds, enabled', () => {
        expect(itemsFor(SHARED, { _mailboxReadOnly: false, _archive: 'blocked' })[0].refusal).toBe(SENTENCE);
        const [item] = itemsFor(SHARED, { _mailboxReadOnly: false, _archive: 'can' });
        expect(item.disabled).toBe(false);
        expect(item.refusal).toBeUndefined();
    });
});

/**
 * An action disabled by more than one condition (components contract 0.29.0): the same cases as the workspace
 * api-client's ("an action disabled by more than one condition"), so the admin and the app disable the same action for
 * the same reason. A mailbox shared read only, and Archive with All Mail hidden, on one node.
 */
describe('disabledBy: an action disabled by more than one condition', () => {
    const READ_ONLY = { field: '_mailboxReadOnly', operator: 'eq', value: true };
    const ARCHIVE_BLOCKED = { field: '_archiveCan', operator: 'eq', value: false };
    const ARCHIVE = {
        disabledBy: [
            'not an object',
            { reason: 'no-condition', reasonText: 'An entry without a condition' },
            { when: READ_ONLY, reason: 'mailbox-read-only', reasonText: 'This mailbox is shared with you to read only.' },
        ],
        disabledWhen: ARCHIVE_BLOCKED,
        disabledReason: 'all-mail-hidden',
        disabledReasonText: 'All Mail is hidden in this mailbox, so a message cannot be archived.',
    };
    // A plain matcher for these cases: every key of the condition's field equals the fact.
    const holds = (facts: Record<string, unknown>) => (when: Record<string, unknown>): boolean => facts[when['field'] as string] === when['value'];

    it('drops entries without a condition and non-objects; the list first, then the triple', () => {
        expect(disablingConditions(ARCHIVE).map(c => c.reason)).toEqual(['mailbox-read-only', 'all-mail-hidden']);
    });

    it('read only and Archive blocked: disabled for the read-only mailbox, with its sentence', () => {
        const hit = firstDisabling(ARCHIVE, holds({ _mailboxReadOnly: true, _archiveCan: false }));
        expect(hit?.reason).toBe('mailbox-read-only');
        expect(hit?.reasonText).toBe('This mailbox is shared with you to read only.');
    });

    it('not read only, Archive blocked: disabled for all-mail-hidden, with its sentence', () => {
        const hit = firstDisabling(ARCHIVE, holds({ _mailboxReadOnly: false, _archiveCan: false }));
        expect(hit?.reason).toBe('all-mail-hidden');
        expect(hit?.reasonText).toBe('All Mail is hidden in this mailbox, so a message cannot be archived.');
    });

    it('not read only, Archive can: not disabled', () => {
        expect(firstDisabling(ARCHIVE, holds({ _mailboxReadOnly: false, _archiveCan: true }))).toBeNull();
    });

    it('a node with the triple only behaves as before, its sentence null when it gives none', () => {
        const triple = { disabledWhen: ARCHIVE_BLOCKED, disabledReason: 'all-mail-hidden' };
        const hit = firstDisabling(triple, holds({ _archiveCan: false }));
        expect(hit?.reason).toBe('all-mail-hidden');
        expect(hit?.reasonText).toBeNull();
        expect(firstDisabling(triple, holds({ _archiveCan: true }))).toBeNull();
    });

    it('a node with no condition at all has none: its static disabled is the caller\'s', () => {
        expect(disablingConditions({ disabled: true })).toEqual([]);
    });
});

describe('ContextMenuService: a node with children is a submenu', () => {
    const DENIED = 'You do not have permission to do this here.';
    const refused = { disabledWhen: { field: '_canWrite', op: 'eq', value: false }, disabledReasonText: DENIED };
    const kinds = (...ids: string[]) => ids.map((id) => ({
        ...node('/new/' + id, { action: 'new-file', kind: id, ...refused, showWhen: { field: '_creatable', op: 'cn', value: id } }),
        title: id,
    } as NaviGraphNode));
    function itemsFor(record: Record<string, unknown>, children: NaviGraphNode[]): ContextMenuItem[] {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        const svc = TestBed.inject(ContextMenuService);
        svc.openFromNodes(
            new MouseEvent('contextmenu', { clientX: 10, clientY: 20 }),
            [
                node('/upload', { action: 'upload', ...refused }),
                node('/new-folder', { action: 'VfsNewFolder', ...refused }),
                { ...node('/new', { action: 'new', ...refused }), title: 'New', children } as NaviGraphNode,
            ],
            record,
            () => undefined,
        );
        return svc.menu()?.items ?? [];
    }

    it('its shown children are the submenu, in order, each with its own state', () => {
        const items = itemsFor({ _canWrite: true, _creatable: ['txt', 'docx'] }, kinds('txt', 'docx', 'xlsx'));
        expect(items.map(i => i.id)).toEqual(['upload', 'VfsNewFolder', 'new']);
        expect(items[2].children?.map(c => c.label)).toEqual(['txt', 'docx']);
        // Each entry by its node's path: the kinds share the action new-file.
        expect(items[2].children?.map(c => c.id)).toEqual(['/new/txt', '/new/docx']);
        expect(items[2].disabled).toBe(false);
    });

    it('in a read-only folder the item and its entries stay, disabled with the server\'s reason', () => {
        const [, , item] = itemsFor({ _canWrite: false, _creatable: ['txt'] }, kinds('txt'));
        expect(item).toEqual(expect.objectContaining({ disabled: true, refusal: DENIED }));
        expect(item.children?.[0]).toEqual(expect.objectContaining({ disabled: true, refusal: DENIED }));
    });

    it('with no child shown the item is left out, never an empty submenu', () => {
        const items = itemsFor({ _canWrite: true, _creatable: [] }, kinds('txt', 'docx'));
        expect(items.map(i => i.id)).toEqual(['upload', 'VfsNewFolder']);
    });
});

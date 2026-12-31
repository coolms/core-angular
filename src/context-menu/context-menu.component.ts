import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    ViewChild,
    computed,
    effect,
    inject,
    signal,
    untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ContextMenuService, type ContextMenuFocus, type ContextMenuItem } from './context-menu.service';
import { EscCoordinatorService } from '../esc-coordinator/esc-coordinator.service';
import { KeyboardScopeService } from '../keyboard-scope/keyboard-scope.service';
import { lockTitle, lockWords } from '../availability/selection-cardinality';

/**
 * Generic right-click context menu rendered at a fixed screen position.
 *
 * Included once in AdminLayoutComponent so it floats above all content.
 * Populated via ContextMenuService.open() or ContextMenuService.openFromNodes().
 *
 * Touch devices: the action column is restored via @media (hover: none) CSS
 * in the datagrid, so this menu is not needed there.
 */
@Component({
    selector: 'coolms-context-menu',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet],
    template: `
        @if (svc.menu(); as ctx) {
            <!-- Invisible backdrop: click or right-click outside closes the menu -->
            <div class="ctx-backdrop"
                 (click)="svc.close()"
                 (contextmenu)="$event.preventDefault(); svc.close()"></div>

            <div #menuEl class="ctx-menu"
                 role="menu"
                 [attr.aria-label]="ctx.label ?? null"
                 [style.left.px]="ctx.x"
                 [style.top.px]="ctx.y"
                 (click)="$event.stopPropagation()"
                 (keydown)="onKeydown($event)">

                <!-- One reason shared by every refused item: said once, here; the items are only dimmed. -->
                @if (sharedRefusal(); as said) {
                    <div class="ctx-reason" role="note">{{ said }}</div>
                }

                @for (item of ctx.items; track item.id) {
                    @if (item.divider) {
                        <hr class="ctx-sep" role="separator">
                    } @else {
                        <div class="ctx-row" (mouseenter)="hover(item)">
                            <ng-container [ngTemplateOutlet]="entry" [ngTemplateOutletContext]="{ $implicit: item, top: true }" />
                            @if (item.children && openSub() === item.id) {
                                <div class="ctx-menu ctx-submenu" role="menu" [attr.aria-label]="item.label">
                                    @for (child of item.children; track child.id) {
                                        @if (child.divider) {
                                            <hr class="ctx-sep" role="separator">
                                        } @else {
                                            <ng-container [ngTemplateOutlet]="entry" [ngTemplateOutletContext]="{ $implicit: child, top: false }" />
                                        }
                                    }
                                </div>
                            }
                        </div>
                    }
                }

                <ng-template #entry let-item let-top="top">
                    <button class="ctx-item"
                            [attr.role]="item.checked === undefined ? 'menuitem' : 'menuitemradio'"
                            [attr.aria-checked]="item.checked ?? null"
                            tabindex="-1"
                            [class.ctx-item--danger]="item.danger"
                            [class.ctx-item--locked]="item.locked"
                            [class.ctx-item--parent]="item.children"
                            [attr.aria-haspopup]="item.children ? 'menu' : null"
                            [attr.aria-expanded]="item.children ? openSub() === item.id : null"
                            [disabled]="item.disabled ?? false"
                            [attr.title]="item.locked ? lockTitle(item.label ?? '', item.lockReason)
                                : (item.refusal ? item.label + ': ' + item.refusal : null)"
                            (click)="choose(item, top)">
                        @if (item.checked !== undefined) {
                            <i class="bi ctx-icon ctx-check" [class.bi-check-lg]="item.checked" aria-hidden="true"></i>
                        }
                        @if (item.icon) {
                            <i class="bi ctx-icon" [class]="'bi-' + item.icon"></i>
                        }
                        <span class="ctx-text">
                            <span class="ctx-label">{{ item.label }}</span>
                            <!-- Reasons that differ: each under its own item, the label kept on one line. -->
                            @if (!item.locked && item.refusal && sharedRefusal() === null) {
                                <span class="ctx-reason-line">{{ item.refusal }}</span>
                            }
                        </span>
                        @if (item.locked) {
                            <i class="bi bi-lock-fill ctx-lock" aria-hidden="true"></i>
                            <span class="ctx-sr"> ({{ lockWords(item.label ?? '', item.lockReason) }})</span>
                        } @else if (item.refusal && sharedRefusal() !== null) {
                            <span class="ctx-sr"> ({{ item.refusal }})</span>
                        }
                        @if (item.children) {
                            <i class="bi bi-chevron-right ctx-caret" aria-hidden="true"></i>
                        }
                    </button>
                </ng-template>

                @if (ctx.items.length === 0) {
                    <div class="ctx-empty">No actions available</div>
                }
            </div>
        }
    `,
    styles: [`
        .ctx-backdrop {
            position: fixed;
            inset: 0;
            z-index: 9998;
        }
        .ctx-menu {
            position: fixed;
            z-index: 9999;
            background: var(--cms-surface);
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius-lg, 10px);
            box-shadow: 0 8px 24px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06);
            min-width: 160px;
            padding: 4px 0;
            animation: ctx-appear 80ms ease;
        }
        @keyframes ctx-appear {
            from { opacity: 0; transform: scale(.97) translateY(-4px); }
            to   { opacity: 1; transform: scale(1)  translateY(0); }
        }
        .ctx-sep {
            margin: 4px 0;
            border-color: var(--cms-border, #e5e7eb);
        }
        .ctx-item {
            display: flex;
            align-items: center;
            gap: 10px;
            width: 100%;
            padding: 8px 16px;
            background: none;
            border: none;
            text-align: left;
            font-size: .875rem;
            cursor: pointer;
            color: var(--cms-text, #111827);
            transition: background 80ms;
            white-space: nowrap;
        }
        .ctx-item:hover { background: var(--cms-border-light, #f0f2f5); }
        .ctx-item:disabled { cursor: default; }
        /* A refused item is dimmed, its reason (on its second line) kept legible. */
        .ctx-item:disabled > .ctx-icon, .ctx-item:disabled .ctx-label, .ctx-item:disabled > .ctx-caret { opacity: .45; }
        .ctx-text { display: flex; flex-direction: column; min-width: 0; }
        .ctx-label { white-space: nowrap; }
        .ctx-reason-line {
            white-space: normal;
            max-width: 280px;
            font-size: .8125rem;
            line-height: 1.35;
            color: var(--cms-text-secondary, #525a66);
        }
        /* One reason for every refused item: once, at the top of the menu, as large as the items it explains. */
        .ctx-reason {
            max-width: 296px;
            padding: 8px 16px;
            margin-bottom: 4px;
            border-bottom: 1px solid var(--cms-border, #e5e7eb);
            white-space: normal;
            font-size: .875rem;
            line-height: 1.4;
            color: var(--cms-text-secondary, #525a66);
        }
        .ctx-item--danger { color: var(--cms-danger, #b91c1c); }
        .ctx-item--danger:hover { background: var(--cms-danger-light); }
        .ctx-icon {
            width: 16px;
            text-align: center;
            font-size: .875rem;
            flex-shrink: 0;
            color: var(--cms-text-muted, #4b5563);
        }
        .ctx-item--danger .ctx-icon { color: inherit; }
        /* Allowed once elevated: the lock sits at the item's far end. */
        .ctx-lock {
            margin-left: auto;
            font-size: .75rem;
            color: var(--cms-text-muted, #4b5563);
        }
        /* The lock's meaning, for a screen reader only. */
        .ctx-sr {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }
        /* A submenu opens beside its item, at the item's top. */
        .ctx-row { position: relative; }
        .ctx-submenu { position: absolute; left: 100%; top: -5px; margin-left: 2px; }
        .ctx-caret { margin-left: auto; font-size: .625rem; color: var(--cms-text-muted, #4b5563); }
        .ctx-empty {
            padding: 10px 16px;
            font-size: .8125rem;
            color: var(--cms-text-muted, #4b5563);
        }
    `],
})
export class ContextMenuComponent {
    protected readonly lockTitle = lockTitle;
    protected readonly lockWords = lockWords;

    protected readonly svc = inject(ContextMenuService);
    private readonly esc = inject(EscCoordinatorService);
    private readonly keyboardScope = inject(KeyboardScopeService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    @ViewChild('menuEl') menuElRef?: ElementRef<HTMLElement>;

    /** The open menu's items once its first focus is given. */
    private focusedItems: ContextMenuItem[] | null = null;

    /** The item whose submenu is open, if one is. */
    protected readonly openSub = signal<string | null>(null);

    /**
     * The one reason every refused item of the menu shares, said once at its top; null when none is refused, when one
     * refused item gives no reason, or when the reasons differ (each is then said under its own item). A locked item
     * (allowed once elevated) is not refused.
     */
    protected readonly sharedRefusal = computed<string | null>(() => sharedRefusalOf(this.svc.menu()?.items ?? []));

    /** A press: an item with children opens its submenu (focus on its first enabled entry); any other acts and closes. */
    protected choose(item: ContextMenuItem, top: boolean): void {
        if (top && item.children) {
            this.open(item.id);
            return;
        }
        this.svc.menu()?.onAction(item.id);
        this.svc.close();
    }

    /** The pointer on a row: its submenu opens, another row's closes. */
    protected hover(item: ContextMenuItem): void {
        this.openSub.set(item.children && !item.disabled ? item.id : null);
    }

    private open(id: string): void {
        this.openSub.set(id);
        setTimeout(() => this.subItems()[0]?.focus());
    }

    constructor() {
        // Post-render placement: measure the actual menu rect. A menu with no room below opens above its button
        // (or above the pointer); with no room at the end, it ends at the button's end (or at the pointer). Only a
        // menu that fits neither way is shifted back inside the window.
        effect(() => {
            if (!this.svc.menu()) {
                this.openSub.set(null);
                this.focusedItems = null;
                return;
            }
            setTimeout(() => {
                const el = this.menuElRef?.nativeElement;
                const m = this.svc.menu();
                if (!el || !m) return;
                // The layout size, exactly: the menu opens with a scale animation, so the drawn rect is divided by the
                // current scale (offsetWidth would round to whole pixels).
                const drawn = el.getBoundingClientRect();
                const transform = getComputedStyle(el).transform;
                const m2d = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform) : null;
                const width = m2d !== null && m2d.a > 0 ? drawn.width / m2d.a : drawn.width;
                const height = m2d !== null && m2d.d > 0 ? drawn.height / m2d.d : drawn.height;
                const margin = 8;
                const opener = m.opener?.getBoundingClientRect();
                const above = (opener ? opener.top - 4 : m.y) - height;
                const before = (opener ? opener.right : m.x) - width;
                const newX = m.x + width + margin > window.innerWidth
                    ? (before >= margin ? before : Math.max(0, window.innerWidth - width - margin))
                    : m.x;
                const newY = m.y + height + margin > window.innerHeight
                    ? (above >= margin ? above : Math.max(0, window.innerHeight - height - margin))
                    : m.y;
                this.svc.setPosition(newX, newY);
                // Once per opening: the menu moved into the window keeps the focus where the keys have taken it.
                if (m.focus && this.focusedItems !== m.items) {
                    this.focusedItems = m.items;
                    this.focusTarget(m.focus)?.focus();
                }
            });
        });

        // Phase E3 ( section 3): register the menu-close ESC handler
        // only while a menu is actually open. Pushes onto the
        // EscCoordinator stack on open; pops on close. When the
        // Document Properties panel is also open, the menu's handler
        // registers LATER (open is user-driven, panel is already
        // open) -> LIFO fires it first -> menu closes, panel stays.
        // Fixes #4.8 double-close.
        effect((onCleanup) => {
            if (!this.svc.menu()) {
                return;
            }
            const unregister = this.esc.register(() => {
                this.svc.close();
                return true;
            });
            // While the menu is open it is the topmost surface: no shortcut of the view under it fires (Del on the
            // file manager's selection, say). ESC above still reaches it.
            const dropLayer = this.keyboardScope.pushLayer(this.host.nativeElement);
            // The menu never floats detached from where it was opened. Opened from a button, it follows the button on
            // a scroll or a resize (placed again, flipped again where needed), and closes once the button has left
            // the window or the page. Opened at the pointer, it has nothing to follow: a scroll under it or a resize
            // closes it. A scroll inside the menu (a long one) changes nothing.
            const opener = untracked(() => this.svc.menu())?.opener ?? null;
            const inWindow = (r: DOMRect): boolean =>
                r.bottom >= 0 && r.top <= window.innerHeight && r.right >= 0 && r.left <= window.innerWidth;
            // Leaving the window means it was in it when the menu opened.
            const openedInWindow = opener !== null && inWindow(opener.getBoundingClientRect());
            const follow = (): void => {
                if (opener === null || !opener.isConnected) {
                    this.svc.close();
                    return;
                }
                const r = opener.getBoundingClientRect();
                if (openedInWindow && !inWindow(r)) {
                    this.svc.close();
                    return;
                }
                this.svc.setPosition(r.left, r.bottom + 4);
            };
            const onScroll = (event: Event): void => {
                const target = event.target;
                if (target instanceof Node && this.menuElRef?.nativeElement.contains(target)) return;
                follow();
            };
            const onResize = (): void => follow();
            document.addEventListener('scroll', onScroll, true);
            window.addEventListener('resize', onResize);
            onCleanup(() => {
                unregister();
                dropLayer();
                document.removeEventListener('scroll', onScroll, true);
                window.removeEventListener('resize', onResize);
            });
        });
    }

    /** The menu's own enabled items, in order (a submenu's not among them): what Up, Down, Home and End move between. */
    private items(): HTMLButtonElement[] {
        const el = this.menuElRef?.nativeElement;

        return el ? Array.from(el.querySelectorAll<HTMLButtonElement>(':scope > .ctx-row > .ctx-item:not(:disabled)')) : [];
    }

    /** The item to focus on opening. */
    private focusTarget(focus: ContextMenuFocus): HTMLButtonElement | undefined {
        const items = this.items();
        if (focus === 'last') return items[items.length - 1];
        return (focus === 'checked' ? items.find(i => i.getAttribute('aria-checked') === 'true') : undefined) ?? items[0];
    }

    /** The open submenu's enabled items, in order. */
    private subItems(): HTMLButtonElement[] {
        const el = this.menuElRef?.nativeElement;

        return el ? Array.from(el.querySelectorAll<HTMLButtonElement>('.ctx-submenu .ctx-item:not(:disabled)')) : [];
    }

    /**
     * Up and Down move between the items of the level the focus is in, Home and End to its first and last; Right or
     * Enter on an item with a submenu opens it, Left closes it back to its item; Tab closes the menu.
     */
    protected onKeydown(event: KeyboardEvent): void {
        if (event.key === 'Tab') {
            this.svc.close();
            return;
        }
        const active = document.activeElement as HTMLButtonElement | null;
        const inSub = !!active?.closest('.ctx-submenu');
        if (inSub && event.key === 'ArrowLeft') {
            event.preventDefault();
            const parent = active?.closest('.ctx-row')?.querySelector<HTMLButtonElement>(':scope > .ctx-item');
            this.openSub.set(null);
            parent?.focus();
            return;
        }
        if (!inSub && (event.key === 'ArrowRight' || event.key === 'Enter') && active?.getAttribute('aria-haspopup') === 'menu') {
            event.preventDefault();
            // The rows are the menu's items without its separators, in order.
            const row = active.closest('.ctx-row');
            const index = row ? Array.from(this.menuElRef?.nativeElement.querySelectorAll(':scope > .ctx-row') ?? []).indexOf(row) : -1;
            const target = index >= 0 ? (this.svc.menu()?.items ?? []).filter(i => !i.divider)[index] : undefined;
            if (target?.children) this.open(target.id);
            return;
        }
        const items = inSub ? this.subItems() : this.items();
        if (items.length === 0) return;
        const at = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'ArrowDown' ? (at + 1) % items.length
            : event.key === 'ArrowUp' ? (at <= 0 ? items.length - 1 : at - 1)
            : event.key === 'Home' ? 0
            : event.key === 'End' ? items.length - 1
            : null;
        if (next === null) return;
        event.preventDefault();
        items[next].focus();
    }
}

/** The reason every refused item (disabled, not locked, not a divider) gives, when two or more give the same one; a lone reason stays under its item. */
export function sharedRefusalOf(items: readonly ContextMenuItem[]): string | null {
    const refused = items.filter(i => !i.divider && i.disabled === true && i.locked !== true);
    if (refused.length < 2) return null;
    const first = refused[0].refusal;
    if (first === undefined || first.trim() === '') return null;
    return refused.every(i => i.refusal === first) ? first : null;
}

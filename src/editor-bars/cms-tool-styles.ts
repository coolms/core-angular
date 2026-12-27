/**
 * How a tool of an editor looks, wherever it stands (see `cms-toolbar-row` for the classes). Both the row and the tabs over
 * it bring these: Angular takes a component's styles away with the last one of its kind, and a panel beside the page may
 * hold tools while the row is hidden. The two bring the same text, so the page has it once.
 */
export const CMS_TOOL_STYLES = `
        .cms-tool, .cms-tool-field, .cms-tool-colour {
            box-sizing: border-box;
            flex: none;
            height: 28px;
            border: 1px solid var(--cms-border);
            border-radius: var(--cms-radius-sm);
            font: inherit;
        }
        .cms-tool {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: var(--cms-space-1);
            min-width: 28px;
            padding: 0;
            border-color: transparent;
            background: transparent;
            color: var(--cms-text-secondary);
            font-size: .875rem;
            line-height: 1;
            white-space: nowrap;
            cursor: pointer;
            transition: background .1s, color .1s, border-color .1s;
        }
        .cms-tool--words { padding: 0 6px; font-size: .8125rem; }
        .cms-tool:hover:not(:disabled) { background: var(--cms-border-light); color: var(--cms-text); }
        .cms-tool:is(.cms-tool--on, [aria-pressed="true"], [aria-expanded="true"]) {
            border-color: var(--cms-selected);
            background: var(--cms-selected-light);
            color: var(--cms-selected-text);
        }
        .cms-tool-field {
            padding: 0 4px;
            background: var(--cms-input-bg);
            color: var(--cms-text);
            font-size: .8125rem;
        }
        /* A browser draws a colour input as tall as it likes: stripped back to the colour. */
        .cms-tool-colour { width: 28px; padding: 0; background: none; cursor: pointer; }
        .cms-tool-colour::-webkit-color-swatch-wrapper { padding: 2px; }
        .cms-tool-colour::-webkit-color-swatch { border: 0; border-radius: 2px; }
        :is(.cms-tool, .cms-tool-field, .cms-tool-colour):disabled { opacity: .45; cursor: not-allowed; }
        /* Inside the edge: the row cuts off what stands over it. */
        :is(.cms-tool, .cms-tool-field, .cms-tool-colour):focus-visible { outline: 2px solid var(--cms-focus-ring); outline-offset: -2px; }
`;

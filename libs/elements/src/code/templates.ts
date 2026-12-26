import { html, nothing, type TemplateResult } from "lit";
import { join } from "lit/directives/join.js";
import type { ThemedToken } from "shiki/core";

import "../copy/copy-element";
import type { CopyEventDetail } from "../copy/copy-element";
import { isLineInRanges, type LineRanges } from "./line-ranges";

/** A rendered line: highlighted tokens, or plain text while/if not highlighted. */
export type CodeLine = readonly ThemedToken[] | string;

const enum FontStyle {
  Italic = 1,
  Bold = 2,
  Underline = 4,
  Strikethrough = 8,
}

function tokenStyle(token: ThemedToken): string {
  const style = token.color ? [`color:${token.color}`] : [];
  const flags = token.fontStyle ?? 0;

  if (flags > 0) {
    if (flags & FontStyle.Italic) style.push("font-style:italic");

    if (flags & FontStyle.Bold) style.push("font-weight:bold");

    const decorations = [
      flags & FontStyle.Underline ? "underline" : "",
      flags & FontStyle.Strikethrough ? "line-through" : "",
    ].filter(Boolean);

    if (decorations.length) style.push(`text-decoration:${decorations.join(" ")}`);
  }

  return style.join(";");
}

function renderLineContent(line: CodeLine): unknown {
  if (typeof line === "string") return line;

  return line.map(token => html`<span style=${tokenStyle(token)}>${token.content}</span>`);
}

/** `variant="inline"`: a single `<code>`; lines are re-joined with `\n`. */
export function renderInline(lines: readonly CodeLine[]): TemplateResult {
  return html`<code part="code" class="inline">${join(lines.map(renderLineContent), "\n")}</code>`;
}

export interface BlockOptions {
  lines: readonly CodeLine[];
  lineNumbers: boolean;
  lineStart: number;
  highlightedLines: LineRanges;
  copyable: boolean;
  /** Whether there is a label, from the property or the slot: it puts a header above the code. */
  labelled: boolean;
  /** The label's text, shown while its slot is empty. */
  label: string;
  /** The source the copy button copies. */
  source: string;
  onCopied: (event: CustomEvent<CopyEventDetail>) => void;
}

/** `variant="block"`: `<pre><code>` with one block-level `.line` per source line, below a header when labelled. */
export function renderBlock(options: BlockOptions): TemplateResult {
  const { lines, lineNumbers, lineStart, highlightedLines } = options;
  const lastLine = lineStart + lines.length - 1;
  const gutter = Math.max(String(lineStart).length, String(lastLine).length);
  const codeStyle = `counter-reset:tp-code-line ${lineStart - 1};--_tp-code-gutter:${gutter}ch`;
  // Whitespace inside <pre> is significant: keep these templates on one line.
  const rendered = lines.map((line, index) => {
    const highlighted = isLineInRanges(highlightedLines, lineStart + index);

    return html`<span part=${highlighted ? "line highlighted-line" : "line"} class="line" ?data-highlighted=${highlighted}>${renderLineContent(line)}</span>`;
  });
  const pre = html`<pre part="pre" class=${lineNumbers ? "block numbered" : "block"}><code part="code" style=${codeStyle}>${rendered}</code></pre>`;
  const copyButton = options.copyable ? renderCopyButton(options.source, options.onCopied) : nothing;

  return options.labelled ? renderLabelled(options.label, pre, copyButton) : html`${pre}${copyButton}`;
}

/** The code as a figure named by its label, with the copy button in the header. */
function renderLabelled(label: string, pre: TemplateResult, copyButton: unknown): TemplateResult {
  return html`<figure class="figure" aria-labelledby="label"><figcaption part="header" class="header"><div part="label" class="label" id="label"><slot name="label">${label}</slot></div>${copyButton}</figcaption>${pre}</figure>`;
}

function renderCopyButton(source: string, onCopied: BlockOptions["onCopied"]): TemplateResult {
  return html`<tp-copy part="copy-button" class="copy" label="Copy code" .value=${source} @tp-copy=${onCopied}></tp-copy>`;
}

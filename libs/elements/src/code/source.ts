import type { CodeVariant } from "./types";

/**
 * Reads the raw source of a `<tp-code>` host from its light DOM.
 *
 * - A direct `<template>` child wins: its serialized `innerHTML` is used, so
 *   authors can embed HTML samples without escaping `<` / `&`.
 * - Otherwise the host's text is used, without what is in its `label` slot. With
 *   `<pre>` children only theirs: the whitespace around them is the page's layout.
 */
export function readSource(host: Element): string {
  const template = host.querySelector(":scope > template");

  if (template) return template.innerHTML;

  // Comments (Angular leaves some between the nodes it renders) are not text.
  const nodes = Array.from(host.childNodes).filter(node => node.nodeType !== Node.COMMENT_NODE && !isLabel(node));
  const pres = nodes.filter(node => node instanceof HTMLPreElement);

  return (pres.length ? pres : nodes).map(node => node.textContent ?? "").join("");
}

/** Whether a direct child of the host fills its `label` slot. */
export function hasSlottedLabel(host: Element): boolean {
  return Array.from(host.children).some(isLabel);
}

function isLabel(node: Node): boolean {
  return node instanceof Element && node.slot === "label";
}

/**
 * Normalizes raw source for display.
 *
 * - Line endings become `\n`.
 * - `inline`: surrounding whitespace is trimmed.
 * - `block`: leading/trailing blank lines are removed and the common
 *   indentation is stripped (see {@link dedent}).
 */
export function normalizeSource(raw: string, variant: CodeVariant): string {
  const source = raw.replace(/\r\n?/g, "\n");

  return variant === "block" ? dedent(source) : source.trim();
}

/**
 * Removes leading/trailing blank lines and the indentation shared by every
 * non-blank line. Tabs and spaces both count as one indentation character.
 */
export function dedent(source: string): string {
  const lines = source.split("\n");

  while (lines.length && isBlank(lines[0])) lines.shift();

  while (lines.length && isBlank(lines[lines.length - 1])) lines.pop();

  const indent = lines
    .filter(line => !isBlank(line))
    .reduce((min, line) => Math.min(min, line.match(/^[ \t]*/)![0].length), Infinity);

  if (!Number.isFinite(indent) || indent === 0) return lines.join("\n");

  return lines.map(line => line.slice(Math.min(indent, line.length))).join("\n");
}

function isBlank(line: string): boolean {
  return line.trim() === "";
}

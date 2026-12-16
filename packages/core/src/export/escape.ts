/** Collapse every whitespace run (incl. newlines) to one space, so text stays on its line. */
export const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** {@link escapeMarkdown} without the trim, for pieces of a longer line. */
export const escapeInline = (text: string): string =>
  text.replace(/\s+/g, ' ').replace(/[\\`*_[\]()#>|<~!&]/g, '\\$&');

/**
 * User or caption text → literal Markdown. Newlines fold first, so the text never starts a line
 * (no list/heading/quote markers), then every inline control character is backslash-escaped.
 * @example escapeMarkdown('[x](y)') // '\\[x\\]\\(y\\)'
 */
export const escapeMarkdown = (text: string): string => escapeInline(text).trim();

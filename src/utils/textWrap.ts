// Line breaking for text drawn on a canvas, where the browser does no
// wrapping. Pure logic: the caller says how wide a piece of text is.

export type Measure = (text: string) => number;

/**
 * Cuts one word into pieces that each fit maxWidth (a pasted link has no
 * spaces to break at). A word that fits comes back whole; a single character
 * wider than maxWidth still gets its own piece, so this always ends.
 */
export function breakWord(word: string, maxWidth: number, measure: Measure): string[] {
  if (measure(word) <= maxWidth) return [word];
  const chars = Array.from(word); // keeps emoji and other multi-unit characters whole
  const pieces: string[] = [];
  let piece = "";
  for (const ch of chars) {
    if (piece && measure(piece + ch) > maxWidth) {
      pieces.push(piece);
      piece = ch;
    } else {
      piece += ch;
    }
  }
  if (piece) pieces.push(piece);
  return pieces;
}

/** Splits text into lines that fit maxWidth, breaking only too-long words. */
export function wrapText(text: string, maxWidth: number, measure: Measure): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    for (const piece of breakWord(word, maxWidth, measure)) {
      const test = line ? `${line} ${piece}` : piece;
      if (!line || measure(test) <= maxWidth) {
        line = test;
      } else {
        lines.push(line);
        line = piece;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

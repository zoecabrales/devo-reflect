// Fits the reader's title ("1 Thessalonians 5") into the space beside the
// header buttons without breaking a word in two on narrow phones.

const MAX_SIZE = 17;
/** Below this, a book's number may go on its own line ("1 / Thessalonians"). */
const MIN_GLUED_SIZE = 13;
const MIN_SIZE = 12;
/** Average letter width in the title font, as a share of the font size. */
const LETTER_WIDTH = 0.52;
const LETTER_SPACING = 0.4;

/** The largest size at which the longest piece fits on one line. */
function sizeFor(pieces: string[], width: number): number {
  const letters = Math.max(...pieces.map((p) => p.length));
  return Math.floor((width / letters - LETTER_SPACING) / LETTER_WIDTH);
}

/**
 * The text and font size for a title `width` points wide (0 = not measured
 * yet). A leading book number stays with its name when there is room.
 */
export function fitHeaderTitle(title: string, width: number) {
  if (width <= 0) return { text: title, fontSize: MAX_SIZE };
  // A non-breaking space between "1" and "Thessalonians"
  const glued = title.replace(/^(\d) /, "$1 ");
  const gluedSize = sizeFor(glued.split(" "), width);
  if (gluedSize >= MIN_GLUED_SIZE) {
    return { text: glued, fontSize: Math.min(gluedSize, MAX_SIZE) };
  }
  const size = sizeFor(title.split(" "), width);
  return {
    text: title,
    fontSize: Math.max(MIN_SIZE, Math.min(size, MAX_SIZE)),
  };
}

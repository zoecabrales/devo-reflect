// The reader's text size and line spacing: the choices and how they scale the
// verse text. Saved on the device (see features/bible/useReaderText.ts).

export const TEXT_SIZES = [
  { scale: 0.875, label: "Small" },
  { scale: 1, label: "Default" },
  { scale: 1.15, label: "Large" },
  { scale: 1.3, label: "Larger" },
  { scale: 1.5, label: "Largest" },
] as const;

export const LINE_SPACINGS = {
  compact: { factor: 0.9, label: "Compact" },
  normal: { factor: 1, label: "Normal" },
  relaxed: { factor: 1.15, label: "Relaxed" },
} as const;

export type LineSpacing = keyof typeof LINE_SPACINGS;

export interface ReaderText {
  /** Position in TEXT_SIZES. */
  size: number;
  spacing: LineSpacing;
}

export const DEFAULT_READER_TEXT: ReaderText = { size: 1, spacing: "normal" };

/** The saved setting; anything missing or unknown falls back to the default. */
export function parseReaderText(raw: string | null): ReaderText {
  let saved: Partial<ReaderText> = {};
  try {
    saved = JSON.parse(raw ?? "{}") ?? {};
  } catch {
    // Damaged: use the defaults
  }
  const { size, spacing } = saved;
  return {
    size:
      Number.isInteger(size) && TEXT_SIZES[size as number]
        ? (size as number)
        : DEFAULT_READER_TEXT.size,
    spacing:
      spacing && Object.keys(LINE_SPACINGS).includes(spacing)
        ? spacing
        : DEFAULT_READER_TEXT.spacing,
  };
}

/** Verse text sizes, from the ones the screen uses at the default setting. */
export function readerTextStyle(
  setting: ReaderText,
  base: { fontSize: number; lineHeight: number },
) {
  const { scale } = TEXT_SIZES[setting.size];
  return {
    fontSize: Math.round(base.fontSize * scale),
    lineHeight: Math.round(
      base.lineHeight * scale * LINE_SPACINGS[setting.spacing].factor,
    ),
  };
}

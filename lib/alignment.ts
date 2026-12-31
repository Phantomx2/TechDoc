import Image from "@tiptap/extension-image";

export const TEXT_ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export type TextAlignment = (typeof TEXT_ALIGNMENTS)[number];

export const MEDIA_ALIGNMENTS = ["left", "center", "right"] as const;
export type MediaAlignment = (typeof MEDIA_ALIGNMENTS)[number];

export function parseMediaAlignment(value: string | null | undefined): MediaAlignment | null {
  return value && (MEDIA_ALIGNMENTS as readonly string[]).includes(value)
    ? (value as MediaAlignment)
    : null;
}

/**
 * Block images cannot be aligned with `text-align: ...` (that only positions
 * inline content inside a block). They carry their own `data-align` attribute
 * instead, which the stylesheet maps to auto left/right margins.
 */
export const AlignedImage = Image.extend({
  addAttributes() {
    return {
      ...(this.parent?.() || {}),
      textAlign: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          parseMediaAlignment(element.getAttribute("data-align")),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.textAlign ? { "data-align": attributes.textAlign } : {},
      },
    };
  },
});

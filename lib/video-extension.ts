import { Node } from "@tiptap/core";
import { parseMediaAlignment } from "./alignment";

/**
 * Block node for uploaded videos. Rendered as a native <video> element with
 * controls; the file itself is served by /api/media/<filename>.
 */
export const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => element.getAttribute("src"),
      },
      poster: {
        default: null,
        parseHTML: (element) => element.getAttribute("poster"),
      },
      textAlign: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          parseMediaAlignment(element.getAttribute("data-align")),
      },
    };
  },

  parseHTML() {
    return [{ tag: "video[src]" }];
  },

  renderHTML({ node }) {
    const attrs: Record<string, string> = {
      controls: "",
      preload: "metadata",
      playsinline: "",
    };
    if (node.attrs.src) attrs.src = String(node.attrs.src);
    if (node.attrs.poster) attrs.poster = String(node.attrs.poster);
    if (node.attrs.textAlign) attrs["data-align"] = String(node.attrs.textAlign);
    return ["video", attrs];
  },
});

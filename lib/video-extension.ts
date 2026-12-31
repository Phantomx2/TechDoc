import { Node } from "@tiptap/core";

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
    return ["video", attrs];
  },
});

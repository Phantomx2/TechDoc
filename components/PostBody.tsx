"use client";

import { useEffect, useRef } from "react";
import hljs from "@/lib/highlight-client";
import { languageLabel, normalizeCodeLanguage } from "@/lib/code-languages";

export default function PostBody({ html }: { html: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    root.querySelectorAll<HTMLElement>("pre > code").forEach((code) => {
      const pre = code.parentElement;
      if (!pre) return;

      const languageClass = Array.from(code.classList).find((name) =>
        name.startsWith("language-")
      );
      const language = normalizeCodeLanguage(
        languageClass ? languageClass.slice("language-".length) : null
      );

      pre.dataset.lang = languageLabel(language);
      // Replace fence aliases (c++, c#, py, …) with the registered language id so
      // highlight.js recognises the block from the element's own class list.
      code.classList.remove(...Array.from(code.classList).filter((name) => name.startsWith("language-")));
      code.classList.add(`language-${language}`, "hljs");

      if (language !== "plaintext" && hljs.getLanguage(language)) {
        try {
          hljs.highlightElement(code);
        } catch {
          // Leave the block as plain text if highlighting fails.
        }
      }
    });
  }, [html]);

  return (
    <div
      ref={containerRef}
      className="post-body"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

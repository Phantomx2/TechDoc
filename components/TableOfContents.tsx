import type { TocEntry } from "@/lib/toc";

export default function TableOfContents({ entries }: { entries: TocEntry[] }) {
  if (entries.length === 0) return null;
  const minLevel = Math.min(...entries.map((entry) => entry.level));

  return (
    <nav className="toc" aria-label="Table of contents">
      <div className="toc-title">On this page</div>
      <ol className="toc-list">
        {entries.map((entry) => {
          const depth = Math.min(Math.max(entry.level - minLevel, 0), 4);
          return (
            <li key={entry.id} className={`toc-item toc-depth-${depth}`}>
              <a href={`#${entry.id}`}>{entry.text}</a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

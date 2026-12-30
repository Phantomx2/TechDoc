"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { findPath } from "@/lib/tree";

export type SidebarNode = {
  id: number;
  parent_id: number | null;
  title: string;
  slug: string;
  children: SidebarNode[];
};

function rootsWithChildren(nodes: SidebarNode[]): number[] {
  return nodes.filter((node) => node.children.length > 0).map((node) => node.id);
}

type ItemProps = {
  node: SidebarNode;
  depth: number;
  expanded: Set<number>;
  activeSlug: string | null;
  onToggle: (id: number) => void;
  onNavigate: () => void;
};

function TreeItem({ node, depth, expanded, activeSlug, onToggle, onNavigate }: ItemProps) {
  const hasChildren = node.children.length > 0;
  const isOpen = expanded.has(node.id);
  const isActive = activeSlug === node.slug;

  return (
    <li>
      <div
        className={`tree-row${isActive ? " active" : ""}`}
        style={{ paddingLeft: `${6 + depth * 14}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="tree-caret"
            onClick={() => onToggle(node.id)}
            aria-label={isOpen ? `Collapse ${node.title}` : `Expand ${node.title}`}
            aria-expanded={isOpen}
          >
            <span className={`caret${isOpen ? " open" : ""}`} aria-hidden="true">
              &#9656;
            </span>
          </button>
        ) : (
          <span className="tree-caret tree-caret-empty" aria-hidden="true" />
        )}
        <Link
          href={`/posts/${node.slug}`}
          className="tree-link"
          aria-current={isActive ? "page" : undefined}
          onClick={onNavigate}
        >
          {node.title}
        </Link>
      </div>
      {hasChildren && isOpen ? (
        <ul className="tree-children">
          {node.children.map((child) => (
            <TreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              activeSlug={activeSlug}
              onToggle={onToggle}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export default function SidebarTree({ tree }: { tree: SidebarNode[] }) {
  const pathname = usePathname();
  const match = pathname ? pathname.match(/^\/posts\/([^/]+)/) : null;
  const activeSlug = match ? decodeURIComponent(match[1]) : null;

  const [expanded, setExpanded] = useState<Set<number>>(
    () => new Set(rootsWithChildren(tree))
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (activeSlug) {
      const path = findPath(tree, (node) => node.slug === activeSlug);
      if (path) {
        setExpanded((prev) => {
          const missing = path.filter((node) => !prev.has(node.id));
          if (missing.length === 0) return prev;
          const next = new Set(prev);
          for (const node of missing) next.add(node.id);
          return next;
        });
      }
    }
    setMobileOpen(false);
  }, [activeSlug, tree]);

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <button
        type="button"
        className="sidebar-toggle"
        onClick={() => setMobileOpen((value) => !value)}
        aria-expanded={mobileOpen}
      >
        <span className="sidebar-toggle-icon" aria-hidden="true">
          &#9776;
        </span>{" "}
        Pages
      </button>
      <aside className={`sidebar${mobileOpen ? " open" : ""}`} aria-label="Page navigation">
        <div className="sidebar-title">Pages</div>
        {tree.length === 0 ? (
          <p className="sidebar-empty">No pages yet.</p>
        ) : (
          <nav aria-label="Pages">
            <ul className="tree">
              {tree.map((node) => (
                <TreeItem
                  key={node.id}
                  node={node}
                  depth={0}
                  expanded={expanded}
                  activeSlug={activeSlug}
                  onToggle={toggle}
                  onNavigate={() => setMobileOpen(false)}
                />
              ))}
            </ul>
          </nav>
        )}
      </aside>
    </>
  );
}

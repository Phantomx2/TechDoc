export type TreeBase = {
  id: number;
  parent_id: number | null;
  title: string;
};

export type TreeNode<T extends TreeBase = TreeBase> = T & {
  children: TreeNode<T>[];
};

export type FlatNode<T extends TreeBase> = {
  node: TreeNode<T>;
  depth: number;
};

/** Build a parent/child forest from a flat list of pages. Orphans and
 *  pages whose parent is not in the list become top-level nodes. */
export function buildTree<T extends TreeBase>(items: T[]): TreeNode<T>[] {
  const nodes = new Map<number, TreeNode<T>>();
  for (const item of items) {
    nodes.set(item.id, { ...item, children: [] });
  }

  const roots: TreeNode<T>[] = [];
  for (const node of nodes.values()) {
    const parent = node.parent_id != null ? nodes.get(node.parent_id) : undefined;
    if (parent && parent.id !== node.id) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortTree = (list: TreeNode<T>[]) => {
    list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
    for (const node of list) sortTree(node.children);
  };
  sortTree(roots);

  return roots;
}

/** Depth-first flatten, handy for indented lists and parent dropdowns. */
export function flattenTree<T extends TreeBase>(
  nodes: TreeNode<T>[],
  depth = 0,
  out: FlatNode<T>[] = []
): FlatNode<T>[] {
  for (const node of nodes) {
    out.push({ node, depth });
    flattenTree(node.children, depth + 1, out);
  }
  return out;
}

/** Path from the root down to the first node matching the predicate. */
export function findPath<T extends TreeBase>(
  nodes: TreeNode<T>[],
  predicate: (node: TreeNode<T>) => boolean,
  trail: TreeNode<T>[] = []
): TreeNode<T>[] | null {
  for (const node of nodes) {
    const next = [...trail, node];
    if (predicate(node)) return next;
    const found = findPath(node.children, predicate, next);
    if (found) return found;
  }
  return null;
}

export function findNode<T extends TreeBase>(
  nodes: TreeNode<T>[],
  id: number
): TreeNode<T> | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return null;
}

/** The node's own id plus all descendant ids (used to block cycles). */
export function collectIds<T extends TreeBase>(node: TreeNode<T>): number[] {
  const ids = [node.id];
  for (const child of node.children) ids.push(...collectIds(child));
  return ids;
}

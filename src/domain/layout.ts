/** 水平思维导图树状布局：根在左，子节点逐级向右展开。 */

import { annotationKey, type CollectionTree, type MapMeta, type TreeNode } from "./types";

export type Density = "compact" | "comfortable";

export interface LayoutOptions {
  density: Density;
  meta: MapMeta;
  /** 搜索命中时强制展开的分类 annotationKey。 */
  forceExpanded?: Set<string>;
}

export interface LaidOutNode {
  /** 图中唯一 ID。文献可同时出现在多个分类下，因此带上父分类路径。 */
  id: string;
  node: TreeNode;
  depth: number;
  parentId: string | null;
  /** 父分类的 Zotero ID（根节点为 null）。 */
  parentCollectionID: number | null;
  x: number;
  y: number;
  width: number;
  height: number;
  collapsed: boolean;
  hiddenCount: number;
}

export interface LaidOutEdge {
  id: string;
  source: string;
  target: string;
}

export interface Layout {
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
}

interface Metrics {
  width: number;
  baseHeight: number;
  lineHeight: number;
  charsPerLine: number;
  maxNoteLines: number;
  hGap: number;
  vGap: number;
}

export const METRICS: Record<Density, Metrics> = {
  compact: {
    width: 200,
    baseHeight: 34,
    lineHeight: 15,
    charsPerLine: 26,
    maxNoteLines: 2,
    hGap: 36,
    vGap: 6,
  },
  comfortable: {
    width: 260,
    baseHeight: 46,
    lineHeight: 17,
    charsPerLine: 32,
    maxNoteLines: 4,
    hGap: 64,
    vGap: 12,
  },
};

/** 默认折叠规则：只展开根节点，保持“进入文件夹看到直接子集”的体验。 */
export function isCollapsed(
  node: CollectionTree,
  depth: number,
  options: LayoutOptions,
): boolean {
  const key = annotationKey(node);
  if (options.forceExpanded?.has(key)) return false;
  const explicit = options.meta.collapsed[key];
  if (explicit !== undefined) return explicit;
  return depth >= 1;
}

/** 估算文本占用的行数（中日韩字符按 2 个宽度计）。 */
export function estimateLines(text: string, charsPerLine: number): number {
  if (!text) return 0;
  let lines = 0;
  for (const paragraph of text.split(/\r?\n/)) {
    let width = 0;
    for (const ch of paragraph) width += ch.charCodeAt(0) > 0x2e80 ? 2 : 1;
    lines += Math.max(1, Math.ceil(width / charsPerLine));
  }
  return lines;
}

export function nodeHeight(node: TreeNode, meta: MapMeta, m: Metrics): number {
  const titleLines = Math.min(2, estimateLines(nodeTitle(node), m.charsPerLine));
  const note = meta.annotations[annotationKey(node)]?.note ?? "";
  const noteLines = Math.min(m.maxNoteLines, estimateLines(note, m.charsPerLine));
  return (
    m.baseHeight +
    Math.max(0, titleLines - 1) * m.lineHeight +
    (noteLines ? noteLines * m.lineHeight + 6 : 0)
  );
}

export function nodeTitle(node: TreeNode): string {
  return node.kind === "collection" ? node.name : node.title;
}

function countDescendants(node: CollectionTree): number {
  let total = 0;
  for (const child of node.children) {
    total += 1;
    if (child.kind === "collection") total += countDescendants(child);
  }
  return total;
}

export function layoutTree(root: CollectionTree, options: LayoutOptions): Layout {
  const m = METRICS[options.density];
  const nodes: LaidOutNode[] = [];
  const edges: LaidOutEdge[] = [];

  /** 返回子树占用的总高度与该节点，并把节点按纵向顺序放置。 */
  const place = (
    node: TreeNode,
    depth: number,
    top: number,
    parent: LaidOutNode | null,
  ): { used: number; laid: LaidOutNode } => {
    const id = parent
      ? node.kind === "collection"
        ? `c:${node.key}`
        : `i:${(parent.node as CollectionTree).key}:${node.key}`
      : `c:${node.key}`;
    const height = nodeHeight(node, options.meta, m);
    const collapsed = node.kind === "collection" && depth > 0 && isCollapsed(node, depth, options);
    const visibleChildren =
      node.kind === "collection" && !(depth > 0 && collapsed) ? node.children : [];

    const laid: LaidOutNode = {
      id,
      node,
      depth,
      parentId: parent?.id ?? null,
      parentCollectionID: parent ? (parent.node as CollectionTree).id : null,
      x: depth * (m.width + m.hGap),
      y: 0,
      width: m.width,
      height,
      collapsed: node.kind === "collection" && depth > 0 ? collapsed : false,
      hiddenCount: node.kind === "collection" && collapsed ? countDescendants(node) : 0,
    };
    nodes.push(laid);
    if (parent) edges.push({ id: `${parent.id}->${id}`, source: parent.id, target: id });

    if (visibleChildren.length === 0) {
      laid.y = top;
      return { used: height, laid };
    }

    let cursor = top;
    const childNodes: LaidOutNode[] = [];
    for (const child of visibleChildren) {
      const result = place(child, depth + 1, cursor, laid);
      childNodes.push(result.laid);
      cursor += result.used + m.vGap;
    }
    const childrenHeight = cursor - top - m.vGap;
    // 父节点垂直居中于首尾子节点之间。
    const first = childNodes[0]!;
    const last = childNodes[childNodes.length - 1]!;
    const center = (first.y + last.y + last.height) / 2;
    laid.y = Math.max(top, center - height / 2);
    return { used: Math.max(childrenHeight, laid.y + height - top), laid };
  };

  place(root, 0, 0, null);
  return { nodes, edges };
}

/** 查找从根节点到目标分类的路径（含起止节点），用于连贯导图展开路径与面包屑。 */
export function findCollectionPath(
  root: CollectionTree,
  collectionID: number | null,
): CollectionTree[] {
  if (collectionID === null) return [root];
  const path: CollectionTree[] = [];
  const visit = (node: CollectionTree): boolean => {
    path.push(node);
    if (node.id === collectionID) return true;
    for (const child of node.children) {
      if (child.kind === "collection" && visit(child)) return true;
    }
    path.pop();
    return false;
  };
  return visit(root) ? path : [root];
}

/** 搜索：返回命中节点 annotationKey 集合，以及需要展开的祖先分类。 */
export function searchTree(
  root: CollectionTree,
  query: string,
): { matches: Set<string>; expand: Set<string> } {
  const matches = new Set<string>();
  const expand = new Set<string>();
  const q = query.trim().toLowerCase();
  if (!q) return { matches, expand };
  const visit = (node: TreeNode, ancestors: string[]): void => {
    const text =
      node.kind === "collection"
        ? node.name
        : `${node.title} ${node.creator} ${node.year}`;
    if (text.toLowerCase().includes(q)) {
      matches.add(annotationKey(node));
      for (const a of ancestors) expand.add(a);
    }
    if (node.kind === "collection") {
      const next = [...ancestors, annotationKey(node)];
      for (const child of node.children) visit(child, next);
    }
  };
  visit(root, []);
  return { matches, expand };
}

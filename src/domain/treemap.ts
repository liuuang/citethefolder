/** WizTree 风格矩形树图（Squarified Treemap）纯布局引擎。 */

import { annotationKey, type CollectionTree, type SortMode, type TreeNode } from "./types";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TreemapBlock {
  /** 图中唯一 ID，与 layoutTree 保持一致。 */
  id: string;
  node: TreeNode;
  depth: number;
  parentId: string | null;
  parentCollectionID: number | null;
  /** 顶层分支索引，用于 WizTree 风格的同族色系着色。 */
  branchIndex: number;
  rect: Rect;
  /** 权重（包含的文献数；空分类至少为 1 以保证可见）。 */
  weight: number;
  /** 分类节点是否还有内部子节点被继续细分。 */
  hasVisibleChildren: boolean;
  /** 分类标题栏高度（仅当 hasVisibleChildren 为 true 时有意义）。 */
  headerHeight: number;
}

export interface TreemapOptions {
  width: number;
  height: number;
  compact?: boolean;
  sortMode?: SortMode;
}

const PADDING_COMPACT = 3;
const PADDING_COMFORTABLE = 5;
const HEADER_COMPACT = 20;
const HEADER_COMFORTABLE = 24;
const MIN_INNER_WIDTH = 34;
const MIN_INNER_HEIGHT = 24;

function nodeWeight(node: TreeNode): number {
  if (node.kind === "item") return 1;
  if (node.children.length === 0) {
    return Math.max(1, node.itemCount + node.childCollectionCount);
  }
  let sum = 0;
  for (const child of node.children) {
    sum += nodeWeight(child);
  }
  return Math.max(1, sum);
}

interface WeightedChild {
  node: TreeNode;
  weight: number;
}

function worstAspectRatio(row: WeightedChild[], rowArea: number, shortSide: number): number {
  if (row.length === 0 || rowArea <= 0 || shortSide <= 0) return Infinity;
  const rowThickness = rowArea / shortSide;
  let worst = 0;
  for (const item of row) {
    const len = item.weight > 0 ? rowArea * (item.weight / rowSum(row)) / rowThickness : 0;
    if (len <= 0 || rowThickness <= 0) continue;
    const ratio = Math.max(rowThickness / len, len / rowThickness);
    if (ratio > worst) worst = ratio;
  }
  return worst;
}

function rowSum(row: WeightedChild[]): number {
  let s = 0;
  for (const item of row) s += item.weight;
  return s;
}

/**
 * 标准 Squarified Treemap 划分：将带权子节点铺满给定矩形区域，
 * 尽量使每个块接近正方形且严格不重叠、不越界。
 */
function squarify(
  items: WeightedChild[],
  bounds: Rect,
  preserveOrder: boolean,
): { item: WeightedChild; rect: Rect }[] {
  const result: { item: WeightedChild; rect: Rect }[] = [];
  if (items.length === 0 || bounds.width <= 0 || bounds.height <= 0) return result;

  const sorted = preserveOrder ? [...items] : [...items].sort((a, b) => b.weight - a.weight);
  const totalWeight = sorted.reduce((acc, it) => acc + it.weight, 0);
  if (totalWeight <= 0) return result;

  let x = bounds.x;
  let y = bounds.y;
  let w = bounds.width;
  let h = bounds.height;
  let remainingWeight = totalWeight;
  let idx = 0;

  while (idx < sorted.length && w > 0 && h > 0) {
    const horizontal = w >= h;
    const shortSide = horizontal ? h : w;
    const totalArea = w * h;

    const row: WeightedChild[] = [sorted[idx]!];
    let currentWeight = sorted[idx]!.weight;
    idx++;

    let currentArea = totalArea * (currentWeight / remainingWeight);
    let currentWorst = worstAspectRatio(row, currentArea, shortSide);

    while (idx < sorted.length) {
      const next = sorted[idx]!;
      const nextRow = [...row, next];
      const nextWeight = currentWeight + next.weight;
      const nextArea = totalArea * (nextWeight / remainingWeight);
      const nextWorst = worstAspectRatio(nextRow, nextArea, shortSide);
      if (nextWorst <= currentWorst) {
        row.push(next);
        currentWeight = nextWeight;
        currentArea = nextArea;
        currentWorst = nextWorst;
        idx++;
      } else {
        break;
      }
    }

    const stripThickness = shortSide > 0 ? currentArea / shortSide : 0;
    if (horizontal) {
      let cy = y;
      for (const item of row) {
        const itemH = currentWeight > 0 ? (item.weight / currentWeight) * h : 0;
        result.push({
          item,
          rect: { x, y: cy, width: stripThickness, height: itemH },
        });
        cy += itemH;
      }
      x += stripThickness;
      w = Math.max(0, w - stripThickness);
    } else {
      let cx = x;
      for (const item of row) {
        const itemW = currentWeight > 0 ? (item.weight / currentWeight) * w : 0;
        result.push({
          item,
          rect: { x: cx, y, width: itemW, height: stripThickness },
        });
        cx += itemW;
      }
      y += stripThickness;
      h = Math.max(0, h - stripThickness);
    }

    remainingWeight -= currentWeight;
  }

  return result;
}

/** 计算整棵分类树的嵌套矩形树图块列表（按绘制顺序：父块在前，子块在后）。 */
export function layoutTreemap(root: CollectionTree, options: TreemapOptions): TreemapBlock[] {
  const { width, height, compact = false, sortMode = "zotero" } = options;
  if (width <= 0 || height <= 0) return [];

  const preserveOrder = sortMode === "zotero";
  const pad = compact ? PADDING_COMPACT : PADDING_COMFORTABLE;
  const headerH = compact ? HEADER_COMPACT : HEADER_COMFORTABLE;
  const blocks: TreemapBlock[] = [];

  const visitChildren = (
    parent: CollectionTree,
    parentId: string,
    depth: number,
    innerBounds: Rect,
    inheritedBranch: number,
    hasBranched: boolean,
  ) => {
    if (
      parent.children.length === 0 ||
      innerBounds.width < MIN_INNER_WIDTH ||
      innerBounds.height < MIN_INNER_HEIGHT
    ) {
      return;
    }

    const weighted: WeightedChild[] = parent.children.map((child) => ({
      node: child,
      weight: nodeWeight(child),
    }));

    const laid = squarify(weighted, innerBounds, preserveOrder);
    const branchesHere = !hasBranched && laid.length > 1;
    const nextHasBranched = hasBranched || branchesHere;

    laid.forEach(({ item, rect }, i) => {
      const child = item.node;
      const id = `${parentId}/${annotationKey(child)}`;
      const branchIndex = branchesHere
        ? i
        : child.kind === "collection" && laid.length > 1
          ? inheritedBranch + i
          : inheritedBranch;
      const gap = depth === 1 ? pad : Math.max(2, pad - 1);
      const insetRect: Rect = {
        x: rect.x + gap / 2,
        y: rect.y + gap / 2,
        width: Math.max(0, rect.width - gap),
        height: Math.max(0, rect.height - gap),
      };
      if (insetRect.width < 2 || insetRect.height < 2) return;

      if (child.kind === "collection") {
        const childInner: Rect = {
          x: insetRect.x + pad,
          y: insetRect.y + headerH,
          width: Math.max(0, insetRect.width - pad * 2),
          height: Math.max(0, insetRect.height - headerH - pad),
        };
        const canSubdivide =
          child.children.length > 0 &&
          childInner.width >= MIN_INNER_WIDTH &&
          childInner.height >= MIN_INNER_HEIGHT;

        blocks.push({
          id,
          node: child,
          depth,
          parentId,
          parentCollectionID: parent.id,
          branchIndex,
          rect: insetRect,
          weight: item.weight,
          hasVisibleChildren: canSubdivide,
          headerHeight: canSubdivide ? headerH : 0,
        });

        if (canSubdivide) {
          visitChildren(child, id, depth + 1, childInner, branchIndex, nextHasBranched);
        }
      } else {
        blocks.push({
          id,
          node: child,
          depth,
          parentId,
          parentCollectionID: parent.id,
          branchIndex,
          rect: insetRect,
          weight: item.weight,
          hasVisibleChildren: false,
          headerHeight: 0,
        });
      }
    });
  };

  const rootId = annotationKey(root);
  const rootBounds: Rect = {
    x: pad,
    y: pad,
    width: Math.max(0, width - pad * 2),
    height: Math.max(0, height - pad * 2),
  };

  if (root.children.length === 0) {
    blocks.push({
      id: rootId,
      node: root,
      depth: 0,
      parentId: null,
      parentCollectionID: null,
      branchIndex: 0,
      rect: rootBounds,
      weight: 1,
      hasVisibleChildren: false,
      headerHeight: 0,
    });
    return blocks;
  }

  visitChildren(root, rootId, 1, rootBounds, 0, false);
  return blocks;
}

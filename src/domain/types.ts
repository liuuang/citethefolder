/** 领域模型：宿主与 UI 共用，纯数据、可 JSON 序列化，不依赖 Zotero 全局对象。 */

export interface CollectionTree {
  kind: "collection";
  id: number;
  key: string;
  name: string;
  /** 直接子分类数量（含被截断未加载的）。 */
  childCollectionCount: number;
  /** 直接文献数量（含被截断未加载的）。 */
  itemCount: number;
  children: TreeNode[];
}

export interface ItemLeaf {
  kind: "item";
  id: number;
  key: string;
  title: string;
  itemType: string;
  /** 主附件格式（如 pdf / epub / html / office / text / image），无附件时为空。 */
  format?: string;
  creator: string;
  year: string;
  hasPdf: boolean;
}

export type TreeNode = CollectionTree | ItemLeaf;

export interface NodeAnnotation {
  note: string;
  color?: string;
  updatedAt: number;
}

/** 存在 Zotero 笔记中的元数据。以 Zotero key 为索引，跨设备同步时稳定。 */
export interface MapMeta {
  schemaVersion: 1;
  collectionKey: string;
  /** 键为 annotationKey()：c:KEY 或 i:KEY。 */
  annotations: Record<string, NodeAnnotation>;
  /** 显式的折叠状态（true = 折叠）；缺省时按深度决定。 */
  collapsed: Record<string, boolean>;
}

export interface Crumb {
  id: number | null;
  key: string;
  name: string;
}

/** 排列顺序：zotero = 跟随 Zotero 主视角原始顺序（默认）；auto = 按权重/面积自主排列。 */
export type SortMode = "zotero" | "auto";

/** 视图目标：某个库的根，或某个分类。 */
export interface Target {
  libraryID: number;
  collectionID: number | null;
}

export interface MindmapSnapshot {
  target: Target;
  libraryName: string;
  root: CollectionTree;
  breadcrumbs: Crumb[];
  meta: MapMeta;
  noteID: number | null;
  /** 是否因节点过多被截断。 */
  truncated: boolean;
}

export function annotationKey(node: TreeNode): string {
  return `${node.kind === "collection" ? "c" : "i"}:${node.key}`;
}

export function emptyMeta(collectionKey: string): MapMeta {
  return { schemaVersion: 1, collectionKey, annotations: {}, collapsed: {} };
}

/** 库根节点使用的伪 key。 */
export const LIBRARY_ROOT_KEY = "__library__";

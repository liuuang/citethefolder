/** 读写 Zotero 分类与文献。所有写操作直接落到 Zotero 数据库。 */

import { canMoveCollection } from "../domain/treeGuard";
import { NOTE_TAG } from "../domain/noteCodec";
import {
  LIBRARY_ROOT_KEY,
  type CollectionTree,
  type Crumb,
  type ItemLeaf,
  type SortMode,
  type Target,
  type TreeNode,
} from "../domain/types";

/** 单次快照最多加载的节点数，防止超大库卡顿。 */
const MAX_NODES = 3000;

const Z = () => Zotero as any;

export class UserError extends Error {}

export function getCollection(id: number): any {
  const collection = Z().Collections.get(id);
  if (!collection || collection.deleted) throw new UserError("分类不存在或已被删除");
  return collection;
}

function getItem(id: number): any {
  const item = Z().Items.get(id);
  if (!item) throw new UserError("条目不存在");
  return item;
}

export function isMapNote(item: any): boolean {
  return item.isNote?.() && item.hasTag?.(NOTE_TAG);
}

function itemYear(item: any): string {
  try {
    const date = String(item.getField("date", true, true) ?? "");
    return /^\d{4}/.test(date) ? date.slice(0, 4) : "";
  } catch {
    return "";
  }
}

function classifyAttachment(attachment: any): string {
  if (!attachment) return "";
  const mime = String(attachment.attachmentContentType ?? "").toLowerCase();
  const path = String(attachment.attachmentPath ?? attachment.getField?.("title") ?? "").toLowerCase();
  if (mime === "application/pdf" || path.endsWith(".pdf")) return "pdf";
  if (mime === "application/epub+zip" || path.endsWith(".epub")) return "epub";
  if (mime === "text/html" || path.endsWith(".html") || path.endsWith(".htm")) return "html";
  if (
    mime.includes("word") ||
    mime.includes("officedocument") ||
    mime.includes("ms-excel") ||
    mime.includes("ms-powerpoint") ||
    /\.(docx?|pptx?|xlsx?|rtf)$/.test(path)
  ) {
    return "office";
  }
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp|tiff?)$/.test(path)) {
    return "image";
  }
  if (mime.startsWith("text/") || /\.(md|markdown|txt|csv|json|tex|bib)$/.test(path)) {
    return "text";
  }
  return "";
}

function detectFormat(item: any): string {
  if (item.isNote?.()) return "note";
  if (item.isAttachment?.()) return classifyAttachment(item);
  if (!item.isRegularItem?.()) return "";
  try {
    const formats = (item.getAttachments() as number[])
      .map((id) => classifyAttachment(Z().Items.get(id)))
      .filter(Boolean);
    if (formats.includes("pdf")) return "pdf";
    if (formats.includes("epub")) return "epub";
    if (formats.includes("office")) return "office";
    if (formats.includes("html")) return "html";
    if (formats.includes("text")) return "text";
    if (formats.includes("image")) return "image";
    return "";
  } catch {
    return "";
  }
}

function toLeaf(item: any): ItemLeaf {
  let title = "";
  try {
    title = item.getDisplayTitle();
  } catch {
    title = item.getField?.("title") ?? "";
  }
  let creator = "";
  try {
    creator = item.isRegularItem() ? String(item.getField("firstCreator") ?? "") : "";
  } catch {
    creator = "";
  }
  const format = detectFormat(item);
  return {
    kind: "item",
    id: item.id,
    key: item.key,
    title: title || "（无标题）",
    itemType: item.itemType,
    format: format || undefined,
    creator,
    year: itemYear(item),
    hasPdf: format === "pdf",
  };
}

/** 读取 Zotero 主界面条目列表的当前排序列与方向。 */
function getZoteroItemSort(): { field: string; dir: 1 | -1 } {
  try {
    const p = Z().getActiveZoteroPane();
    const field = p?.getSortField?.();
    const dir = p?.getSortDirection?.();
    return {
      field: typeof field === "string" && field ? field : "title",
      dir: dir === -1 ? -1 : 1,
    };
  } catch {
    return { field: "title", dir: 1 };
  }
}

/** 若目标分类正是 Zotero 主界面当前显示的分类，直接读取 itemsView 的精确排序索引。 */
function activeViewItemOrder(collectionID: number): Map<number, number> | null {
  try {
    const p = Z().getActiveZoteroPane();
    const selectedCol = p?.getSelectedCollection?.();
    if (!selectedCol || selectedCol.id !== collectionID) return null;
    const view = p?.itemsView;
    if (!view || typeof view.rowCount !== "number") return null;
    const order = new Map<number, number>();
    for (let i = 0; i < view.rowCount; i++) {
      const row = view.getRow?.(i);
      const id = row?.ref?.id ?? row?.id;
      if (typeof id === "number" && !order.has(id)) {
        order.set(id, i);
      }
    }
    return order.size > 0 ? order : null;
  } catch {
    return null;
  }
}

function itemSortKey(item: any, field: string): string {
  try {
    if (field === "title") return toSortTitle(item);
    if (field === "dateAdded" || field === "dateModified") {
      return String(item[field] ?? "");
    }
    if (field === "itemType") return String(item.itemType ?? "");
    if (field === "year") return itemYear(item);
    if (field === "firstCreator" || field === "creator") {
      return item.isRegularItem?.() ? String(item.getField("firstCreator") ?? "") : "";
    }
    if (field === "date") {
      return String(item.getField?.("date", true, true) ?? "");
    }
    if (typeof item.getField === "function") {
      return String(item.getField(field, true, true) ?? "");
    }
    return toSortTitle(item);
  } catch {
    return "";
  }
}

/** 分类中可见的顶层条目：常规文献、独立附件、独立笔记（不含导图笔记本身）。 */
function visibleItems(collection: any, sortMode: SortMode): any[] {
  const list = (collection.getChildItems(false, false) as any[]).filter(
    (item) => !item.deleted && item.isTopLevelItem?.() !== false && !isMapNote(item),
  );

  if (sortMode === "zotero") {
    const exactOrder = activeViewItemOrder(collection.id);
    const { field, dir } = getZoteroItemSort();
    return list.sort((a, b) => {
      if (exactOrder) {
        const ia = exactOrder.get(a.id);
        const ib = exactOrder.get(b.id);
        if (ia !== undefined && ib !== undefined) return ia - ib;
        if (ia !== undefined) return -1;
        if (ib !== undefined) return 1;
      }
      const cmp = Z().localeCompare(itemSortKey(a, field), itemSortKey(b, field));
      if (cmp !== 0) return cmp * dir;
      return Z().localeCompare(toSortTitle(a), toSortTitle(b));
    });
  }

  return list.sort((a, b) => toSortTitle(a).localeCompare(toSortTitle(b)));
}

function toSortTitle(item: any): string {
  try {
    return String(item.getDisplayTitle() ?? "");
  } catch {
    return "";
  }
}

function sortCollections(collections: any[]): any[] {
  return collections
    .filter((c) => !c.deleted)
    .sort((a, b) => Z().localeCompare(a.name, b.name));
}

export function buildTree(
  target: Target,
  sortMode: SortMode = "zotero",
): { root: CollectionTree; truncated: boolean } {
  let budget = MAX_NODES;
  let truncated = false;

  const build = (collection: any): CollectionTree => {
    const subCollections = sortCollections(collection.getChildCollections(false));
    const items = visibleItems(collection, sortMode);
    const children: TreeNode[] = [];
    for (const sub of subCollections) {
      if (budget <= 0) {
        truncated = true;
        break;
      }
      budget--;
      children.push(build(sub));
    }
    for (const item of items) {
      if (budget <= 0) {
        truncated = true;
        break;
      }
      budget--;
      children.push(toLeaf(item));
    }
    return {
      kind: "collection",
      id: collection.id,
      key: collection.key,
      name: collection.name,
      childCollectionCount: subCollections.length,
      itemCount: items.length,
      children,
    };
  };

  if (target.collectionID !== null) {
    return { root: build(getCollection(target.collectionID)), truncated };
  }

  // 库根：显示顶层分类。
  const library = Z().Libraries.get(target.libraryID);
  const topLevel = sortCollections(Z().Collections.getByLibrary(target.libraryID, false));
  const children: TreeNode[] = [];
  for (const collection of topLevel) {
    if (budget <= 0) {
      truncated = true;
      break;
    }
    budget--;
    children.push(build(collection));
  }
  return {
    root: {
      kind: "collection",
      id: 0,
      key: LIBRARY_ROOT_KEY,
      name: library?.name ?? "我的文库",
      childCollectionCount: topLevel.length,
      itemCount: 0,
      children,
    },
    truncated,
  };
}

export function breadcrumbs(target: Target): Crumb[] {
  const library = Z().Libraries.get(target.libraryID);
  const crumbs: Crumb[] = [];
  let cursor = target.collectionID !== null ? getCollection(target.collectionID) : null;
  while (cursor) {
    crumbs.unshift({ id: cursor.id, key: cursor.key, name: cursor.name });
    cursor = cursor.parentID ? Z().Collections.get(cursor.parentID) : null;
  }
  crumbs.unshift({ id: null, key: LIBRARY_ROOT_KEY, name: library?.name ?? "我的文库" });
  return crumbs;
}

export function libraryName(libraryID: number): string {
  return Z().Libraries.get(libraryID)?.name ?? "";
}

function assertEditable(libraryID: number): void {
  const library = Z().Libraries.get(libraryID);
  if (library && library.editable === false) throw new UserError("该文库为只读，无法修改");
}

// ---------- 写操作 ----------

export async function moveItem(
  itemID: number,
  fromCollectionID: number | null,
  toCollectionID: number,
  copy: boolean,
): Promise<void> {
  const item = getItem(itemID);
  const to = getCollection(toCollectionID);
  assertEditable(item.libraryID);
  if (to.libraryID !== item.libraryID) throw new UserError("不能跨文库移动条目");
  if (fromCollectionID === toCollectionID) return;
  item.addToCollection(toCollectionID);
  if (!copy && fromCollectionID) item.removeFromCollection(fromCollectionID);
  await item.saveTx();
}

export async function moveCollection(collectionID: number, parentID: number | null): Promise<void> {
  const collection = getCollection(collectionID);
  assertEditable(collection.libraryID);
  if (parentID !== null) {
    const parent = getCollection(parentID);
    if (parent.libraryID !== collection.libraryID) throw new UserError("不能跨文库移动分类");
  }
  const parentOf = (id: number) => {
    const c = Z().Collections.get(id);
    return c?.parentID ? (c.parentID as number) : null;
  };
  if (!canMoveCollection(collectionID, parentID, parentOf)) {
    throw new UserError("不能把分类移动到它自己或它的子分类下");
  }
  if ((collection.parentID || null) === parentID) return;
  collection.parentID = parentID ?? false;
  await collection.saveTx();
}

export async function createCollection(
  libraryID: number,
  parentID: number | null,
  name: string,
): Promise<number> {
  const trimmed = name.trim();
  if (!trimmed) throw new UserError("分类名不能为空");
  assertEditable(libraryID);
  const collection = new (Z().Collection)();
  collection.libraryID = libraryID;
  collection.name = trimmed;
  if (parentID !== null) collection.parentID = parentID;
  await collection.saveTx();
  return collection.id as number;
}

export async function renameCollection(collectionID: number, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new UserError("分类名不能为空");
  const collection = getCollection(collectionID);
  assertEditable(collection.libraryID);
  collection.name = trimmed;
  await collection.saveTx();
}

/** 把分类移入回收站（可在 Zotero 回收站恢复），不删除其中的文献。 */
export async function trashCollection(collectionID: number): Promise<void> {
  const collection = getCollection(collectionID);
  assertEditable(collection.libraryID);
  if ("deleted" in collection) {
    collection.deleted = true;
    await collection.saveTx();
  } else {
    await collection.eraseTx({ deleteItems: false });
  }
}

export async function removeItem(itemID: number, collectionID: number): Promise<void> {
  const item = getItem(itemID);
  assertEditable(item.libraryID);
  item.removeFromCollection(collectionID);
  await item.saveTx();
}

// ---------- 与 Zotero 主界面联动 ----------

function pane(): any {
  const p = Z().getActiveZoteroPane();
  if (!p) throw new UserError("找不到 Zotero 主窗口");
  return p;
}

export function selectedTarget(): Target | null {
  const p = Z().getActiveZoteroPane();
  if (!p) return null;
  const collection = p.getSelectedCollection?.();
  if (collection) return { libraryID: collection.libraryID, collectionID: collection.id };
  const libraryID = p.getSelectedLibraryID?.();
  return typeof libraryID === "number" ? { libraryID, collectionID: null } : null;
}

let suppressSelectionUntil = 0;

export function suppressSelectionSync(ms = 350): void {
  suppressSelectionUntil = Date.now() + ms;
}

export function isSelectionSuppressed(): boolean {
  return Date.now() < suppressSelectionUntil;
}

export async function selectCollection(target: Target): Promise<void> {
  const p = pane();
  const view = p.collectionsView;
  suppressSelectionSync(350);
  if (target.collectionID !== null) await view.selectCollection(target.collectionID);
  else await view.selectLibrary(target.libraryID);
}

export async function selectItem(itemID: number, collectionID: number | null): Promise<void> {
  const p = pane();
  const item = getItem(itemID);
  suppressSelectionSync(350);
  if (collectionID) await p.collectionsView.selectCollection(collectionID);
  await p.selectItem(item.id);
}

export async function revealCollection(target: Target): Promise<void> {
  const p = pane();
  const view = p.collectionsView;
  if (target.collectionID !== null) await view.selectCollection(target.collectionID);
  else await view.selectLibrary(target.libraryID);
  const win = p.document?.defaultView ?? Z().getMainWindow();
  win?.Zotero_Tabs?.select?.("zotero-pane");
}

export async function openCollectionMenu(
  target: Target,
  screenX: number,
  screenY: number,
): Promise<void> {
  const p = pane();
  const view = p.collectionsView;
  suppressSelectionSync(350);
  if (target.collectionID !== null) await view.selectCollection(target.collectionID);
  else await view.selectLibrary(target.libraryID);
  if (typeof p.buildCollectionContextMenu === "function") {
    await p.buildCollectionContextMenu();
  }
  const doc = p.document ?? Z().getMainWindow()?.document;
  const menu = doc?.getElementById("zotero-collectionmenu");
  if (menu && typeof menu.openPopupAtScreen === "function") {
    menu.openPopupAtScreen(Math.round(screenX), Math.round(screenY), true);
  }
}

export async function revealItem(itemID: number, collectionID: number | null): Promise<void> {
  const p = pane();
  const item = getItem(itemID);
  if (collectionID) await p.collectionsView.selectCollection(collectionID);
  const win = p.document?.defaultView ?? Z().getMainWindow();
  win?.Zotero_Tabs?.select?.("zotero-pane");
  await p.selectItem(item.id);
}

export async function openItem(itemID: number): Promise<void> {
  const item = getItem(itemID);
  const p = pane();
  if (item.isNote()) {
    await openNote(itemID);
    return;
  }
  await p.viewItems([item]);
}

export async function openNote(noteID: number): Promise<void> {
  const p = pane();
  if (typeof p.openNoteWindow === "function") p.openNoteWindow(noteID);
  else await p.selectItem(noteID);
}

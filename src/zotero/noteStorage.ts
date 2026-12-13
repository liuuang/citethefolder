/** 按需读写分类下的导图笔记（Zotero 独立笔记，随官方同步）。 */

import {
  decodeMapNote,
  encodeMapNote,
  hasContent,
  NOTE_TAG,
} from "../domain/noteCodec";
import { emptyMeta, type CollectionTree, type MapMeta } from "../domain/types";
import { getCollection, isMapNote, UserError } from "./collectionService";

export function findMapNote(collectionID: number): any | null {
  const collection = getCollection(collectionID);
  const notes = (collection.getChildItems(false, false) as any[]).filter(
    (item) => !item.deleted && isMapNote(item),
  );
  // 若有多条（例如多端冲突），取最近修改的那条。
  notes.sort((a, b) => String(b.dateModified).localeCompare(String(a.dateModified)));
  return notes[0] ?? null;
}

export function readMeta(collectionID: number | null, collectionKey: string): {
  meta: MapMeta;
  noteID: number | null;
} {
  if (collectionID === null) return { meta: emptyMeta(collectionKey), noteID: null };
  const note = findMapNote(collectionID);
  if (!note) return { meta: emptyMeta(collectionKey), noteID: null };
  const meta = decodeMapNote(note.getNote()) ?? emptyMeta(collectionKey);
  return { meta: { ...meta, collectionKey }, noteID: note.id };
}

/**
 * 保存元数据并重写可读大纲。
 * 若笔记尚不存在且元数据没有实际内容，则不创建（“按需生成”），除非 force。
 */
export async function writeMeta(
  collectionID: number | null,
  tree: CollectionTree,
  meta: MapMeta,
  force: boolean,
): Promise<number | null> {
  if (collectionID === null) throw new UserError("文库根目录无法保存批注，请进入某个分类");
  const collection = getCollection(collectionID);
  const html = encodeMapNote(tree, { ...meta, collectionKey: collection.key });
  let note = findMapNote(collectionID);
  if (!note) {
    if (!force && !hasContent(meta)) return null;
    note = new (Zotero as any).Item("note");
    note.libraryID = collection.libraryID;
    note.setNote(html);
    note.addToCollection(collection.id);
    note.addTag(NOTE_TAG);
    await note.saveTx();
    return note.id as number;
  }
  if (note.getNote() !== html) {
    note.setNote(html);
    await note.saveTx();
  }
  return note.id as number;
}

/** RPC 处理函数：把 UI 请求映射到 Zotero 读写。 */

import type { RpcArgs, RpcMethod, RpcResult } from "../shared/api";
import type { MindmapSnapshot, SortMode, Target } from "../domain/types";
import * as svc from "./collectionService";
import { readMeta, writeMeta } from "./noteStorage";

type Handlers = {
  [M in RpcMethod]: (args: RpcArgs<M>) => RpcResult<M> | Promise<RpcResult<M>>;
};

export function getSnapshot(target: Target, sortMode: SortMode = "zotero"): MindmapSnapshot {
  const { root, truncated } = svc.buildTree(target, sortMode);
  const { meta, noteID } = readMeta(target.collectionID, root.key);
  return {
    target,
    libraryName: svc.libraryName(target.libraryID),
    root,
    breadcrumbs: svc.breadcrumbs(target),
    meta,
    noteID,
    truncated,
  };
}

export function createHandlers(
  openTab: (target: Target | null) => void,
  startDockDrag: (screenX: number, screenY: number) => void,
): Handlers {
  return {
    getSnapshot: ({ target, sortMode }) => {
      const resolved = target ?? svc.selectedTarget();
      if (!resolved) return null;
      const mode = sortMode ?? "zotero";
      try {
        return getSnapshot(resolved, mode);
      } catch (error) {
        // 目标分类被删除时回退到库根。
        if (resolved.collectionID !== null && error instanceof svc.UserError) {
          return getSnapshot({ libraryID: resolved.libraryID, collectionID: null }, mode);
        }
        throw error;
      }
    },
    getSelection: () => svc.selectedTarget(),
    saveMeta: async ({ target, meta, force }) => {
      const { root } = svc.buildTree(target);
      return { noteID: await writeMeta(target.collectionID, root, meta, !!force) };
    },
    moveItem: async ({ itemID, fromCollectionID, toCollectionID, copy }) => {
      await svc.moveItem(itemID, fromCollectionID, toCollectionID, copy);
      return null;
    },
    moveCollection: async ({ collectionID, parentID }) => {
      await svc.moveCollection(collectionID, parentID);
      return null;
    },
    createCollection: async ({ libraryID, parentID, name }) => ({
      collectionID: await svc.createCollection(libraryID, parentID, name),
    }),
    renameCollection: async ({ collectionID, name }) => {
      await svc.renameCollection(collectionID, name);
      return null;
    },
    trashCollection: async ({ collectionID }) => {
      await svc.trashCollection(collectionID);
      return null;
    },
    removeItem: async ({ itemID, collectionID }) => {
      await svc.removeItem(itemID, collectionID);
      return null;
    },
    openItem: async ({ itemID }) => {
      await svc.openItem(itemID);
      return null;
    },
    revealItem: async ({ itemID, collectionID }) => {
      await svc.revealItem(itemID, collectionID);
      return null;
    },
    revealCollection: async ({ target }) => {
      await svc.revealCollection(target);
      return null;
    },
    selectItem: async ({ itemID, collectionID }) => {
      await svc.selectItem(itemID, collectionID);
      return null;
    },
    selectCollection: async ({ target }) => {
      await svc.selectCollection(target);
      return null;
    },
    openCollectionMenu: async ({ target, screenX, screenY }) => {
      await svc.openCollectionMenu(target, screenX, screenY);
      return null;
    },
    openNote: async ({ noteID }) => {
      await svc.openNote(noteID);
      return null;
    },
    openTab: ({ target }) => {
      openTab(target);
      return null;
    },
    startDockDrag: ({ screenX, screenY }) => {
      startDockDrag(screenX, screenY);
      return null;
    },
  };
}

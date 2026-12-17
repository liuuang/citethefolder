/** 宿主与 UI 之间的消息协议。 */

import type { MapMeta, MindmapSnapshot, SortMode, Target } from "../domain/types";

export const BRIDGE_CHANNEL = "citethefolder-bridge";

export interface RpcMethods {
  getSnapshot: {
    args: { target: Target | null; sortMode?: SortMode };
    result: MindmapSnapshot | null;
  };
  getSelection: { args: null; result: Target | null };
  saveMeta: { args: { target: Target; meta: MapMeta; force?: boolean }; result: { noteID: number | null } };
  moveItem: {
    args: { itemID: number; fromCollectionID: number | null; toCollectionID: number; copy: boolean };
    result: null;
  };
  moveCollection: { args: { collectionID: number; parentID: number | null }; result: null };
  createCollection: {
    args: { libraryID: number; parentID: number | null; name: string };
    result: { collectionID: number };
  };
  renameCollection: { args: { collectionID: number; name: string }; result: null };
  trashCollection: { args: { collectionID: number }; result: null };
  removeItem: { args: { itemID: number; collectionID: number }; result: null };
  openItem: { args: { itemID: number }; result: null };
  revealItem: { args: { itemID: number; collectionID: number | null }; result: null };
  revealCollection: { args: { target: Target }; result: null };
  selectItem: { args: { itemID: number; collectionID: number | null }; result: null };
  selectCollection: { args: { target: Target }; result: null };
  openCollectionMenu: { args: { target: Target; screenX: number; screenY: number }; result: null };
  openNote: { args: { noteID: number }; result: null };
  openTab: { args: { target: Target | null }; result: null };
  startDockDrag: { args: { screenX: number; screenY: number }; result: null };
}

export type RpcMethod = keyof RpcMethods;
export type RpcArgs<M extends RpcMethod> = RpcMethods[M]["args"];
export type RpcResult<M extends RpcMethod> = RpcMethods[M]["result"];

export interface RpcRequest {
  channel: typeof BRIDGE_CHANNEL;
  id: number;
  sessionId: string;
  method: RpcMethod;
  args: unknown;
}

export type RpcResponse =
  | { channel: typeof BRIDGE_CHANNEL; id: number; sessionId: string; ok: true; result: unknown }
  | {
      channel: typeof BRIDGE_CHANNEL;
      id: number;
      sessionId: string;
      ok: false;
      message: string;
    };

export type HostEvent =
  | { channel: typeof BRIDGE_CHANNEL; event: "changed" }
  | { channel: typeof BRIDGE_CHANNEL; event: "selection"; target: Target | null }
  /** 让标签页切换到指定目标（例如从侧栏放大）。 */
  | { channel: typeof BRIDGE_CHANNEL; event: "navigate"; target: Target; mode: "tab" };

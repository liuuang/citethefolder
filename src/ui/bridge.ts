/** UI 端消息桥客户端：与 Zotero 宿主通信的唯一通道。 */

import type { Target } from "../domain/types";
import {
  BRIDGE_CHANNEL,
  type HostEvent,
  type RpcArgs,
  type RpcMethod,
  type RpcResult,
} from "../shared/api";

export type ViewMode = "sidebar" | "tab";

export function getViewMode(): ViewMode {
  const mode = new URLSearchParams(window.location.search).get("mode");
  return mode === "sidebar" ? "sidebar" : "tab";
}

export function getInitialTarget(): Target | null {
  const params = new URLSearchParams(window.location.search);
  const lib = params.get("lib");
  if (!lib) return null;
  const libraryID = Number(lib);
  if (!Number.isFinite(libraryID)) return null;
  const col = params.get("col");
  const collectionID = col !== null && Number.isFinite(Number(col)) ? Number(col) : null;
  return { libraryID, collectionID };
}

let nextId = 1;
const sessionId =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const waiting = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (error: Error) => void }
>();
const listeners = new Set<(event: HostEvent) => void>();

window.addEventListener("message", (event) => {
  if (typeof event.data !== "string") return;
  let msg: any;
  try {
    msg = JSON.parse(event.data);
  } catch {
    return;
  }
  if (msg?.channel !== BRIDGE_CHANNEL) return;
  if (msg.event) {
    for (const listener of listeners) listener(msg as HostEvent);
    return;
  }
  if (msg.sessionId !== sessionId) return;
  const pending = waiting.get(msg.id);
  if (!pending) return;
  waiting.delete(msg.id);
  if (msg.ok) pending.resolve(msg.result);
  else pending.reject(new Error(msg.message || "操作失败"));
});

export function call<M extends RpcMethod>(
  method: M,
  args: RpcArgs<M>,
): Promise<RpcResult<M>> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, {
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    window.parent.postMessage(
      JSON.stringify({ channel: BRIDGE_CHANNEL, id, sessionId, method, args }),
      "*",
    );
  });
}

export function onHostEvent(listener: (event: HostEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

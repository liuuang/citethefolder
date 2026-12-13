/** 消息桥服务端：侧栏与标签页的 iframe 通过 postMessage 传 JSON 字符串调用宿主。 */

import { config } from "../../package.json";
import {
  BRIDGE_CHANNEL,
  type HostEvent,
  type RpcRequest,
  type RpcResponse,
} from "../shared/api";
import { UserError } from "./collectionService";

type Handler = (args: any) => unknown;

const UI_ORIGIN = `chrome://${config.addonRef}`;

export const TAB_FRAME_ID = `${config.addonRef}-tab-frame`;
export const SIDEBAR_FRAME_ID = `${config.addonRef}-sidebar-frame`;

function frames(window: Window): Window[] {
  return [TAB_FRAME_ID, SIDEBAR_FRAME_ID]
    .map((id) => (window.document.getElementById(id) as HTMLIFrameElement | null)?.contentWindow)
    .filter((w): w is Window => !!w);
}

export class Bridge {
  private readonly listeners = new WeakMap<Window, (event: MessageEvent) => void>();

  constructor(private readonly handlers: Record<string, Handler>) {}

  attach(window: Window): void {
    if (this.listeners.has(window)) return;
    const listener = (event: MessageEvent) => void this.onMessage(window, event);
    this.listeners.set(window, listener);
    window.addEventListener("message", listener);
  }

  detach(window: Window): void {
    const listener = this.listeners.get(window);
    if (!listener) return;
    window.removeEventListener("message", listener);
    this.listeners.delete(window);
  }

  private async onMessage(window: Window, event: MessageEvent): Promise<void> {
    // chrome 文档之间 event.source 为 null，只能靠 origin 与频道名过滤。
    if (event.origin !== UI_ORIGIN || typeof event.data !== "string") return;
    let request: RpcRequest;
    try {
      request = JSON.parse(event.data);
    } catch {
      return;
    }
    if (request?.channel !== BRIDGE_CHANNEL || !request.method) return;
    const response = await this.dispatch(request);
    // 无法区分来源 iframe，回包广播给本窗口的所有导图 iframe，由 sessionId 过滤。
    const text = JSON.stringify(response);
    for (const frame of frames(window)) frame.postMessage(text, "*");
  }

  private async dispatch(request: RpcRequest): Promise<RpcResponse> {
    const base = { channel: BRIDGE_CHANNEL, id: request.id, sessionId: request.sessionId } as const;
    try {
      const handler = this.handlers[request.method];
      if (!handler) throw new UserError(`未知方法：${request.method}`);
      const result = await handler(request.args);
      return { ...base, ok: true, result: JSON.parse(JSON.stringify(result ?? null)) };
    } catch (error) {
      if (!(error instanceof UserError)) Zotero.logError(error as Error);
      return { ...base, ok: false, message: (error as Error)?.message ?? String(error) };
    }
  }

  push(window: Window, event: HostEvent): void {
    const text = JSON.stringify(event);
    for (const frame of frames(window)) frame.postMessage(text, "*");
  }

  pushAll(event: Omit<HostEvent, "channel"> & Partial<Pick<HostEvent, "channel">>): void {
    const full = { ...event, channel: BRIDGE_CHANNEL } as HostEvent;
    for (const window of Zotero.getMainWindows() as unknown as Window[]) this.push(window, full);
  }
}

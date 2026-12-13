/** 两种视窗：Zotero 独立标签页 + 可停靠上/下/左/右四边的迷你导图栏。 */

import { config } from "../../package.json";
import type { Target } from "../domain/types";
import { SIDEBAR_FRAME_ID, TAB_FRAME_ID } from "./hostBridge";

export type DockPosition = "top" | "bottom" | "left" | "right";

const XHTML_NS = "http://www.w3.org/1999/xhtml";
export const TAB_TYPE = config.addonRef;
export const TAB_ID = `${config.addonRef}-tab`;
const UI_URL = `chrome://${config.addonRef}/content/index.html`;
const SIDEBAR_ID = `${config.addonRef}-sidebar`;
const SPLITTER_ID = `${config.addonRef}-sidebar-splitter`;
const DOCK_OVERLAY_ID = `${config.addonRef}-dock-overlay`;
const PREF_VISIBLE = `${config.prefsPrefix}.sidebarVisible`;
const PREF_WIDTH = `${config.prefsPrefix}.sidebarWidth`;
const PREF_HEIGHT = `${config.prefsPrefix}.sidebarHeight`;
const PREF_DOCK = `${config.prefsPrefix}.dockPosition`;

interface ZoteroTabs {
  add(options: {
    id: string;
    type: string;
    title: string;
    data: Record<string, unknown>;
    select: boolean;
  }): { id: string; container: Element };
  select(id: string): void;
  close(id: string): void;
  getState(): { type: string }[];
  _tabs: { id: string }[];
}

type MainWindow = Window & { Zotero_Tabs: ZoteroTabs };

function uiUrl(mode: "tab" | "sidebar", target: Target | null): string {
  const params = new URLSearchParams({ mode });
  if (target) {
    params.set("lib", String(target.libraryID));
    if (target.collectionID !== null) params.set("col", String(target.collectionID));
  }
  return `${UI_URL}?${params.toString()}`;
}

// ---------- 独立标签页 ----------

const originalGetState = new WeakMap<ZoteroTabs, ZoteroTabs["getState"]>();

/** Zotero_Tabs.restoreState 不认识自定义类型，必须把导图标签页排除在会话之外。 */
export function excludeFromSession(window: Window): void {
  const tabs = (window as MainWindow).Zotero_Tabs;
  if (!tabs || originalGetState.has(tabs)) return;
  const original = tabs.getState;
  originalGetState.set(tabs, original);
  tabs.getState = function (this: ZoteroTabs) {
    return original.call(this).filter((tab) => tab.type !== TAB_TYPE);
  };
}

export function isTabOpen(window: Window): boolean {
  return (window as MainWindow).Zotero_Tabs._tabs.some((tab) => tab.id === TAB_ID);
}

/** 打开（或聚焦）标签页。返回 true 表示复用了已有标签页，调用方需推送导航事件。 */
export function openTab(window: Window, target: Target | null): boolean {
  const tabs = (window as MainWindow).Zotero_Tabs;
  if (isTabOpen(window)) {
    tabs.select(TAB_ID);
    return true;
  }
  const { container } = tabs.add({
    id: TAB_ID,
    type: TAB_TYPE,
    title: "CiteTheFolder 导图",
    data: {},
    select: true,
  });
  const frame = window.document.createElementNS(XHTML_NS, "iframe") as HTMLIFrameElement;
  frame.id = TAB_FRAME_ID;
  frame.setAttribute("src", uiUrl("tab", target));
  frame.setAttribute("style", "flex: 1; width: 100%; height: 100%; border: 0;");
  container.appendChild(frame);
  return false;
}

export function removeTab(window: Window): void {
  const tabs = (window as MainWindow).Zotero_Tabs;
  if (!tabs) return;
  if (isTabOpen(window)) tabs.close(TAB_ID);
  const original = originalGetState.get(tabs);
  if (original) {
    tabs.getState = original;
    originalGetState.delete(tabs);
  }
}

// ---------- 侧栏（支持上 / 下 / 左 / 右四边停靠） ----------

export function isSidebarVisible(): boolean {
  return Zotero.Prefs.get(PREF_VISIBLE, true) !== false;
}

export function getDockPosition(): DockPosition {
  const raw = String(Zotero.Prefs.get(PREF_DOCK, true) ?? "left");
  if (raw === "top" || raw === "bottom" || raw === "right") return raw;
  return "left";
}

export function setDockPosition(position: DockPosition): void {
  Zotero.Prefs.set(PREF_DOCK, position, true);
  if (!isSidebarVisible()) return;
  for (const window of Zotero.getMainWindows() as unknown as Window[]) {
    removeSidebar(window);
    installSidebar(window);
  }
}

export function installSidebar(window: Window): void {
  const doc = window.document;
  if (doc.getElementById(SIDEBAR_ID)) return;

  const dock = getDockPosition();
  const trees =
    doc.getElementById("zotero-trees") ??
    doc.getElementById("zotero-collections-pane")?.parentElement ??
    doc.getElementById("zotero-item-pane")?.parentElement;
  if (!trees) {
    Zotero.debug("[CiteTheFolder] 找不到侧栏挂载点");
    return;
  }

  const createXUL = (tag: string) => (doc as any).createXULElement(tag) as HTMLElement;
  const splitter = createXUL("splitter");
  splitter.id = SPLITTER_ID;

  const box = createXUL("vbox");
  box.id = SIDEBAR_ID;

  const frame = doc.createElementNS(XHTML_NS, "iframe") as HTMLIFrameElement;
  frame.id = SIDEBAR_FRAME_ID;
  frame.setAttribute("src", uiUrl("sidebar", null));
  frame.setAttribute("style", "flex: 1; width: 100%; height: 100%; border: 0;");
  box.appendChild(frame);

  if ((dock === "top" || dock === "bottom") && trees.parentElement) {
    const parent = trees.parentElement;
    const height = Number(Zotero.Prefs.get(PREF_HEIGHT, true)) || 240;
    splitter.setAttribute("orient", "vertical");
    splitter.style.cursor = "ns-resize";

    box.setAttribute("height", String(height));
    box.style.cssText = `min-height: 120px; height: ${height}px; width: 100%; flex-shrink: 0; display: flex; flex-direction: column;`;

    if (dock === "top") {
      splitter.setAttribute("resizebefore", "closest");
      splitter.setAttribute("resizeafter", "sibling");
      splitter.setAttribute("collapse", "before");
      parent.insertBefore(box, trees);
      parent.insertBefore(splitter, trees);
    } else {
      splitter.setAttribute("resizebefore", "sibling");
      splitter.setAttribute("resizeafter", "closest");
      splitter.setAttribute("collapse", "after");
      const ref = trees.nextSibling;
      parent.insertBefore(splitter, ref);
      parent.insertBefore(box, ref);
    }

    splitter.addEventListener("mouseup", () => {
      const h = Math.round(box.getBoundingClientRect().height);
      if (h > 0) Zotero.Prefs.set(PREF_HEIGHT, h, true);
    });
    return;
  }

  const width = Number(Zotero.Prefs.get(PREF_WIDTH, true)) || 340;
  box.setAttribute("width", String(width));
  box.style.cssText = `min-width: 220px; width: ${width}px; flex-shrink: 0; display: flex; flex-direction: column;`;

  if (dock === "right") {
    const anchor = doc.getElementById("zotero-item-pane");
    const parent = anchor?.parentElement ?? trees;
    splitter.setAttribute("resizebefore", "sibling");
    splitter.setAttribute("resizeafter", "closest");
    splitter.setAttribute("collapse", "after");

    const ref = anchor ? anchor.nextSibling : null;
    parent.insertBefore(splitter, ref);
    parent.insertBefore(box, ref);
  } else {
    const anchor = doc.getElementById("zotero-collections-pane");
    const parent = anchor?.parentElement ?? trees;
    splitter.setAttribute("resizebefore", "closest");
    splitter.setAttribute("resizeafter", "sibling");
    splitter.setAttribute("collapse", "before");

    const ref = parent.firstChild;
    parent.insertBefore(box, ref);
    parent.insertBefore(splitter, ref);
  }

  // 记录拖动后的宽度。
  splitter.addEventListener("mouseup", () => {
    const w = Math.round(box.getBoundingClientRect().width);
    if (w > 0) Zotero.Prefs.set(PREF_WIDTH, w, true);
  });
}

export function removeSidebar(window: Window): void {
  window.document.getElementById(SIDEBAR_ID)?.remove();
  window.document.getElementById(SPLITTER_ID)?.remove();
  window.document.getElementById(DOCK_OVERLAY_ID)?.remove();
}

export function toggleSidebar(): boolean {
  const visible = !isSidebarVisible();
  Zotero.Prefs.set(PREF_VISIBLE, visible, true);
  for (const window of Zotero.getMainWindows() as unknown as Window[]) {
    if (visible) installSidebar(window);
    else removeSidebar(window);
  }
  return visible;
}

let activeDockCleanup: (() => void) | null = null;

/** 拖动侧栏顶部栏时，在 Zotero 主窗口显示上/下/左/右停靠预览，松手切换停靠位置。 */
export function startDockDrag(window: Window, startClientX: number, startClientY: number): void {
  activeDockCleanup?.();
  const doc = window.document;
  doc.getElementById(DOCK_OVERLAY_ID)?.remove();

  const rootEl = doc.documentElement;
  if (!rootEl) return;
  const areaEl = doc.getElementById("zotero-trees")?.parentElement ?? rootEl;
  const area = areaEl.getBoundingClientRect();
  const frameEl = doc.getElementById(SIDEBAR_FRAME_ID) as HTMLIFrameElement | null;
  const frameWin = frameEl?.contentWindow ?? null;
  const frameRect = frameEl?.getBoundingClientRect() ?? { left: 0, top: 0 };

  const overlay = doc.createElementNS(XHTML_NS, "div") as HTMLDivElement;
  overlay.id = DOCK_OVERLAY_ID;
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:99999;cursor:grabbing;background:transparent;";

  const preview = doc.createElementNS(XHTML_NS, "div") as HTMLDivElement;
  preview.style.cssText =
    "position:fixed;pointer-events:none;border-radius:6px;border:2px solid #3b82f6;background:rgba(59,130,246,0.18);display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,0.65);transition:all 80ms ease;";
  overlay.appendChild(preview);
  rootEl.appendChild(overlay);

  const computeDock = (clientX: number, clientY: number): DockPosition => {
    const rx = Math.max(0, Math.min(1, (clientX - area.left) / Math.max(1, area.width)));
    const ry = Math.max(0, Math.min(1, (clientY - area.top) / Math.max(1, area.height)));
    const dLeft = rx;
    const dRight = 1 - rx;
    const dTop = ry;
    const dBottom = 1 - ry;
    const m = Math.min(dLeft, dRight, dTop, dBottom);
    if (m === dTop) return "top";
    if (m === dBottom) return "bottom";
    if (m === dRight) return "right";
    return "left";
  };

  let lastDock: DockPosition = getDockPosition();

  const renderPreview = (pos: DockPosition) => {
    lastDock = pos;
    const pad = 6;
    if (pos === "left") {
      const w = Math.min(340, Math.round(area.width * 0.32));
      preview.style.left = `${area.left + pad}px`;
      preview.style.top = `${area.top + pad}px`;
      preview.style.width = `${w}px`;
      preview.style.height = `${Math.max(80, area.height - pad * 2)}px`;
      preview.textContent = "停靠到最左侧";
    } else if (pos === "right") {
      const w = Math.min(340, Math.round(area.width * 0.32));
      preview.style.left = `${area.right - w - pad}px`;
      preview.style.top = `${area.top + pad}px`;
      preview.style.width = `${w}px`;
      preview.style.height = `${Math.max(80, area.height - pad * 2)}px`;
      preview.textContent = "停靠到最右侧";
    } else if (pos === "top") {
      const h = Math.min(240, Math.round(area.height * 0.32));
      preview.style.left = `${area.left + pad}px`;
      preview.style.top = `${area.top + pad}px`;
      preview.style.width = `${Math.max(120, area.width - pad * 2)}px`;
      preview.style.height = `${h}px`;
      preview.textContent = "停靠到最顶部";
    } else {
      const h = Math.min(240, Math.round(area.height * 0.32));
      preview.style.left = `${area.left + pad}px`;
      preview.style.top = `${area.bottom - h - pad}px`;
      preview.style.width = `${Math.max(120, area.width - pad * 2)}px`;
      preview.style.height = `${h}px`;
      preview.textContent = "停靠到最底部";
    }
  };

  // startClientX / startClientY 来自侧栏 iframe 内客户区坐标，直接加上 frameRect 偏移得到宿主坐标
  renderPreview(computeDock(frameRect.left + startClientX, frameRect.top + startClientY));

  const cleanup = () => {
    window.removeEventListener("mousemove", onHostMove, true);
    window.removeEventListener("mouseup", onHostUp, true);
    window.removeEventListener("keydown", onKey, true);
    try {
      frameWin?.removeEventListener("mousemove", onFrameMove, true);
      frameWin?.removeEventListener("mouseup", onFrameUp, true);
      frameWin?.removeEventListener("keydown", onKey, true);
    } catch {
      // ignore detached iframe
    }
    overlay.remove();
    if (activeDockCleanup === cleanup) activeDockCleanup = null;
  };
  activeDockCleanup = cleanup;

  const finish = (clientX: number, clientY: number) => {
    const finalDock = computeDock(clientX, clientY);
    cleanup();
    if (finalDock !== getDockPosition()) {
      setDockPosition(finalDock);
    }
  };

  const onHostMove = (e: MouseEvent) => {
    e.preventDefault();
    if ((e.buttons & 1) === 0) {
      finish(e.clientX, e.clientY);
      return;
    }
    renderPreview(computeDock(e.clientX, e.clientY));
  };

  const onHostUp = (e: MouseEvent) => {
    e.preventDefault();
    finish(e.clientX, e.clientY);
  };

  // 鼠标按下起源于 iframe 内时，Gecko 会把拖动中的 mousemove/mouseup 发给 iframe 窗口
  const onFrameMove = (e: MouseEvent) => {
    e.preventDefault();
    const hx = frameRect.left + e.clientX;
    const hy = frameRect.top + e.clientY;
    if ((e.buttons & 1) === 0) {
      finish(hx, hy);
      return;
    }
    renderPreview(computeDock(hx, hy));
  };

  const onFrameUp = (e: MouseEvent) => {
    e.preventDefault();
    finish(frameRect.left + e.clientX, frameRect.top + e.clientY);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      cleanup();
    }
  };

  // 防止 unused 警告
  void lastDock;

  window.addEventListener("mousemove", onHostMove, true);
  window.addEventListener("mouseup", onHostUp, true);
  window.addEventListener("keydown", onKey, true);
  try {
    frameWin?.addEventListener("mousemove", onFrameMove, true);
    frameWin?.addEventListener("mouseup", onFrameUp, true);
    frameWin?.addEventListener("keydown", onKey, true);
  } catch {
    // ignore
  }
}

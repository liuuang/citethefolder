/** 插件生命周期钩子：注册菜单、监听 Zotero 数据与选区变化、管理双视窗。 */

import { config } from "../package.json";
import type { Addon } from "./addon";
import type { Target } from "./domain/types";
import { isSelectionSuppressed, selectedTarget } from "./zotero/collectionService";
import { createHandlers } from "./zotero/handlers";
import { Bridge } from "./zotero/hostBridge";
import {
  excludeFromSession,
  installSidebar,
  isSidebarVisible,
  openTab,
  removeSidebar,
  removeTab,
  startDockDrag,
  toggleSidebar,
} from "./zotero/views";

interface MenuManagerApi {
  registerMenu(options: unknown): string | false;
  unregisterMenu?(id: string): void;
}

const menuManager = () => (Zotero as unknown as { MenuManager: MenuManagerApi }).MenuManager;
const mainWindows = () => Zotero.getMainWindows() as unknown as Window[];

const MENU_TOOLS_ID = `${config.addonRef}-tools-menu`;
const MENU_COLLECTION_ID = `${config.addonRef}-collection-menu`;

export function createHooks(addon: Addon) {
  let notifierID: string | null = null;
  let changeTimer: ReturnType<typeof setTimeout> | null = null;
  const selectionCleanups = new WeakMap<Window, () => void>();
  const registeredMenuIDs: string[] = [];

  const openMapTab = (target: Target | null) => {
    const win = Zotero.getMainWindow() as unknown as Window | null;
    if (!win) return;
    const resolved = target ?? selectedTarget();
    const reused = openTab(win, resolved);
    if (reused && resolved) {
      bridge.push(win, {
        channel: "citethefolder-bridge",
        event: "navigate",
        target: resolved,
        mode: "tab",
      });
    }
  };

  const handleStartDockDrag = (screenX: number, screenY: number) => {
    const win = Zotero.getMainWindow() as unknown as Window | null;
    if (win) startDockDrag(win, screenX, screenY);
  };

  const bridge = new Bridge(
    createHandlers(openMapTab, handleStartDockDrag) as Record<string, (args: any) => unknown>,
  );

  const scheduleChanged = () => {
    if (changeTimer !== null) clearTimeout(changeTimer);
    changeTimer = setTimeout(() => {
      changeTimer = null;
      bridge.pushAll({ event: "changed" });
    }, 220);
  };

  const attachSelectionListener = (window: Window) => {
    if (selectionCleanups.has(window)) return;
    const tree = window.document.getElementById("zotero-collections-tree");
    const zp = (window as any).ZoteroPane;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastKey = "";

    const emitSelection = () => {
      if (isSelectionSuppressed()) return;
      const target = selectedTarget();
      const key = target ? `${target.libraryID}:${target.collectionID ?? "root"}` : "";
      if (key === lastKey) return;
      lastKey = key;
      bridge.push(window, {
        channel: "citethefolder-bridge",
        event: "selection",
        target,
      });
    };

    const scheduleEmit = () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        emitSelection();
      }, 60);
    };

    // Zotero 10 的分类树为 VirtualizedTable，核心选区回调在 ZoteroPane.onCollectionSelected
    const origOnSelected =
      zp && typeof zp.onCollectionSelected === "function"
        ? (zp.onCollectionSelected as (...args: unknown[]) => unknown)
        : null;
    if (origOnSelected) {
      zp.onCollectionSelected = function (this: unknown, ...args: unknown[]) {
        const res = origOnSelected.apply(this, args);
        scheduleEmit();
        return res;
      };
    }

    const itemsTree = window.document.getElementById("zotero-items-tree");
    let lastSortKey = "";
    const readSortKey = () => {
      try {
        return `${zp?.getSortField?.() ?? ""}:${zp?.getSortDirection?.() ?? ""}`;
      } catch {
        return "";
      }
    };
    lastSortKey = readSortKey();
    const checkSortChange = () => {
      setTimeout(() => {
        const next = readSortKey();
        if (next && next !== lastSortKey) {
          lastSortKey = next;
          scheduleChanged();
        }
      }, 80);
    };

    tree?.addEventListener("select", scheduleEmit);
    tree?.addEventListener("click", scheduleEmit);
    tree?.addEventListener("keyup", scheduleEmit);
    itemsTree?.addEventListener("click", checkSortChange);

    selectionCleanups.set(window, () => {
      if (timer !== null) clearTimeout(timer);
      if (origOnSelected && zp) {
        zp.onCollectionSelected = origOnSelected;
      }
      tree?.removeEventListener("select", scheduleEmit);
      tree?.removeEventListener("click", scheduleEmit);
      tree?.removeEventListener("keyup", scheduleEmit);
      itemsTree?.removeEventListener("click", checkSortChange);
      selectionCleanups.delete(window);
    });
  };

  return {
    openMapTab,
    toggleSidebar,

    async onStartup(): Promise<void> {
      await Promise.all([
        Zotero.initializationPromise,
        Zotero.unlockPromise,
        Zotero.uiReadyPromise,
      ]);

      const toolsID = menuManager().registerMenu({
        menuID: MENU_TOOLS_ID,
        pluginID: config.addonID,
        target: "main/menubar/tools",
        menus: [
          {
            menuType: "menuitem",
            label: "CiteTheFolder：打开导图标签页",
            onCommand: () => openMapTab(selectedTarget()),
          },
          {
            menuType: "menuitem",
            label: "CiteTheFolder：显示/隐藏导图栏",
            onCommand: () => {
              toggleSidebar();
            },
          },
        ],
      });
      if (toolsID) registeredMenuIDs.push(toolsID);

      const colID = menuManager().registerMenu({
        menuID: MENU_COLLECTION_ID,
        pluginID: config.addonID,
        target: "main/collection",
        menus: [
          {
            menuType: "menuitem",
            label: "在 CiteTheFolder 导图中打开",
            onCommand: () => openMapTab(selectedTarget()),
          },
        ],
      });
      if (colID) registeredMenuIDs.push(colID);

      notifierID = Zotero.Notifier.registerObserver(
        {
          notify: (event: string, type: string) => {
            if (event === "refresh") return;
            if (type === "collection" || type === "collection-item" || type === "item") {
              scheduleChanged();
            }
          },
        },
        ["collection", "collection-item", "item"],
        config.addonRef,
      );

      for (const window of mainWindows()) {
        await this.onMainWindowLoad(window);
      }

      addon.data.initialized = true;
    },

    async onMainWindowLoad(window: Window): Promise<void> {
      excludeFromSession(window);
      bridge.attach(window);
      attachSelectionListener(window);
      if (isSidebarVisible()) {
        installSidebar(window);
      }
    },

    async onMainWindowUnload(window: Window): Promise<void> {
      selectionCleanups.get(window)?.();
      bridge.detach(window);
      removeSidebar(window);
      removeTab(window);
    },

    async onShutdown(): Promise<void> {
      if (changeTimer !== null) {
        clearTimeout(changeTimer);
        changeTimer = null;
      }
      if (notifierID) {
        Zotero.Notifier.unregisterObserver(notifierID);
        notifierID = null;
      }
      for (const id of registeredMenuIDs) {
        menuManager().unregisterMenu?.(id);
      }
      registeredMenuIDs.length = 0;
      for (const window of mainWindows()) {
        await this.onMainWindowUnload(window);
      }
      addon.data.initialized = false;
    },
  };
}

import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type OnNodeDrag,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dimFilter, dimFor, edgeDistance, focusDistances } from "../domain/focusDim";
import { findCollectionPath, layoutTree, searchTree, type LaidOutNode } from "../domain/layout";
import {
  annotationKey,
  LIBRARY_ROOT_KEY,
  type Crumb,
  type MapMeta,
  type MindmapSnapshot,
  type SortMode,
  type Target,
} from "../domain/types";
import { call, getInitialTarget, getViewMode, onHostEvent } from "./bridge";
import { AnnotationModal } from "./components/AnnotationModal";
import { CollectionNode, type CollectionFlowNode } from "./components/CollectionNode";
import { ContextMenu, type ContextMenuState } from "./components/ContextMenu";
import { ItemNode, type ItemFlowNode } from "./components/ItemNode";
import { TopBar, type ViewStyle } from "./components/TopBar";
import { TreemapView } from "./components/TreemapView";
import { syncHostTheme } from "./theme";

const VIEW_STYLE_KEY = "citethefolder.viewStyle";
const SORT_MODE_KEY = "citethefolder.sortMode";

function readInitialViewStyle(): ViewStyle {
  try {
    const saved = window.localStorage.getItem(VIEW_STYLE_KEY);
    if (saved === "mindmap" || saved === "treemap") return saved;
  } catch {
    // ignore storage errors
  }
  return "treemap";
}

function readInitialSortMode(): SortMode {
  try {
    const saved = window.localStorage.getItem(SORT_MODE_KEY);
    if (saved === "zotero" || saved === "auto") return saved;
  } catch {
    // ignore storage errors
  }
  return "zotero";
}

type FlowNode = CollectionFlowNode | ItemFlowNode;

const nodeTypes = {
  collection: CollectionNode,
  item: ItemNode,
};

function targetEquals(a: Target | null, b: Target | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.libraryID === b.libraryID && a.collectionID === b.collectionID;
}

function MindmapWorkspace() {
  const mode = useMemo(() => getViewMode(), []);
  const compact = mode === "sidebar";
  const { fitView } = useReactFlow();

  const [target, setTarget] = useState<Target | null>(() => getInitialTarget());
  const [viewStyle, setViewStyle] = useState<ViewStyle>(() => readInitialViewStyle());
  const [sortMode, setSortMode] = useState<SortMode>(() => readInitialSortMode());
  const [followSelection, setFollowSelection] = useState<boolean>(mode === "sidebar");
  const [snapshot, setSnapshot] = useState<MindmapSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [annotating, setAnnotating] = useState<LaidOutNode | null>(null);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; copy: boolean } | null>(null);

  const followRef = useRef(followSelection);
  followRef.current = followSelection;
  const targetRef = useRef(target);
  targetRef.current = target;
  const viewStyleRef = useRef(viewStyle);
  viewStyleRef.current = viewStyle;
  const sortModeRef = useRef(sortMode);
  sortModeRef.current = sortMode;
  const annotatingRef = useRef(annotating);
  annotatingRef.current = annotating;
  const contextMenuRef = useRef(contextMenu);
  contextMenuRef.current = contextMenu;
  const helpOpenRef = useRef(helpOpen);
  helpOpenRef.current = helpOpen;
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  const loadSnapshot = useCallback(
    async (nextTarget: Target | null, styleOverride?: ViewStyle, sortOverride?: SortMode) => {
      const activeStyle = styleOverride ?? viewStyleRef.current;
      const activeSort = sortOverride ?? sortModeRef.current;
      try {
        let resolvedTarget = nextTarget;
        if (!resolvedTarget) {
          resolvedTarget = await call("getSelection", null);
        }
        const fetchTarget =
          activeStyle === "mindmap" && resolvedTarget
            ? { libraryID: resolvedTarget.libraryID, collectionID: null }
            : resolvedTarget;
        const snap = await call("getSnapshot", { target: fetchTarget, sortMode: activeSort });
        setSnapshot(snap);
        if (resolvedTarget) {
          if (!targetEquals(targetRef.current, resolvedTarget)) {
            setTarget(resolvedTarget);
          }
        } else if (snap && !targetEquals(targetRef.current, snap.target)) {
          setTarget(snap.target);
        }
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  const toggleViewStyle = useCallback(() => {
    const next: ViewStyle = viewStyleRef.current === "treemap" ? "mindmap" : "treemap";
    try {
      window.localStorage.setItem(VIEW_STYLE_KEY, next);
    } catch {
      // ignore
    }
    setViewStyle(next);
    void loadSnapshot(targetRef.current, next);
  }, [loadSnapshot]);

  const toggleSortMode = useCallback(() => {
    const next: SortMode = sortModeRef.current === "zotero" ? "auto" : "zotero";
    try {
      window.localStorage.setItem(SORT_MODE_KEY, next);
    } catch {
      // ignore
    }
    setSortMode(next);
    void loadSnapshot(targetRef.current, undefined, next);
  }, [loadSnapshot]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 同步 Zotero 宿主主题色
  useEffect(() => syncHostTheme(), []);

  // 初始化加载
  useEffect(() => {
    void loadSnapshot(getInitialTarget());
  }, [loadSnapshot]);

  // 订阅宿主事件
  useEffect(() => {
    return onHostEvent((event) => {
      if (event.event === "changed") {
        void loadSnapshot(targetRef.current);
      } else if (event.event === "selection") {
        if (mode === "sidebar" || followRef.current) {
          setSelectedKey(null);
          const prev = targetRef.current;
          setTarget(event.target);
          // 连贯导图模式下，同库切换只需移动视口，无需重新截断树
          if (
            viewStyleRef.current === "mindmap" &&
            event.target &&
            prev &&
            event.target.libraryID === prev.libraryID
          ) {
            return;
          }
          void loadSnapshot(event.target);
        }
      } else if (event.event === "navigate" && event.mode === mode) {
        setFollowSelection(false);
        setSelectedKey(null);
        setTarget(event.target);
        void loadSnapshot(event.target);
      }
    });
  }, [loadSnapshot, mode]);

  const navigateTo = useCallback(
    (nextTarget: Target) => {
      if (mode === "tab") setFollowSelection(false);
      setSelectedKey(null);
      const prev = targetRef.current;
      setTarget(nextTarget);
      void call("selectCollection", { target: nextTarget }).catch(() => {});
      if (
        viewStyleRef.current === "mindmap" &&
        prev &&
        nextTarget.libraryID === prev.libraryID
      ) {
        return;
      }
      void loadSnapshot(nextTarget);
    },
    [loadSnapshot, mode],
  );

  const handleSelectNode = useCallback(
    (laid: LaidOutNode) => {
      if (!snapshot) return;
      setSelectedKey(annotationKey(laid.node));
      if (laid.node.kind === "collection") {
        const isRootLib = laid.depth === 0 && snapshot.target.collectionID === null;
        const nextTarget: Target = {
          libraryID: snapshot.target.libraryID,
          collectionID: isRootLib ? null : laid.node.id,
        };
        if (viewStyleRef.current === "mindmap") {
          setTarget(nextTarget);
        }
        void call("selectCollection", { target: nextTarget }).catch(() => {});
      } else {
        void call("selectItem", {
          itemID: laid.node.id,
          collectionID: laid.parentCollectionID,
        }).catch(() => {});
      }
    },
    [snapshot],
  );

  const persistMeta = useCallback(
    async (nextMeta: MapMeta, force = false) => {
      if (!snapshot) return;
      setSnapshot((prev) => (prev ? { ...prev, meta: nextMeta } : prev));
      if (snapshot.target.collectionID === null) return;
      // 未生成过笔记且非强制时，纯折叠操作不主动创建空笔记。
      if (!force && !snapshot.noteID) return;
      try {
        const res = await call("saveMeta", {
          target: snapshot.target,
          meta: nextMeta,
          force,
        });
        setSnapshot((prev) => (prev ? { ...prev, noteID: res.noteID } : prev));
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [snapshot, showToast],
  );

  const handleToggleCollapse = useCallback(
    (laid: LaidOutNode) => {
      if (!snapshot || laid.node.kind !== "collection") return;
      const key = annotationKey(laid.node);
      const nextMeta: MapMeta = {
        ...snapshot.meta,
        collapsed: {
          ...snapshot.meta.collapsed,
          [key]: !laid.collapsed,
        },
      };
      void persistMeta(nextMeta, false);
    },
    [persistMeta, snapshot],
  );

  const handleSaveAnnotation = useCallback(
    (laid: LaidOutNode, note: string, color: string) => {
      if (!snapshot) return;
      const key = annotationKey(laid.node);
      const nextAnnotations = { ...snapshot.meta.annotations };
      if (!note && !color) {
        delete nextAnnotations[key];
      } else {
        nextAnnotations[key] = {
          note,
          color: color || undefined,
          updatedAt: Date.now(),
        };
      }
      const nextMeta: MapMeta = {
        ...snapshot.meta,
        annotations: nextAnnotations,
      };
      void persistMeta(nextMeta, true).then(() => {
        if (snapshot.target.collectionID !== null) {
          showToast("批注已保存并同步到分类笔记");
        }
      });
    },
    [persistMeta, showToast, snapshot],
  );

  const handleDrillDown = useCallback(
    (collectionID: number) => {
      if (!snapshot) return;
      navigateTo({ libraryID: snapshot.target.libraryID, collectionID });
    },
    [navigateTo, snapshot],
  );

  const handleCreateChild = useCallback(
    async (parentID: number | null) => {
      if (!snapshot) return;
      const name = window.prompt("请输入新子分类名称：", "");
      if (!name || !name.trim()) return;
      try {
        await call("createCollection", {
          libraryID: snapshot.target.libraryID,
          parentID,
          name: name.trim(),
        });
        showToast(`已创建子分类「${name.trim()}」`);
        void loadSnapshot(targetRef.current);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [loadSnapshot, showToast, snapshot],
  );

  const handleRename = useCallback(
    async (collectionID: number, currentName: string) => {
      if (!snapshot) return;
      const next = window.prompt("重命名分类：", currentName);
      if (!next || !next.trim() || next.trim() === currentName) return;
      try {
        await call("renameCollection", { collectionID, name: next.trim() });
        showToast(`已重命名为「${next.trim()}」`);
        void loadSnapshot(targetRef.current);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [loadSnapshot, showToast, snapshot],
  );

  const handleTrashCollection = useCallback(
    async (collectionID: number, name: string) => {
      if (!snapshot) return;
      const ok = window.confirm(
        `确定将分类「${name}」移入回收站吗？\n（仅删除分类，不会删除库中的原始文献）`,
      );
      if (!ok) return;
      try {
        await call("trashCollection", { collectionID });
        showToast(`已删除分类「${name}」`);
        // 若删的是当前根分类，退回上一级面包屑
        if (snapshot.target.collectionID === collectionID && snapshot.breadcrumbs.length >= 2) {
          const parentCrumb = snapshot.breadcrumbs[snapshot.breadcrumbs.length - 2]!;
          navigateTo({ libraryID: snapshot.target.libraryID, collectionID: parentCrumb.id });
        } else {
          void loadSnapshot(targetRef.current);
        }
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [loadSnapshot, navigateTo, showToast, snapshot],
  );

  const handleRemoveItem = useCallback(
    async (itemID: number, collectionID: number, title: string) => {
      if (!snapshot) return;
      const ok = window.confirm(`确定将「${title}」从当前分类中移出吗？\n（文献仍保留在 Zotero 文库中）`);
      if (!ok) return;
      try {
        await call("removeItem", { itemID, collectionID });
        showToast("已从分类移出文献");
        void loadSnapshot(targetRef.current);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [loadSnapshot, showToast, snapshot],
  );

  const handleOpenItem = useCallback(
    (itemID: number) => {
      void call("openItem", { itemID }).catch((e) =>
        showToast(e instanceof Error ? e.message : String(e)),
      );
    },
    [showToast],
  );

  const handleReveal = useCallback(
    (laid: LaidOutNode) => {
      if (!snapshot) return;
      if (laid.node.kind === "collection") {
        void call("revealCollection", {
          target: { libraryID: snapshot.target.libraryID, collectionID: laid.node.id },
        });
      } else {
        void call("revealItem", {
          itemID: laid.node.id,
          collectionID: laid.parentCollectionID,
        });
      }
    },
    [snapshot],
  );

  const handleMoveItem = useCallback(
    async (
      itemID: number,
      fromCollectionID: number | null,
      toCollectionID: number,
      copy: boolean,
    ) => {
      if (!snapshot) return;
      try {
        await call("moveItem", { itemID, fromCollectionID, toCollectionID, copy });
        showToast(copy ? "已添加到目标分类" : "已移动到目标分类");
        void loadSnapshot(targetRef.current);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [loadSnapshot, showToast, snapshot],
  );

  const handleMoveCollection = useCallback(
    async (
      collectionID: number,
      parentID: number | null,
      targetName: string,
      sourceName: string,
    ) => {
      if (!snapshot) return;
      try {
        await call("moveCollection", { collectionID, parentID });
        showToast(`已移动分类「${sourceName}」到「${targetName}」`);
        void loadSnapshot(targetRef.current);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
      }
    },
    [loadSnapshot, showToast, snapshot],
  );

  // 搜索与布局计算
  const searchResult = useMemo(() => {
    if (!snapshot) return { matches: new Set<string>(), expand: new Set<string>() };
    return searchTree(snapshot.root, search);
  }, [snapshot, search]);

  const focusedCollectionID = target?.collectionID ?? snapshot?.target.collectionID ?? null;

  const focusPath = useMemo(() => {
    if (!snapshot || viewStyle !== "mindmap") return [];
    return findCollectionPath(snapshot.root, focusedCollectionID);
  }, [snapshot, viewStyle, focusedCollectionID]);

  const forceExpanded = useMemo(() => {
    const set = new Set<string>(searchResult.expand);
    for (const col of focusPath) set.add(annotationKey(col));
    return set;
  }, [searchResult.expand, focusPath]);

  const displayBreadcrumbs = useMemo<Crumb[]>(() => {
    if (!snapshot) return [];
    if (viewStyle !== "mindmap" || focusPath.length === 0) return snapshot.breadcrumbs;
    return focusPath.map((col, idx) => ({
      id: idx === 0 && col.key === LIBRARY_ROOT_KEY ? null : col.id,
      key: col.key,
      name: col.name,
    }));
  }, [snapshot, viewStyle, focusPath]);

  // 快捷键 Esc 返回父级文件夹（弹窗、菜单或输入框激活时不拦截）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (helpOpenRef.current) {
        e.preventDefault();
        setHelpOpen(false);
        return;
      }
      if (annotatingRef.current || contextMenuRef.current) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (snapshot && displayBreadcrumbs.length >= 2) {
        e.preventDefault();
        const parentCrumb = displayBreadcrumbs[displayBreadcrumbs.length - 2]!;
        navigateTo({ libraryID: snapshot.target.libraryID, collectionID: parentCrumb.id });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [displayBreadcrumbs, navigateTo, snapshot]);

  const layout = useMemo(() => {
    if (!snapshot) return { nodes: [], edges: [] };
    return layoutTree(snapshot.root, {
      density: compact ? "compact" : "comfortable",
      meta: snapshot.meta,
      forceExpanded,
    });
  }, [snapshot, compact, forceExpanded]);

  const laidById = useMemo(() => {
    const map = new Map<string, LaidOutNode>();
    for (const n of layout.nodes) map.set(n.id, n);
    return map;
  }, [layout.nodes]);

  const isLibraryRoot = snapshot?.target.collectionID === null;

  const focusMindmapCamera = useCallback(
    (duration: number) => {
      if (viewStyleRef.current !== "mindmap" || layout.nodes.length === 0) return;
      if (focusedCollectionID !== null) {
        const focusNode = layout.nodes.find(
          (n) => n.node.kind === "collection" && n.node.id === focusedCollectionID,
        );
        if (focusNode) {
          const groupIds = [
            { id: focusNode.id },
            ...layout.nodes
              .filter((n) => n.parentId === focusNode.id)
              .map((n) => ({ id: n.id })),
          ];
          void fitView({
            nodes: groupIds,
            padding: compact ? 0.18 : 0.28,
            duration,
            maxZoom: 1.1,
          });
          return;
        }
      }
      void fitView({ padding: compact ? 0.1 : 0.14, duration, maxZoom: 1.1 });
    },
    [compact, fitView, focusedCollectionID, layout.nodes],
  );

  // 连贯导图下，切换选中节点、展开/折叠或容器尺寸变化时平滑移动视口
  useEffect(() => {
    if (viewStyle !== "mindmap" || layout.nodes.length === 0) return;
    const raf = window.requestAnimationFrame(() => {
      focusMindmapCamera(240);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [viewStyle, layout, focusedCollectionID, focusMindmapCamera]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => {
        focusMindmapCamera(0);
      });
    });
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [focusMindmapCamera]);

  const focusDistancesMap = useMemo(() => {
    if (viewStyle !== "mindmap" || search.trim().length > 0 || layout.nodes.length === 0) {
      return null;
    }
    let focusId: string | null = null;
    if (selectedKey) {
      focusId = layout.nodes.find((n) => annotationKey(n.node) === selectedKey)?.id ?? null;
    } else if (focusedCollectionID !== null) {
      focusId =
        layout.nodes.find(
          (n) => n.node.kind === "collection" && n.node.id === focusedCollectionID,
        )?.id ?? null;
    }
    if (!focusId) return null;
    return focusDistances(layout.edges, [focusId]);
  }, [viewStyle, search, layout.nodes, layout.edges, selectedKey, focusedCollectionID]);

  const flowNodes = useMemo<FlowNode[]>(() => {
    if (!snapshot) return [];
    const hasSearch = search.trim().length > 0;
    return layout.nodes.map((laid): FlowNode => {
      const aKey = annotationKey(laid.node);
      const ann = snapshot.meta.annotations[aKey];
      const isMatch = hasSearch && searchResult.matches.has(aKey);
      const isDimmed = hasSearch && !isMatch && laid.depth > 0;
      const dim = focusDistancesMap ? dimFor(focusDistancesMap.get(laid.id)) : null;
      const focusStyle = dim
        ? {
            opacity: dim.opacity,
            filter: dimFilter(dim),
            transition: "opacity 180ms ease, filter 180ms ease",
          }
        : undefined;

      if (laid.node.kind === "collection") {
        const isTarget = dropTarget?.id === laid.id;
        return {
          id: laid.id,
          type: "collection",
          position: { x: laid.x, y: laid.y },
          draggable: laid.depth > 0,
          style: focusStyle,
          data: {
            laid,
            node: laid.node,
            annotation: ann,
            isRoot: laid.depth === 0,
            isLibraryRoot: laid.depth === 0 && Boolean(isLibraryRoot),
            isSelected:
              selectedKey === aKey ||
              (viewStyle === "mindmap" &&
                focusedCollectionID !== null &&
                laid.node.id === focusedCollectionID),
            isMatch,
            isDimmed,
            isDropTarget: isTarget,
            dropHint: isTarget ? (dropTarget.copy ? "添加到此分类" : "移动到此分类") : undefined,
            compact,
            onToggleCollapse: handleToggleCollapse,
            onDrillDown: handleDrillDown,
            onAnnotate: setAnnotating,
          },
        };
      }

      return {
        id: laid.id,
        type: "item",
        position: { x: laid.x, y: laid.y },
        draggable: true,
        style: focusStyle,
        data: {
          laid,
          node: laid.node,
          annotation: ann,
          isSelected: selectedKey === aKey,
          isMatch,
          isDimmed,
          compact,
          onOpenItem: handleOpenItem,
          onAnnotate: setAnnotating,
        },
      };
    });
  }, [
    snapshot,
    search,
    layout.nodes,
    searchResult.matches,
    focusDistancesMap,
    dropTarget,
    isLibraryRoot,
    selectedKey,
    viewStyle,
    focusedCollectionID,
    compact,
    handleToggleCollapse,
    handleDrillDown,
    handleOpenItem,
  ]);

  const flowEdges = useMemo<Edge[]>(() => {
    return layout.edges.map((edge) => {
      const dist = focusDistancesMap
        ? edgeDistance(focusDistancesMap, edge.source, edge.target)
        : undefined;
      const opacity = focusDistancesMap ? dimFor(dist).opacity : 1;
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "smoothstep",
        animated: false,
        style: {
          strokeWidth: compact ? 1.2 : 1.5,
          opacity,
          transition: "opacity 180ms ease",
        },
      };
    });
  }, [layout.edges, compact, focusDistancesMap]);

  // 拖拽命中目标分类检测
  const findCollectionHit = useCallback(
    (dragged: Node): LaidOutNode | null => {
      const draggedLaid = laidById.get(dragged.id);
      if (!draggedLaid) return null;
      const cx = dragged.position.x + draggedLaid.width / 2;
      const cy = dragged.position.y + draggedLaid.height / 2;

      for (const candidate of layout.nodes) {
        if (candidate.id === dragged.id) continue;
        if (candidate.node.kind !== "collection") continue;
        // 文献不能拖回自己当前直属的同一个父分类
        if (
          draggedLaid.node.kind === "item" &&
          draggedLaid.parentId === candidate.id
        ) {
          continue;
        }
        // 子分类不能拖回当前直接父分类
        if (
          draggedLaid.node.kind === "collection" &&
          draggedLaid.parentId === candidate.id
        ) {
          continue;
        }
        if (
          cx >= candidate.x &&
          cx <= candidate.x + candidate.width &&
          cy >= candidate.y &&
          cy <= candidate.y + candidate.height
        ) {
          return candidate;
        }
      }
      return null;
    },
    [laidById, layout.nodes],
  );

  const onNodeDrag: OnNodeDrag = useCallback(
    (event, dragged) => {
      const hit = findCollectionHit(dragged);
      if (!hit) {
        setDropTarget(null);
        return;
      }
      const copy = Boolean((event as MouseEvent).ctrlKey || (event as MouseEvent).metaKey);
      setDropTarget((prev) =>
        prev && prev.id === hit.id && prev.copy === copy ? prev : { id: hit.id, copy },
      );
    },
    [findCollectionHit],
  );

  const onNodeDragStop: OnNodeDrag = useCallback(
    async (event, dragged) => {
      const hit = findCollectionHit(dragged);
      setDropTarget(null);
      if (!hit || !snapshot || hit.node.kind !== "collection") {
        // 未落在目标上：触发一次布局归位（重新渲染快照坐标）
        setSnapshot((prev) => (prev ? { ...prev } : prev));
        return;
      }
      const draggedLaid = laidById.get(dragged.id);
      if (!draggedLaid) return;

      const copy = Boolean((event as MouseEvent).ctrlKey || (event as MouseEvent).metaKey);
      const targetIsLibraryRoot = hit.depth === 0 && snapshot.target.collectionID === null;

      try {
        if (draggedLaid.node.kind === "item") {
          if (targetIsLibraryRoot) {
            showToast("请将文献拖到具体分类节点上");
            setSnapshot((prev) => (prev ? { ...prev } : prev));
            return;
          }
          await call("moveItem", {
            itemID: draggedLaid.node.id,
            fromCollectionID: draggedLaid.parentCollectionID,
            toCollectionID: hit.node.id,
            copy,
          });
          showToast(copy ? `已添加到「${hit.node.name}」` : `已移动到「${hit.node.name}」`);
        } else {
          await call("moveCollection", {
            collectionID: draggedLaid.node.id,
            parentID: targetIsLibraryRoot ? null : hit.node.id,
          });
          showToast(`已移动分类「${draggedLaid.node.name}」到「${hit.node.name}」`);
        }
        void loadSnapshot(targetRef.current);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error));
        setSnapshot((prev) => (prev ? { ...prev } : prev));
      }
    },
    [findCollectionHit, laidById, loadSnapshot, showToast, snapshot],
  );

  const handleNodeContextMenu = useCallback(
    (clientX: number, clientY: number, screenX: number, screenY: number, laid: LaidOutNode) => {
      if (laid.node.kind === "collection" && snapshot) {
        setContextMenu(null);
        const isRootLib = laid.depth === 0 && snapshot.target.collectionID === null;
        void call("openCollectionMenu", {
          target: {
            libraryID: snapshot.target.libraryID,
            collectionID: isRootLib ? null : laid.node.id,
          },
          screenX,
          screenY,
        }).catch((e) => showToast(e instanceof Error ? e.message : String(e)));
        return;
      }
      setContextMenu({ x: clientX, y: clientY, laid });
    },
    [showToast, snapshot],
  );

  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      const laid = laidById.get(node.id);
      if (laid) handleSelectNode(laid);
    },
    [handleSelectNode, laidById],
  );

  const onNodeContextMenu: NodeMouseHandler = useCallback(
    (event, node) => {
      event.preventDefault();
      const laid = laidById.get(node.id);
      if (!laid) return;
      handleNodeContextMenu(event.clientX, event.clientY, event.screenX, event.screenY, laid);
    },
    [handleNodeContextMenu, laidById],
  );

  if (loading) {
    return <div className="ctf-empty">正在加载分类导图…</div>;
  }

  if (!snapshot) {
    return (
      <div className="ctf-empty">
        <p>请在 Zotero 左侧选择一个分类或文库</p>
      </div>
    );
  }

  return (
    <div className={`ctf-app ${compact ? "is-sidebar" : "is-tab"}`}>
      <TopBar
        mode={mode}
        viewStyle={viewStyle}
        sortMode={sortMode}
        breadcrumbs={displayBreadcrumbs}
        libraryID={snapshot.target.libraryID}
        isLibraryRoot={Boolean(isLibraryRoot)}
        noteID={snapshot.noteID}
        followSelection={followSelection}
        search={search}
        matchCount={searchResult.matches.size}
        truncated={snapshot.truncated}
        onToggleViewStyle={toggleViewStyle}
        onToggleSortMode={toggleSortMode}
        onToggleHelp={() => setHelpOpen((v) => !v)}
        helpOpen={helpOpen}
        onNavigate={navigateTo}
        onSearchChange={setSearch}
        onToggleFollow={() => setFollowSelection((v) => !v)}
        onSyncNote={() => {
          void persistMeta(snapshot.meta, true).then(() => showToast("已生成并同步分类导图笔记"));
        }}
        onOpenNote={() => {
          if (snapshot.noteID) void call("openNote", { noteID: snapshot.noteID });
        }}
        onOpenTab={() => {
          void call("openTab", { target: target ?? snapshot.target });
        }}
        onStartDockDrag={(screenX, screenY) => {
          void call("startDockDrag", { screenX, screenY });
        }}
      />

      <div ref={canvasRef} className="ctf-canvas" onClick={() => setContextMenu(null)}>
        {viewStyle === "treemap" ? (
          <TreemapView
            snapshot={snapshot}
            compact={compact}
            sortMode={sortMode}
            search={search}
            matches={searchResult.matches}
            selectedKey={selectedKey}
            onSelect={handleSelectNode}
            onClearSelection={() => setSelectedKey(null)}
            onDrillDown={handleDrillDown}
            onOpenItem={handleOpenItem}
            onContextMenu={handleNodeContextMenu}
            onMoveItem={(itemID, fromID, toID, copy) =>
              void handleMoveItem(itemID, fromID, toID, copy)
            }
            onMoveCollection={(colID, parentID, targetName, sourceName) =>
              void handleMoveCollection(colID, parentID, targetName, sourceName)
            }
          />
        ) : (
          <>
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              onNodeClick={onNodeClick}
              onPaneClick={() => setSelectedKey(null)}
              onNodeDrag={onNodeDrag}
              onNodeDragStop={onNodeDragStop}
              onNodeContextMenu={onNodeContextMenu}
              fitView
              fitViewOptions={{ padding: compact ? 0.1 : 0.14 }}
              panOnDrag={false}
              panOnScroll={false}
              zoomOnScroll={false}
              zoomOnPinch={false}
              zoomOnDoubleClick={false}
              preventScrolling={false}
              minZoom={0.2}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
              colorMode="system"
            />
          </>
        )}
      </div>

      {contextMenu && (
        <ContextMenu
          menu={contextMenu}
          isLibraryRoot={Boolean(isLibraryRoot)}
          noteID={snapshot.noteID}
          onClose={() => setContextMenu(null)}
          onDrillDown={handleDrillDown}
          onCreateChild={(parentID) => void handleCreateChild(parentID)}
          onRename={(id, name) => void handleRename(id, name)}
          onTrashCollection={(id, name) => void handleTrashCollection(id, name)}
          onOpenItem={handleOpenItem}
          onRemoveItem={(itemID, colID, title) => void handleRemoveItem(itemID, colID, title)}
          onReveal={handleReveal}
          onAnnotate={setAnnotating}
          onOpenNote={() => {
            if (snapshot.noteID) void call("openNote", { noteID: snapshot.noteID });
          }}
          onSyncNote={() => {
            void persistMeta(snapshot.meta, true).then(() => showToast("已生成并同步分类导图笔记"));
          }}
        />
      )}

      {annotating && (
        <AnnotationModal
          title={annotating.node.kind === "collection" ? annotating.node.name : annotating.node.title}
          initial={snapshot.meta.annotations[annotationKey(annotating.node)]}
          onSave={(note, color) => handleSaveAnnotation(annotating, note, color)}
          onClose={() => setAnnotating(null)}
        />
      )}

      {helpOpen && (
        <div className="ctf-modal-backdrop" onClick={() => setHelpOpen(false)}>
          <div className="ctf-modal ctf-help-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ctf-modal-header">
              <span className="ctf-modal-title">CiteTheFolder 使用说明</span>
              <button
                type="button"
                className="ctf-icon-btn"
                onClick={() => setHelpOpen(false)}
                aria-label="关闭"
              >
                ×
              </button>
            </div>
            <ul className="ctf-help-list">
              <li><strong>单击</strong>：同步选中 Zotero 对应分类/文献，并聚焦当前分支（点击空白取消聚焦）。</li>
              <li><strong>双击</strong>：分类下钻进入，文献直接打开 PDF 或条目。</li>
              <li><strong>拖拽归类</strong>：拖动文献或子分类到目标分类即可移动（按住 Ctrl 为复制）。</li>
              <li><strong>右键菜单</strong>：右键分类弹出 Zotero 原生文件夹菜单；右键文献可编辑批注与颜色。</li>
              <li><strong>快捷键</strong>：按 Esc 返回上级父分类。</li>
              <li><strong>停靠位置</strong>：拖动顶部左上角手柄可停靠到视窗最上、最下、最左或最右。</li>
              <li><strong>顶部图标</strong>：依次为「原序 / 自主排序」「矩形树图 / 连贯导图」「独立标签页打开」。</li>
            </ul>
            <div className="ctf-help-legend">
              <span><i style={{ background: "#64748b" }} />嵌套文件夹</span>
              <span><i style={{ background: "#d97706" }} />空文件夹</span>
              <span><i style={{ background: "#e11d48" }} />PDF</span>
              <span><i style={{ background: "#10b981" }} />EPUB/书籍</span>
              <span><i style={{ background: "#0ea5e9" }} />网页/HTML</span>
              <span><i style={{ background: "#3b82f6" }} />期刊</span>
              <span><i style={{ background: "#8b5cf6" }} />会议/预印本</span>
              <span><i style={{ background: "#f97316" }} />Office</span>
              <span><i style={{ background: "#eab308" }} />笔记</span>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="ctf-toast">{toast}</div>}
    </div>
  );
}

export function App() {
  return (
    <ReactFlowProvider>
      <MindmapWorkspace />
    </ReactFlowProvider>
  );
}

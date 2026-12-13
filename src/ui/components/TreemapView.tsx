import { useEffect, useMemo, useRef, useState } from "react";
import { nodeVisualStyle } from "../../domain/formatColor";
import type { LaidOutNode } from "../../domain/layout";
import { layoutTreemap, type TreemapBlock } from "../../domain/treemap";
import { annotationKey, type MindmapSnapshot } from "../../domain/types";

interface TreemapViewProps {
  snapshot: MindmapSnapshot;
  compact: boolean;
  search: string;
  matches: Set<string>;
  selectedKey: string | null;
  onSelect: (laid: LaidOutNode) => void;
  onClearSelection: () => void;
  onDrillDown: (collectionID: number) => void;
  onOpenItem: (itemID: number) => void;
  onContextMenu: (x: number, y: number, screenX: number, screenY: number, laid: LaidOutNode) => void;
  onMoveItem: (itemID: number, fromCollectionID: number | null, toCollectionID: number, copy: boolean) => void;
  onMoveCollection: (collectionID: number, parentID: number | null, targetName: string, sourceName: string) => void;
}

function blockToLaidOut(block: TreemapBlock): LaidOutNode {
  return {
    id: block.id,
    node: block.node,
    depth: block.depth,
    parentId: block.parentId,
    parentCollectionID: block.parentCollectionID,
    x: block.rect.x,
    y: block.rect.y,
    width: block.rect.width,
    height: block.rect.height,
    collapsed: false,
    hiddenCount: 0,
  };
}

export function TreemapView(props: TreemapViewProps) {
  const { snapshot, compact, search, matches } = props;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [hovered, setHovered] = useState<TreemapBlock | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<TreemapBlock | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize((prev) =>
        Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const blocks = useMemo(() => {
    return layoutTreemap(snapshot.root, {
      width: size.width,
      height: size.height,
      compact,
    });
  }, [snapshot.root, size.width, size.height, compact]);

  const hasSearch = search.trim().length > 0;
  const hoveredAnn = hovered ? snapshot.meta.annotations[annotationKey(hovered.node)] : undefined;
  const hoveredStyle = hovered ? nodeVisualStyle(hovered.node, hovered.hasVisibleChildren) : null;

  // 聚焦渐隐：选中某个色块时，非当前分支的其他色块变暗变半透明
  const selectedBlock = useMemo(() => {
    if (hasSearch || !props.selectedKey) return null;
    return blocks.find((b) => annotationKey(b.node) === props.selectedKey) ?? null;
  }, [blocks, hasSearch, props.selectedKey]);

  const isRelatedToSelected = (block: TreemapBlock): boolean => {
    if (!selectedBlock) return true;
    if (block.id === selectedBlock.id) return true;
    // 子孙块：id 以 selectedBlock.id + "/" 开头
    if (block.id.startsWith(`${selectedBlock.id}/`)) return true;
    // 祖先外框：selectedBlock.id 以 block.id + "/" 开头
    if (selectedBlock.id.startsWith(`${block.id}/`)) return true;
    return false;
  };

  const updatePointer = (e: React.MouseEvent) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPointer({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div className="ctf-treemap-wrap">
      <div
        ref={stageRef}
        className="ctf-treemap-stage"
        onMouseMove={updatePointer}
        onMouseLeave={() => setHovered(null)}
        onClick={(e) => {
          if (e.target === stageRef.current) props.onClearSelection();
        }}
        onContextMenu={(e) => {
          // 右键空白区域时，针对当前根分类弹出菜单
          if (e.target !== stageRef.current) return;
          e.preventDefault();
          props.onContextMenu(e.clientX, e.clientY, e.screenX, e.screenY, {
            id: annotationKey(snapshot.root),
            node: snapshot.root,
            depth: 0,
            parentId: null,
            parentCollectionID: null,
            x: 0,
            y: 0,
            width: size.width,
            height: size.height,
            collapsed: false,
            hiddenCount: 0,
          });
        }}
      >
        {blocks.map((block) => {
          const aKey = annotationKey(block.node);
          const ann = snapshot.meta.annotations[aKey];
          const visual = nodeVisualStyle(block.node, block.hasVisibleChildren);
          const baseColor = ann?.color || visual.color;
          const isMatch = hasSearch && matches.has(aKey);
          const isFocusDimmed = Boolean(selectedBlock) && !isRelatedToSelected(block);
          const isDimmed = (hasSearch && !isMatch && !block.hasVisibleChildren) || isFocusDimmed;
          const isHovered = hovered?.id === block.id;
          const isSelected = props.selectedKey === aKey;
          const isDropTarget = dropTargetId === block.id;
          const isCollection = block.node.kind === "collection";
          const canDrag = block.depth > 0;
          const fullName =
            block.node.kind === "collection" ? block.node.name : block.node.title;

          const showTitle = block.rect.width >= 26 && block.rect.height >= 16;
          const minDim = Math.min(block.rect.width, block.rect.height);
          const areaScale = Math.sqrt(block.rect.width * block.rect.height) / 13;
          const titleSize = Number(
            Math.max(9.5, Math.min(16, Math.min(minDim * 0.36, areaScale))).toFixed(1),
          );
          const subSize = Number(Math.max(8.5, Math.min(12, titleSize * 0.8)).toFixed(1));
          const maxLines =
            block.rect.height >= titleSize * 4.4
              ? 3
              : block.rect.height >= titleSize * 2.7
                ? 2
                : 1;
          const showSubtitle =
            !isCollection && block.rect.width >= 76 && block.rect.height >= titleSize * 3.4;
          const showNoteSnippet =
            Boolean(ann?.note) &&
            !block.hasVisibleChildren &&
            block.rect.width >= 90 &&
            block.rect.height >= titleSize * 4.8;

          return (
            <div
              key={block.id}
              className={[
                "ctf-tm-block",
                isCollection ? "is-collection" : "is-item",
                block.hasVisibleChildren ? "is-container" : "is-leaf",
                isHovered ? "is-hovered" : "",
                isSelected ? "is-selected" : "",
                isMatch ? "is-match" : "",
                isDimmed ? "is-dimmed" : "",
                isDropTarget ? "is-drop-target" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{
                left: block.rect.x,
                top: block.rect.y,
                width: block.rect.width,
                height: block.rect.height,
                zIndex: block.depth,
                ["--tm-hue" as string]: baseColor,
              }}
              title={`${fullName}（${visual.label}）`}
              draggable={canDrag}
              onMouseEnter={(e) => {
                e.stopPropagation();
                updatePointer(e);
                setHovered(block);
              }}
              onClick={(e) => {
                e.stopPropagation();
                props.onSelect(blockToLaidOut(block));
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (block.node.kind === "collection") {
                  if (block.depth > 0) props.onDrillDown(block.node.id);
                } else {
                  props.onOpenItem(block.node.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                props.onContextMenu(e.clientX, e.clientY, e.screenX, e.screenY, blockToLaidOut(block));
              }}
              onDragStart={(e) => {
                if (!canDrag) return;
                e.stopPropagation();
                setDragging(block);
                e.dataTransfer.effectAllowed = "copyMove";
                e.dataTransfer.setData("text/plain", block.id);
              }}
              onDragEnd={() => {
                setDragging(null);
                setDropTargetId(null);
              }}
              onDragOver={(e) => {
                if (!dragging || !isCollection || dragging.id === block.id) return;
                if (dragging.parentId === block.id) return;
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = e.ctrlKey || e.metaKey ? "copy" : "move";
                if (dropTargetId !== block.id) setDropTargetId(block.id);
              }}
              onDragLeave={(e) => {
                if (e.currentTarget === e.target && dropTargetId === block.id) {
                  setDropTargetId(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDropTargetId(null);
                if (!dragging || block.node.kind !== "collection") return;
                const copy = Boolean(e.ctrlKey || e.metaKey);
                if (dragging.node.kind === "item") {
                  props.onMoveItem(
                    dragging.node.id,
                    dragging.parentCollectionID,
                    block.node.id,
                    copy,
                  );
                } else {
                  props.onMoveCollection(
                    dragging.node.id,
                    block.node.id,
                    block.node.name,
                    dragging.node.name,
                  );
                }
                setDragging(null);
              }}
            >
              {block.node.kind === "collection" && block.hasVisibleChildren ? (
                <div
                  className="ctf-tm-header"
                  style={{ height: block.headerHeight }}
                >
                  <span className="ctf-tm-title">{block.node.name}</span>
                  {block.rect.width >= 72 && (
                    <span className="ctf-tm-count">{block.weight}</span>
                  )}
                  {ann?.note && <span className="ctf-tm-note-dot" title={ann.note} />}
                </div>
              ) : (
                showTitle && (
                  <div className="ctf-tm-leaf-body">
                    <div
                      className="ctf-tm-leaf-title"
                      style={{ fontSize: `${titleSize}px`, WebkitLineClamp: maxLines }}
                    >
                      {block.node.kind === "collection"
                        ? block.node.name
                        : block.node.title}
                    </div>
                    {showSubtitle && block.node.kind === "item" && (
                      <div className="ctf-tm-leaf-sub" style={{ fontSize: `${subSize}px` }}>
                        {[block.node.creator, block.node.year].filter(Boolean).join(" · ")}
                      </div>
                    )}
                    {showNoteSnippet && ann?.note && (
                      <div className="ctf-tm-leaf-note" style={{ fontSize: `${subSize}px` }}>
                        {ann.note}
                      </div>
                    )}
                    {ann?.note && !showNoteSnippet && (
                      <span className="ctf-tm-note-dot ctf-tm-note-corner" title={ann.note} />
                    )}
                  </div>
                )
              )}
            </div>
          );
        })}

        {hovered && hoveredStyle && !dragging && (
          <div
            className="ctf-tm-tooltip"
            style={{
              left: Math.min(Math.max(6, pointer.x + 12), Math.max(6, size.width - 230)),
              top:
                pointer.y + 76 > size.height
                  ? Math.max(6, pointer.y - 68)
                  : pointer.y + 14,
            }}
          >
            <div className="ctf-tm-tooltip-head">
              <span
                className="ctf-tm-tooltip-swatch"
                style={{ backgroundColor: hoveredAnn?.color || hoveredStyle.color }}
              />
              <span className="ctf-tm-tooltip-kind">{hoveredStyle.label}</span>
            </div>
            <div className="ctf-tm-tooltip-title">
              {hovered.node.kind === "collection" ? hovered.node.name : hovered.node.title}
            </div>
            <div className="ctf-tm-tooltip-meta">
              {hovered.node.kind === "collection"
                ? `${hovered.node.childCollectionCount} 子分类 · ${hovered.node.itemCount} 文献`
                : [hovered.node.creator, hovered.node.year].filter(Boolean).join(" · ")}
            </div>
            {hoveredAnn?.note && (
              <div className="ctf-tm-tooltip-note">{hoveredAnn.note}</div>
            )}
          </div>
        )}
      </div>

      <div className="ctf-tm-statusbar">
        {hovered && hoveredStyle ? (
          <>
            <span
              className="ctf-tm-tooltip-swatch"
              style={{ backgroundColor: hoveredAnn?.color || hoveredStyle.color }}
            />
            <span className="ctf-tm-status-name">
              {hovered.node.kind === "collection"
                ? hovered.node.name
                : hovered.node.title}
            </span>
            <span className="ctf-tm-status-meta">
              {hoveredStyle.label}
              {hovered.node.kind === "collection"
                ? ` · ${hovered.node.childCollectionCount} 子分类 · ${hovered.node.itemCount} 文献`
                : [hovered.node.creator, hovered.node.year].filter(Boolean).length > 0
                  ? ` · ${[hovered.node.creator, hovered.node.year].filter(Boolean).join(" · ")}`
                  : ""}
              {hoveredAnn?.note ? ` · ${hoveredAnn.note}` : ""}
            </span>
          </>
        ) : (
          <span className="ctf-tm-status-meta">
            双击下钻/打开 · Esc 返回上级 · 拖拽归类 · 右键菜单
          </span>
        )}
      </div>
    </div>
  );
}

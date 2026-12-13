import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { nodeVisualStyle } from "../../domain/formatColor";
import type { LaidOutNode } from "../../domain/layout";
import type { CollectionTree, NodeAnnotation } from "../../domain/types";

export interface CollectionNodeData extends Record<string, unknown> {
  laid: LaidOutNode;
  node: CollectionTree;
  annotation?: NodeAnnotation;
  isRoot: boolean;
  isLibraryRoot: boolean;
  isSelected: boolean;
  isMatch: boolean;
  isDimmed: boolean;
  isDropTarget: boolean;
  dropHint?: string;
  compact: boolean;
  onToggleCollapse: (laid: LaidOutNode) => void;
  onDrillDown: (collectionID: number) => void;
  onAnnotate: (laid: LaidOutNode) => void;
}

export type CollectionFlowNode = Node<CollectionNodeData, "collection">;

export function CollectionNode({ data }: NodeProps<CollectionFlowNode>) {
  const {
    laid,
    node,
    annotation,
    isRoot,
    isLibraryRoot,
    isSelected,
    isMatch,
    isDimmed,
    isDropTarget,
    dropHint,
    compact,
  } = data;

  const hasChildren =
    node.children.length > 0 || node.childCollectionCount > 0 || node.itemCount > 0;

  return (
    <div
      className={[
        "ctf-node",
        "ctf-node-collection",
        isRoot ? "is-root" : "",
        isSelected ? "is-selected" : "",
        compact ? "is-compact" : "",
        isMatch ? "is-match" : "",
        isDimmed ? "is-dimmed" : "",
        isDropTarget ? "is-drop-target" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        width: laid.width,
        minHeight: laid.height,
        borderLeftColor: annotation?.color || nodeVisualStyle(node, hasChildren).color,
      }}
      title={`${node.name}（文件夹 · ${node.childCollectionCount} 子分类，${node.itemCount} 文献）`}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!isRoot && !isLibraryRoot) {
          data.onDrillDown(node.id);
        }
      }}
    >
      {!isRoot && (
        <Handle type="target" position={Position.Left} className="ctf-handle" isConnectable={false} />
      )}

      <div className="ctf-node-main">
        <span className="ctf-node-title" title={node.name}>
          {node.name}
        </span>

        {(node.childCollectionCount > 0 || node.itemCount > 0) && (
          <span className="ctf-node-counts" title={`${node.childCollectionCount} 个子分类，${node.itemCount} 篇文献`}>
            {node.childCollectionCount > 0 && <span>{node.childCollectionCount}类</span>}
            {node.itemCount > 0 && <span>{node.itemCount}篇</span>}
          </span>
        )}

        {!isLibraryRoot && (
          <button
            type="button"
            className={`ctf-node-btn nodrag nopan ${annotation?.note ? "has-note" : ""}`}
            title="编辑批注或标记颜色"
            onClick={(e) => {
              e.stopPropagation();
              data.onAnnotate(laid);
            }}
          >
            注
          </button>
        )}

        {!isRoot && hasChildren && (
          <button
            type="button"
            className="ctf-collapse-btn nodrag nopan"
            title={laid.collapsed ? "展开子项" : "折叠子项"}
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleCollapse(laid);
            }}
          >
            {laid.collapsed ? `+${laid.hiddenCount || ""}` : "−"}
          </button>
        )}
      </div>

      {annotation?.note && (
        <div
          className="ctf-node-note"
          title={annotation.note}
          onClick={(e) => {
            e.stopPropagation();
            data.onAnnotate(laid);
          }}
        >
          {annotation.note}
        </div>
      )}

      {isDropTarget && dropHint && <div className="ctf-drop-badge">{dropHint}</div>}

      <Handle type="source" position={Position.Right} className="ctf-handle" isConnectable={false} />
    </div>
  );
}

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { itemVisualStyle } from "../../domain/formatColor";
import type { LaidOutNode } from "../../domain/layout";
import type { ItemLeaf, NodeAnnotation } from "../../domain/types";

export interface ItemNodeData extends Record<string, unknown> {
  laid: LaidOutNode;
  node: ItemLeaf;
  annotation?: NodeAnnotation;
  isSelected: boolean;
  isMatch: boolean;
  isDimmed: boolean;
  compact: boolean;
  onOpenItem: (itemID: number) => void;
  onAnnotate: (laid: LaidOutNode) => void;
}

export type ItemFlowNode = Node<ItemNodeData, "item">;

export function ItemNode({ data }: NodeProps<ItemFlowNode>) {
  const { laid, node, annotation, isSelected, isMatch, isDimmed, compact } = data;
  const visual = itemVisualStyle(node);
  const subtitle = [node.creator, node.year].filter(Boolean).join(" · ");

  return (
    <div
      className={[
        "ctf-node",
        "ctf-node-item",
        isSelected ? "is-selected" : "",
        compact ? "is-compact" : "",
        isMatch ? "is-match" : "",
        isDimmed ? "is-dimmed" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        width: laid.width,
        minHeight: laid.height,
        borderLeftColor: annotation?.color || visual.color,
      }}
      title={`${node.title}（${visual.label}${subtitle ? ` · ${subtitle}` : ""}）`}
      onDoubleClick={(e) => {
        e.stopPropagation();
        data.onOpenItem(node.id);
      }}
    >
      <Handle type="target" position={Position.Left} className="ctf-handle" isConnectable={false} />

      <div className="ctf-node-main">
        <div className="ctf-item-text">
          <div className="ctf-node-title" title={node.title}>
            {node.title}
          </div>
          {(subtitle || node.hasPdf) && (
            <div className="ctf-item-meta" title={subtitle}>
              {node.hasPdf && <span className="ctf-pdf-tag">PDF</span>}
              {subtitle}
            </div>
          )}
        </div>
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
    </div>
  );
}

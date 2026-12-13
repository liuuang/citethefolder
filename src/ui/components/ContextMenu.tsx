import { useEffect } from "react";
import type { LaidOutNode } from "../../domain/layout";

export interface ContextMenuState {
  x: number;
  y: number;
  laid: LaidOutNode;
}

interface ContextMenuProps {
  menu: ContextMenuState;
  isLibraryRoot: boolean;
  noteID: number | null;
  onClose: () => void;
  onDrillDown: (collectionID: number) => void;
  onCreateChild: (parentID: number | null) => void;
  onRename: (collectionID: number, currentName: string) => void;
  onTrashCollection: (collectionID: number, name: string) => void;
  onOpenItem: (itemID: number) => void;
  onRemoveItem: (itemID: number, collectionID: number, title: string) => void;
  onReveal: (laid: LaidOutNode) => void;
  onAnnotate: (laid: LaidOutNode) => void;
  onOpenNote: () => void;
  onSyncNote: () => void;
}

export function ContextMenu(props: ContextMenuProps) {
  const { menu, onClose } = props;
  const { node, depth, parentCollectionID } = menu.laid;

  useEffect(() => {
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const left = Math.min(menu.x, window.innerWidth - 190);
  const top = Math.min(menu.y, window.innerHeight - 240);

  return (
    <div
      className="ctf-context-menu"
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
    >
      {node.kind === "collection" ? (
        <>
          {depth > 0 && (
            <button
              type="button"
              className="ctf-menu-item"
              onClick={() => {
                props.onDrillDown(node.id);
                onClose();
              }}
            >
              下钻进入此分类
            </button>
          )}
          <button
            type="button"
            className="ctf-menu-item"
            onClick={() => {
              props.onCreateChild(depth === 0 && props.isLibraryRoot ? null : node.id);
              onClose();
            }}
          >
            新建子分类…
          </button>
          {depth === 0 && !props.isLibraryRoot && (
            <button
              type="button"
              className="ctf-menu-item"
              onClick={() => {
                if (props.noteID) props.onOpenNote();
                else props.onSyncNote();
                onClose();
              }}
            >
              {props.noteID ? "打开导图笔记" : "生成导图笔记"}
            </button>
          )}
          {!(depth === 0 && props.isLibraryRoot) && (
            <>
              <button
                type="button"
                className="ctf-menu-item"
                onClick={() => {
                  props.onAnnotate(menu.laid);
                  onClose();
                }}
              >
                编辑批注 / 颜色
              </button>
              <button
                type="button"
                className="ctf-menu-item"
                onClick={() => {
                  props.onRename(node.id, node.name);
                  onClose();
                }}
              >
                重命名分类…
              </button>
              <button
                type="button"
                className="ctf-menu-item"
                onClick={() => {
                  props.onReveal(menu.laid);
                  onClose();
                }}
              >
                在 Zotero 中定位
              </button>
              <div className="ctf-menu-sep" />
              <button
                type="button"
                className="ctf-menu-item is-danger"
                onClick={() => {
                  props.onTrashCollection(node.id, node.name);
                  onClose();
                }}
              >
                移入回收站…
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className="ctf-menu-item"
            onClick={() => {
              props.onOpenItem(node.id);
              onClose();
            }}
          >
            打开文献 / PDF
          </button>
          <button
            type="button"
            className="ctf-menu-item"
            onClick={() => {
              props.onAnnotate(menu.laid);
              onClose();
            }}
          >
            编辑批注 / 颜色
          </button>
          <button
            type="button"
            className="ctf-menu-item"
            onClick={() => {
              props.onReveal(menu.laid);
              onClose();
            }}
          >
            在 Zotero 中定位
          </button>
          {parentCollectionID !== null && parentCollectionID > 0 && (
            <>
              <div className="ctf-menu-sep" />
              <button
                type="button"
                className="ctf-menu-item is-danger"
                onClick={() => {
                  props.onRemoveItem(node.id, parentCollectionID, node.title);
                  onClose();
                }}
              >
                从当前分类移出
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

import type { Crumb, Target } from "../../domain/types";
import type { ViewMode } from "../bridge";

export type ViewStyle = "treemap" | "mindmap";

interface TopBarProps {
  mode: ViewMode;
  viewStyle: ViewStyle;
  breadcrumbs: Crumb[];
  libraryID: number;
  isLibraryRoot: boolean;
  noteID: number | null;
  followSelection: boolean;
  search: string;
  matchCount: number;
  truncated: boolean;
  onToggleViewStyle: () => void;
  onNavigate: (target: Target) => void;
  onSearchChange: (value: string) => void;
  onToggleFollow: () => void;
  onSyncNote: () => void;
  onOpenNote: () => void;
  onOpenTab: () => void;
  onStartDockDrag?: (screenX: number, screenY: number) => void;
}

export function TopBar(props: TopBarProps) {
  const compact = props.mode === "sidebar";

  const beginDrag = (downEvent: React.MouseEvent, immediate: boolean) => {
    if (!compact || !props.onStartDockDrag || downEvent.button !== 0) return;
    if (!immediate) {
      const targetEl = downEvent.target as HTMLElement | null;
      if (targetEl?.closest("button, input")) return;
    } else {
      downEvent.stopPropagation();
    }
    const startX = downEvent.clientX;
    const startY = downEvent.clientY;
    if (immediate) {
      downEvent.preventDefault();
      props.onStartDockDrag(startX, startY);
      return;
    }
    const onMove = (e: MouseEvent) => {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) >= 5) {
        cleanup();
        props.onStartDockDrag?.(e.clientX, e.clientY);
      }
    };
    const cleanup = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", cleanup);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", cleanup);
  };

  return (
    <header className={`ctf-topbar ${compact ? "is-compact" : ""}`}>
      <div
        className={`ctf-topbar-row ${compact ? "is-draggable" : ""}`}
        onMouseDown={(e) => beginDrag(e, false)}
      >
        {compact && (
          <span
            className="ctf-drag-grip"
            title="拖动可停靠到最上、最下、最左或最右"
            onMouseDown={(e) => beginDrag(e, true)}
          >
            ⋮⋮
          </span>
        )}
        <nav className="ctf-breadcrumbs" aria-label="分类路径">
          {props.breadcrumbs.map((crumb, idx) => {
            const isLast = idx === props.breadcrumbs.length - 1;
            return (
              <span key={`${crumb.key}-${idx}`} className="ctf-crumb-item">
                {idx > 0 && <span className="ctf-crumb-sep">/</span>}
                <button
                  type="button"
                  className={`ctf-crumb-btn ${isLast ? "is-current" : ""}`}
                  disabled={isLast}
                  title={crumb.name}
                  onClick={() =>
                    props.onNavigate({
                      libraryID: props.libraryID,
                      collectionID: crumb.id,
                    })
                  }
                >
                  {crumb.name}
                </button>
              </span>
            );
          })}
        </nav>

        <div className="ctf-actions">
          <button
            type="button"
            className="ctf-ghost-btn"
            title={
              props.viewStyle === "treemap"
                ? "当前：矩形树图（WizTree 风格），点击切换为思维导图"
                : "当前：思维导图，点击切换为矩形树图（WizTree 风格）"
            }
            onClick={props.onToggleViewStyle}
          >
            {props.viewStyle === "treemap" ? "导图" : "树图"}
          </button>
          {compact ? (
            <button
              type="button"
              className="ctf-ghost-btn"
              title="在独立标签页中打开"
              aria-label="在独立标签页中打开"
              onClick={props.onOpenTab}
            >
              ↗
            </button>
          ) : (
            <>
              {!props.isLibraryRoot && (
                <button
                  type="button"
                  className={`ctf-ghost-btn ${props.noteID ? "is-active" : ""}`}
                  title={props.noteID ? "打开导图笔记" : "将当前分类大纲生成为 Zotero 笔记"}
                  onClick={props.noteID ? props.onOpenNote : props.onSyncNote}
                >
                  {props.noteID ? "打开笔记" : "生成笔记"}
                </button>
              )}
              <button
                type="button"
                className={`ctf-ghost-btn ${props.followSelection ? "is-active" : ""}`}
                title={
                  props.followSelection
                    ? "当前跟随 Zotero 左侧分类切换，点击锁定"
                    : "当前已锁定分类，点击跟随 Zotero 左侧切换"
                }
                onClick={props.onToggleFollow}
              >
                {props.followSelection ? "跟随中" : "已锁定"}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="ctf-topbar-row ctf-search-row">
        <div className="ctf-search-wrap">
          <input
            type="search"
            className="ctf-search-input"
            placeholder="搜索分类、文献或作者..."
            value={props.search}
            onChange={(e) => props.onSearchChange(e.target.value)}
          />
          {props.search.trim() && (
            <span className="ctf-match-badge">{props.matchCount}</span>
          )}
        </div>
        {props.truncated && (
          <span
            className="ctf-warn-badge"
            title="当前分类下节点过多，已截断部分深层节点；双击子分类下钻可查看完整内容"
          >
            已截断
          </span>
        )}
      </div>
    </header>
  );
}

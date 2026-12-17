import type { Crumb, SortMode, Target } from "../../domain/types";
import type { ViewMode } from "../bridge";

export type ViewStyle = "treemap" | "mindmap";

interface TopBarProps {
  mode: ViewMode;
  viewStyle: ViewStyle;
  sortMode: SortMode;
  breadcrumbs: Crumb[];
  libraryID: number;
  isLibraryRoot: boolean;
  noteID: number | null;
  followSelection: boolean;
  search: string;
  matchCount: number;
  truncated: boolean;
  onToggleViewStyle: () => void;
  onToggleSortMode: () => void;
  onToggleHelp: () => void;
  helpOpen: boolean;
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
            className="ctf-ghost-btn ctf-icon-action"
            title={
              props.sortMode === "zotero"
                ? "排序：Zotero 原始顺序（点击切换为自主排序）"
                : "排序：自主按权重排列（点击切换为 Zotero 原始顺序）"
            }
            aria-label={props.sortMode === "zotero" ? "Zotero 原始顺序" : "自主排序"}
            onClick={props.onToggleSortMode}
          >
            {props.sortMode === "zotero" ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <line x1="3" y1="4" x2="13" y2="4" />
                <line x1="3" y1="8" x2="13" y2="8" />
                <line x1="3" y1="12" x2="13" y2="12" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <line x1="3" y1="4" x2="13" y2="4" />
                <line x1="3" y1="8" x2="10" y2="8" />
                <line x1="3" y1="12" x2="7" y2="12" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="ctf-ghost-btn ctf-icon-action"
            title={
              props.viewStyle === "treemap"
                ? "视图：矩形树图（点击切换为思维导图）"
                : "视图：思维导图（点击切换为矩形树图）"
            }
            aria-label={props.viewStyle === "treemap" ? "矩形树图" : "思维导图"}
            onClick={props.onToggleViewStyle}
          >
            {props.viewStyle === "treemap" ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
                <rect x="2.2" y="2.2" width="5.3" height="11.6" rx="1" />
                <rect x="9.5" y="2.2" width="4.3" height="5.2" rx="1" />
                <rect x="9.5" y="9.2" width="4.3" height="4.6" rx="1" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1.8" y="6" width="3.8" height="4" rx="1" />
                <rect x="10.4" y="2.4" width="3.8" height="3.6" rx="1" />
                <rect x="10.4" y="10" width="3.8" height="3.6" rx="1" />
                <path d="M5.6 8 H8 V4.2 H10.4 M8 8 V11.8 H10.4" />
              </svg>
            )}
          </button>
          {compact ? (
            <button
              type="button"
              className="ctf-ghost-btn ctf-icon-action"
              title="在独立标签页中打开"
              aria-label="在独立标签页中打开"
              onClick={props.onOpenTab}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 3.5 H12.5 V10" />
                <line x1="12.5" y1="3.5" x2="3.5" y2="12.5" />
              </svg>
            </button>
          ) : (
            <>
              {!props.isLibraryRoot && (
                <button
                  type="button"
                  className={`ctf-ghost-btn ctf-icon-action ${props.noteID ? "is-active" : ""}`}
                  title={props.noteID ? "打开导图笔记" : "将当前分类大纲生成为 Zotero 笔记"}
                  aria-label={props.noteID ? "打开导图笔记" : "生成导图笔记"}
                  onClick={props.noteID ? props.onOpenNote : props.onSyncNote}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 2.2 H9.5 L12.5 5.2 V13.8 H4 Z" />
                    <path d="M9.5 2.2 V5.2 H12.5" />
                    <line x1="6" y1="8.2" x2="10.5" y2="8.2" />
                    <line x1="6" y1="10.8" x2="9.5" y2="10.8" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className={`ctf-ghost-btn ctf-icon-action ${props.followSelection ? "is-active" : ""}`}
                title={
                  props.followSelection
                    ? "当前跟随 Zotero 左侧分类切换（点击锁定）"
                    : "当前已锁定分类（点击跟随 Zotero 左侧切换）"
                }
                aria-label={props.followSelection ? "跟随中" : "已锁定"}
                onClick={props.onToggleFollow}
              >
                {props.followSelection ? (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6.5 9.5 L9.5 6.5" />
                    <path d="M8.8 4.4 L10.2 3 A2.4 2.4 0 0 1 13.6 6.4 L12.2 7.8" />
                    <path d="M7.2 11.6 L5.8 13 A2.4 2.4 0 0 1 2.4 9.6 L3.8 8.2" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3.5" y="7.2" width="9" height="6.2" rx="1.2" />
                    <path d="M5.5 7.2 V5.2 A2.5 2.5 0 0 1 10.5 5.2 V7.2" />
                  </svg>
                )}
              </button>
            </>
          )}
          <button
            type="button"
            className={`ctf-ghost-btn ctf-icon-action ${props.helpOpen ? "is-active" : ""}`}
            title="功能说明"
            aria-label="功能说明"
            onClick={props.onToggleHelp}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="8" cy="8" r="6" />
              <path d="M6.2 6.2 A1.9 1.9 0 0 1 9.8 6.8 C9.8 8 8 8.2 8 9.4" />
              <circle cx="8" cy="11.6" r="0.6" fill="currentColor" stroke="none" />
            </svg>
          </button>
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
          <button
            type="button"
            className={`ctf-ghost-btn ctf-icon-action ${props.helpOpen ? "is-active" : ""}`}
            title="功能说明"
            aria-label="功能说明"
            onClick={props.onToggleHelp}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="8" cy="8" r="6" />
              <path d="M6.2 6.2 A1.9 1.9 0 0 1 9.8 6.8 C9.8 8 8 8.2 8 9.4" />
              <circle cx="8" cy="11.6" r="0.6" fill="currentColor" stroke="none" />
            </svg>
          </button>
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

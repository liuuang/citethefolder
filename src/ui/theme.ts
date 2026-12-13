/** 从宿主 Zotero 窗口同步真实主题色，使侧栏与软件背景完全一致。 */

function isOpaqueColor(color: string | null | undefined): color is string {
  if (!color) return false;
  const c = color.trim().toLowerCase();
  return c !== "" && c !== "transparent" && c !== "rgba(0, 0, 0, 0)";
}

function findOpaqueBg(win: Window, start: Element | null): string {
  let el: Element | null = start;
  while (el) {
    const bg = win.getComputedStyle(el).backgroundColor;
    if (isOpaqueColor(bg)) return bg;
    el = el.parentElement;
  }
  return "";
}

export function syncHostTheme(): () => void {
  const apply = () => {
    try {
      const parentWin = window.parent;
      const parentDoc = parentWin?.document;
      if (!parentWin || !parentDoc || parentWin === window) return;

      const rootStyle = parentWin.getComputedStyle(parentDoc.documentElement);
      const paneEl =
        parentDoc.getElementById("zotero-collections-pane") ??
        parentDoc.getElementById("zotero-items-pane") ??
        parentDoc.body ??
        parentDoc.documentElement;
      const paneStyle = parentWin.getComputedStyle(paneEl);

      const target = document.documentElement.style;
      const cssVar = (name: string) => rootStyle.getPropertyValue(name).trim();

      const bg =
        findOpaqueBg(parentWin, paneEl) ||
        cssVar("--material-sidepane") ||
        cssVar("--material-background");
      if (bg) target.setProperty("--ctf-bg", bg);

      const surface = cssVar("--material-background") || cssVar("--material-button");
      if (surface) target.setProperty("--ctf-surface", surface);

      const surfaceAlt = cssVar("--material-button") || cssVar("--fill-quinary");
      if (surfaceAlt) target.setProperty("--ctf-surface-alt", surfaceAlt);

      const border = cssVar("--material-panedivider") || cssVar("--material-control-border");
      if (border) target.setProperty("--ctf-border", border);

      const text =
        (isOpaqueColor(paneStyle.color) ? paneStyle.color : "") || cssVar("--fill-primary");
      if (text) target.setProperty("--ctf-text", text);

      const muted = cssVar("--fill-secondary");
      if (muted) target.setProperty("--ctf-text-muted", muted);
    } catch {
      // 非特权环境下退回 styles.css 默认配色
    }
  };

  apply();
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  mq?.addEventListener?.("change", apply);
  return () => mq?.removeEventListener?.("change", apply);
}

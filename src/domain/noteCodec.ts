/**
 * 导图笔记编解码。
 *
 * 笔记正文 = 人类可读的 HTML 大纲 + 末尾的元数据代码块。
 * 元数据放在 <pre> 代码块里而不是隐藏 div：Zotero 笔记编辑器会剥掉未知属性和
 * 隐藏样式，代码块里的纯文本则能在编辑、同步后原样保留。
 */

import {
  annotationKey,
  emptyMeta,
  type CollectionTree,
  type MapMeta,
  type NodeAnnotation,
  type TreeNode,
} from "./types";

export const META_MARKER = "CITETHEFOLDER-META v1";
export const NOTE_TAG = "CiteTheFolder";
export const NOTE_TITLE_PREFIX = "[Map] ";

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    const named: Record<string, string> = {
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
      nbsp: " ",
    };
    return named[body.toLowerCase()] ?? whole;
  });
}

function annotationHtml(annotation: NodeAnnotation | undefined): string {
  if (!annotation?.note.trim()) return "";
  const body = escapeHtml(annotation.note.trim()).replace(/\r?\n/g, "<br>");
  return ` — <em>${body}</em>`;
}

function outline(node: TreeNode, meta: MapMeta): string {
  const note = annotationHtml(meta.annotations[annotationKey(node)]);
  if (node.kind === "item") {
    const extra = [node.creator, node.year].filter(Boolean).join(", ");
    return `<li>📄 ${escapeHtml(node.title)}${extra ? ` (${escapeHtml(extra)})` : ""}${note}</li>`;
  }
  const children = node.children.map((child) => outline(child, meta)).join("");
  return `<li>📁 <strong>${escapeHtml(node.name)}</strong>${note}${
    children ? `<ul>${children}</ul>` : ""
  }</li>`;
}

export function encodeMapNote(root: CollectionTree, meta: MapMeta, now = new Date()): string {
  const rootNote = meta.annotations[annotationKey(root)]?.note.trim();
  const children = root.children.map((child) => outline(child, meta)).join("");
  const payload = JSON.stringify({ ...meta, collectionKey: root.key });
  return [
    `<h1>${escapeHtml(NOTE_TITLE_PREFIX + root.name)}</h1>`,
    rootNote ? `<blockquote><p>${escapeHtml(rootNote).replace(/\r?\n/g, "<br>")}</p></blockquote>` : "",
    `<p>由 CiteTheFolder 生成于 ${escapeHtml(now.toLocaleString())}。在导图中编辑批注，本笔记会自动更新。</p>`,
    children ? `<ul>${children}</ul>` : "<p>（空分类）</p>",
    `<hr>`,
    `<p>⚙ CiteTheFolder 数据（请勿编辑）</p>`,
    `<pre>${escapeHtml(META_MARKER + "\n" + payload)}</pre>`,
  ].join("\n");
}

/** 解析笔记中的元数据。没有或损坏时返回 null。 */
export function decodeMapNote(html: string): MapMeta | null {
  const blocks = html.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi);
  for (const block of blocks) {
    const text = decodeEntities(
      block[1]!.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""),
    ).trim();
    if (!text.startsWith(META_MARKER)) continue;
    try {
      return normalizeMeta(JSON.parse(text.slice(META_MARKER.length)));
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeMeta(raw: unknown): MapMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const meta = emptyMeta(typeof obj.collectionKey === "string" ? obj.collectionKey : "");
  if (obj.annotations && typeof obj.annotations === "object") {
    for (const [key, value] of Object.entries(obj.annotations as Record<string, unknown>)) {
      const v = value as Partial<NodeAnnotation> | null;
      if (!v || typeof v.note !== "string") continue;
      meta.annotations[key] = {
        note: v.note,
        ...(typeof v.color === "string" ? { color: v.color } : {}),
        updatedAt: typeof v.updatedAt === "number" ? v.updatedAt : 0,
      };
    }
  }
  if (obj.collapsed && typeof obj.collapsed === "object") {
    for (const [key, value] of Object.entries(obj.collapsed as Record<string, unknown>)) {
      if (typeof value === "boolean") meta.collapsed[key] = value;
    }
  }
  return meta;
}

/** 元数据中是否有值得保存的内容（用于“按需生成笔记”）。 */
export function hasContent(meta: MapMeta): boolean {
  return Object.values(meta.annotations).some((a) => a.note.trim() || a.color);
}

/** WizTree 风格着色：文件夹与不同格式/类型的文献使用明确区分的颜色与标签。 */

import type { ItemLeaf, TreeNode } from "./types";

export interface NodeVisualStyle {
  color: string;
  label: string;
}

const FOLDER_CONTAINER_STYLE: NodeVisualStyle = {
  color: "#64748b", // 中性石板灰：作为文件夹外框，与彩色文献块清晰区分
  label: "文件夹",
};

const FOLDER_LEAF_STYLE: NodeVisualStyle = {
  color: "#d97706", // 经典文件夹暖黄：空分类或未继续细分的子分类
  label: "文件夹",
};

export function itemVisualStyle(item: ItemLeaf): NodeVisualStyle {
  const fmt = item.format ?? (item.hasPdf ? "pdf" : "");
  switch (fmt) {
    case "pdf":
      return { color: "#e11d48", label: "PDF" };
    case "epub":
      return { color: "#10b981", label: "EPUB" };
    case "html":
      return { color: "#0ea5e9", label: "HTML 快照" };
    case "office":
      return { color: "#f97316", label: "Office 文档" };
    case "text":
      return { color: "#06b6d4", label: "文本 / Markdown" };
    case "image":
      return { color: "#ec4899", label: "图片" };
    case "note":
      return { color: "#eab308", label: "笔记" };
  }

  switch (item.itemType) {
    case "journalArticle":
      return { color: "#3b82f6", label: "期刊文章" };
    case "conferencePaper":
      return { color: "#8b5cf6", label: "会议论文" };
    case "preprint":
      return { color: "#a855f7", label: "预印本" };
    case "book":
    case "bookSection":
      return { color: "#16a34a", label: "书籍" };
    case "thesis":
    case "report":
      return { color: "#14b8a6", label: "学位论文 / 报告" };
    case "webpage":
    case "blogPost":
    case "forumPost":
      return { color: "#0284c7", label: "网页" };
    case "note":
      return { color: "#eab308", label: "笔记" };
    default:
      return { color: "#6366f1", label: item.itemType || "文献" };
  }
}

export function nodeVisualStyle(node: TreeNode, isContainer = false): NodeVisualStyle {
  if (node.kind === "collection") {
    return isContainer ? FOLDER_CONTAINER_STYLE : FOLDER_LEAF_STYLE;
  }
  return itemVisualStyle(node);
}

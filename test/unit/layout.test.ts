import { describe, expect, it } from "vitest";
import { estimateLines, layoutTree, searchTree } from "../../src/domain/layout";
import { emptyMeta, type CollectionTree, type ItemLeaf } from "../../src/domain/types";

const item = (key: string, title = key): ItemLeaf => ({
  kind: "item",
  id: key.charCodeAt(0),
  key,
  title,
  itemType: "journalArticle",
  creator: "Smith",
  year: "2024",
  hasPdf: false,
});

const col = (key: string, children: CollectionTree["children"] = []): CollectionTree => ({
  kind: "collection",
  id: key.length * 100 + key.charCodeAt(0),
  key,
  name: key,
  childCollectionCount: children.filter((c) => c.kind === "collection").length,
  itemCount: children.filter((c) => c.kind === "item").length,
  children,
});

const tree = col("ROOT", [
  col("A", [item("A1"), item("A2"), col("AA", [item("AA1")])]),
  col("B", [item("B1")]),
  item("R1"),
  item("R2", "Deep Learning Survey"),
]);

function overlaps(nodes: ReturnType<typeof layoutTree>["nodes"]): boolean {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      if (a.x !== b.x) continue;
      if (a.y < b.y + b.height && b.y < a.y + a.height) return true;
    }
  }
  return false;
}

describe("layoutTree", () => {
  it("默认只展开根节点的直接子集", () => {
    const { nodes, edges } = layoutTree(tree, { density: "comfortable", meta: emptyMeta("ROOT") });
    expect(nodes.map((n) => n.id)).toEqual(["c:ROOT", "c:A", "c:B", "i:ROOT:R1", "i:ROOT:R2"]);
    expect(edges).toHaveLength(4);
    const a = nodes.find((n) => n.id === "c:A")!;
    expect(a.collapsed).toBe(true);
    expect(a.hiddenCount).toBe(4);
  });

  it("显式展开后显示子孙且无重叠", () => {
    const meta = emptyMeta("ROOT");
    meta.collapsed["c:A"] = false;
    meta.collapsed["c:AA"] = false;
    meta.annotations["i:A1"] = { note: "很长的批注".repeat(20), updatedAt: 1 };
    for (const density of ["compact", "comfortable"] as const) {
      const { nodes } = layoutTree(tree, { density, meta });
      expect(nodes.some((n) => n.id === "i:AA:AA1")).toBe(true);
      expect(overlaps(nodes)).toBe(false);
      const deep = nodes.find((n) => n.id === "i:AA:AA1")!;
      expect(deep.depth).toBe(3);
    }
  });

  it("批注会增加节点高度", () => {
    const meta = emptyMeta("ROOT");
    const before = layoutTree(tree, { density: "comfortable", meta }).nodes[3]!.height;
    meta.annotations["i:R1"] = { note: "note", updatedAt: 1 };
    const after = layoutTree(tree, { density: "comfortable", meta }).nodes[3]!.height;
    expect(after).toBeGreaterThan(before);
  });

  it("forceExpanded 覆盖折叠状态", () => {
    const meta = emptyMeta("ROOT");
    meta.collapsed["c:B"] = true;
    const { nodes } = layoutTree(tree, {
      density: "compact",
      meta,
      forceExpanded: new Set(["c:B"]),
    });
    expect(nodes.some((n) => n.id === "i:B:B1")).toBe(true);
  });
});

describe("searchTree", () => {
  it("返回命中与需展开的祖先", () => {
    const { matches, expand } = searchTree(tree, "aa1");
    expect([...matches]).toEqual(["i:AA1"]);
    expect([...expand].sort()).toEqual(["c:A", "c:AA", "c:ROOT"]);
  });
  it("按标题搜索文献", () => {
    expect(searchTree(tree, "deep").matches.has("i:R2")).toBe(true);
    expect(searchTree(tree, "  ").matches.size).toBe(0);
  });
});

describe("estimateLines", () => {
  it("中文按双宽计算", () => {
    expect(estimateLines("", 10)).toBe(0);
    expect(estimateLines("abcde", 10)).toBe(1);
    expect(estimateLines("中文中文中文", 10)).toBe(2);
    expect(estimateLines("a\nb", 10)).toBe(2);
  });
});

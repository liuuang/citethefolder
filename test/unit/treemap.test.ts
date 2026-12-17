import { describe, expect, it } from "vitest";
import { layoutTreemap } from "../../src/domain/treemap";
import type { CollectionTree, ItemLeaf } from "../../src/domain/types";

function makeItem(id: number, title: string): ItemLeaf {
  return {
    kind: "item",
    id,
    key: `I${id}`,
    title,
    itemType: "journalArticle",
    creator: "Author",
    year: "2025",
    hasPdf: true,
  };
}

function makeCol(id: number, name: string, children: (CollectionTree | ItemLeaf)[]): CollectionTree {
  return {
    kind: "collection",
    id,
    key: `C${id}`,
    name,
    childCollectionCount: children.filter((c) => c.kind === "collection").length,
    itemCount: children.filter((c) => c.kind === "item").length,
    children,
  };
}

describe("layoutTreemap", () => {
  it("在宽高为 0 时返回空列表", () => {
    const root = makeCol(1, "Root", [makeItem(1, "Paper")]);
    expect(layoutTreemap(root, { width: 0, height: 400 })).toEqual([]);
    expect(layoutTreemap(root, { width: 400, height: 0 })).toEqual([]);
  });

  it("所有块都严格位于画布边界内且同级块互不重叠", () => {
    const root = makeCol(1, "Root", [
      makeCol(2, "Deep Learning", [makeItem(11, "A"), makeItem(12, "B"), makeItem(13, "C")]),
      makeCol(3, "Systems", [makeItem(21, "D"), makeItem(22, "E")]),
      makeItem(31, "Survey"),
    ]);

    const width = 600;
    const height = 400;
    const blocks = layoutTreemap(root, { width, height });
    expect(blocks.length).toBeGreaterThan(0);

    for (const b of blocks) {
      expect(b.rect.x).toBeGreaterThanOrEqual(0);
      expect(b.rect.y).toBeGreaterThanOrEqual(0);
      expect(b.rect.x + b.rect.width).toBeLessThanOrEqual(width + 0.01);
      expect(b.rect.y + b.rect.height).toBeLessThanOrEqual(height + 0.01);
    }

    // 顶层块（depth === 1）之间不应重叠
    const topLevel = blocks.filter((b) => b.depth === 1);
    expect(topLevel).toHaveLength(3);
    for (let i = 0; i < topLevel.length; i++) {
      for (let j = i + 1; j < topLevel.length; j++) {
        const a = topLevel[i]!.rect;
        const b = topLevel[j]!.rect;
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        expect(overlapX <= 0.01 || overlapY <= 0.01).toBe(true);
      }
    }
  });

  it("文献更多的分类占据更大的面积", () => {
    const big = makeCol(2, "Big", [makeItem(1, "1"), makeItem(2, "2"), makeItem(3, "3"), makeItem(4, "4")]);
    const small = makeCol(3, "Small", [makeItem(5, "5")]);
    const root = makeCol(1, "Root", [big, small]);

    const blocks = layoutTreemap(root, { width: 500, height: 300 });
    const bigBlock = blocks.find((b) => b.node.kind === "collection" && b.node.id === 2)!;
    const smallBlock = blocks.find((b) => b.node.kind === "collection" && b.node.id === 3)!;
    const bigArea = bigBlock.rect.width * bigBlock.rect.height;
    const smallArea = smallBlock.rect.width * smallBlock.rect.height;
    expect(bigArea).toBeGreaterThan(smallArea * 3);
  });

  it("空分类仍可渲染为根块", () => {
    const empty = makeCol(1, "Empty", []);
    const blocks = layoutTreemap(empty, { width: 320, height: 240 });
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.depth).toBe(0);
    expect(blocks[0]!.node.kind).toBe("collection");
  });

  it("顶层仅有单个分类时，下层多个同级节点仍分配不同色系", () => {
    const root = makeCol(0, "我的文库", [
      makeCol(1, "1", [
        makeCol(2, "123", [makeCol(3, "wasds", [])]),
        makeCol(4, "你好", []),
        makeCol(5, "松松", []),
      ]),
    ]);
    const blocks = layoutTreemap(root, { width: 340, height: 600, compact: true });
    const level2 = blocks.filter((b) => b.depth === 2);
    expect(level2).toHaveLength(3);
    const branchSet = new Set(level2.map((b) => b.branchIndex));
    expect(branchSet.size).toBe(3);
  });

  it("zotero 原序模式保持输入顺序，auto 模式按权重降序排列", () => {
    const smallFirst = makeCol(2, "A-Small", [makeItem(1, "1")]);
    const bigSecond = makeCol(3, "B-Big", [
      makeItem(2, "2"),
      makeItem(3, "3"),
      makeItem(4, "4"),
      makeItem(5, "5"),
    ]);
    const root = makeCol(1, "Root", [smallFirst, bigSecond]);

    const zoteroBlocks = layoutTreemap(root, { width: 500, height: 300, sortMode: "zotero" });
    const zoteroTop = zoteroBlocks.filter((b) => b.depth === 1);
    expect(zoteroTop[0]!.node.id).toBe(2);
    expect(zoteroTop[1]!.node.id).toBe(3);

    const autoBlocks = layoutTreemap(root, { width: 500, height: 300, sortMode: "auto" });
    const autoTop = autoBlocks.filter((b) => b.depth === 1);
    expect(autoTop[0]!.node.id).toBe(3);
    expect(autoTop[1]!.node.id).toBe(2);
  });
});

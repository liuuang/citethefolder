import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  decodeMapNote,
  encodeMapNote,
  hasContent,
  META_MARKER,
} from "../../src/domain/noteCodec";
import { emptyMeta, type CollectionTree } from "../../src/domain/types";

const root: CollectionTree = {
  kind: "collection",
  id: 1,
  key: "ROOTKEY",
  name: "综述 <AI> & ML",
  childCollectionCount: 1,
  itemCount: 1,
  children: [
    {
      kind: "collection",
      id: 2,
      key: "SUB",
      name: "子分类",
      childCollectionCount: 0,
      itemCount: 0,
      children: [],
    },
    {
      kind: "item",
      id: 3,
      key: "ITEM",
      title: "Attention Is All You Need",
      itemType: "journalArticle",
      creator: "Vaswani et al.",
      year: "2017",
      hasPdf: true,
    },
  ],
};

describe("noteCodec", () => {
  it("生成可读大纲并能往返解析元数据", () => {
    const meta = emptyMeta("ROOTKEY");
    meta.annotations["c:ROOTKEY"] = { note: "总览：<重要>\n第二行", updatedAt: 5 };
    meta.annotations["i:ITEM"] = { note: "经典论文", color: "#f00", updatedAt: 6 };
    meta.collapsed["c:SUB"] = false;
    const html = encodeMapNote(root, meta);

    expect(html).toContain("<h1>[Map] 综述 &lt;AI&gt; &amp; ML</h1>");
    expect(html).toContain("Attention Is All You Need");
    expect(html).toContain("<em>经典论文</em>");
    expect(html).not.toContain("<重要>");

    const decoded = decodeMapNote(html);
    expect(decoded).toEqual(meta);
  });

  it("兼容笔记编辑器改写后的代码块（<code>、<br>、实体）", () => {
    const payload = JSON.stringify({
      collectionKey: "K",
      annotations: { "i:X": { note: "a<b", updatedAt: 1 } },
      collapsed: { "c:Y": true, bad: "x" },
    });
    const escaped = payload.replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const html = `<p>x</p><pre class="x"><code>${META_MARKER}<br>${escaped}</code></pre>`;
    const meta = decodeMapNote(html)!;
    expect(meta.annotations["i:X"]!.note).toBe("a<b");
    expect(meta.collapsed).toEqual({ "c:Y": true });
  });

  it("损坏或缺失的数据返回 null", () => {
    expect(decodeMapNote("<p>hello</p>")).toBeNull();
    expect(decodeMapNote(`<pre>${META_MARKER}\n{broken</pre>`)).toBeNull();
    expect(decodeMapNote(`<pre>other</pre>`)).toBeNull();
  });

  it("decodeEntities 处理数字与命名实体", () => {
    expect(decodeEntities("&#20013;&#x6587;&amp;&nbsp;&unknown;")).toBe("中文& &unknown;");
  });

  it("hasContent 判断是否需要生成笔记", () => {
    const meta = emptyMeta("K");
    expect(hasContent(meta)).toBe(false);
    meta.annotations["i:A"] = { note: "  ", updatedAt: 1 };
    expect(hasContent(meta)).toBe(false);
    meta.annotations["i:A"] = { note: "x", updatedAt: 1 };
    expect(hasContent(meta)).toBe(true);
  });
});

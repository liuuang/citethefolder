import { describe, expect, it } from "vitest";
import { dimFor, edgeDistance, focusDistances } from "../../src/domain/focusDim";

describe("focusDim", () => {
  it("按无向距离逐层扩散并计算渐隐透明度", () => {
    const links = [
      { source: "root", target: "a" },
      { source: "a", target: "a1" },
      { source: "root", target: "b" },
      { source: "b", target: "b1" },
    ];
    const dist = focusDistances(links, ["a"]);
    expect(dist.get("a")).toBe(0);
    expect(dist.get("root")).toBe(1);
    expect(dist.get("a1")).toBe(1);
    expect(dist.get("b")).toBe(2);
    expect(dist.get("b1")).toBe(3);

    expect(dimFor(0).opacity).toBe(1);
    expect(dimFor(1).opacity).toBeLessThan(1);
    expect(dimFor(1).opacity).toBeGreaterThan(dimFor(2).opacity);
    expect(dimFor(3).opacity).toBe(dimFor(2).opacity);
    expect(dimFor(undefined).opacity).toBe(dimFor(2).opacity);
  });

  it("连线距离取两端中离焦点更远的一端", () => {
    const dist = new Map([
      ["a", 0],
      ["root", 1],
      ["b", 2],
    ]);
    expect(edgeDistance(dist, "root", "a")).toBe(1);
    expect(edgeDistance(dist, "root", "b")).toBe(2);
    expect(edgeDistance(dist, "root", "other")).toBeUndefined();
  });
});

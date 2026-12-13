import { describe, expect, it } from "vitest";
import { canMoveCollection } from "../../src/domain/treeGuard";

// 1 ─ 2 ─ 3 ─ 4
//  └─ 5
const parents: Record<number, number | null> = { 1: null, 2: 1, 3: 2, 4: 3, 5: 1, 6: null };
const parentOf = (id: number) => parents[id] ?? null;

describe("canMoveCollection", () => {
  it("允许移动到无关分类或库根", () => {
    expect(canMoveCollection(3, 5, parentOf)).toBe(true);
    expect(canMoveCollection(2, 6, parentOf)).toBe(true);
    expect(canMoveCollection(4, null, parentOf)).toBe(true);
  });
  it("禁止移动到自身", () => {
    expect(canMoveCollection(2, 2, parentOf)).toBe(false);
  });
  it("禁止移动到直接子分类或深层子孙", () => {
    expect(canMoveCollection(2, 3, parentOf)).toBe(false);
    expect(canMoveCollection(1, 4, parentOf)).toBe(false);
  });
  it("数据有环时保守拒绝", () => {
    const loop: Record<number, number> = { 10: 11, 11: 10 };
    expect(canMoveCollection(1, 10, (id) => loop[id] ?? null)).toBe(false);
  });
});

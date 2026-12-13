/** 分类移动防环校验。 */

/**
 * 判断能否把 sourceID 分类移动到 targetParentID 之下（null 表示库根）。
 * parentOf 返回某分类的父分类 ID，没有父分类时返回 null。
 */
export function canMoveCollection(
  sourceID: number,
  targetParentID: number | null,
  parentOf: (id: number) => number | null,
): boolean {
  if (targetParentID === null) return true;
  if (targetParentID === sourceID) return false;
  // 从目标向上回溯，若途经 source，则目标是 source 的子孙。
  const seen = new Set<number>();
  let cursor: number | null = targetParentID;
  while (cursor !== null) {
    if (cursor === sourceID) return false;
    if (seen.has(cursor)) return false; // 数据本身有环，保守拒绝
    seen.add(cursor);
    cursor = parentOf(cursor);
  }
  return true;
}

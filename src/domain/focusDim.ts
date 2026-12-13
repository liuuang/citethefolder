/**
 * 聚焦渐隐：选中/聚焦某个节点后，按树关系距离逐级变暗变半透明，突出当前焦点与直接关联。
 */

export interface DimStyle {
  opacity: number;
  brightness: number;
}

export interface FocusStrength {
  fadeDistance: number;
  minOpacity: number;
  minBrightness: number;
}

export const DEFAULT_FOCUS_STRENGTH: FocusStrength = {
  fadeDistance: 2,
  minOpacity: 0.24,
  minBrightness: 0.82,
};

const round = (value: number) => Math.round(value * 1000) / 1000;

export function dimFor(
  distance: number | undefined,
  strength: FocusStrength = DEFAULT_FOCUS_STRENGTH,
): DimStyle {
  const progress = distance === undefined ? 1 : Math.min(1, distance / strength.fadeDistance);
  const fade = (floor: number) => round(1 - (1 - floor) * progress);
  return {
    opacity: fade(strength.minOpacity),
    brightness: fade(strength.minBrightness),
  };
}

export function dimFilter(dim: DimStyle): string | undefined {
  return dim.brightness >= 0.999 ? undefined : `brightness(${dim.brightness})`;
}

/** 从焦点节点出发沿无向边 BFS，返回每个可达节点到焦点的最短跳数。 */
export function focusDistances(
  links: readonly { source: string; target: string }[],
  focus: readonly string[],
): Map<string, number> {
  const neighbors = new Map<string, string[]>();
  const connect = (from: string, to: string) => {
    const list = neighbors.get(from) ?? [];
    list.push(to);
    neighbors.set(from, list);
  };
  for (const { source, target } of links) {
    connect(source, target);
    connect(target, source);
  }

  const distances = new Map(focus.map((id) => [id, 0]));
  let layer = [...focus];
  while (layer.length > 0) {
    const next: string[] = [];
    for (const id of layer) {
      for (const neighbor of neighbors.get(id) ?? []) {
        if (distances.has(neighbor)) continue;
        distances.set(neighbor, distances.get(id)! + 1);
        next.push(neighbor);
      }
    }
    layer = next;
  }
  return distances;
}

export function edgeDistance(
  distances: ReadonlyMap<string, number>,
  source: string,
  target: string,
): number | undefined {
  const a = distances.get(source);
  const b = distances.get(target);
  return a === undefined || b === undefined ? undefined : Math.max(a, b);
}

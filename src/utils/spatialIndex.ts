import type {FabricObject} from 'fabric';

export interface WorldRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface SpatialEntry<T = FabricObject> {
  id: string;
  order: number;
  bounds: WorldRect;
  item: T;
}

/**
 * Spatial Hash Grid for O(1)/O(k) viewport culling, fast nearest-neighbor smart snapping,
 * and accelerated hit-testing across documents with thousands of canvas objects.
 */
export class SpatialHashGrid<T = FabricObject> {
  private readonly cellSize: number;
  private cells = new Map<string, Set<string>>();
  private entries = new Map<string, SpatialEntry<T>>();

  constructor(cellSize = 256) {
    this.cellSize = Math.max(32, cellSize);
  }

  private getCellRange(bounds: WorldRect): {
    minCx: number;
    maxCx: number;
    minCy: number;
    maxCy: number;
  } {
    const cs = this.cellSize;
    return {
      minCx: Math.floor(bounds.left / cs),
      maxCx: Math.floor(bounds.right / cs),
      minCy: Math.floor(bounds.top / cs),
      maxCy: Math.floor(bounds.bottom / cs),
    };
  }

  private cellKey(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  clear(): void {
    this.cells.clear();
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }

  insert(entry: SpatialEntry<T>): void {
    if (this.entries.has(entry.id)) {
      this.remove(entry.id);
    }
    this.entries.set(entry.id, entry);
    const {minCx, maxCx, minCy, maxCy} = this.getCellRange(entry.bounds);
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        const key = this.cellKey(cx, cy);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = new Set<string>();
          this.cells.set(key, bucket);
        }
        bucket.add(entry.id);
      }
    }
  }

  remove(id: string): void {
    const existing = this.entries.get(id);
    if (!existing) return;
    const {minCx, maxCx, minCy, maxCy} = this.getCellRange(existing.bounds);
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        const key = this.cellKey(cx, cy);
        const bucket = this.cells.get(key);
        if (bucket) {
          bucket.delete(id);
          if (bucket.size === 0) this.cells.delete(key);
        }
      }
    }
    this.entries.delete(id);
  }

  rebuild(list: SpatialEntry<T>[]): void {
    this.clear();
    for (let i = 0; i < list.length; i += 1) {
      this.insert(list[i]);
    }
  }

  queryRect(rect: WorldRect): SpatialEntry<T>[] {
    const {minCx, maxCx, minCy, maxCy} = this.getCellRange(rect);
    const seen = new Set<string>();
    const results: SpatialEntry<T>[] = [];
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        const bucket = this.cells.get(this.cellKey(cx, cy));
        if (!bucket) continue;
        for (const id of bucket) {
          if (seen.has(id)) continue;
          seen.add(id);
          const entry = this.entries.get(id);
          if (!entry) continue;
          if (
            entry.bounds.right >= rect.left &&
            entry.bounds.left <= rect.right &&
            entry.bounds.bottom >= rect.top &&
            entry.bounds.top <= rect.bottom
          ) {
            results.push(entry);
          }
        }
      }
    }
    results.sort((a, b) => a.order - b.order);
    return results;
  }

  queryPoint(x: number, y: number, pad = 2): SpatialEntry<T>[] {
    return this.queryRect({
      left: x - pad,
      top: y - pad,
      right: x + pad,
      bottom: y + pad,
    });
  }

  getWorldBounds(): WorldRect | null {
    if (this.entries.size === 0) return null;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const entry of this.entries.values()) {
      if (entry.bounds.left < left) left = entry.bounds.left;
      if (entry.bounds.top < top) top = entry.bounds.top;
      if (entry.bounds.right > right) right = entry.bounds.right;
      if (entry.bounds.bottom > bottom) bottom = entry.bounds.bottom;
    }
    return {left, top, right, bottom};
  }
}

export function getFabricObjectWorldRect(obj: FabricObject): WorldRect {
  const tl = obj.getPointByOrigin('left', 'top');
  const w = Math.max(1, obj.getScaledWidth());
  const h = Math.max(1, obj.getScaledHeight());
  // Account cleanly for rotated objects using bounding rect when angled
  if (obj.angle && Math.abs(obj.angle % 360) > 0.1) {
    const coords = obj.getCoords();
    if (coords && coords.length === 4) {
      const xs = coords.map((p) => p.x);
      const ys = coords.map((p) => p.y);
      return {
        left: Math.min(...xs),
        top: Math.min(...ys),
        right: Math.max(...xs),
        bottom: Math.max(...ys),
      };
    }
  }
  return {
    left: tl.x,
    top: tl.y,
    right: tl.x + w,
    bottom: tl.y + h,
  };
}

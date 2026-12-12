import type {CanvasGuide, CanvasPage} from '../types/creova';
import type {WorldRect} from './spatialIndex';

export interface SnapLine {
  axis: 'x' | 'y';
  position: number;
  start: number;
  end: number;
  kind: 'edge' | 'center' | 'artboard' | 'guide';
}

export interface SpacingBadge {
  axis: 'x' | 'y';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distance: number;
}

export interface SnapResult {
  dx: number;
  dy: number;
  lines: SnapLine[];
  spacings: SpacingBadge[];
}

export interface SnapConfig {
  enabled: boolean;
  snapToObjects: boolean;
  snapToGrid: boolean;
  snapToSpacing: boolean;
  gridSize: number;
  sensitivityPx: number;
}

export const DEFAULT_SNAP_CONFIG: SnapConfig = {
  enabled: true,
  snapToObjects: true,
  snapToGrid: false,
  snapToSpacing: true,
  gridSize: 20,
  sensitivityPx: 7,
};

/**
 * Computes smart alignment snapping across nearby canvas objects, artboard frames,
 * user guides, equal spacing gaps, and optional grid increments.
 */
export function computeSmartSnap(
  moving: WorldRect,
  candidates: WorldRect[],
  artboards: CanvasPage[],
  guides: CanvasGuide[],
  config: SnapConfig,
  zoom = 1
): SnapResult {
  if (!config.enabled) {
    return {dx: 0, dy: 0, lines: [], spacings: []};
  }

  const tol = Math.max(2, config.sensitivityPx) / Math.max(0.15, zoom);
  const mw = moving.right - moving.left;
  const mh = moving.bottom - moving.top;
  const mcx = moving.left + mw / 2;
  const mcy = moving.top + mh / 2;

  const xTargets: Array<{pos: number; start: number; end: number; kind: SnapLine['kind']}> = [];
  const yTargets: Array<{pos: number; start: number; end: number; kind: SnapLine['kind']}> = [];

  if (config.snapToObjects) {
    for (const ab of artboards) {
      const ax = ab.x ?? 0;
      const ay = ab.y ?? 0;
      const ar = ax + ab.width;
      const abot = ay + ab.height;
      xTargets.push(
        {pos: ax, start: ay, end: abot, kind: 'artboard'},
        {pos: ax + ab.width / 2, start: ay, end: abot, kind: 'artboard'},
        {pos: ar, start: ay, end: abot, kind: 'artboard'}
      );
      yTargets.push(
        {pos: ay, start: ax, end: ar, kind: 'artboard'},
        {pos: ay + ab.height / 2, start: ax, end: ar, kind: 'artboard'},
        {pos: abot, start: ax, end: ar, kind: 'artboard'}
      );
    }

    for (const g of guides) {
      if (g.axis === 'x') {
        xTargets.push({pos: g.position, start: moving.top - 400, end: moving.bottom + 400, kind: 'guide'});
      } else {
        yTargets.push({pos: g.position, start: moving.left - 400, end: moving.right + 400, kind: 'guide'});
      }
    }

    for (const c of candidates) {
      const ccx = (c.left + c.right) / 2;
      const ccy = (c.top + c.bottom) / 2;
      xTargets.push(
        {pos: c.left, start: Math.min(c.top, moving.top), end: Math.max(c.bottom, moving.bottom), kind: 'edge'},
        {pos: ccx, start: Math.min(c.top, moving.top), end: Math.max(c.bottom, moving.bottom), kind: 'center'},
        {pos: c.right, start: Math.min(c.top, moving.top), end: Math.max(c.bottom, moving.bottom), kind: 'edge'}
      );
      yTargets.push(
        {pos: c.top, start: Math.min(c.left, moving.left), end: Math.max(c.right, moving.right), kind: 'edge'},
        {pos: ccy, start: Math.min(c.left, moving.left), end: Math.max(c.right, moving.right), kind: 'center'},
        {pos: c.bottom, start: Math.min(c.left, moving.left), end: Math.max(c.right, moving.right), kind: 'edge'}
      );
    }
  }

  let bestDx = 0;
  let bestDistX = tol + 0.001;
  let bestLineX: SnapLine | null = null;
  const mXs = [moving.left, mcx, moving.right];

  for (const t of xTargets) {
    for (const mx of mXs) {
      const d = t.pos - mx;
      const abs = Math.abs(d);
      if (abs < bestDistX) {
        bestDistX = abs;
        bestDx = d;
        bestLineX = {
          axis: 'x',
          position: t.pos,
          start: Math.min(t.start, moving.top),
          end: Math.max(t.end, moving.bottom),
          kind: t.kind,
        };
      }
    }
  }

  let bestDy = 0;
  let bestDistY = tol + 0.001;
  let bestLineY: SnapLine | null = null;
  const mYs = [moving.top, mcy, moving.bottom];

  for (const t of yTargets) {
    for (const my of mYs) {
      const d = t.pos - my;
      const abs = Math.abs(d);
      if (abs < bestDistY) {
        bestDistY = abs;
        bestDy = d;
        bestLineY = {
          axis: 'y',
          position: t.pos,
          start: Math.min(t.start, moving.left),
          end: Math.max(t.end, moving.right),
          kind: t.kind,
        };
      }
    }
  }

  // Fallback grid snap if no object/artboard snap claimed that axis
  if (config.snapToGrid && config.gridSize > 1) {
    const gs = config.gridSize;
    if (!bestLineX) {
      const snappedL = Math.round(moving.left / gs) * gs;
      const d = snappedL - moving.left;
      if (Math.abs(d) <= tol) bestDx = d;
    }
    if (!bestLineY) {
      const snappedT = Math.round(moving.top / gs) * gs;
      const d = snappedT - moving.top;
      if (Math.abs(d) <= tol) bestDy = d;
    }
  }

  const snappedMoving: WorldRect = {
    left: moving.left + bestDx,
    top: moving.top + bestDy,
    right: moving.right + bestDx,
    bottom: moving.bottom + bestDy,
  };

  // Compute equal-spacing indicators against adjacent row/column candidates
  const spacings: SpacingBadge[] = [];
  if (config.snapToSpacing && candidates.length >= 2) {
    const rowNeighbors = candidates
      .filter((c) => c.bottom > snappedMoving.top && c.top < snappedMoving.bottom)
      .sort((a, b) => a.left - b.left);

    const leftNeighbor = [...rowNeighbors].reverse().find((c) => c.right <= snappedMoving.left + 1);
    const rightNeighbor = rowNeighbors.find((c) => c.left >= snappedMoving.right - 1);

    if (leftNeighbor && rightNeighbor) {
      const gapL = Math.round(snappedMoving.left - leftNeighbor.right);
      const gapR = Math.round(rightNeighbor.left - snappedMoving.right);
      if (gapL > 2 && Math.abs(gapL - gapR) <= Math.max(3, tol)) {
        const balancedGap = Math.round((gapL + gapR) / 2);
        const targetLeft = leftNeighbor.right + balancedGap;
        if (!bestLineX) bestDx += targetLeft - snappedMoving.left;
        const midY = (Math.max(snappedMoving.top, leftNeighbor.top) + Math.min(snappedMoving.bottom, leftNeighbor.bottom)) / 2;
        spacings.push(
          {axis: 'x', x1: leftNeighbor.right, y1: midY, x2: leftNeighbor.right + balancedGap, y2: midY, distance: balancedGap},
          {axis: 'x', x1: rightNeighbor.left - balancedGap, y1: midY, x2: rightNeighbor.left, y2: midY, distance: balancedGap}
        );
      }
    }

    const colNeighbors = candidates
      .filter((c) => c.right > snappedMoving.left && c.left < snappedMoving.right)
      .sort((a, b) => a.top - b.top);

    const topNeighbor = [...colNeighbors].reverse().find((c) => c.bottom <= snappedMoving.top + 1);
    const bottomNeighbor = colNeighbors.find((c) => c.top >= snappedMoving.bottom - 1);

    if (topNeighbor && bottomNeighbor) {
      const gapT = Math.round(snappedMoving.top - topNeighbor.bottom);
      const gapB = Math.round(bottomNeighbor.top - snappedMoving.bottom);
      if (gapT > 2 && Math.abs(gapT - gapB) <= Math.max(3, tol)) {
        const balancedGap = Math.round((gapT + gapB) / 2);
        const targetTop = topNeighbor.bottom + balancedGap;
        if (!bestLineY) bestDy += targetTop - snappedMoving.top;
        const midX = (Math.max(snappedMoving.left, topNeighbor.left) + Math.min(snappedMoving.right, topNeighbor.right)) / 2;
        spacings.push(
          {axis: 'y', x1: midX, y1: topNeighbor.bottom, x2: midX, y2: topNeighbor.bottom + balancedGap, distance: balancedGap},
          {axis: 'y', x1: midX, y1: bottomNeighbor.top - balancedGap, x2: midX, y2: bottomNeighbor.top, distance: balancedGap}
        );
      }
    }
  }

  const lines: SnapLine[] = [];
  if (bestLineX) lines.push(bestLineX);
  if (bestLineY) lines.push(bestLineY);

  return {dx: bestDx, dy: bestDy, lines, spacings};
}

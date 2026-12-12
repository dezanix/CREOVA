import {type FabricObject, Path, Point, util} from 'fabric';
import type {NodeHandleMode} from '../types/vector';
import {FABRIC_CANVAS_CUSTOM_PROPS} from './canvasRenderHelpers';

export interface SubpathAnchor {
  id: string;
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
  mode: NodeHandleMode;
}

export interface VectorSubpath {
  closed: boolean;
  anchors: SubpathAnchor[];
}

export interface AnchorRef {
  subpathIndex: number;
  anchorIndex: number;
}

type PathAugmented = FabricObject & {
  creovaId?: string;
  creovaName?: string;
  creovaColorToken?: string;
  creovaArtboardId?: string;
  creovaConstraints?: unknown;
  creovaBlur?: number;
  creovaNodeTypes?: Record<string, NodeHandleMode>;
  creovaShapePrimitive?: unknown;
  creovaStrokeConfig?: unknown;
  creovaAppearance?: unknown;
  creovaEffects?: unknown;
  creovaLockAspect?: boolean;
};

function anchorKey(spIdx: number, aIdx: number): string {
  return `${spIdx}:${aIdx}`;
}

function approxEq(a: number, b: number, eps = 0.75): boolean {
  return Math.abs(a - b) <= eps;
}

function inferHandleMode(a: SubpathAnchor): NodeHandleMode {
  const hasIn = a.inX !== undefined && a.inY !== undefined;
  const hasOut = a.outX !== undefined && a.outY !== undefined;
  if (!hasIn || !hasOut) return 'corner';
  const dxIn = a.inX! - a.x;
  const dyIn = a.inY! - a.y;
  const dxOut = a.outX! - a.x;
  const dyOut = a.outY! - a.y;
  const lenIn = Math.hypot(dxIn, dyIn);
  const lenOut = Math.hypot(dxOut, dyOut);
  if (lenIn < 1e-2 || lenOut < 1e-2) return 'corner';
  const dot = (dxIn * dxOut + dyIn * dyOut) / (lenIn * lenOut);
  if (dot > -0.985) return 'corner';
  return Math.abs(lenIn - lenOut) < 1.5 ? 'symmetric' : 'smooth';
}

/**
 * Parses a Fabric Path into editable multi-subpath anchors with explicit incoming (`in`)
 * and outgoing (`out`) cubic handles and corner/smooth/symmetric handle modes.
 */
export function parsePathToSubpaths(pathObj: Path): VectorSubpath[] {
  const raw = pathObj.path ?? [];
  const storedModes = (pathObj as PathAugmented).creovaNodeTypes ?? {};
  const subpaths: VectorSubpath[] = [];
  let cur: VectorSubpath | null = null;
  let lastPt = {x: 0, y: 0};

  for (const seg of raw) {
    const cmd = String(seg[0]).toUpperCase();
    if (cmd === 'M') {
      const x = Number(seg[1]);
      const y = Number(seg[2]);
      cur = {
        closed: false,
        anchors: [
          {
            id: anchorKey(subpaths.length, 0),
            x,
            y,
            mode: 'corner',
          },
        ],
      };
      subpaths.push(cur);
      lastPt = {x, y};
    } else if (!cur) {
      continue;
    } else if (cmd === 'L') {
      const x = Number(seg[1]);
      const y = Number(seg[2]);
      cur.anchors.push({
        id: anchorKey(subpaths.length - 1, cur.anchors.length),
        x,
        y,
        mode: 'corner',
      });
      lastPt = {x, y};
    } else if (cmd === 'Q') {
      const qx = Number(seg[1]);
      const qy = Number(seg[2]);
      const x = Number(seg[3]);
      const y = Number(seg[4]);
      const prev = cur.anchors[cur.anchors.length - 1];
      // Convert quadratic control point to equivalent cubic handles
      prev.outX = prev.x + (2 / 3) * (qx - prev.x);
      prev.outY = prev.y + (2 / 3) * (qy - prev.y);
      const inX = x + (2 / 3) * (qx - x);
      const inY = y + (2 / 3) * (qy - y);
      cur.anchors.push({
        id: anchorKey(subpaths.length - 1, cur.anchors.length),
        x,
        y,
        inX,
        inY,
        mode: 'corner',
      });
      lastPt = {x, y};
    } else if (cmd === 'C') {
      const cp1x = Number(seg[1]);
      const cp1y = Number(seg[2]);
      const cp2x = Number(seg[3]);
      const cp2y = Number(seg[4]);
      const x = Number(seg[5]);
      const y = Number(seg[6]);
      const prev = cur.anchors[cur.anchors.length - 1];
      prev.outX = cp1x;
      prev.outY = cp1y;
      cur.anchors.push({
        id: anchorKey(subpaths.length - 1, cur.anchors.length),
        x,
        y,
        inX: cp2x,
        inY: cp2y,
        mode: 'corner',
      });
      lastPt = {x, y};
    } else if (cmd === 'Z') {
      cur.closed = true;
      // Merge redundant closing anchor onto anchor 0 while preserving incoming handle
      if (cur.anchors.length >= 2) {
        const first = cur.anchors[0];
        const last = cur.anchors[cur.anchors.length - 1];
        if (approxEq(first.x, last.x) && approxEq(first.y, last.y)) {
          if (last.inX !== undefined && last.inY !== undefined) {
            first.inX = last.inX;
            first.inY = last.inY;
          }
          cur.anchors.pop();
        }
      }
      lastPt = cur.anchors[0] ? {x: cur.anchors[0].x, y: cur.anchors[0].y} : lastPt;
    }
  }

  subpaths.forEach((sp, spIdx) => {
    sp.anchors.forEach((a, aIdx) => {
      const key = anchorKey(spIdx, aIdx);
      a.id = key;
      a.mode = storedModes[key] ?? inferHandleMode(a);
    });
  });

  return subpaths;
}

/**
 * Serializes editable multi-subpath anchors back to clean SVG path data + mode map.
 */
export function serializeSubpathsToPathData(subpaths: VectorSubpath[]): {
  d: string;
  nodeModes: Record<string, NodeHandleMode>;
} {
  const parts: string[] = [];
  const nodeModes: Record<string, NodeHandleMode> = {};

  subpaths.forEach((sp, spIdx) => {
    const anchors = sp.anchors;
    if (anchors.length === 0) return;

    anchors.forEach((a, aIdx) => {
      nodeModes[anchorKey(spIdx, aIdx)] = a.mode;
    });

    parts.push(`M ${anchors[0].x.toFixed(2)} ${anchors[0].y.toFixed(2)}`);
    const segCount = sp.closed ? anchors.length : anchors.length - 1;

    for (let i = 0; i < segCount; i += 1) {
      const cur = anchors[i];
      const next = anchors[(i + 1) % anchors.length];
      const hasOut = cur.outX !== undefined && cur.outY !== undefined;
      const hasIn = next.inX !== undefined && next.inY !== undefined;
      if (hasOut || hasIn) {
        const c1x = cur.outX ?? cur.x;
        const c1y = cur.outY ?? cur.y;
        const c2x = next.inX ?? next.x;
        const c2y = next.inY ?? next.y;
        parts.push(
          `C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${next.x.toFixed(2)} ${next.y.toFixed(2)}`
        );
      } else {
        parts.push(`L ${next.x.toFixed(2)} ${next.y.toFixed(2)}`);
      }
    }

    if (sp.closed) {
      parts.push('Z');
    }
  });

  return {d: parts.join(' '), nodeModes};
}

/**
 * Keeps every unedited vertex of `next` anchored at the exact same canvas world coordinates
 * as `src` even when bounding box (`pathOffset`), scale, rotation, skew, or flip are active.
 */
export function preservePathWorldTransform(src: Path, next: Path): Path {
  const oldMat = src.calcTransformMatrix();
  const srcOffset = src.pathOffset ?? {x: 0, y: 0};

  next.set({
    originX: src.originX ?? 'left',
    originY: src.originY ?? 'top',
    scaleX: src.scaleX ?? 1,
    scaleY: src.scaleY ?? 1,
    angle: src.angle ?? 0,
    flipX: Boolean(src.flipX),
    flipY: Boolean(src.flipY),
    skewX: src.skewX ?? 0,
    skewY: src.skewY ?? 0,
    fill: src.fill,
    stroke: src.stroke,
    strokeWidth: src.strokeWidth,
    strokeUniform: src.strokeUniform,
    opacity: src.opacity,
    fillRule: src.fillRule,
    strokeDashArray: src.strokeDashArray,
    strokeLineCap: src.strokeLineCap,
    strokeLineJoin: src.strokeLineJoin,
    strokeMiterLimit: src.strokeMiterLimit,
    shadow: src.shadow,
    globalCompositeOperation: src.globalCompositeOperation,
    visible: src.visible,
    selectable: src.selectable,
    evented: src.evented,
    clipPath: src.clipPath,
  });

  const nextOffset = next.pathOffset ?? {x: 0, y: 0};
  const desiredCenterWorld = util.transformPoint(
    new Point(nextOffset.x - srcOffset.x, nextOffset.y - srcOffset.y),
    oldMat
  );
  next.setPositionByOrigin(desiredCenterWorld, 'center', 'center');

  const s = src as PathAugmented;
  const dObj = next as PathAugmented;
  dObj.creovaId = s.creovaId;
  dObj.creovaName = s.creovaName;
  dObj.creovaColorToken = s.creovaColorToken;
  dObj.creovaArtboardId = s.creovaArtboardId;
  dObj.creovaConstraints = s.creovaConstraints;
  dObj.creovaBlur = s.creovaBlur;
  dObj.creovaNodeTypes = dObj.creovaNodeTypes ?? s.creovaNodeTypes;
  dObj.creovaStrokeConfig = s.creovaStrokeConfig;
  dObj.creovaAppearance = s.creovaAppearance;
  dObj.creovaEffects = s.creovaEffects;
  dObj.creovaLockAspect = s.creovaLockAspect;

  next.setCoords();
  return next;
}

/**
 * Rebuilds a Fabric Path cleanly from editable subpaths while preserving world position,
 * transform matrix, styling, stroke settings, appearance stack, effects, and metadata.
 */
export function buildFabricPathFromSubpaths(
  src: Path,
  subpaths: VectorSubpath[]
): Path {
  const {d, nodeModes} = serializeSubpathsToPathData(subpaths);
  const next = new Path(d || 'M 0 0 L 10 0', {
    originX: src.originX ?? 'left',
    originY: src.originY ?? 'top',
  });
  (next as PathAugmented).creovaNodeTypes = nodeModes;
  return preservePathWorldTransform(src, next);
}

/**
 * Updates an anchor position (translating its handles with it) or moves an incoming/outgoing
 * handle respecting `corner`, `smooth`, or `symmetric` constraints (unless `breakHandle` is true).
 */
export function moveAnchorOrHandle(
  subpaths: VectorSubpath[],
  ref: AnchorRef,
  target: 'anchor' | 'in' | 'out',
  nx: number,
  ny: number,
  breakHandle = false
): VectorSubpath[] {
  return subpaths.map((sp, spIdx) => {
    if (spIdx !== ref.subpathIndex) return sp;
    return {
      ...sp,
      anchors: sp.anchors.map((a, aIdx) => {
        if (aIdx !== ref.anchorIndex) return a;

        if (target === 'anchor') {
          const dx = nx - a.x;
          const dy = ny - a.y;
          return {
            ...a,
            x: nx,
            y: ny,
            inX: a.inX !== undefined ? a.inX + dx : undefined,
            inY: a.inY !== undefined ? a.inY + dy : undefined,
            outX: a.outX !== undefined ? a.outX + dx : undefined,
            outY: a.outY !== undefined ? a.outY + dy : undefined,
          };
        }

        const nextMode: NodeHandleMode = breakHandle ? 'corner' : a.mode;

        if (target === 'in') {
          const dx = nx - a.x;
          const dy = ny - a.y;
          const distIn = Math.hypot(dx, dy);
          if (nextMode === 'corner' || distIn < 1e-3) {
            return {...a, mode: nextMode, inX: nx, inY: ny};
          }
          if (nextMode === 'symmetric') {
            return {
              ...a,
              inX: nx,
              inY: ny,
              outX: a.x - dx,
              outY: a.y - dy,
            };
          }
          // smooth: keep opposite direction, preserve existing out length
          const oldOutLen =
            a.outX !== undefined && a.outY !== undefined
              ? Math.hypot(a.outX - a.x, a.outY - a.y)
              : distIn;
          return {
            ...a,
            inX: nx,
            inY: ny,
            outX: a.x - (dx / distIn) * oldOutLen,
            outY: a.y - (dy / distIn) * oldOutLen,
          };
        }

        // target === 'out'
        const dx = nx - a.x;
        const dy = ny - a.y;
        const distOut = Math.hypot(dx, dy);
        if (nextMode === 'corner' || distOut < 1e-3) {
          return {...a, mode: nextMode, outX: nx, outY: ny};
        }
        if (nextMode === 'symmetric') {
          return {
            ...a,
            outX: nx,
            outY: ny,
            inX: a.x - dx,
            inY: a.y - dy,
          };
        }
        const oldInLen =
          a.inX !== undefined && a.inY !== undefined
            ? Math.hypot(a.inX - a.x, a.inY - a.y)
            : distOut;
        return {
          ...a,
          outX: nx,
          outY: ny,
          inX: a.x - (dx / distOut) * oldInLen,
          inY: a.y - (dy / distOut) * oldInLen,
        };
      }),
    };
  });
}

/**
 * Translates all selected anchors (and their attached handles) by `(dx, dy)`.
 */
export function translateSelectedAnchors(
  subpaths: VectorSubpath[],
  selectedRefs: AnchorRef[],
  dx: number,
  dy: number
): VectorSubpath[] {
  const keySet = new Set(selectedRefs.map((r) => anchorKey(r.subpathIndex, r.anchorIndex)));
  return subpaths.map((sp, spIdx) => ({
    ...sp,
    anchors: sp.anchors.map((a, aIdx) => {
      if (!keySet.has(anchorKey(spIdx, aIdx))) return a;
      return {
        ...a,
        x: a.x + dx,
        y: a.y + dy,
        inX: a.inX !== undefined ? a.inX + dx : undefined,
        inY: a.inY !== undefined ? a.inY + dy : undefined,
        outX: a.outX !== undefined ? a.outX + dx : undefined,
        outY: a.outY !== undefined ? a.outY + dy : undefined,
      };
    }),
  }));
}

/**
 * Sets node handle mode (`corner`, `smooth`, `symmetric`) on selected anchor(s),
 * automatically projecting smooth/symmetric collinear handles when converting from corner.
 */
export function setAnchorsMode(
  subpaths: VectorSubpath[],
  refs: AnchorRef[],
  mode: NodeHandleMode
): VectorSubpath[] {
  const keySet = new Set(refs.map((r) => anchorKey(r.subpathIndex, r.anchorIndex)));
  return subpaths.map((sp, spIdx) => ({
    ...sp,
    anchors: sp.anchors.map((a, aIdx) => {
      if (!keySet.has(anchorKey(spIdx, aIdx))) return a;
      if (mode === 'corner') {
        return {...a, mode};
      }
      const n = sp.anchors.length;
      const prev = sp.anchors[(aIdx - 1 + n) % n];
      const next = sp.anchors[(aIdx + 1) % n];
      let tx = (next?.x ?? a.x + 20) - (prev?.x ?? a.x - 20);
      let ty = (next?.y ?? a.y) - (prev?.y ?? a.y);
      if (a.outX !== undefined && a.outY !== undefined && Math.hypot(a.outX - a.x, a.outY - a.y) > 1) {
        tx = a.outX - a.x;
        ty = a.outY - a.y;
      } else if (a.inX !== undefined && a.inY !== undefined && Math.hypot(a.inX - a.x, a.inY - a.y) > 1) {
        tx = a.x - a.inX;
        ty = a.y - a.inY;
      }
      const len = Math.hypot(tx, ty) || 1;
      const ux = tx / len;
      const uy = ty / len;
      const defaultLen = Math.max(
        18,
        Math.min(
          48,
          Math.hypot((next?.x ?? a.x) - (prev?.x ?? a.x), (next?.y ?? a.y) - (prev?.y ?? a.y)) * 0.22
        )
      );
      const outLen =
        a.outX !== undefined && a.outY !== undefined
          ? Math.max(10, Math.hypot(a.outX - a.x, a.outY - a.y))
          : defaultLen;
      const inLen =
        mode === 'symmetric'
          ? outLen
          : a.inX !== undefined && a.inY !== undefined
          ? Math.max(10, Math.hypot(a.inX - a.x, a.inY - a.y))
          : defaultLen;

      return {
        ...a,
        mode,
        inX: a.x - ux * inLen,
        inY: a.y - uy * inLen,
        outX: a.x + ux * outLen,
        outY: a.y + uy * outLen,
      };
    }),
  }));
}

/**
 * Converts a segment between anchors `segStartIdx -> segStartIdx+1` to straight (`line`)
 * or cubic curved (`curve`), preserving clean aesthetics.
 */
export function convertSegmentType(
  subpaths: VectorSubpath[],
  subpathIndex: number,
  segStartAnchorIdx: number,
  toCurve: boolean
): VectorSubpath[] {
  return subpaths.map((sp, spIdx) => {
    if (spIdx !== subpathIndex || sp.anchors.length < 2) return sp;
    const n = sp.anchors.length;
    const i1 = segStartAnchorIdx % n;
    const i2 = (segStartAnchorIdx + 1) % n;
    const nextAnchors = sp.anchors.map((a) => ({...a}));
    const a1 = nextAnchors[i1];
    const a2 = nextAnchors[i2];
    if (toCurve) {
      const dx = a2.x - a1.x;
      const dy = a2.y - a1.y;
      const nx = -dy * 0.2;
      const ny = dx * 0.2;
      a1.outX = a1.x + dx * 0.33 + nx;
      a1.outY = a1.y + dy * 0.33 + ny;
      a2.inX = a1.x + dx * 0.67 + nx;
      a2.inY = a1.y + dy * 0.67 + ny;
    } else {
      a1.outX = undefined;
      a1.outY = undefined;
      a2.inX = undefined;
      a2.inY = undefined;
    }
    return {...sp, anchors: nextAnchors};
  });
}

function lerpPt(ax: number, ay: number, bx: number, by: number, t: number) {
  return {x: ax + (bx - ax) * t, y: ay + (by - ay) * t};
}

/**
 * Inserts a node cleanly at parameter `t in (0, 1)` along segment `segStartAnchorIdx`,
 * using exact de Casteljau Bezier subdivision so curve geometry remains pixel-identical.
 */
export function insertNodeOnSegment(
  subpaths: VectorSubpath[],
  subpathIndex: number,
  segStartAnchorIdx: number,
  t = 0.5
): {subpaths: VectorSubpath[]; inserted: AnchorRef | null} {
  const clampedT = Math.max(0.05, Math.min(0.95, t));
  let inserted: AnchorRef | null = null;

  const next = subpaths.map((sp, spIdx) => {
    if (spIdx !== subpathIndex || sp.anchors.length < 2) return sp;
    const n = sp.anchors.length;
    const i1 = segStartAnchorIdx;
    const i2 = (i1 + 1) % n;
    const a1 = {...sp.anchors[i1]};
    const a2 = {...sp.anchors[i2]};

    const isCubic =
      a1.outX !== undefined ||
      a1.outY !== undefined ||
      a2.inX !== undefined ||
      a2.inY !== undefined;

    let midAnchor: SubpathAnchor;

    if (!isCubic) {
      const p = lerpPt(a1.x, a1.y, a2.x, a2.y, clampedT);
      midAnchor = {
        id: anchorKey(spIdx, i1 + 1),
        x: p.x,
        y: p.y,
        mode: 'corner',
      };
    } else {
      const p0 = {x: a1.x, y: a1.y};
      const p1 = {x: a1.outX ?? a1.x, y: a1.outY ?? a1.y};
      const p2 = {x: a2.inX ?? a2.x, y: a2.inY ?? a2.y};
      const p3 = {x: a2.x, y: a2.y};

      const p01 = lerpPt(p0.x, p0.y, p1.x, p1.y, clampedT);
      const p12 = lerpPt(p1.x, p1.y, p2.x, p2.y, clampedT);
      const p23 = lerpPt(p2.x, p2.y, p3.x, p3.y, clampedT);

      const p012 = lerpPt(p01.x, p01.y, p12.x, p12.y, clampedT);
      const p123 = lerpPt(p12.x, p12.y, p23.x, p23.y, clampedT);
      const p0123 = lerpPt(p012.x, p012.y, p123.x, p123.y, clampedT);

      a1.outX = p01.x;
      a1.outY = p01.y;
      a2.inX = p23.x;
      a2.inY = p23.y;

      midAnchor = {
        id: anchorKey(spIdx, i1 + 1),
        x: p0123.x,
        y: p0123.y,
        inX: p012.x,
        inY: p012.y,
        outX: p123.x,
        outY: p123.y,
        mode: 'smooth',
      };
    }

    const updatedAnchors = sp.anchors.map((a, idx) =>
      idx === i1 ? a1 : idx === i2 ? a2 : {...a}
    );
    updatedAnchors.splice(i1 + 1, 0, midAnchor);
    inserted = {subpathIndex: spIdx, anchorIndex: i1 + 1};
    return {...sp, anchors: updatedAnchors};
  });

  return {subpaths: next, inserted};
}

/**
 * Deletes specified anchor(s) while preserving segment continuity (keeping outer handles on neighbors).
 */
export function deleteSelectedAnchors(
  subpaths: VectorSubpath[],
  refs: AnchorRef[]
): VectorSubpath[] {
  const bySubpath = new Map<number, Set<number>>();
  refs.forEach((r) => {
    if (!bySubpath.has(r.subpathIndex)) bySubpath.set(r.subpathIndex, new Set());
    bySubpath.get(r.subpathIndex)!.add(r.anchorIndex);
  });

  return subpaths
    .map((sp, spIdx) => {
      const delSet = bySubpath.get(spIdx);
      if (!delSet || delSet.size === 0) return sp;
      const kept = sp.anchors.filter((_, idx) => !delSet.has(idx));
      if (kept.length < 2) return null;
      return {
        ...sp,
        closed: sp.closed && kept.length >= 3,
        anchors: kept,
      };
    })
    .filter((sp): sp is VectorSubpath => Boolean(sp));
}

/**
 * Reverses the winding direction of subpaths (swapping in/out handles cleanly).
 */
export function reverseSubpaths(
  subpaths: VectorSubpath[],
  subpathIndex?: number
): VectorSubpath[] {
  return subpaths.map((sp, idx) => {
    if (subpathIndex !== undefined && idx !== subpathIndex) return sp;
    const rev = [...sp.anchors].reverse().map((a) => ({
      ...a,
      inX: a.outX,
      inY: a.outY,
      outX: a.inX,
      outY: a.inY,
    }));
    return {...sp, anchors: rev};
  });
}

/**
 * Breaks a closed or open subpath at a specific anchor node.
 */
export function breakSubpathAtAnchor(
  subpaths: VectorSubpath[],
  ref: AnchorRef
): VectorSubpath[] {
  const result: VectorSubpath[] = [];
  subpaths.forEach((sp, idx) => {
    if (idx !== ref.subpathIndex || sp.anchors.length < 2) {
      result.push(sp);
      return;
    }
    const k = Math.max(0, Math.min(sp.anchors.length - 1, ref.anchorIndex));
    if (sp.closed) {
      // Reorder closed loop starting at k and ending at a duplicate of k (open)
      const rotated = [...sp.anchors.slice(k), ...sp.anchors.slice(0, k)];
      const first = {...rotated[0], inX: undefined, inY: undefined, mode: 'corner' as const};
      const dupEnd: SubpathAnchor = {
        id: `${idx}-end`,
        x: sp.anchors[k].x,
        y: sp.anchors[k].y,
        inX: sp.anchors[k].inX,
        inY: sp.anchors[k].inY,
        mode: 'corner',
      };
      result.push({
        closed: false,
        anchors: [first, ...rotated.slice(1), dupEnd],
      });
    } else if (k > 0 && k < sp.anchors.length - 1) {
      const leftPart = sp.anchors.slice(0, k + 1).map((a, i) =>
        i === k ? {...a, outX: undefined, outY: undefined, mode: 'corner' as const} : a
      );
      const rightPart = sp.anchors.slice(k).map((a, i) =>
        i === 0 ? {...a, inX: undefined, inY: undefined, mode: 'corner' as const} : a
      );
      if (leftPart.length >= 2) result.push({closed: false, anchors: leftPart});
      if (rightPart.length >= 2) result.push({closed: false, anchors: rightPart});
    } else {
      result.push(sp);
    }
  });
  return result;
}

/**
 * Joins endpoints of open subpath(s):
 * - If 1 open subpath is targeted (or endpoints selected), closes it.
 * - If 2 different open subpaths have selected endpoints, concatenates them cleanly!
 */
export function joinSelectedEndpoints(
  subpaths: VectorSubpath[],
  refs: AnchorRef[]
): VectorSubpath[] {
  if (subpaths.length === 0) return subpaths;

  const openRefs = refs.filter((r) => {
    const sp = subpaths[r.subpathIndex];
    if (!sp || sp.closed) return false;
    return r.anchorIndex === 0 || r.anchorIndex === sp.anchors.length - 1;
  });

  // Case 1: Two endpoints on the same open subpath -> close it
  if (openRefs.length === 2 && openRefs[0].subpathIndex === openRefs[1].subpathIndex) {
    return subpaths.map((sp, i) =>
      i === openRefs[0].subpathIndex ? {...sp, closed: true} : sp
    );
  }

  // Case 2: Two endpoints across different open subpaths -> stitch into one subpath
  if (openRefs.length === 2 && openRefs[0].subpathIndex !== openRefs[1].subpathIndex) {
    const rA = openRefs[0];
    const rB = openRefs[1];
    const spA = subpaths[rA.subpathIndex];
    const spB = subpaths[rB.subpathIndex];
    let listA = [...spA.anchors];
    let listB = [...spB.anchors];
    // Orient A so rA is at the tail
    if (rA.anchorIndex === 0) {
      listA = reverseSubpaths([{closed: false, anchors: listA}])[0].anchors;
    }
    // Orient B so rB is at the head
    if (rB.anchorIndex !== 0) {
      listB = reverseSubpaths([{closed: false, anchors: listB}])[0].anchors;
    }
    const lastA = listA[listA.length - 1];
    const firstB = listB[0];
    const merged: SubpathAnchor[] =
      Math.hypot(lastA.x - firstB.x, lastA.y - firstB.y) < 3
        ? [
            ...listA.slice(0, -1),
            {
              ...lastA,
              outX: firstB.outX,
              outY: firstB.outY,
              mode: 'corner',
            },
            ...listB.slice(1),
          ]
        : [...listA, ...listB];

    const out: VectorSubpath[] = [];
    subpaths.forEach((sp, i) => {
      if (i === rA.subpathIndex) out.push({closed: false, anchors: merged});
      else if (i !== rB.subpathIndex) out.push(sp);
    });
    return out;
  }

  // Fallback: close active open subpath if open
  if (refs.length === 1) {
    const sp = subpaths[refs[0].subpathIndex];
    if (sp && !sp.closed && sp.anchors.length >= 2) {
      return subpaths.map((s, i) => (i === refs[0].subpathIndex ? {...s, closed: true} : s));
    }
  }
  return subpaths;
}

/**
 * Aligns or distributes selected anchor nodes cleanly in path-local coordinate space.
 */
export function alignOrDistributeAnchors(
  subpaths: VectorSubpath[],
  refs: AnchorRef[],
  action: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom' | 'dist-h' | 'dist-v'
): VectorSubpath[] {
  if (refs.length < 2) return subpaths;
  const pts = refs
    .map((r) => {
      const a = subpaths[r.subpathIndex]?.anchors[r.anchorIndex];
      return a ? {r, a} : null;
    })
    .filter((item): item is {r: AnchorRef; a: SubpathAnchor} => Boolean(item));
  if (pts.length < 2) return subpaths;

  const minX = Math.min(...pts.map((p) => p.a.x));
  const maxX = Math.max(...pts.map((p) => p.a.x));
  const minY = Math.min(...pts.map((p) => p.a.y));
  const maxY = Math.max(...pts.map((p) => p.a.y));

  const targetCoords = new Map<string, {x: number; y: number}>();
  if (action === 'dist-h') {
    const sorted = [...pts].sort((a, b) => a.a.x - b.a.x);
    sorted.forEach((p, idx) => {
      const x = minX + ((maxX - minX) * idx) / (sorted.length - 1);
      targetCoords.set(anchorKey(p.r.subpathIndex, p.r.anchorIndex), {x, y: p.a.y});
    });
  } else if (action === 'dist-v') {
    const sorted = [...pts].sort((a, b) => a.a.y - b.a.y);
    sorted.forEach((p, idx) => {
      const y = minY + ((maxY - minY) * idx) / (sorted.length - 1);
      targetCoords.set(anchorKey(p.r.subpathIndex, p.r.anchorIndex), {x: p.a.x, y});
    });
  } else {
    pts.forEach((p) => {
      let x = p.a.x;
      let y = p.a.y;
      if (action === 'left') x = minX;
      if (action === 'center-h') x = (minX + maxX) / 2;
      if (action === 'right') x = maxX;
      if (action === 'top') y = minY;
      if (action === 'center-v') y = (minY + maxY) / 2;
      if (action === 'bottom') y = maxY;
      targetCoords.set(anchorKey(p.r.subpathIndex, p.r.anchorIndex), {x, y});
    });
  }

  return subpaths.map((sp, spIdx) => ({
    ...sp,
    anchors: sp.anchors.map((a, aIdx) => {
      const target = targetCoords.get(anchorKey(spIdx, aIdx));
      if (!target) return a;
      const dx = target.x - a.x;
      const dy = target.y - a.y;
      return {
        ...a,
        x: target.x,
        y: target.y,
        inX: a.inX !== undefined ? a.inX + dx : undefined,
        inY: a.inY !== undefined ? a.inY + dy : undefined,
        outX: a.outX !== undefined ? a.outX + dx : undefined,
        outY: a.outY !== undefined ? a.outY + dy : undefined,
      };
    }),
  }));
}

/**
 * Finds nearest segment to a local point `(lx, ly)` along all subpaths for click-to-insert-node.
 */
export function findNearestPathSegment(
  subpaths: VectorSubpath[],
  lx: number,
  ly: number,
  maxDist = 10
): {subpathIndex: number; segIndex: number; t: number; dist: number; point: {x: number; y: number}} | null {
  let best: {subpathIndex: number; segIndex: number; t: number; dist: number; point: {x: number; y: number}} | null = null;

  subpaths.forEach((sp, spIdx) => {
    const n = sp.anchors.length;
    if (n < 2) return;
    const count = sp.closed ? n : n - 1;
    for (let i = 0; i < count; i += 1) {
      const a1 = sp.anchors[i];
      const a2 = sp.anchors[(i + 1) % n];
      const c1x = a1.outX ?? a1.x;
      const c1y = a1.outY ?? a1.y;
      const c2x = a2.inX ?? a2.x;
      const c2y = a2.inY ?? a2.y;
      const steps = 20;
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps;
        const u = 1 - t;
        const px =
          u * u * u * a1.x +
          3 * u * u * t * c1x +
          3 * u * t * t * c2x +
          t * t * t * a2.x;
        const py =
          u * u * u * a1.y +
          3 * u * u * t * c1y +
          3 * u * t * t * c2y +
          t * t * t * a2.y;
        const d = Math.hypot(px - lx, py - ly);
        if (d <= maxDist && (!best || d < best.dist)) {
          best = {subpathIndex: spIdx, segIndex: i, t, dist: d, point: {x: px, y: py}};
        }
      }
    }
  });

  return best;
}

/**
 * Checks whether cloning via Fabric preserved vector custom properties cleanly.
 */
export async function cloneVectorObject(obj: FabricObject): Promise<FabricObject> {
  return obj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
}

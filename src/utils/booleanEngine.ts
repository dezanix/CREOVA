import {type FabricObject, Path, Point, Polygon, Rect, util} from 'fabric';
import {objectToSvgPathData} from './vectorEngine';

export type BooleanOpExtended =
  | 'union'
  | 'subtract'
  | 'intersect'
  | 'exclude'
  | 'divide'
  | 'split'
  | 'trim'
  | 'outline';

export interface Pt {
  x: number;
  y: number;
}

export interface PlanarRegion {
  id: string;
  d: string;
  sourceIndices: number[];
  sourceIds: string[];
  interiorPoint: Pt;
  area: number;
  fill: string;
  contours?: Pt[][];
  bounds?: {minX: number; minY: number; maxX: number; maxY: number};
}

const SNAP_EPS = 0.025;

function ptDist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function signedArea(ring: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function pointInRing(p: Pt, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x;
    const yi = ring[i].y;
    const xj = ring[j].x;
    const yj = ring[j].y;
    const hit = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi || 1e-9) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function pointInContours(p: Pt, contours: Pt[][]): boolean {
  let inside = false;
  for (const c of contours) {
    if (c.length >= 3 && pointInRing(p, c)) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Samples SVG Arc command (`A rx ry xAxisRot largeArc sweep x y`) into polyline points.
 */
function sampleSvgArc(
  x1: number,
  y1: number,
  rx0: number,
  ry0: number,
  phiDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number,
  steps = 18
): Pt[] {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-4) return [];
  let rx = Math.abs(rx0);
  let ry = Math.abs(ry0);
  if (rx < 1e-4 || ry < 1e-4) return [{x: x2, y: y2}];

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) {
    const s = Math.sqrt(lam);
    rx *= s;
    ry *= s;
  }

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;
  const num = Math.max(0, rxSq * rySq - rxSq * y1pSq - rySq * x1pSq);
  const den = rxSq * y1pSq + rySq * x1pSq || 1e-9;
  const sign = largeArc === sweep ? -1 : 1;
  const factor = sign * Math.sqrt(num / den);
  const cxp = factor * ((rx * y1p) / ry);
  const cyp = factor * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    const ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  const theta1 = vecAngle(1, 0, ux, uy);
  let dTheta = vecAngle(ux, uy, vx, vy);
  if (sweep === 0 && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep === 1 && dTheta < 0) dTheta += Math.PI * 2;

  const pts: Pt[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = theta1 + (dTheta * i) / steps;
    const px = cx + cosPhi * (rx * Math.cos(t)) - sinPhi * (ry * Math.sin(t));
    const py = cy + sinPhi * (rx * Math.cos(t)) + cosPhi * (ry * Math.sin(t));
    pts.push({x: px, y: py});
  }
  return pts;
}

interface TaggedRingSegment {
  a: Pt;
  b: Pt;
  isCurve: boolean;
}

/**
 * Flattens any SVG path string (supporting M/L/H/V/C/Q/A/Z and multi-subpaths) into tagged
 * closed segment loops, preserving whether each flattened chord originated from a straight
 * line or a curved command (`C`, `Q`, `A`) and adapting sampling density to arc size.
 */
function flattenSvgPathToTaggedSegments(d: string, baseCurveSteps = 16): TaggedRingSegment[][] {
  const tokens = d.match(/[a-zA-Z]|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const loops: TaggedRingSegment[][] = [];
  let curSegs: TaggedRingSegment[] = [];
  let curPt: Pt | null = null;
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let i = 0;
  let cmd = '';

  const pushSeg = (p: Pt, isCurve: boolean) => {
    if (!curPt) {
      curPt = {x: p.x, y: p.y};
      return;
    }
    if (ptDist(curPt, p) > 0.025) {
      curSegs.push({a: curPt, b: {x: p.x, y: p.y}, isCurve});
      curPt = {x: p.x, y: p.y};
    }
  };

  const finishSubpath = () => {
    if (curSegs.length > 0 && curPt) {
      const firstPt = curSegs[0].a;
      const gap = ptDist(curPt, firstPt);
      if (gap < 0.05 && curSegs.length >= 2) {
        const last = curSegs[curSegs.length - 1];
        curSegs[curSegs.length - 1] = {a: last.a, b: firstPt, isCurve: last.isCurve};
      } else if (gap >= 0.05) {
        curSegs.push({a: curPt, b: firstPt, isCurve: false});
      }
      if (curSegs.length >= 3) {
        loops.push(curSegs);
      }
    }
    curSegs = [];
    curPt = null;
  };

  const nextNum = () => Number(tokens[i++]);

  const adaptiveSteps = (polyLen: number) =>
    Math.max(baseCurveSteps, Math.min(40, Math.ceil(polyLen / 3.5)));

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/^[a-zA-Z]$/.test(tok)) {
      cmd = tok;
      i += 1;
      if (cmd === 'Z' || cmd === 'z') {
        cx = startX;
        cy = startY;
        finishSubpath();
        continue;
      }
    }
    const isRel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'M') {
      if (curSegs.length >= 3) finishSubpath();
      else {
        curSegs = [];
        curPt = null;
      }
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      cx = x;
      cy = y;
      startX = x;
      startY = y;
      curPt = {x, y};
      cmd = isRel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      cx = x;
      cy = y;
      pushSeg({x, y}, false);
    } else if (upper === 'H') {
      const x = nextNum() + (isRel ? cx : 0);
      cx = x;
      pushSeg({x, y: cy}, false);
    } else if (upper === 'V') {
      const y = nextNum() + (isRel ? cy : 0);
      cy = y;
      pushSeg({x: cx, y}, false);
    } else if (upper === 'Q') {
      const qx = nextNum() + (isRel ? cx : 0);
      const qy = nextNum() + (isRel ? cy : 0);
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      const polyLen = Math.hypot(qx - cx, qy - cy) + Math.hypot(x - qx, y - qy);
      const steps = adaptiveSteps(polyLen);
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        const u = 1 - t;
        pushSeg(
          {
            x: u * u * cx + 2 * u * t * qx + t * t * x,
            y: u * u * cy + 2 * u * t * qy + t * t * y,
          },
          true
        );
      }
      cx = x;
      cy = y;
    } else if (upper === 'C') {
      const c1x = nextNum() + (isRel ? cx : 0);
      const c1y = nextNum() + (isRel ? cy : 0);
      const c2x = nextNum() + (isRel ? cx : 0);
      const c2y = nextNum() + (isRel ? cy : 0);
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      const polyLen =
        Math.hypot(c1x - cx, c1y - cy) +
        Math.hypot(c2x - c1x, c2y - c1y) +
        Math.hypot(x - c2x, y - c2y);
      const steps = adaptiveSteps(polyLen);
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        const u = 1 - t;
        pushSeg(
          {
            x: u * u * u * cx + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
            y: u * u * u * cy + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y,
          },
          true
        );
      }
      cx = x;
      cy = y;
    } else if (upper === 'A') {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const large = nextNum();
      const sweep = nextNum();
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      const arcSteps = adaptiveSteps(Math.max(Math.abs(rx), Math.abs(ry)) * Math.PI);
      const arcPts = sampleSvgArc(cx, cy, rx, ry, rot, large, sweep, x, y, arcSteps);
      arcPts.forEach((pt) => pushSeg(pt, true));
      cx = x;
      cy = y;
    } else {
      i += 1;
    }
  }

  if (curSegs.length >= 3) finishSubpath();
  return loops;
}

/**
 * Flattens any SVG path string (supporting M/L/H/V/C/Q/A/Z and multi-subpaths) into closed Pt[] rings.
 */
export function flattenSvgPathToContours(d: string, curveSteps = 14): Pt[][] {
  return flattenSvgPathToTaggedSegments(d, curveSteps).map((segs) => segs.map((s) => s.a));
}

function extractTaggedObjectContours(
  obj: FabricObject,
  curveSteps = 16
): TaggedRingSegment[][] {
  const d = objectToSvgPathData(obj);
  if (d) {
    const parsed = flattenSvgPathToTaggedSegments(d, curveSteps);
    if (parsed.length > 0) return parsed;
  }

  if (obj.type === 'rect') {
    const left = obj.left ?? 0;
    const top = obj.top ?? 0;
    const w = (obj.width ?? 100) * (obj.scaleX ?? 1);
    const h = (obj.height ?? 100) * (obj.scaleY ?? 1);
    const pts = [
      {x: left, y: top},
      {x: left + w, y: top},
      {x: left + w, y: top + h},
      {x: left, y: top + h},
    ];
    return [
      pts.map((p, idx) => ({a: p, b: pts[(idx + 1) % pts.length], isCurve: false})),
    ];
  }

  if (obj.type === 'polygon') {
    const poly = obj as Polygon;
    const pts = poly.points ?? [];
    if (pts.length >= 3) {
      const mat = obj.calcTransformMatrix();
      const off = poly.pathOffset ?? {x: 0, y: 0};
      const worldPts = pts.map((p) => {
        const tp = util.transformPoint(new Point(p.x - off.x, p.y - off.y), mat);
        return {x: tp.x, y: tp.y};
      });
      return [
        worldPts.map((p, idx) => ({a: p, b: worldPts[(idx + 1) % worldPts.length], isCurve: false})),
      ];
    }
  }
  return [];
}

/**
 * Extracts world-space closed contour rings from any FabricObject cleanly.
 */
export function extractObjectContours(obj: FabricObject, curveSteps = 14): Pt[][] {
  return extractTaggedObjectContours(obj, curveSteps).map((segs) => segs.map((s) => s.a));
}

interface RawSeg {
  a: Pt;
  b: Pt;
  isCurve: boolean;
}

interface PlanarFace {
  id: number;
  outer: Pt[];
  holes: Pt[][];
  halfEdgeIds: number[];
  interiorPoint: Pt;
  area: number;
  coveredShapes: boolean[];
}

interface HalfEdge {
  id: number;
  u: number;
  v: number;
  twin: number;
  angle: number;
  isCurve: boolean;
  faceId: number; // -1 for unbounded outer face or unassigned
}

/**
 * Finds a guaranteed strictly interior point inside `outer` avoiding any `holes` via scanline.
 */
function findStrictlyInteriorPoint(outer: Pt[], holes: Pt[][]): Pt {
  const ys = new Set<number>();
  outer.forEach((p) => ys.add(p.y));
  holes.forEach((h) => h.forEach((p) => ys.add(p.y)));
  const sortedY = [...ys].sort((a, b) => a - b);

  const allLoops = [outer, ...holes];
  const isStrictInside = (cand: Pt) =>
    pointInRing(cand, outer) && !holes.some((h) => pointInRing(cand, h));

  for (let i = 0; i < sortedY.length - 1; i += 1) {
    if (sortedY[i + 1] - sortedY[i] < 0.02) continue;
    const y = (sortedY[i] + sortedY[i + 1]) * 0.5;
    const xs: number[] = [];
    for (const loop of allLoops) {
      for (let k = 0; k < loop.length; k += 1) {
        const p1 = loop[k];
        const p2 = loop[(k + 1) % loop.length];
        if ((p1.y <= y && p2.y > y) || (p2.y <= y && p1.y > y)) {
          const x = p1.x + ((y - p1.y) * (p2.x - p1.x)) / (p2.y - p1.y);
          xs.push(x);
        }
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const span = xs[k + 1] - xs[k];
      if (span > 0.02) {
        const cand = {x: (xs[k] + xs[k + 1]) * 0.5, y};
        if (isStrictInside(cand)) {
          return cand;
        }
      }
    }
  }

  // Vertical scanline fallback for thin horizontal slivers
  const xsSet = new Set<number>();
  outer.forEach((p) => xsSet.add(p.x));
  holes.forEach((h) => h.forEach((p) => xsSet.add(p.x)));
  const sortedX = [...xsSet].sort((a, b) => a - b);
  for (let i = 0; i < sortedX.length - 1; i += 1) {
    if (sortedX[i + 1] - sortedX[i] < 0.02) continue;
    const x = (sortedX[i] + sortedX[i + 1]) * 0.5;
    const ysCross: number[] = [];
    for (const loop of allLoops) {
      for (let k = 0; k < loop.length; k += 1) {
        const p1 = loop[k];
        const p2 = loop[(k + 1) % loop.length];
        if ((p1.x <= x && p2.x > x) || (p2.x <= x && p1.x > x)) {
          const y = p1.y + ((x - p1.x) * (p2.y - p1.y)) / (p2.x - p1.x);
          ysCross.push(y);
        }
      }
    }
    ysCross.sort((a, b) => a - b);
    for (let k = 0; k + 1 < ysCross.length; k += 2) {
      if (ysCross[k + 1] - ysCross[k] > 0.02) {
        const cand = {x, y: (ysCross[k] + ysCross[k + 1]) * 0.5};
        if (isStrictInside(cand)) return cand;
      }
    }
  }

  // Ear-triangle centroid fallback
  for (let i = 0; i < outer.length; i += 1) {
    const p0 = outer[(i - 1 + outer.length) % outer.length];
    const p1 = outer[i];
    const p2 = outer[(i + 1) % outer.length];
    const cand = {x: (p0.x + p1.x + p2.x) / 3, y: (p0.y + p1.y + p2.y) / 3};
    if (isStrictInside(cand)) return cand;
  }

  // Final centroid fallback
  const cx = outer.reduce((s, p) => s + p.x, 0) / outer.length;
  const cy = outer.reduce((s, p) => s + p.y, 0) / outer.length;
  return {x: cx, y: cy};
}

/**
 * Core Planar Subdivision Arrangement Builder:
 * Splits all input contours at every proper crossing, grazing vertex touch, and collinear overlap,
 * constructs a clean DCEL planar graph preserving curve vs straight edge provenance,
 * and extracts every minimal non-overlapping enclosed face + its shape mask.
 */
function buildPlanarFaces(shapeTaggedContours: TaggedRingSegment[][][]): {
  vertices: Pt[];
  halfEdges: HalfEdge[];
  faces: PlanarFace[];
  shapePolys: Pt[][][];
} {
  const segs: RawSeg[] = [];
  const shapePolys: Pt[][][] = shapeTaggedContours.map((contours) =>
    contours.map((ringSegs) => ringSegs.map((s) => s.a))
  );

  for (const contours of shapeTaggedContours) {
    for (const ringSegs of contours) {
      for (const s of ringSegs) {
        if (ptDist(s.a, s.b) > SNAP_EPS) {
          segs.push({a: s.a, b: s.b, isCurve: s.isCurve});
        }
      }
    }
  }

  if (segs.length === 0) {
    return {vertices: [], halfEdges: [], faces: [], shapePolys};
  }

  const splitParams: number[][] = segs.map(() => [0, 1]);

  const projectOntoSeg = (
    p: Pt,
    ax: number,
    ay: number,
    dx: number,
    dy: number,
    lenSq: number
  ): number | null => {
    const tProj = ((p.x - ax) * dx + (p.y - ay) * dy) / lenSq;
    if (tProj < -0.02 || tProj > 1.02) return null;
    const clamped = Math.max(0, Math.min(1, tProj));
    const px = ax + clamped * dx;
    const py = ay + clamped * dy;
    if (Math.hypot(p.x - px, p.y - py) <= SNAP_EPS) {
      return clamped;
    }
    return null;
  };

  // Split at all segment-segment intersections & vertex-on-segment touches
  for (let i = 0; i < segs.length; i += 1) {
    const s1 = segs[i];
    const minX1 = Math.min(s1.a.x, s1.b.x) - SNAP_EPS;
    const maxX1 = Math.max(s1.a.x, s1.b.x) + SNAP_EPS;
    const minY1 = Math.min(s1.a.y, s1.b.y) - SNAP_EPS;
    const maxY1 = Math.max(s1.a.y, s1.b.y) + SNAP_EPS;
    const dx1 = s1.b.x - s1.a.x;
    const dy1 = s1.b.y - s1.a.y;
    const len1Sq = dx1 * dx1 + dy1 * dy1 || 1e-9;
    const len1 = Math.sqrt(len1Sq);

    for (let j = i + 1; j < segs.length; j += 1) {
      const s2 = segs[j];
      if (
        Math.max(s2.a.x, s2.b.x) + SNAP_EPS < minX1 ||
        Math.min(s2.a.x, s2.b.x) - SNAP_EPS > maxX1 ||
        Math.max(s2.a.y, s2.b.y) + SNAP_EPS < minY1 ||
        Math.min(s2.a.y, s2.b.y) - SNAP_EPS > maxY1
      ) {
        continue;
      }

      const dx2 = s2.b.x - s2.a.x;
      const dy2 = s2.b.y - s2.a.y;
      const len2Sq = dx2 * dx2 + dy2 * dy2 || 1e-9;
      const len2 = Math.sqrt(len2Sq);
      const denom = dx1 * dy2 - dy1 * dx2;
      const sinTheta = Math.abs(denom) / (len1 * len2);

      if (sinTheta > 1e-4) {
        const t = ((s2.a.x - s1.a.x) * dy2 - (s2.a.y - s1.a.y) * dx2) / denom;
        const u = ((s2.a.x - s1.a.x) * dy1 - (s2.a.y - s1.a.y) * dx1) / denom;
        const tolT = SNAP_EPS / len1;
        const tolU = SNAP_EPS / len2;
        if (t >= -tolT && t <= 1 + tolT && u >= -tolU && u <= 1 + tolU) {
          splitParams[i].push(Math.max(0, Math.min(1, t)));
          splitParams[j].push(Math.max(0, Math.min(1, u)));
        }
      }

      // Always check endpoint-to-segment proximity (handles grazing tangents, rounded corners, and collinear overlaps)
      const tA = projectOntoSeg(s2.a, s1.a.x, s1.a.y, dx1, dy1, len1Sq);
      const tB = projectOntoSeg(s2.b, s1.a.x, s1.a.y, dx1, dy1, len1Sq);
      if (tA !== null) splitParams[i].push(tA);
      if (tB !== null) splitParams[i].push(tB);

      const uA = projectOntoSeg(s1.a, s2.a.x, s2.a.y, dx2, dy2, len2Sq);
      const uB = projectOntoSeg(s1.b, s2.a.x, s2.a.y, dx2, dy2, len2Sq);
      if (uA !== null) splitParams[j].push(uA);
      if (uB !== null) splitParams[j].push(uB);
    }
  }

  // Vertex spatial deduplication within SNAP_EPS using simple grid hash
  const vertices: Pt[] = [];
  const vertBuckets = new Map<string, number[]>();
  const internVertex = (p: Pt): number => {
    const gx = Math.round(p.x / 0.25);
    const gy = Math.round(p.y / 0.25);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const list = vertBuckets.get(`${gx + dx}:${gy + dy}`);
        if (!list) continue;
        for (const vid of list) {
          if (ptDist(vertices[vid], p) <= SNAP_EPS) {
            return vid;
          }
        }
      }
    }
    const id = vertices.length;
    vertices.push({x: p.x, y: p.y});
    const key = `${gx}:${gy}`;
    if (!vertBuckets.has(key)) vertBuckets.set(key, []);
    vertBuckets.get(key)!.push(id);
    return id;
  };

  // Emit unique undirected sub-edges preserving curve provenance
  const undirectedMap = new Map<string, {u: number; v: number; isCurve: boolean}>();
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    const params = [...splitParams[i]].sort((a, b) => a - b);
    let prevVid = internVertex(s.a);
    for (let k = 1; k < params.length; k += 1) {
      const t = params[k];
      const pt = {
        x: s.a.x + (s.b.x - s.a.x) * t,
        y: s.a.y + (s.b.y - s.a.y) * t,
      };
      const curVid = internVertex(pt);
      if (curVid !== prevVid) {
        const lo = Math.min(prevVid, curVid);
        const hi = Math.max(prevVid, curVid);
        const eKey = `${lo}:${hi}`;
        const existing = undirectedMap.get(eKey);
        if (!existing) {
          undirectedMap.set(eKey, {u: lo, v: hi, isCurve: s.isCurve});
        } else if (!s.isCurve) {
          existing.isCurve = false;
        }
        prevVid = curVid;
      }
    }
  }

  // Prune degree-1 dangling spurs cleanly so face walk only traverses closed regions
  const activeEdges = new Map<string, {u: number; v: number; isCurve: boolean}>(undirectedMap);
  let changed = true;
  while (changed) {
    changed = false;
    const deg = new Map<number, number>();
    for (const e of activeEdges.values()) {
      deg.set(e.u, (deg.get(e.u) ?? 0) + 1);
      deg.set(e.v, (deg.get(e.v) ?? 0) + 1);
    }
    for (const [k, e] of activeEdges.entries()) {
      if ((deg.get(e.u) ?? 0) < 2 || (deg.get(e.v) ?? 0) < 2) {
        activeEdges.delete(k);
        changed = true;
      }
    }
  }

  const halfEdges: HalfEdge[] = [];
  const outgoing = new Map<number, number[]>();

  for (const e of activeEdges.values()) {
    const h1 = halfEdges.length;
    const h2 = h1 + 1;
    const pU = vertices[e.u];
    const pV = vertices[e.v];
    halfEdges.push({
      id: h1,
      u: e.u,
      v: e.v,
      twin: h2,
      angle: Math.atan2(pV.y - pU.y, pV.x - pU.x),
      isCurve: e.isCurve,
      faceId: -1,
    });
    halfEdges.push({
      id: h2,
      u: e.v,
      v: e.u,
      twin: h1,
      angle: Math.atan2(pU.y - pV.y, pU.x - pV.x),
      isCurve: e.isCurve,
      faceId: -1,
    });
    if (!outgoing.has(e.u)) outgoing.set(e.u, []);
    if (!outgoing.has(e.v)) outgoing.set(e.v, []);
    outgoing.get(e.u)!.push(h1);
    outgoing.get(e.v)!.push(h2);
  }

  for (const list of outgoing.values()) {
    list.sort((a, b) => halfEdges[a].angle - halfEdges[b].angle);
  }

  const visited = new Uint8Array(halfEdges.length);
  const posCycles: Array<{ring: Pt[]; edges: number[]; area: number}> = [];
  const negCycles: Array<{ring: Pt[]; edges: number[]; area: number}> = [];

  for (let startId = 0; startId < halfEdges.length; startId += 1) {
    if (visited[startId]) continue;
    const cycleEdges: number[] = [];
    let cur = startId;
    let guard = 0;
    while (!visited[cur] && guard < halfEdges.length + 4) {
      visited[cur] = 1;
      cycleEdges.push(cur);
      const he = halfEdges[cur];
      const outAtV = outgoing.get(he.v);
      if (!outAtV || outAtV.length === 0) break;
      const twinPos = outAtV.indexOf(he.twin);
      if (twinPos === -1) break;
      // Sharpest inward turn in Y-down screen coordinates -> CW face boundary (positive area)
      const nextPos = (twinPos - 1 + outAtV.length) % outAtV.length;
      cur = outAtV[nextPos];
      guard += 1;
    }

    if (cycleEdges.length >= 3 && cur === startId) {
      const ring = cycleEdges.map((hid) => vertices[halfEdges[hid].u]);
      const area = signedArea(ring);
      if (area > 0.05) {
        posCycles.push({ring, edges: cycleEdges, area});
      } else if (area < -0.05) {
        negCycles.push({ring, edges: cycleEdges, area});
      }
    }
  }

  // Sort smallest-area outer cycles first so nested holes attach to their immediate parent face
  posCycles.sort((a, b) => a.area - b.area);

  const faces: PlanarFace[] = posCycles.map((cyc, idx) => {
    cyc.edges.forEach((hid) => {
      halfEdges[hid].faceId = idx;
    });
    return {
      id: idx,
      outer: cyc.ring,
      holes: [],
      halfEdgeIds: [...cyc.edges],
      interiorPoint: cyc.ring[0],
      area: cyc.area,
      coveredShapes: [],
    };
  });

  // Attach negative hole cycles to their tightest enclosing positive face
  for (const neg of negCycles) {
    const holeAbs = Math.abs(neg.area);
    const probe = neg.ring[0];
    for (const face of faces) {
      if (face.area > holeAbs + 0.05 && pointInRing(probe, face.outer)) {
        face.holes.push(neg.ring);
        neg.edges.forEach((hid) => {
          halfEdges[hid].faceId = face.id;
          face.halfEdgeIds.push(hid);
        });
        break;
      }
    }
  }

  for (const face of faces) {
    face.interiorPoint = findStrictlyInteriorPoint(face.outer, face.holes);
    face.coveredShapes = shapePolys.map((contours) =>
      pointInContours(face.interiorPoint, contours)
    );
  }

  return {vertices, halfEdges, faces, shapePolys};
}

interface BoundaryLoop {
  ring: Pt[];
  edgeCurves: boolean[];
}

/**
 * Removes micro-vertices (< 0.08px) and collapses truly collinear split vertices ONLY when
 * both adjacent edges share the same provenance (straight-to-straight or curve-to-curve),
 * never destroying straight-to-curve corner joints or small rounded corners.
 */
function simplifyCollinearLoop(ring: Pt[], edgeCurves: boolean[]): BoundaryLoop {
  if (ring.length <= 3) return {ring, edgeCurves};

  let pts: Pt[] = [];
  let curves: boolean[] = [];
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i];
    const isC = edgeCurves[i] ?? false;
    if (pts.length === 0 || ptDist(pts[pts.length - 1], p) >= 0.08) {
      pts.push(p);
      curves.push(isC);
    } else if (curves.length > 0 && !isC) {
      curves[curves.length - 1] = false;
    }
  }
  if (pts.length >= 2 && ptDist(pts[0], pts[pts.length - 1]) < 0.08) {
    pts.pop();
    curves.pop();
  }
  if (pts.length <= 3) return {ring, edgeCurves};

  for (let pass = 0; pass < 8; pass += 1) {
    if (pts.length <= 3) break;
    const outPts: Pt[] = [];
    const outCurves: boolean[] = [];
    const n = pts.length;
    let removedAny = false;

    for (let i = 0; i < n; i += 1) {
      const prevIdx = (i - 1 + n) % n;
      const prev = outPts.length > 0 ? outPts[outPts.length - 1] : pts[prevIdx];
      const inCurve = outCurves.length > 0 ? outCurves[outCurves.length - 1] : curves[prevIdx];
      const curr = pts[i];
      const outCurve = curves[i];
      const next = pts[(i + 1) % n];

      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy);
      const sameType = inCurve === outCurve;
      const tol = inCurve ? 0.015 : 0.045;

      if (sameType && len > 1e-4 && outPts.length + (n - i) > 3) {
        const perp = Math.abs(dx * (curr.y - prev.y) - dy * (curr.x - prev.x)) / len;
        const proj = ((curr.x - prev.x) * dx + (curr.y - prev.y) * dy) / (len * len);
        if (perp <= tol && proj >= -0.02 && proj <= 1.02) {
          removedAny = true;
          continue;
        }
      }
      outPts.push(curr);
      outCurves.push(outCurve);
    }

    pts = outPts;
    curves = outCurves;
    if (!removedAny) break;
  }

  return pts.length >= 3 ? {ring: pts, edgeCurves: curves} : {ring, edgeCurves};
}



interface CubicSeg {
  c1: Pt;
  c2: Pt;
  end: Pt;
}

function computeChordParams(pts: Pt[]): number[] {
  const n = pts.length;
  const u: number[] = [0];
  for (let i = 1; i < n; i += 1) {
    u.push(u[i - 1] + ptDist(pts[i - 1], pts[i]));
  }
  const totalU = u[n - 1] || 1;
  for (let i = 1; i < n; i += 1) u[i] /= totalU;
  return u;
}

function fitCubicSegmentWithParams(
  pts: Pt[],
  u: number[],
  tHat1: Pt,
  tHat2: Pt
): CubicSeg | null {
  const n = pts.length;
  if (n < 2) return null;
  const p0 = pts[0];
  const pEnd = pts[n - 1];
  const chordLen = ptDist(p0, pEnd);
  if (chordLen < 1e-3) return null;

  if (n === 2) {
    const d = chordLen / 3;
    return {
      c1: {x: p0.x + tHat1.x * d, y: p0.y + tHat1.y * d},
      c2: {x: pEnd.x + tHat2.x * d, y: pEnd.y + tHat2.y * d},
      end: pEnd,
    };
  }

  let c00 = 0;
  let c01 = 0;
  let c11 = 0;
  let x0 = 0;
  let x1 = 0;

  for (let i = 0; i < n; i += 1) {
    const t = u[i];
    const omt = 1 - t;
    const b0 = omt * omt * omt;
    const b1 = 3 * omt * omt * t;
    const b2 = 3 * omt * t * t;
    const b3 = t * t * t;

    const a1x = tHat1.x * b1;
    const a1y = tHat1.y * b1;
    const a2x = tHat2.x * b2;
    const a2y = tHat2.y * b2;

    c00 += a1x * a1x + a1y * a1y;
    c01 += a1x * a2x + a1y * a2y;
    c11 += a2x * a2x + a2y * a2y;

    const tmpx = pts[i].x - ((b0 + b1) * p0.x + (b2 + b3) * pEnd.x);
    const tmpy = pts[i].y - ((b0 + b1) * p0.y + (b2 + b3) * pEnd.y);
    x0 += a1x * tmpx + a1y * tmpy;
    x1 += a2x * tmpx + a2y * tmpy;
  }

  const det = c00 * c11 - c01 * c01;
  let alpha1 = det > 1e-6 ? (x0 * c11 - x1 * c01) / det : chordLen / 3;
  let alpha2 = det > 1e-6 ? (c00 * x1 - c01 * x0) / det : chordLen / 3;

  const minAlpha = chordLen * 0.04;
  const maxAlpha = chordLen * 1.85;
  if (
    !Number.isFinite(alpha1) ||
    !Number.isFinite(alpha2) ||
    alpha1 < minAlpha ||
    alpha2 < minAlpha ||
    alpha1 > maxAlpha ||
    alpha2 > maxAlpha
  ) {
    const segLen = chordLen / 3;
    alpha1 = segLen;
    alpha2 = segLen;
  }

  return {
    c1: {x: p0.x + tHat1.x * alpha1, y: p0.y + tHat1.y * alpha1},
    c2: {x: pEnd.x + tHat2.x * alpha2, y: pEnd.y + tHat2.y * alpha2},
    end: pEnd,
  };
}

function evalCubic(p0: Pt, seg: CubicSeg, t: number): Pt {
  const omt = 1 - t;
  const b0 = omt * omt * omt;
  const b1 = 3 * omt * omt * t;
  const b2 = 3 * omt * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * p0.x + b1 * seg.c1.x + b2 * seg.c2.x + b3 * seg.end.x,
    y: b0 * p0.y + b1 * seg.c1.y + b2 * seg.c2.y + b3 * seg.end.y,
  };
}

function reparameterizeNewton(pts: Pt[], p0: Pt, seg: CubicSeg, u: number[]): number[] {
  const out = [...u];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const t = out[i];
    const omt = 1 - t;
    const q = evalCubic(p0, seg, t);
    const q1x =
      3 * omt * omt * (seg.c1.x - p0.x) +
      6 * omt * t * (seg.c2.x - seg.c1.x) +
      3 * t * t * (seg.end.x - seg.c2.x);
    const q1y =
      3 * omt * omt * (seg.c1.y - p0.y) +
      6 * omt * t * (seg.c2.y - seg.c1.y) +
      3 * t * t * (seg.end.y - seg.c2.y);
    const q2x = 6 * omt * (seg.c2.x - 2 * seg.c1.x + p0.x) + 6 * t * (seg.end.x - 2 * seg.c2.x + seg.c1.x);
    const q2y = 6 * omt * (seg.c2.y - 2 * seg.c1.y + p0.y) + 6 * t * (seg.end.y - 2 * seg.c2.y + seg.c1.y);
    const dx = q.x - pts[i].x;
    const dy = q.y - pts[i].y;
    const num = dx * q1x + dy * q1y;
    const den = q1x * q1x + q1y * q1y + dx * q2x + dy * q2y;
    if (Math.abs(den) > 1e-6) {
      const cand = t - num / den;
      const lo = out[i - 1] + 1e-5;
      const hi = (i + 1 < out.length ? out[i + 1] : 1) - 1e-5;
      if (cand > lo && cand < hi) out[i] = cand;
    }
  }
  return out;
}

function normalizeVec(dx: number, dy: number): Pt {
  const l = Math.hypot(dx, dy) || 1;
  return {x: dx / l, y: dy / l};
}

/**
 * Estimates smooth endpoint tangents using 3-point Lagrange quadratic derivative when available
 * so short split stubs at Boolean intersections do not skew cubic tangents.
 */
function estimateSpanTangents(pts: Pt[]): {tHat1: Pt; tHat2: Pt} {
  const n = pts.length;
  let tHat1 = normalizeVec(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  let tHat2 = normalizeVec(pts[n - 2].x - pts[n - 1].x, pts[n - 2].y - pts[n - 1].y);

  if (n >= 3) {
    const d1 = ptDist(pts[0], pts[1]);
    const d2 = ptDist(pts[1], pts[2]);
    if (d1 > 0.25 && d2 > 0.25) {
      const k1 = (d1 + d2) / (d1 * d2);
      const k2 = d1 / ((d1 + d2) * d2);
      const tx = (pts[1].x - pts[0].x) * k1 - (pts[2].x - pts[0].x) * k2;
      const ty = (pts[1].y - pts[0].y) * k1 - (pts[2].y - pts[0].y) * k2;
      if (Math.hypot(tx, ty) > 1e-4) tHat1 = normalizeVec(tx, ty);
    }

    const e1 = ptDist(pts[n - 1], pts[n - 2]);
    const e2 = ptDist(pts[n - 2], pts[n - 3]);
    if (e1 > 0.25 && e2 > 0.25) {
      const k1 = (e1 + e2) / (e1 * e2);
      const k2 = e1 / ((e1 + e2) * e2);
      const tx = (pts[n - 2].x - pts[n - 1].x) * k1 - (pts[n - 3].x - pts[n - 1].x) * k2;
      const ty = (pts[n - 2].y - pts[n - 1].y) * k1 - (pts[n - 3].y - pts[n - 1].y) * k2;
      if (Math.hypot(tx, ty) > 1e-4) tHat2 = normalizeVec(tx, ty);
    }
  }

  return {tHat1, tHat2};
}

function measureCubicError(pts: Pt[], seg: CubicSeg, u: number[]): {worstErr: number; splitIdx: number} {
  let worstErr = 0;
  let splitIdx = Math.floor(pts.length / 2);
  const p0 = pts[0];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const ev = evalCubic(p0, seg, u[i]);
    const err = ptDist(pts[i], ev);
    if (err > worstErr) {
      worstErr = err;
      splitIdx = i;
    }
  }
  return {worstErr, splitIdx};
}

function fitPolyChainToCubics(
  pts: Pt[],
  tHat1: Pt,
  tHat2: Pt,
  maxErr = 0.65,
  depth = 0
): CubicSeg[] | null {
  const n = pts.length;
  if (n < 2) return null;

  let u = computeChordParams(pts);
  let seg = fitCubicSegmentWithParams(pts, u, tHat1, tHat2);
  if (!seg) return null;

  let {worstErr, splitIdx} = measureCubicError(pts, seg, u);
  if (worstErr > maxErr && worstErr < maxErr * 14 && n >= 4) {
    for (let iter = 0; iter < 2; iter += 1) {
      u = reparameterizeNewton(pts, pts[0], seg, u);
      const refined = fitCubicSegmentWithParams(pts, u, tHat1, tHat2);
      if (!refined) break;
      const m = measureCubicError(pts, refined, u);
      if (m.worstErr < worstErr) {
        seg = refined;
        worstErr = m.worstErr;
        splitIdx = m.splitIdx;
      }
      if (worstErr <= maxErr) break;
    }
  }

  // Also reject single-cubic attempts on arcs turning >= 140deg (chord turns back / self-bulges)
  const chordDir = normalizeVec(pts[n - 1].x - pts[0].x, pts[n - 1].y - pts[0].y);
  const needsArcSplit =
    depth === 0 &&
    n >= 6 &&
    (tHat1.x * chordDir.x + tHat1.y * chordDir.y < 0.25 ||
      -tHat2.x * chordDir.x - tHat2.y * chordDir.y < 0.25);

  if (!needsArcSplit && (worstErr <= maxErr || depth >= 4 || n <= 3)) {
    return [seg];
  }

  const safeSplit = Math.max(1, Math.min(n - 2, needsArcSplit ? Math.floor(n / 2) : splitIdx));
  const prev = pts[Math.max(0, safeSplit - 1)];
  const next = pts[Math.min(n - 1, safeSplit + 1)];
  const midTangentRight = normalizeVec(next.x - prev.x, next.y - prev.y);
  const midTangentLeft = {x: -midTangentRight.x, y: -midTangentRight.y};

  const left = fitPolyChainToCubics(
    pts.slice(0, safeSplit + 1),
    tHat1,
    midTangentLeft,
    maxErr,
    depth + 1
  );
  const right = fitPolyChainToCubics(
    pts.slice(safeSplit),
    midTangentRight,
    tHat2,
    maxErr,
    depth + 1
  );
  if (!left || !right) return [seg];
  return [...left, ...right];
}

/**
 * Converts a simplified boundary loop into clean SVG path commands:
 * - Preserves straight edges and straight-to-curve tangent joints as minimal `M / L / Z` anchors.
 * - Reconstructs curved spans (circles, ellipses, rounded corners, squircles, arcs)
 *   into smooth adaptive cubic Bézier `C` curves instead of polygon facets or collapsed chords.
 */
function ringToCleanSvgPath(loop: BoundaryLoop): string {
  const {ring, edgeCurves} = loop;
  const n = ring.length;
  if (n < 3) return '';

  const isCorner = new Array<boolean>(n).fill(false);
  for (let i = 0; i < n; i += 1) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    const inCurve = edgeCurves[(i - 1 + n) % n] ?? false;
    const outCurve = edgeCurves[i] ?? false;

    // Every straight-to-straight corner AND every straight<->curve tangent joint is an anchor
    if (inCurve !== outCurve || (!inCurve && !outCurve)) {
      isCorner[i] = true;
      continue;
    }

    // Two curved segments meeting: mark corner only at sharp geometric cusps (e.g. lens intersections)
    const u = normalizeVec(curr.x - prev.x, curr.y - prev.y);
    const v = normalizeVec(next.x - curr.x, next.y - curr.y);
    const dot = Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y));
    const turnAngle = Math.acos(dot);
    if (turnAngle >= 0.32) {
      isCorner[i] = true;
    }
  }

  let cornerIndices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (isCorner[i]) cornerIndices.push(i);
  }

  // Pure smooth closed loop (e.g. standalone circle/ellipse): anchor at 4 quadrant extremes
  if (cornerIndices.length === 0) {
    const step = Math.max(1, Math.floor(n / 4));
    cornerIndices = [0, step, step * 2, step * 3].filter(
      (v, idx, arr) => v < n && arr.indexOf(v) === idx
    );
    if (cornerIndices.length < 3) {
      cornerIndices = [0, Math.floor(n / 2)];
    }
  }

  if (cornerIndices.length === n) {
    return (
      ring
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
        .join(' ') + ' Z'
    );
  }

  const parts: string[] = [];
  const startIdx = cornerIndices[0];
  parts.push(`M ${ring[startIdx].x.toFixed(2)} ${ring[startIdx].y.toFixed(2)}`);

  for (let k = 0; k < cornerIndices.length; k += 1) {
    const idxA = cornerIndices[k];
    const idxB = cornerIndices[(k + 1) % cornerIndices.length];
    const spanPts: Pt[] = [];
    const spanEdgeCurves: boolean[] = [];
    let cur = idxA;
    let guard = 0;
    while (guard <= n + 1) {
      spanPts.push(ring[cur]);
      if (cur === idxB && spanPts.length > 1) break;
      spanEdgeCurves.push(edgeCurves[cur] ?? false);
      cur = (cur + 1) % n;
      guard += 1;
    }

    const allStraight = spanEdgeCurves.every((c) => !c);
    if (spanPts.length <= 2 || allStraight) {
      for (let s = 1; s < spanPts.length; s += 1) {
        parts.push(`L ${spanPts[s].x.toFixed(2)} ${spanPts[s].y.toFixed(2)}`);
      }
      continue;
    }

    // Curved span between idxA and idxB -> fit smooth minimal cubic Bézier(s)
    const spanChord = ptDist(spanPts[0], spanPts[spanPts.length - 1]);
    const maxErr = Math.min(0.42, Math.max(0.09, spanChord * 0.028));
    const {tHat1, tHat2} = estimateSpanTangents(spanPts);
    const cubics = fitPolyChainToCubics(spanPts, tHat1, tHat2, maxErr, 0);
    if (cubics && cubics.length > 0) {
      for (const c of cubics) {
        parts.push(
          `C ${c.c1.x.toFixed(2)} ${c.c1.y.toFixed(2)} ${c.c2.x.toFixed(2)} ${c.c2.y.toFixed(2)} ${c.end.x.toFixed(2)} ${c.end.y.toFixed(2)}`
        );
      }
    } else {
      for (let s = 1; s < spanPts.length; s += 1) {
        parts.push(`L ${spanPts[s].x.toFixed(2)} ${spanPts[s].y.toFixed(2)}`);
      }
    }
  }

  parts.push('Z');
  return parts.join(' ');
}

/**
 * Merges a selected set of minimal planar faces into minimal closed boundary loops,
 * dissolving all internal shared edges cleanly and reconstructing smooth arcs & minimal corners.
 */
function mergeFacesToPathDataWithLoops(
  vertices: Pt[],
  halfEdges: HalfEdge[],
  keptFaceIds: Set<number>
): {d: string; loops: Pt[][]} {
  if (keptFaceIds.size === 0) return {d: '', loops: []};

  const boundaryByStart = new Map<number, number[]>();
  const keptEdges: number[] = [];

  for (const he of halfEdges) {
    if (keptFaceIds.has(he.faceId) && !keptFaceIds.has(halfEdges[he.twin].faceId)) {
      keptEdges.push(he.id);
      if (!boundaryByStart.has(he.u)) boundaryByStart.set(he.u, []);
      boundaryByStart.get(he.u)!.push(he.id);
    }
  }

  const used = new Set<number>();
  const simplifiedLoops: BoundaryLoop[] = [];

  for (const startId of keptEdges) {
    if (used.has(startId)) continue;
    const loopPts: Pt[] = [];
    const loopCurves: boolean[] = [];
    let cur = startId;
    let guard = 0;

    while (!used.has(cur) && guard <= keptEdges.length + 2) {
      used.add(cur);
      const he = halfEdges[cur];
      loopPts.push(vertices[he.u]);
      loopCurves.push(he.isCurve);
      const candidates = (boundaryByStart.get(he.v) ?? []).filter((cid) => !used.has(cid));
      if (candidates.length === 0) break;
      if (candidates.length === 1) {
        cur = candidates[0];
      } else {
        // Choose sharpest inward turn for deterministic multi-loop decomposition at pinch vertices
        const revAngle = halfEdges[he.twin].angle;
        let best = candidates[0];
        let bestDelta = Infinity;
        for (const cid of candidates) {
          let delta = revAngle - halfEdges[cid].angle;
          while (delta <= 0) delta += Math.PI * 2;
          if (delta < bestDelta) {
            bestDelta = delta;
            best = cid;
          }
        }
        cur = best;
      }
      guard += 1;
    }

    if (loopPts.length >= 3) {
      const simplified = simplifyCollinearLoop(loopPts, loopCurves);
      simplifiedLoops.push(simplified);
    }
  }

  return {
    d: simplifiedLoops.map(ringToCleanSvgPath).filter(Boolean).join(' '),
    loops: simplifiedLoops.map((l) => l.ring),
  };
}

function mergeFacesToPathData(
  vertices: Pt[],
  halfEdges: HalfEdge[],
  keptFaceIds: Set<number>
): string {
  return mergeFacesToPathDataWithLoops(vertices, halfEdges, keptFaceIds).d;
}

function makePathFromD(d: string, template: FabricObject, isCompound = true): Path {
  return new Path(d, {
    originX: 'left',
    originY: 'top',
    fill: template.fill ?? '#8174D9',
    stroke: template.stroke,
    strokeWidth: template.strokeWidth,
    opacity: template.opacity,
    strokeDashArray: template.strokeDashArray,
    strokeLineCap: template.strokeLineCap,
    strokeLineJoin: template.strokeLineJoin,
    fillRule: isCompound ? 'evenodd' : 'nonzero',
  });
}

/**
 * Executes any of the 8 Illustrator-grade Boolean operations (`union`, `subtract`, `intersect`,
 * `exclude`, `divide`, `split`, `trim`, `outline`) across 2+ selected Fabric objects using real
 * planar subdivision face classification & edge merging.
 */
export function computeAdvancedBoolean(
  objects: FabricObject[],
  op: BooleanOpExtended
): Path[] {
  if (objects.length < 2) return [];

  const shapeContours = objects.map((obj) => extractTaggedObjectContours(obj));
  const primary = objects[0];
  const topObj = objects[objects.length - 1];
  const {vertices, halfEdges, faces} = buildPlanarFaces(shapeContours);

  const anyCovered = (mask: boolean[]) => mask.some(Boolean);
  const allCovered = (mask: boolean[]) => mask.every(Boolean);
  const onlyFirst = (mask: boolean[]) => mask[0] && mask.slice(1).every((v) => !v);
  const xorCount = (mask: boolean[]) => mask.filter(Boolean).length % 2 === 1;

  if (op === 'union' || op === 'subtract' || op === 'intersect' || op === 'exclude') {
    const kept = new Set<number>();
    for (const face of faces) {
      const m = face.coveredShapes;
      if (op === 'union' && anyCovered(m)) kept.add(face.id);
      else if (op === 'subtract' && onlyFirst(m)) kept.add(face.id);
      else if (op === 'intersect' && allCovered(m)) kept.add(face.id);
      else if (op === 'exclude' && xorCount(m)) kept.add(face.id);
    }
    const d = mergeFacesToPathData(vertices, halfEdges, kept);
    if (!d) return [];
    return [makePathFromD(d, primary, true)];
  }

  if (op === 'divide') {
    const coveredFaces = faces
      .filter((face) => anyCovered(face.coveredShapes))
      .sort((a, b) => {
        const ca = a.coveredShapes.filter(Boolean).length;
        const cb = b.coveredShapes.filter(Boolean).length;
        if (ca !== cb) return ca - cb;
        return b.area - a.area;
      });
    const results: Path[] = [];
    for (const face of coveredFaces) {
      const d = mergeFacesToPathData(vertices, halfEdges, new Set([face.id]));
      if (!d) continue;
      // Pick topmost covering object's fill for natural color preservation
      let ownerIdx = 0;
      for (let idx = face.coveredShapes.length - 1; idx >= 0; idx -= 1) {
        if (face.coveredShapes[idx]) {
          ownerIdx = idx;
          break;
        }
      }
      results.push(makePathFromD(d, objects[ownerIdx], true));
    }
    return results;
  }

  if (op === 'trim') {
    // Top shape (`topObj`) punches out underlying shapes, remaining intact on top
    const results: Path[] = [];
    for (let idx = 0; idx < objects.length; idx += 1) {
      const kept = new Set<number>();
      for (const face of faces) {
        const coveredByMe = face.coveredShapes[idx];
        const coveredAbove = face.coveredShapes.slice(idx + 1).some(Boolean);
        if (coveredByMe && !coveredAbove) kept.add(face.id);
      }
      const d = mergeFacesToPathData(vertices, halfEdges, kept);
      if (d) results.push(makePathFromD(d, objects[idx], true));
    }
    return results;
  }

  if (op === 'split') {
    const parts: Path[] = [];
    const keptOnlyA = new Set<number>();
    const keptInter = new Set<number>();
    const keptOnlyB = new Set<number>();
    for (const face of faces) {
      const inA = face.coveredShapes[0];
      const inRest = face.coveredShapes.slice(1).some(Boolean);
      if (inA && !inRest) keptOnlyA.add(face.id);
      else if (inA && inRest) keptInter.add(face.id);
      else if (!inA && inRest) keptOnlyB.add(face.id);
    }
    const dA = mergeFacesToPathData(vertices, halfEdges, keptOnlyA);
    const dI = mergeFacesToPathData(vertices, halfEdges, keptInter);
    const dB = mergeFacesToPathData(vertices, halfEdges, keptOnlyB);
    if (dA) parts.push(makePathFromD(dA, primary, true));
    if (dI) parts.push(makePathFromD(dI, topObj, true));
    if (dB) parts.push(makePathFromD(dB, topObj, true));
    return parts;
  }

  if (op === 'outline') {
    const outlineSegs: string[] = [];
    const seen = new Set<string>();
    for (const he of halfEdges) {
      const lo = Math.min(he.u, he.v);
      const hi = Math.max(he.u, he.v);
      const key = `${lo}:${hi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = vertices[he.u];
      const b = vertices[he.v];
      outlineSegs.push(`M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`);
    }
    if (outlineSegs.length === 0) return [];
    const strokeCol =
      typeof primary.stroke === 'string' && primary.stroke
        ? primary.stroke
        : typeof primary.fill === 'string'
        ? primary.fill
        : '#343746';
    return [
      new Path(outlineSegs.join(' '), {
        originX: 'left',
        originY: 'top',
        fill: '',
        stroke: strokeCol,
        strokeWidth: Math.max(2, primary.strokeWidth || 2),
      }),
    ];
  }

  return [];
}

/**
 * Extracts minimal non-overlapping regions for true Illustrator Shape Builder interaction.
 */
export function extractShapeBuilderRegions(objects: FabricObject[]): {
  regions: PlanarRegion[];
  mergeRegionIds: (
    regionIds: string[],
    subtract: boolean
  ) => Array<{d: string; sourceIds: string[]; fill: string; isMerged?: boolean}>;
} {
  if (objects.length === 0) {
    return {regions: [], mergeRegionIds: () => []};
  }

  const shapeContours = objects.map((o) => extractTaggedObjectContours(o));
  const ids = objects.map((o, idx) => (o as unknown as {creovaId?: string}).creovaId || `s-${idx}`);
  const {vertices, halfEdges, faces} = buildPlanarFaces(shapeContours);

  const regions: PlanarRegion[] = [];
  const faceByRegionId = new Map<string, PlanarFace>();

  for (const face of faces) {
    const sourceIndices: number[] = [];
    face.coveredShapes.forEach((flag, idx) => {
      if (flag) sourceIndices.push(idx);
    });
    if (sourceIndices.length === 0) continue;
    const {d, loops} = mergeFacesToPathDataWithLoops(vertices, halfEdges, new Set([face.id]));
    if (!d) continue;
    const rawContours = [face.outer, ...face.holes];
    const allPts = loops.length > 0 ? loops.flat() : face.outer;
    const bounds = {
      minX: Math.min(...allPts.map((p) => p.x)),
      minY: Math.min(...allPts.map((p) => p.y)),
      maxX: Math.max(...allPts.map((p) => p.x)),
      maxY: Math.max(...allPts.map((p) => p.y)),
    };
    const topSource = objects[sourceIndices[sourceIndices.length - 1]];
    const fill = typeof topSource.fill === 'string' && topSource.fill ? topSource.fill : '#8174D9';
    const regId = `reg-${face.id}`;
    const region: PlanarRegion = {
      id: regId,
      d,
      sourceIndices,
      sourceIds: sourceIndices.map((idx) => ids[idx]),
      interiorPoint: face.interiorPoint,
      area: face.area,
      fill,
      contours: rawContours,
      bounds,
    };
    regions.push(region);
    faceByRegionId.set(regId, face);
  }

  const mergeRegionIds = (regionIds: string[], subtract: boolean) => {
    const selSet = new Set(regionIds);
    const affectedFaceIds = new Set<number>();
    const affectedSourceIndices = new Set<number>();

    for (const rid of selSet) {
      const f = faceByRegionId.get(rid);
      if (!f) continue;
      affectedFaceIds.add(f.id);
      f.coveredShapes.forEach((covered, idx) => {
        if (covered) affectedSourceIndices.add(idx);
      });
    }

    if (affectedFaceIds.size === 0) return [];

    // Recompute affected source objects:
    // - If subtract: remove `affectedFaceIds` from every covered object, emitting merged leftover contours per shape.
    // - If unite: emit remaining untouched surrounding fragments FIRST (lower z-order), and emit
    //   the newly created/merged region LAST (`isMerged: true`) so it sits cleanly ON TOP and is
    //   immediately selectable without moving surrounding shapes out of the way.
    const results: Array<{d: string; sourceIds: string[]; fill: string; isMerged?: boolean}> = [];

    for (const srcIdx of affectedSourceIndices) {
      const remaining = new Set<number>();
      for (const face of faces) {
        if (face.coveredShapes[srcIdx] && !affectedFaceIds.has(face.id)) {
          remaining.add(face.id);
        }
      }
      if (remaining.size > 0) {
        const remD = mergeFacesToPathData(vertices, halfEdges, remaining);
        if (remD) {
          const srcObj = objects[srcIdx];
          results.push({
            d: remD,
            sourceIds: [ids[srcIdx]],
            fill: typeof srcObj.fill === 'string' && srcObj.fill ? srcObj.fill : '#8174D9',
            isMerged: false,
          });
        }
      }
    }

    if (!subtract) {
      const mergedD = mergeFacesToPathData(vertices, halfEdges, affectedFaceIds);
      const firstReg = regions.find((r) => selSet.has(r.id));
      if (mergedD) {
        results.push({
          d: mergedD,
          sourceIds: [...affectedSourceIndices].map((idx) => ids[idx]),
          fill: firstReg?.fill ?? '#8174D9',
          isMerged: true,
        });
      }
    }

    return results;
  };

  return {regions, mergeRegionIds};
}

/**
 * Combines 2+ objects into a single Compound Path (`fillRule: 'evenodd'`), preserving subpaths cleanly.
 */
export function combineIntoCompoundPath(objects: FabricObject[]): Path | null {
  if (objects.length < 2) return null;
  const parts = objects
    .map((o) => objectToSvgPathData(o))
    .filter((d): d is string => Boolean(d));
  if (parts.length < 2) return null;
  const first = objects[0];
  return new Path(parts.join(' '), {
    originX: 'left',
    originY: 'top',
    fill: first.fill ?? '#8174D9',
    stroke: first.stroke,
    strokeWidth: first.strokeWidth,
    opacity: first.opacity,
    fillRule: 'evenodd',
  });
}

/**
 * Separates a multi-subpath Compound Path into individual independent Fabric Path layers.
 */
export function separateCompoundPath(pathObj: Path): Path[] {
  const mat = pathObj.calcTransformMatrix();
  const off = pathObj.pathOffset ?? {x: 0, y: 0};
  const tx = (x: number, y: number) => util.transformPoint(new Point(x - off.x, y - off.y), mat);

  const worldD = pathObj.path
    .map((seg) => {
      const cmd = String(seg[0]);
      if (cmd === 'M' || cmd === 'L') {
        const p = tx(Number(seg[1]), Number(seg[2]));
        return `${cmd} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      }
      if (cmd === 'Q') {
        const c = tx(Number(seg[1]), Number(seg[2]));
        const p = tx(Number(seg[3]), Number(seg[4]));
        return `Q ${c.x.toFixed(2)} ${c.y.toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      }
      if (cmd === 'C') {
        const c1 = tx(Number(seg[1]), Number(seg[2]));
        const c2 = tx(Number(seg[3]), Number(seg[4]));
        const p = tx(Number(seg[5]), Number(seg[6]));
        return `C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      }
      return cmd;
    })
    .join(' ');

  const subPaths = worldD
    .split(/(?=[Mm]\s)/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (subPaths.length <= 1) return [];
  return subPaths.map(
    (d) =>
      new Path(d, {
        originX: 'left',
        originY: 'top',
        fill: pathObj.fill,
        stroke: pathObj.stroke,
        strokeWidth: pathObj.strokeWidth,
        opacity: pathObj.opacity,
      })
  );
}

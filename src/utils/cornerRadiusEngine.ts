import {ActiveSelection, FabricObject, Group, Path, Point, Polygon, Rect, util} from 'fabric';
import type {Canvas} from 'fabric';

export type CornerStyle = 'round' | 'squircle' | 'chamfer' | 'scoop';

export interface CornerConfig {
  mode: 'uniform' | 'individual';
  uniformRadius: number;
  radii: number[];
  style: CornerStyle;
  smoothing: number; // 0..1
}

export type CornerBaseGeometry =
  | {
      kind: 'rect';
      width: number;
      height: number;
    }
  | {
      kind: 'polygon';
      points: Array<{x: number; y: number}>;
    }
  | {
      kind: 'path';
      segments: Array<Array<string | number>>;
    };

export interface CornerVertexDescriptor {
  index: number;
  label: string;
  x: number;
  y: number;
  inDir: {x: number; y: number};
  outDir: {x: number; y: number};
  bisector: {x: number; y: number};
  halfAngle: number;
  lenPrev: number;
  lenNext: number;
  maxCornerRadius: number;
  isOuterSpike: boolean;
}

export interface LiveCornerHandle {
  index: number;
  label: string;
  radius: number;
  maxRadius: number;
  isOuterSpike: boolean;
  halfAngle: number;
  worldVertex: {x: number; y: number};
  worldHandlePos: {x: number; y: number};
  worldBisector: {x: number; y: number};
  worldScale: number;
}

export interface ShapeCornerInfo {
  supported: boolean;
  isGroupOrMulti: boolean;
  isRectLike: boolean;
  isStarLike: boolean;
  cornerCount: number;
  labels: string[];
  config: CornerConfig;
  maxRadius: number;
  vertices: CornerVertexDescriptor[];
  baseOffset: {x: number; y: number};
}

type CornerAugmentedObject = FabricObject & {
  creovaCornerConfig?: CornerConfig;
  creovaCornerBase?: CornerBaseGeometry;
  creovaId?: string;
  creovaName?: string;
  creovaComponentId?: string;
  creovaColorToken?: string;
  creovaArtboardId?: string;
  creovaConstraints?: unknown;
  creovaBlur?: number;
  creovaNodeTypes?: unknown;
  creovaShapePrimitive?: unknown;
  creovaStrokeConfig?: unknown;
  creovaAppearance?: unknown;
  creovaEffects?: unknown;
  creovaLockAspect?: boolean;
  lockUniScaling?: boolean;
};

interface Pt {
  x: number;
  y: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointInPolygon2D(px: number, py: number, poly: Pt[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function cleanClosingDuplicate(pts: Pt[]): Pt[] {
  if (pts.length >= 2 && dist(pts[0], pts[pts.length - 1]) < 0.5) {
    return pts.slice(0, -1);
  }
  return pts;
}

function analyzeRingVertices(ring: Pt[], isRectLike: boolean): {
  vertices: CornerVertexDescriptor[];
  isStarLike: boolean;
} {
  const pts = cleanClosingDuplicate(ring);
  const n = pts.length;
  if (n < 3) return {vertices: [], isStarLike: false};

  const cx = pts.reduce((acc, p) => acc + p.x, 0) / n;
  const cy = pts.reduce((acc, p) => acc + p.y, 0) / n;
  const radiiFromCenter = pts.map((p) => Math.hypot(p.x - cx, p.y - cy));

  let alternatingSpikes = n >= 6 && n % 2 === 0;
  if (alternatingSpikes) {
    const evenAvg =
      radiiFromCenter.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) / (n / 2);
    const oddAvg =
      radiiFromCenter.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0) / (n / 2);
    if (Math.abs(evenAvg - oddAvg) < 2) {
      alternatingSpikes = false;
    }
  }

  const rectLabels = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'];
  const vertices: CornerVertexDescriptor[] = [];

  for (let i = 0; i < n; i += 1) {
    const pPrev = pts[(i - 1 + n) % n];
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % n];
    const lenPrev = dist(pPrev, pCurr);
    const lenNext = dist(pNext, pCurr);

    if (lenPrev < 1e-3 || lenNext < 1e-3) {
      vertices.push({
        index: i,
        label: isRectLike && i < 4 ? rectLabels[i] : `Corner ${i + 1}`,
        x: pCurr.x,
        y: pCurr.y,
        inDir: {x: 1, y: 0},
        outDir: {x: 0, y: 1},
        bisector: {x: 0.707, y: 0.707},
        halfAngle: Math.PI / 4,
        lenPrev,
        lenNext,
        maxCornerRadius: 0,
        isOuterSpike: true,
      });
      continue;
    }

    const u = {x: (pPrev.x - pCurr.x) / lenPrev, y: (pPrev.y - pCurr.y) / lenPrev};
    const v = {x: (pNext.x - pCurr.x) / lenNext, y: (pNext.y - pCurr.y) / lenNext};
    const dot = clamp(u.x * v.x + u.y * v.y, -0.9999, 0.9999);
    const theta = Math.acos(dot);
    const halfAngle = theta / 2;
    const tanHalf = Math.tan(halfAngle);

    let bx = u.x + v.x;
    let by = u.y + v.y;
    const blen = Math.hypot(bx, by);
    if (blen < 1e-4) {
      bx = -u.y;
      by = u.x;
    } else {
      bx /= blen;
      by /= blen;
    }

    // Ensure bisector points INTO the interior of the polygon (handles concave star valleys cleanly)
    const testProbe = {x: pCurr.x + bx * 2, y: pCurr.y + by * 2};
    if (!pointInPolygon2D(testProbe.x, testProbe.y, pts)) {
      bx = -bx;
      by = -by;
    }

    const isOuterSpike = alternatingSpikes
      ? radiiFromCenter[i] >= radiiFromCenter[(i + 1) % n]
      : true;

    const maxSegHalf = Math.min(lenPrev, lenNext) * 0.49;
    const maxR =
      theta > Math.PI - 0.02 || tanHalf <= 1e-4
        ? 0
        : Math.max(0, Math.round(maxSegHalf * tanHalf));

    const label = isRectLike && i < 4
      ? rectLabels[i]
      : alternatingSpikes
      ? isOuterSpike
        ? `Tip ${Math.floor(i / 2) + 1}`
        : `Valley ${Math.floor(i / 2) + 1}`
      : `Corner ${i + 1}`;

    vertices.push({
      index: i,
      label,
      x: pCurr.x,
      y: pCurr.y,
      inDir: u,
      outDir: v,
      bisector: {x: bx, y: by},
      halfAngle,
      lenPrev,
      lenNext,
      maxCornerRadius: maxR,
      isOuterSpike,
    });
  }

  return {vertices, isStarLike: alternatingSpikes};
}

interface PathSegCmd {
  cmd: string;
  x: number;
  y: number;
  cp1x?: number;
  cp1y?: number;
  cp2x?: number;
  cp2y?: number;
}

interface ParsedSubpath {
  closed: boolean;
  closingIsStraight: boolean;
  closingSegment?: PathSegCmd;
  segments: PathSegCmd[];
}

interface CubicCurve {
  kind: 'C';
  A: Pt;
  cp1: Pt;
  cp2: Pt;
  B: Pt;
}

interface LineEdge {
  kind: 'L';
  A: Pt;
  B: Pt;
}

type NormalizedEdge = CubicCurve | LineEdge;

function normalizeVec(dx: number, dy: number): Pt | null {
  const len = Math.hypot(dx, dy);
  if (len < 1e-5) return null;
  return {x: dx / len, y: dy / len};
}

function evalCubicPt(c: CubicCurve, t: number): Pt {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  return {
    x: u2 * u * c.A.x + 3 * u2 * t * c.cp1.x + 3 * u * t2 * c.cp2.x + t2 * t * c.B.x,
    y: u2 * u * c.A.y + 3 * u2 * t * c.cp1.y + 3 * u * t2 * c.cp2.y + t2 * t * c.B.y,
  };
}

function splitCubicAt(c: CubicCurve, t: number): {left: CubicCurve; right: CubicCurve} {
  const lerp = (p: Pt, q: Pt): Pt => ({x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t});
  const p01 = lerp(c.A, c.cp1);
  const p12 = lerp(c.cp1, c.cp2);
  const p23 = lerp(c.cp2, c.B);
  const p012 = lerp(p01, p12);
  const p123 = lerp(p12, p23);
  const mid = lerp(p012, p123);
  return {
    left: {kind: 'C', A: c.A, cp1: p01, cp2: p012, B: mid},
    right: {kind: 'C', A: mid, cp1: p123, cp2: p23, B: c.B},
  };
}

function trimCubicSubcurve(c: CubicCurve, t1: number, t2: number): CubicCurve {
  const lo = clamp(t1, 0, 0.99);
  const hi = clamp(t2, lo + 0.005, 1);
  if (lo <= 1e-4 && hi >= 1 - 1e-4) return c;
  const right = lo > 1e-4 ? splitCubicAt(c, lo).right : c;
  const u = (hi - lo) / Math.max(1e-5, 1 - lo);
  return u < 1 - 1e-4 ? splitCubicAt(right, u).left : right;
}

function buildCubicLengthLUT(c: CubicCurve, steps = 24): number[] {
  const cum = [0];
  let prev = c.A;
  let total = 0;
  for (let k = 1; k <= steps; k += 1) {
    const pt = evalCubicPt(c, k / steps);
    total += dist(prev, pt);
    cum.push(total);
    prev = pt;
  }
  return cum;
}

function findTForArcDistFromStart(c: CubicCurve, targetDist: number): number {
  const lut = buildCubicLengthLUT(c);
  const total = lut[lut.length - 1];
  if (total < 1e-4 || targetDist <= 0) return 0;
  if (targetDist >= total) return 1;
  const steps = lut.length - 1;
  for (let k = 1; k <= steps; k += 1) {
    if (lut[k] >= targetDist) {
      const span = Math.max(1e-5, lut[k] - lut[k - 1]);
      const frac = (targetDist - lut[k - 1]) / span;
      return clamp(((k - 1) + frac) / steps, 0, 1);
    }
  }
  return 1;
}

function findTForArcDistFromEnd(c: CubicCurve, targetDist: number): number {
  const lut = buildCubicLengthLUT(c);
  const total = lut[lut.length - 1];
  if (total < 1e-4 || targetDist <= 0) return 1;
  return findTForArcDistFromStart(c, Math.max(0, total - targetDist));
}

function normalizeEdgeSegment(A: Pt, B: Pt, seg?: PathSegCmd): NormalizedEdge {
  if (!seg || seg.cmd === 'L' || seg.cmd === 'M') {
    return {kind: 'L', A, B};
  }
  let cp1: Pt;
  let cp2: Pt;
  if (seg.cmd === 'Q') {
    const qx = Number(seg.cp1x ?? (A.x + B.x) / 2);
    const qy = Number(seg.cp1y ?? (A.y + B.y) / 2);
    cp1 = {x: A.x + (2 / 3) * (qx - A.x), y: A.y + (2 / 3) * (qy - A.y)};
    cp2 = {x: B.x + (2 / 3) * (qx - B.x), y: B.y + (2 / 3) * (qy - B.y)};
  } else {
    cp1 = {x: Number(seg.cp1x ?? A.x), y: Number(seg.cp1y ?? A.y)};
    cp2 = {x: Number(seg.cp2x ?? B.x), y: Number(seg.cp2y ?? B.y)};
  }

  // Treat collinear/flat Bezier curves emitted by vector handle tools as straight edges
  const abLen = dist(A, B);
  if (abLen < 1e-3) return {kind: 'L', A, B};
  const ux = (B.x - A.x) / abLen;
  const uy = (B.y - A.y) / abLen;
  const proj1 = (cp1.x - A.x) * ux + (cp1.y - A.y) * uy;
  const perp1 = Math.abs((cp1.x - A.x) * uy - (cp1.y - A.y) * ux);
  const proj2 = (cp2.x - A.x) * ux + (cp2.y - A.y) * uy;
  const perp2 = Math.abs((cp2.x - A.x) * uy - (cp2.y - A.y) * ux);
  if (
    perp1 <= 0.4 &&
    perp2 <= 0.4 &&
    proj1 >= -0.5 &&
    proj1 <= abLen + 0.5 &&
    proj2 >= -0.5 &&
    proj2 <= abLen + 0.5
  ) {
    return {kind: 'L', A, B};
  }
  return {kind: 'C', A, cp1, cp2, B};
}

function getEdgeLength(edge: NormalizedEdge): number {
  if (edge.kind === 'L') return dist(edge.A, edge.B);
  const lut = buildCubicLengthLUT(edge, 16);
  return lut[lut.length - 1];
}

/** Unit vector leaving A forward along `edge`. */
function getEdgeStartDir(edge: NormalizedEdge): Pt | null {
  if (edge.kind === 'L') return normalizeVec(edge.B.x - edge.A.x, edge.B.y - edge.A.y);
  return (
    normalizeVec(edge.cp1.x - edge.A.x, edge.cp1.y - edge.A.y) ??
    normalizeVec(edge.cp2.x - edge.A.x, edge.cp2.y - edge.A.y) ??
    (() => {
      const p = evalCubicPt(edge, 0.03);
      return normalizeVec(p.x - edge.A.x, p.y - edge.A.y);
    })() ??
    normalizeVec(edge.B.x - edge.A.x, edge.B.y - edge.A.y)
  );
}

/** Unit vector leaving B backward along `edge`. */
function getEdgeEndDir(edge: NormalizedEdge): Pt | null {
  if (edge.kind === 'L') return normalizeVec(edge.A.x - edge.B.x, edge.A.y - edge.B.y);
  return (
    normalizeVec(edge.cp2.x - edge.B.x, edge.cp2.y - edge.B.y) ??
    normalizeVec(edge.cp1.x - edge.B.x, edge.cp1.y - edge.B.y) ??
    (() => {
      const p = evalCubicPt(edge, 0.97);
      return normalizeVec(p.x - edge.B.x, p.y - edge.B.y);
    })() ??
    normalizeVec(edge.A.x - edge.B.x, edge.A.y - edge.B.y)
  );
}

function parsePathSubpaths(rawSegments: Array<Array<string | number>>): ParsedSubpath[] {
  const subpaths: ParsedSubpath[] = [];
  let cur: ParsedSubpath | null = null;

  for (const seg of rawSegments) {
    const cmd = String(seg[0]).toUpperCase();
    if (cmd === 'M') {
      cur = {
        closed: false,
        closingIsStraight: false,
        segments: [{cmd: 'M', x: Number(seg[1]), y: Number(seg[2])}],
      };
      subpaths.push(cur);
    } else if (!cur) {
      continue;
    } else if (cmd === 'L') {
      cur.segments.push({cmd: 'L', x: Number(seg[1]), y: Number(seg[2])});
    } else if (cmd === 'Q') {
      cur.segments.push({
        cmd: 'Q',
        cp1x: Number(seg[1]),
        cp1y: Number(seg[2]),
        x: Number(seg[3]),
        y: Number(seg[4]),
      });
    } else if (cmd === 'C') {
      cur.segments.push({
        cmd: 'C',
        cp1x: Number(seg[1]),
        cp1y: Number(seg[2]),
        cp2x: Number(seg[3]),
        cp2y: Number(seg[4]),
        x: Number(seg[5]),
        y: Number(seg[6]),
      });
    } else if (cmd === 'Z') {
      cur.closed = true;
    }
  }

  // Deduplicate redundant closing segment ending at M before Z while preserving closing curves
  for (const sp of subpaths) {
    if (sp.closed && sp.segments.length >= 2) {
      const first = sp.segments[0];
      const last = sp.segments[sp.segments.length - 1];
      if (dist(first, last) < 0.5) {
        sp.segments.pop();
        if (last.cmd === 'C' || last.cmd === 'Q') {
          sp.closingSegment = last;
          sp.closingIsStraight = false;
        } else {
          sp.closingIsStraight = true;
        }
      } else {
        sp.closingIsStraight = true;
      }
    }
  }
  return subpaths;
}

interface FilletArcCandidate {
  cornerVertex: Pt;
  inDir: Pt;
  outDir: Pt;
  halfAngle: number;
  s1: number;
  s2: number;
  detectedRadius: number;
}

function detectCornerFilletArc(
  inEdge: NormalizedEdge,
  arcEdge: NormalizedEdge,
  outEdge: NormalizedEdge
): FilletArcCandidate | null {
  if (arcEdge.kind !== 'C') return null;
  if (getEdgeLength(inEdge) < 0.8 || getEdgeLength(outEdge) < 0.8) return null;

  const inEndBack = getEdgeEndDir(inEdge);
  const arcStart = getEdgeStartDir(arcEdge);
  const arcEndBack = getEdgeEndDir(arcEdge);
  const outStart = getEdgeStartDir(outEdge);
  if (!inEndBack || !arcStart || !arcEndBack || !outStart) return null;

  const dirT1 = {x: -inEndBack.x, y: -inEndBack.y}; // forward arriving at T1
  const dirArcEnd = {x: -arcEndBack.x, y: -arcEndBack.y}; // forward arriving at T2
  const dirT2 = outStart; // forward leaving T2

  // Both T1 and T2 must be tangent-continuous joins (allowing minor approximation drift)
  if (dirT1.x * arcStart.x + dirT1.y * arcStart.y < 0.94) return null;
  if (dirArcEnd.x * dirT2.x + dirArcEnd.y * dirT2.y < 0.94) return null;

  const T1 = arcEdge.A;
  const T2 = arcEdge.B;
  const dx = T2.x - T1.x;
  const dy = T2.y - T1.y;
  const det = dirT1.x * dirT2.y - dirT1.y * dirT2.x;
  if (Math.abs(det) < 1e-3) return null;

  // T1 + s1*dirT1 = T2 - s2*dirT2 => s1*dirT1 + s2*dirT2 = T2 - T1
  const s1 = (dx * dirT2.y - dy * dirT2.x) / det;
  const s2 = (dirT1.x * dy - dirT1.y * dx) / det;
  if (s1 <= 0.5 || s2 <= 0.5) return null;
  if (Math.max(s1, s2) / Math.min(s1, s2) > 1.45) return null;

  const P = {x: T1.x + s1 * dirT1.x, y: T1.y + s1 * dirT1.y};
  const u = {x: -dirT1.x, y: -dirT1.y};
  const v = {x: dirT2.x, y: dirT2.y};
  const dotUV = clamp(u.x * v.x + u.y * v.y, -0.9999, 0.9999);
  const theta = Math.acos(dotUV);
  if (theta > Math.PI - 0.05 || theta < 0.05) return null;

  // Verify Bezier handles stay coherent with the extrapolated corner triangle (T1, P, T2)
  const d1cp1 = (arcEdge.cp1.x - T1.x) * dirT1.x + (arcEdge.cp1.y - T1.y) * dirT1.y;
  const d2cp2 = (arcEdge.cp2.x - T2.x) * (-dirT2.x) + (arcEdge.cp2.y - T2.y) * (-dirT2.y);
  if (d1cp1 <= 0 || d2cp2 <= 0) return null;
  const midArc = evalCubicPt(arcEdge, 0.5);
  const chordMid = {x: (T1.x + T2.x) / 2, y: (T1.y + T2.y) / 2};
  if (dist(midArc, chordMid) > Math.max(s1, s2) * 1.45) return null;

  const halfAngle = theta / 2;
  const tanHalf = Math.tan(halfAngle);
  if (tanHalf <= 1e-4) return null;

  return {
    cornerVertex: P,
    inDir: u,
    outDir: v,
    halfAngle,
    s1,
    s2,
    detectedRadius: Math.max(1, Math.round(((s1 + s2) / 2) * tanHalf)),
  };
}

interface PathCornerMapping {
  subpathIndex: number;
  startVertIdx: number;
  endVertIdx: number;
  filletEdgeIdx: number | null;
  inEdgeIdx: number;
  outEdgeIdx: number;
  oldTrimIn: number;
  oldTrimOut: number;
  origFilletSeg?: PathSegCmd;
  detectedRadius: number;
  descriptor: CornerVertexDescriptor;
}

interface AnalyzedSubpath {
  sp: ParsedSubpath;
  edges: NormalizedEdge[];
  rawSegs: Array<PathSegCmd | undefined>;
  ringPts: Pt[];
}

function analyzePathCornerMappings(rawSegments: Array<Array<string | number>>): {
  subpaths: ParsedSubpath[];
  analyzedSubpaths: AnalyzedSubpath[];
  corners: PathCornerMapping[];
} {
  const subpaths = parsePathSubpaths(rawSegments);
  const analyzedSubpaths: AnalyzedSubpath[] = [];
  const corners: PathCornerMapping[] = [];
  let globalIdx = 0;

  subpaths.forEach((sp, spIdx) => {
    const segs = sp.segments;
    const m = segs.length;
    if (m < 3) {
      analyzedSubpaths.push({
        sp,
        edges: [],
        rawSegs: [],
        ringPts: segs.map((s) => ({x: s.x, y: s.y})),
      });
      return;
    }

    const ringPts = segs.map((s) => ({x: s.x, y: s.y}));
    const edgeCount = sp.closed ? m : m - 1;
    const edges: NormalizedEdge[] = [];
    const rawSegs: Array<PathSegCmd | undefined> = [];

    for (let e = 0; e < edgeCount; e += 1) {
      const nextIdx = (e + 1) % m;
      const segCmd = e < m - 1 ? segs[e + 1] : sp.closingSegment;
      rawSegs.push(segCmd);
      edges.push(normalizeEdgeSegment(ringPts[e], ringPts[nextIdx], segCmd));
    }

    analyzedSubpaths.push({sp, edges, rawSegs, ringPts});

    const cx = ringPts.reduce((acc, p) => acc + p.x, 0) / m;
    const cy = ringPts.reduce((acc, p) => acc + p.y, 0) / m;
    const allLinePolygon = sp.closed && edges.every((ed) => ed.kind === 'L');

    // Guard: an ellipse/circle converted to Path has exactly 4 smooth cubic arcs and 0 corners
    const isPureOval4Arcs =
      sp.closed &&
      m === 4 &&
      edges.every((ed) => ed.kind === 'C') &&
      [0, 1, 2, 3].every((vIdx) => {
        const u = getEdgeEndDir(edges[(vIdx - 1 + 4) % 4]);
        const v = getEdgeStartDir(edges[vIdx]);
        if (!u || !v) return true;
        const theta = Math.acos(clamp(u.x * v.x + u.y * v.y, -0.9999, 0.9999));
        return theta >= Math.PI - 0.05;
      });
    if (isPureOval4Arcs) return;

    // Step 1: Identify any existing smooth rounded corner fillet arcs (T1 -> C -> T2)
    const filletAtEdge = new Map<number, FilletArcCandidate>();
    const consumedVertexByFillet = new Set<number>();

    if (m >= 4) {
      for (let e = 0; e < edgeCount; e += 1) {
        if (!sp.closed && (e === 0 || e === edgeCount - 1)) continue;
        const prevE = (e - 1 + edgeCount) % edgeCount;
        const nextE = (e + 1) % edgeCount;
        const startVert = e;
        const endVert = (e + 1) % m;
        if (consumedVertexByFillet.has(startVert) || consumedVertexByFillet.has(endVert)) continue;

        const cand = detectCornerFilletArc(edges[prevE], edges[e], edges[nextE]);
        if (cand) {
          filletAtEdge.set(e, cand);
          consumedVertexByFillet.add(startVert);
          consumedVertexByFillet.add(endVert);
        }
      }
    }

    const computeBisector = (P: Pt, u: Pt, v: Pt): Pt => {
      let bx = u.x + v.x;
      let by = u.y + v.y;
      const blen = Math.hypot(bx, by);
      if (blen < 1e-4) {
        bx = -u.y;
        by = u.x;
      } else {
        bx /= blen;
        by /= blen;
      }
      if (allLinePolygon || sp.closed) {
        if (!pointInPolygon2D(P.x + bx * 2, P.y + by * 2, ringPts)) {
          bx = -bx;
          by = -by;
        }
      } else if ((cx - P.x) * bx + (cy - P.y) * by < 0) {
        bx = -bx;
        by = -by;
      }
      return {x: bx, y: by};
    };

    // Step 2: Emit corners in clean vertex order around the subpath
    for (let i = 0; i < m; i += 1) {
      const fillet = filletAtEdge.get(i);
      if (fillet) {
        const endVert = (i + 1) % m;
        const inEIdx = (i - 1 + edgeCount) % edgeCount;
        const outEIdx = (i + 1) % edgeCount;
        const lenPrev = getEdgeLength(edges[inEIdx]) + fillet.s1;
        const lenNext = getEdgeLength(edges[outEIdx]) + fillet.s2;
        const bisector = computeBisector(fillet.cornerVertex, fillet.inDir, fillet.outDir);
        const tanHalf = Math.tan(fillet.halfAngle);
        const maxSegHalf = Math.min(lenPrev, lenNext) * 0.49;
        const maxR =
          tanHalf <= 1e-4
            ? 0
            : Math.max(fillet.detectedRadius, Math.round(maxSegHalf * tanHalf));

        corners.push({
          subpathIndex: spIdx,
          startVertIdx: i,
          endVertIdx: endVert,
          filletEdgeIdx: i,
          inEdgeIdx: inEIdx,
          outEdgeIdx: outEIdx,
          oldTrimIn: fillet.s1,
          oldTrimOut: fillet.s2,
          origFilletSeg: rawSegs[i],
          detectedRadius: fillet.detectedRadius,
          descriptor: {
            index: globalIdx,
            label: `Corner ${globalIdx + 1}`,
            x: fillet.cornerVertex.x,
            y: fillet.cornerVertex.y,
            inDir: fillet.inDir,
            outDir: fillet.outDir,
            bisector,
            halfAngle: fillet.halfAngle,
            lenPrev,
            lenNext,
            maxCornerRadius: maxR,
            isOuterSpike: true,
          },
        });
        globalIdx += 1;
        continue;
      }

      if (consumedVertexByFillet.has(i)) continue;
      if (!sp.closed && (i === 0 || i === m - 1)) continue;

      const inEIdx = (i - 1 + edgeCount) % edgeCount;
      const outEIdx = i;
      const inEdge = edges[inEIdx];
      const outEdge = edges[outEIdx];
      const lenPrev = getEdgeLength(inEdge);
      const lenNext = getEdgeLength(outEdge);
      if (lenPrev < 1.2 || lenNext < 1.2) continue;

      const u = getEdgeEndDir(inEdge);
      const v = getEdgeStartDir(outEdge);
      if (!u || !v) continue;

      const dot = clamp(u.x * v.x + u.y * v.y, -0.9999, 0.9999);
      const theta = Math.acos(dot);
      if (theta > Math.PI - 0.035) continue;

      const halfAngle = theta / 2;
      const tanHalf = Math.tan(halfAngle);
      const P = ringPts[i];
      const bisector = computeBisector(P, u, v);
      const maxSegHalf = Math.min(lenPrev, lenNext) * 0.49;
      const maxR = tanHalf <= 1e-4 ? 0 : Math.max(0, Math.round(maxSegHalf * tanHalf));

      corners.push({
        subpathIndex: spIdx,
        startVertIdx: i,
        endVertIdx: i,
        filletEdgeIdx: null,
        inEdgeIdx: inEIdx,
        outEdgeIdx: outEIdx,
        oldTrimIn: 0,
        oldTrimOut: 0,
        detectedRadius: 0,
        descriptor: {
          index: globalIdx,
          label: `Corner ${globalIdx + 1}`,
          x: P.x,
          y: P.y,
          inDir: u,
          outDir: v,
          bisector,
          halfAngle,
          lenPrev,
          lenNext,
          maxCornerRadius: maxR,
          isOuterSpike: true,
        },
      });
      globalIdx += 1;
    }
  });

  return {subpaths, analyzedSubpaths, corners};
}

/**
 * Generates an SVG path command sequence for a corner vertex transitioning between tangent
 * points T1 and T2 using the requested CornerStyle and Figma-like corner smoothing.
 */
function emitCornerJoinCommand(
  P: Pt,
  T1: Pt,
  T2: Pt,
  halfAngle: number,
  style: CornerStyle,
  smoothing: number
): string[] {
  if (style === 'chamfer') {
    return [`L ${T1.x.toFixed(2)} ${T1.y.toFixed(2)}`, `L ${T2.x.toFixed(2)} ${T2.y.toFixed(2)}`];
  }

  const theta = halfAngle * 2;
  const phi = Math.max(0.01, Math.PI - theta);
  const tQuad = Math.tan(phi / 4);
  const baseMu = (2 / 3) * (1 - tQuad * tQuad);

  if (style === 'scoop') {
    const midX = (T1.x + T2.x) / 2;
    const midY = (T1.y + T2.y) / 2;
    const invP = {x: 2 * midX - P.x, y: 2 * midY - P.y};
    const c1x = T1.x + baseMu * (invP.x - T1.x);
    const c1y = T1.y + baseMu * (invP.y - T1.y);
    const c2x = T2.x + baseMu * (invP.x - T2.x);
    const c2y = T2.y + baseMu * (invP.y - T2.y);
    return [
      `L ${T1.x.toFixed(2)} ${T1.y.toFixed(2)}`,
      `C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${T2.x.toFixed(2)} ${T2.y.toFixed(2)}`,
    ];
  }

  // 'round' or 'squircle'
  const effectiveSmooth = style === 'squircle' ? Math.max(0.62, smoothing) : clamp(smoothing, 0, 1);
  const mu = baseMu + effectiveSmooth * (0.86 - baseMu);
  const c1x = T1.x + mu * (P.x - T1.x);
  const c1y = T1.y + mu * (P.y - T1.y);
  const c2x = T2.x + mu * (P.x - T2.x);
  const c2y = T2.y + mu * (P.y - T2.y);

  return [
    `L ${T1.x.toFixed(2)} ${T1.y.toFixed(2)}`,
    `C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${T2.x.toFixed(2)} ${T2.y.toFixed(2)}`,
  ];
}

/**
 * Generates an exact non-intersecting rounded/styled SVG path string for a closed polygon ring.
 */
export function buildRoundedPolygonPathData(
  vertices: CornerVertexDescriptor[],
  radii: number[],
  style: CornerStyle,
  smoothing: number
): string {
  const n = vertices.length;
  if (n < 3) return '';

  const effectiveSmooth = style === 'squircle' ? Math.max(0.62, smoothing) : clamp(smoothing, 0, 1);
  const shoulderMul = style === 'round' || style === 'squircle' ? 1 + effectiveSmooth * 0.28 : 1;

  // Step 1: desired tangent offset d_i = (r_i / tan(halfAngle_i)) * shoulderMul
  const desiredD = vertices.map((v, i) => {
    const r = Math.max(0, radii[i] ?? 0);
    if (r <= 0.05 || v.maxCornerRadius <= 0) return 0;
    const tanHalf = Math.tan(v.halfAngle);
    return tanHalf <= 1e-4 ? 0 : (r / tanHalf) * shoulderMul;
  });

  // Step 2: proportionally clamp adjacent corner tangent offsets on every edge so corners NEVER overlap
  const clampedD = [...desiredD];
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const edgeLen = dist(vertices[i], vertices[j]);
    const sum = desiredD[i] + desiredD[j];
    if (sum > edgeLen && sum > 1e-4) {
      const factor = (edgeLen * 0.995) / sum;
      clampedD[i] = Math.min(clampedD[i], desiredD[i] * factor);
      clampedD[j] = Math.min(clampedD[j], desiredD[j] * factor);
    }
  }

  const cmds: string[] = [];
  let startPt: Pt | null = null;

  for (let i = 0; i < n; i += 1) {
    const v = vertices[i];
    const d = clampedD[i];
    const P = {x: v.x, y: v.y};

    if (d <= 0.1) {
      if (i === 0) {
        startPt = P;
        cmds.push(`M ${P.x.toFixed(2)} ${P.y.toFixed(2)}`);
      } else {
        cmds.push(`L ${P.x.toFixed(2)} ${P.y.toFixed(2)}`);
      }
      continue;
    }

    const T1 = {x: P.x + v.inDir.x * d, y: P.y + v.inDir.y * d};
    const T2 = {x: P.x + v.outDir.x * d, y: P.y + v.outDir.y * d};
    const joinCmds = emitCornerJoinCommand(P, T1, T2, v.halfAngle, style, smoothing);

    if (i === 0) {
      startPt = T1;
      cmds.push(`M ${T1.x.toFixed(2)} ${T1.y.toFixed(2)}`);
      cmds.push(joinCmds[1]);
    } else {
      cmds.push(...joinCmds);
    }
  }

  if (startPt) {
    cmds.push('Z');
  }
  return cmds.join(' ');
}

/**
 * Rebuilds a mixed SVG Path (with lines + Bezier curves + existing fillet arcs + multi-subpaths)
 * applying per-corner rounding/chamfering/scooping while preserving all curves & adjacent anchors.
 */
function buildRoundedMixedPathData(
  rawSegments: Array<Array<string | number>>,
  radii: number[],
  style: CornerStyle,
  smoothing: number
): string {
  const {analyzedSubpaths, corners} = analyzePathCornerMappings(rawSegments);
  if (corners.length === 0) {
    return rawSegments.map((s) => s.join(' ')).join(' ');
  }

  const effectiveSmooth = style === 'squircle' ? Math.max(0.62, smoothing) : clamp(smoothing, 0, 1);
  const shoulderMul = style === 'round' || style === 'squircle' ? 1 + effectiveSmooth * 0.28 : 1;

  const desiredD = corners.map((c, idx) => {
    const r = Math.max(0, radii[idx] ?? 0);
    if (r <= 0.05 || c.descriptor.maxCornerRadius <= 0) return 0;
    const tanHalf = Math.tan(c.descriptor.halfAngle);
    return tanHalf <= 1e-4 ? 0 : (r / tanHalf) * shoulderMul;
  });

  const clampedD = [...desiredD];

  analyzedSubpaths.forEach((asp, spIdx) => {
    const spCorners = corners.filter((c) => c.subpathIndex === spIdx);
    if (spCorners.length === 0 || asp.edges.length === 0) return;

    const byOutEdge = new Map<number, PathCornerMapping>();
    const byInEdge = new Map<number, PathCornerMapping>();
    spCorners.forEach((c) => {
      byOutEdge.set(c.outEdgeIdx, c);
      byInEdge.set(c.inEdgeIdx, c);
    });

    asp.edges.forEach((edge, eIdx) => {
      const cA = byOutEdge.get(eIdx);
      const cB = byInEdge.get(eIdx);
      if (!cA && !cB) return;

      const edgeLen = getEdgeLength(edge);
      if (edge.kind === 'L') {
        const totalAvail = edgeLen + (cA?.oldTrimOut ?? 0) + (cB?.oldTrimIn ?? 0);
        const dA = cA ? desiredD[cA.descriptor.index] : 0;
        const dB = cB ? desiredD[cB.descriptor.index] : 0;
        const sum = dA + dB;
        if (sum > totalAvail && sum > 1e-4) {
          const factor = (totalAvail * 0.995) / sum;
          if (cA) clampedD[cA.descriptor.index] = Math.min(clampedD[cA.descriptor.index], dA * factor);
          if (cB) clampedD[cB.descriptor.index] = Math.min(clampedD[cB.descriptor.index], dB * factor);
        }
      } else {
        const dA = cA ? desiredD[cA.descriptor.index] : 0;
        const dB = cB ? desiredD[cB.descriptor.index] : 0;
        const extraA = Math.max(0, dA - (cA?.oldTrimOut ?? 0));
        const extraB = Math.max(0, dB - (cB?.oldTrimIn ?? 0));
        const extraSum = extraA + extraB;
        const maxCurveTrim = edgeLen * 0.96;
        if (extraSum > maxCurveTrim && extraSum > 1e-4) {
          const factor = maxCurveTrim / extraSum;
          if (cA && extraA > 0) {
            clampedD[cA.descriptor.index] = Math.min(
              clampedD[cA.descriptor.index],
              (cA.oldTrimOut ?? 0) + extraA * factor
            );
          }
          if (cB && extraB > 0) {
            clampedD[cB.descriptor.index] = Math.min(
              clampedD[cB.descriptor.index],
              (cB.oldTrimIn ?? 0) + extraB * factor
            );
          }
        }
      }
    });
  });

  const allCmds: string[] = [];

  analyzedSubpaths.forEach((asp, spIdx) => {
    const {sp, edges, ringPts} = asp;
    const m = ringPts.length;
    if (m === 0) return;

    const spCorners = corners.filter((c) => c.subpathIndex === spIdx);
    const cornerByStartVert = new Map<number, PathCornerMapping>();
    const filletEndVerts = new Set<number>();
    const byOutEdge = new Map<number, PathCornerMapping>();
    const byInEdge = new Map<number, PathCornerMapping>();

    spCorners.forEach((c) => {
      cornerByStartVert.set(c.startVertIdx, c);
      if (c.filletEdgeIdx !== null) {
        filletEndVerts.add(c.endVertIdx);
      }
      byOutEdge.set(c.outEdgeIdx, c);
      byInEdge.set(c.inEdgeIdx, c);
    });

    interface CycleNode {
      kind: 'corner' | 'vertex';
      corner?: PathCornerMapping;
      vertIdx: number;
      entryPt: Pt;
      exitPt: Pt;
      outEdgeIdx: number;
      d: number;
      joinCmds: string[];
    }

    const cycleNodes: CycleNode[] = [];
    for (let i = 0; i < m; i += 1) {
      const mapping = cornerByStartVert.get(i);
      if (mapping) {
        const d = clampedD[mapping.descriptor.index];
        const rWanted = Math.max(0, radii[mapping.descriptor.index] ?? 0);
        const keepOrig =
          mapping.filletEdgeIdx !== null &&
          mapping.origFilletSeg !== undefined &&
          style === 'round' &&
          smoothing <= 0.01 &&
          Math.abs(rWanted - mapping.detectedRadius) <= 0.5 &&
          Math.abs(d - (mapping.oldTrimIn + mapping.oldTrimOut) / 2) <= 1.2;

        if (keepOrig && mapping.origFilletSeg) {
          const T1 = ringPts[mapping.startVertIdx];
          const T2 = ringPts[mapping.endVertIdx];
          const seg = mapping.origFilletSeg;
          cycleNodes.push({
            kind: 'corner',
            corner: mapping,
            vertIdx: mapping.startVertIdx,
            entryPt: T1,
            exitPt: T2,
            outEdgeIdx: mapping.outEdgeIdx,
            d,
            joinCmds: [
              `L ${T1.x.toFixed(2)} ${T1.y.toFixed(2)}`,
              `C ${Number(seg.cp1x).toFixed(2)} ${Number(seg.cp1y).toFixed(2)} ${Number(seg.cp2x).toFixed(2)} ${Number(seg.cp2y).toFixed(2)} ${T2.x.toFixed(2)} ${T2.y.toFixed(2)}`,
            ],
          });
        } else if (d <= 0.1) {
          const P = {x: mapping.descriptor.x, y: mapping.descriptor.y};
          cycleNodes.push({
            kind: 'corner',
            corner: mapping,
            vertIdx: mapping.startVertIdx,
            entryPt: P,
            exitPt: P,
            outEdgeIdx: mapping.outEdgeIdx,
            d: 0,
            joinCmds: [`L ${P.x.toFixed(2)} ${P.y.toFixed(2)}`],
          });
        } else {
          const P = {x: mapping.descriptor.x, y: mapping.descriptor.y};
          const inEdge = edges[mapping.inEdgeIdx];
          const outEdge = edges[mapping.outEdgeIdx];
          let T1: Pt;
          if (!inEdge || inEdge.kind === 'L' || d <= mapping.oldTrimIn) {
            T1 = {
              x: P.x + mapping.descriptor.inDir.x * d,
              y: P.y + mapping.descriptor.inDir.y * d,
            };
          } else {
            const tEnd = findTForArcDistFromEnd(inEdge, d - mapping.oldTrimIn);
            T1 = evalCubicPt(inEdge, tEnd);
          }

          let T2: Pt;
          if (!outEdge || outEdge.kind === 'L' || d <= mapping.oldTrimOut) {
            T2 = {
              x: P.x + mapping.descriptor.outDir.x * d,
              y: P.y + mapping.descriptor.outDir.y * d,
            };
          } else {
            const tStart = findTForArcDistFromStart(outEdge, d - mapping.oldTrimOut);
            T2 = evalCubicPt(outEdge, tStart);
          }

          const joinCmds = emitCornerJoinCommand(
            P,
            T1,
            T2,
            mapping.descriptor.halfAngle,
            style,
            smoothing
          );
          cycleNodes.push({
            kind: 'corner',
            corner: mapping,
            vertIdx: mapping.startVertIdx,
            entryPt: T1,
            exitPt: T2,
            outEdgeIdx: mapping.outEdgeIdx,
            d,
            joinCmds,
          });
        }
        continue;
      }

      if (filletEndVerts.has(i)) continue;
      const pt = ringPts[i];
      cycleNodes.push({
        kind: 'vertex',
        vertIdx: i,
        entryPt: pt,
        exitPt: pt,
        outEdgeIdx: i,
        d: 0,
        joinCmds: [`L ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`],
      });
    }

    if (cycleNodes.length === 0) return;

    const emitOutEdge = (node: CycleNode, nextNode: CycleNode | null) => {
      if (node.outEdgeIdx < 0 || node.outEdgeIdx >= edges.length) return;
      const edge = edges[node.outEdgeIdx];
      if (!edge || edge.kind === 'L') return;

      const cA = byOutEdge.get(node.outEdgeIdx);
      const cB = byInEdge.get(node.outEdgeIdx);
      const extraStart = cA ? Math.max(0, clampedD[cA.descriptor.index] - cA.oldTrimOut) : 0;
      const extraEnd = cB ? Math.max(0, clampedD[cB.descriptor.index] - cB.oldTrimIn) : 0;

      if (dist(node.exitPt, edge.A) > 0.25 && extraStart <= 1e-4) {
        allCmds.push(`L ${edge.A.x.toFixed(2)} ${edge.A.y.toFixed(2)}`);
      }

      const t1 = extraStart > 0.05 ? findTForArcDistFromStart(edge, extraStart) : 0;
      const t2 = extraEnd > 0.05 ? findTForArcDistFromEnd(edge, extraEnd) : 1;
      const sub = trimCubicSubcurve(edge, t1, t2);
      allCmds.push(
        `C ${sub.cp1.x.toFixed(2)} ${sub.cp1.y.toFixed(2)} ${sub.cp2.x.toFixed(2)} ${sub.cp2.y.toFixed(2)} ${sub.B.x.toFixed(2)} ${sub.B.y.toFixed(2)}`
      );

      if (nextNode && dist(sub.B, nextNode.entryPt) > 0.25 && extraEnd <= 1e-4) {
        allCmds.push(`L ${nextNode.entryPt.x.toFixed(2)} ${nextNode.entryPt.y.toFixed(2)}`);
      }
    };

    cycleNodes.forEach((node, idx) => {
      if (idx === 0) {
        allCmds.push(`M ${node.entryPt.x.toFixed(2)} ${node.entryPt.y.toFixed(2)}`);
        for (let k = 1; k < node.joinCmds.length; k += 1) {
          allCmds.push(node.joinCmds[k]);
        }
      } else {
        allCmds.push(...node.joinCmds);
      }

      const hasNext = sp.closed || idx < cycleNodes.length - 1;
      if (hasNext) {
        const nextNode = idx < cycleNodes.length - 1 ? cycleNodes[idx + 1] : cycleNodes[0];
        emitOutEdge(node, nextNode);
      }
    });

    if (sp.closed) {
      allCmds.push('Z');
    }
  });

  return allCmds.join(' ');
}

function getBaseFromObject(obj: FabricObject): {
  base: CornerBaseGeometry | null;
  currentOffset: {x: number; y: number};
} {
  const aug = obj as CornerAugmentedObject;
  if (aug.creovaCornerBase) {
    if (obj.type === 'rect') {
      const w = obj.width ?? 100;
      const h = obj.height ?? 100;
      return {base: aug.creovaCornerBase, currentOffset: {x: w / 2, y: h / 2}};
    }
    const off = (obj as unknown as {pathOffset?: {x: number; y: number}}).pathOffset ?? {x: 0, y: 0};
    return {base: aug.creovaCornerBase, currentOffset: {x: off.x, y: off.y}};
  }

  if (obj.type === 'rect') {
    const w = obj.width ?? 100;
    const h = obj.height ?? 100;
    return {
      base: {kind: 'rect', width: w, height: h},
      currentOffset: {x: w / 2, y: h / 2},
    };
  }

  if (obj.type === 'polygon') {
    const poly = obj as Polygon;
    const pts = (poly.points ?? []).map((p) => ({x: p.x, y: p.y}));
    const off = poly.pathOffset ?? {x: 0, y: 0};
    return {
      base: {kind: 'polygon', points: pts},
      currentOffset: {x: off.x, y: off.y},
    };
  }

  if (obj.type === 'path') {
    const pathObj = obj as Path;
    const segs = (pathObj.path ?? []).map((s) => [...s]);
    const off = pathObj.pathOffset ?? {x: 0, y: 0};
    return {
      base: {kind: 'path', segments: segs},
      currentOffset: {x: off.x, y: off.y},
    };
  }

  return {base: null, currentOffset: {x: 0, y: 0}};
}

/**
 * Inspects any FabricObject (Rect, Polygon, Star, Triangle, Path, or Group/ActiveSelection)
 * and extracts full corner geometry descriptors, labels, style state, and maximum safe radii.
 */
export function getShapeCornerInfo(obj: FabricObject | null): ShapeCornerInfo {
  const empty: ShapeCornerInfo = {
    supported: false,
    isGroupOrMulti: false,
    isRectLike: false,
    isStarLike: false,
    cornerCount: 0,
    labels: [],
    config: {mode: 'uniform', uniformRadius: 0, radii: [], style: 'round', smoothing: 0},
    maxRadius: 0,
    vertices: [],
    baseOffset: {x: 0, y: 0},
  };
  if (!obj) return empty;

  if (obj.type === 'group' || obj.type === 'activeSelection' || obj.type === 'activeselection') {
    const children = (obj as unknown as {getObjects?: () => FabricObject[]}).getObjects?.() ?? [];
    const childInfos = children.map((ch) => getShapeCornerInfo(ch)).filter((info) => info.supported);
    if (childInfos.length === 0) return empty;
    const first = childInfos[0];
    const maxR = Math.max(12, Math.min(...childInfos.map((i) => Math.max(1, i.maxRadius))));
    return {
      supported: true,
      isGroupOrMulti: true,
      isRectLike: false,
      isStarLike: false,
      cornerCount: 0,
      labels: [],
      config: {
        mode: 'uniform',
        uniformRadius: first.config.uniformRadius,
        radii: [],
        style: first.config.style,
        smoothing: first.config.smoothing,
      },
      maxRadius: maxR,
      vertices: [],
      baseOffset: {x: 0, y: 0},
    };
  }

  const {base, currentOffset} = getBaseFromObject(obj);
  if (!base) return empty;

  let vertices: CornerVertexDescriptor[] = [];
  let detectedRadii: number[] | null = null;
  let isRectLike = false;
  let isStarLike = false;

  if (base.kind === 'rect') {
    isRectLike = true;
    const ring: Pt[] = [
      {x: 0, y: 0},
      {x: base.width, y: 0},
      {x: base.width, y: base.height},
      {x: 0, y: base.height},
    ];
    const res = analyzeRingVertices(ring, true);
    vertices = res.vertices;
  } else if (base.kind === 'polygon') {
    const res = analyzeRingVertices(base.points, false);
    vertices = res.vertices;
    isStarLike = res.isStarLike;
  } else if (base.kind === 'path') {
    const res = analyzePathCornerMappings(base.segments);
    vertices = res.corners.map((c) => c.descriptor);
    detectedRadii = res.corners.map((c) => c.detectedRadius);
    // Detect star-like if closed path has alternating center distances
    if (vertices.length >= 6 && vertices.length % 2 === 0) {
      const cx = vertices.reduce((a, v) => a + v.x, 0) / vertices.length;
      const cy = vertices.reduce((a, v) => a + v.y, 0) / vertices.length;
      const dists = vertices.map((v) => Math.hypot(v.x - cx, v.y - cy));
      const evenAvg = dists.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) / (vertices.length / 2);
      const oddAvg = dists.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0) / (vertices.length / 2);
      if (Math.abs(evenAvg - oddAvg) >= 2) {
        isStarLike = true;
        vertices = vertices.map((v, idx) => ({
          ...v,
          isOuterSpike: dists[idx] >= dists[(idx + 1) % vertices.length],
          label:
            dists[idx] >= dists[(idx + 1) % vertices.length]
              ? `Tip ${Math.floor(idx / 2) + 1}`
              : `Valley ${Math.floor(idx / 2) + 1}`,
        }));
      }
    }
  }

  if (base.kind === 'path' ? vertices.length === 0 : vertices.length < 3) return empty;

  const aug = obj as CornerAugmentedObject;
  const maxRadius = Math.max(
    4,
    ...vertices.map((v) => v.maxCornerRadius)
  );

  let config: CornerConfig;
  if (aug.creovaCornerConfig && aug.creovaCornerConfig.radii.length === vertices.length) {
    config = {
      ...aug.creovaCornerConfig,
      radii: [...aug.creovaCornerConfig.radii],
    };
  } else if (detectedRadii && detectedRadii.length === vertices.length) {
    const firstR = detectedRadii[0] ?? 0;
    const allUniform = detectedRadii.every((r) => r === firstR);
    config = {
      mode: allUniform ? 'uniform' : 'individual',
      uniformRadius: firstR,
      radii: detectedRadii,
      style: 'round',
      smoothing: 0,
    };
  } else {
    const initR =
      obj.type === 'rect'
        ? Math.max(0, Math.round((obj as Rect).rx ?? 0))
        : 0;
    config = {
      mode: 'uniform',
      uniformRadius: initR,
      radii: vertices.map(() => initR),
      style: 'round',
      smoothing: 0,
    };
  }

  return {
    supported: true,
    isGroupOrMulti: false,
    isRectLike,
    isStarLike,
    cornerCount: vertices.length,
    labels: vertices.map((v) => v.label),
    config,
    maxRadius,
    vertices,
    baseOffset: currentOffset,
  };
}

/**
 * Computes world-space coordinates for interactive On-Canvas Live Corner Handles.
 */
export function computeLiveCornerHandles(
  obj: FabricObject | null,
  zoom = 1
): LiveCornerHandle[] {
  if (!obj || obj.type === 'group' || obj.type === 'activeSelection' || obj.type === 'activeselection') {
    return [];
  }
  const info = getShapeCornerInfo(obj);
  if (!info.supported || info.vertices.length === 0) return [];

  const mat = obj.calcTransformMatrix();
  const offset = info.baseOffset;
  const sx = Math.abs(obj.scaleX ?? 1);
  const sy = Math.abs(obj.scaleY ?? 1);
  const avgScale = Math.max(0.2, (sx + sy) / 2);

  return info.vertices.map((v, idx) => {
    const r = info.config.radii[idx] ?? info.config.uniformRadius;
    const tanHalf = Math.max(0.15, Math.tan(v.halfAngle));
    const tangentOffset = r / tanHalf;
    const edgeCap = Math.min(v.lenPrev, v.lenNext) * 0.45;
    const minInsetLocal = Math.min(edgeCap, 18 / (zoom * avgScale));
    const handleDistLocal = Math.min(
      Math.min(v.lenPrev, v.lenNext) * 0.58,
      Math.max(minInsetLocal, tangentOffset * 0.72 + 12 / (zoom * avgScale))
    );

    const worldVertex = util.transformPoint(new Point(v.x - offset.x, v.y - offset.y), mat);
    const worldUnitBisector = util.transformPoint(
      new Point(v.x + v.bisector.x - offset.x, v.y + v.bisector.y - offset.y),
      mat
    );
    const worldScale =
      Math.hypot(worldUnitBisector.x - worldVertex.x, worldUnitBisector.y - worldVertex.y) || 1;
    const handleLocalX = v.x + v.bisector.x * handleDistLocal;
    const handleLocalY = v.y + v.bisector.y * handleDistLocal;
    const worldHandlePos = util.transformPoint(
      new Point(handleLocalX - offset.x, handleLocalY - offset.y),
      mat
    );

    const dx = worldHandlePos.x - worldVertex.x;
    const dy = worldHandlePos.y - worldVertex.y;
    const bLen = Math.hypot(dx, dy) || 1;

    return {
      index: idx,
      label: v.label,
      radius: r,
      maxRadius: v.maxCornerRadius,
      isOuterSpike: v.isOuterSpike,
      halfAngle: v.halfAngle,
      worldVertex: {x: worldVertex.x, y: worldVertex.y},
      worldHandlePos: {x: worldHandlePos.x, y: worldHandlePos.y},
      worldBisector: {x: dx / bLen, y: dy / bLen},
      worldScale,
    };
  });
}

function copyObjectStylingAndMetadata(src: FabricObject, dest: FabricObject): void {
  const s = src as CornerAugmentedObject;
  const d = dest as CornerAugmentedObject;
  dest.set({
    scaleX: src.scaleX,
    scaleY: src.scaleY,
    angle: src.angle,
    flipX: src.flipX,
    flipY: src.flipY,
    fill: src.fill,
    stroke: src.stroke,
    strokeWidth: src.strokeWidth,
    strokeDashArray: src.strokeDashArray,
    strokeLineCap: src.strokeLineCap,
    strokeLineJoin: src.strokeLineJoin,
    strokeMiterLimit: src.strokeMiterLimit,
    opacity: src.opacity,
    shadow: src.shadow,
    globalCompositeOperation: src.globalCompositeOperation,
    visible: src.visible,
    selectable: src.selectable,
    evented: src.evented,
    lockMovementX: src.lockMovementX,
    lockMovementY: src.lockMovementY,
    lockScalingX: src.lockScalingX,
    lockScalingY: src.lockScalingY,
    lockScalingFlip: src.lockScalingFlip,
    lockRotation: src.lockRotation,
    hasControls: src.hasControls,
    clipPath: src.clipPath,
  });
  d.lockUniScaling = s.lockUniScaling;
  d.creovaId = s.creovaId;
  d.creovaName = s.creovaName;
  d.creovaComponentId = s.creovaComponentId;
  d.creovaColorToken = s.creovaColorToken;
  d.creovaArtboardId = s.creovaArtboardId;
  d.creovaConstraints = s.creovaConstraints;
  d.creovaBlur = s.creovaBlur;
  d.creovaStrokeConfig = s.creovaStrokeConfig;
  d.creovaAppearance = s.creovaAppearance;
  d.creovaEffects = s.creovaEffects;
  d.creovaLockAspect = s.creovaLockAspect;
}

/**
 * Produces an updated FabricObject (either updating a native Rect in-place or building
 * a pixel-aligned Path from creovaCornerBase) with zero visual position shift.
 */
export function applyCornerConfigToSingleObject(
  obj: FabricObject,
  nextConfig: CornerConfig
): {object: FabricObject; replaced: boolean} {
  const info = getShapeCornerInfo(obj);
  if (!info.supported || info.isGroupOrMulti) {
    return {object: obj, replaced: false};
  }

  const normalizedRadii =
    nextConfig.mode === 'uniform'
      ? info.vertices.map(() => Math.max(0, Math.round(nextConfig.uniformRadius)))
      : info.vertices.map((_, idx) => Math.max(0, Math.round(nextConfig.radii[idx] ?? 0)));

  const cleanConfig: CornerConfig = {
    mode: nextConfig.mode,
    uniformRadius:
      nextConfig.mode === 'uniform'
        ? Math.max(0, Math.round(nextConfig.uniformRadius))
        : Math.max(0, Math.round(normalizedRadii[0] ?? 0)),
    radii: normalizedRadii,
    style: nextConfig.style,
    smoothing: clamp(nextConfig.smoothing, 0, 1),
  };

  const {base, currentOffset} = getBaseFromObject(obj);
  if (!base) return {object: obj, replaced: false};

  const allEqual = normalizedRadii.every((r) => r === normalizedRadii[0]);

  // Fast native path for crisp standard uniformly-rounded Rect
  if (
    obj.type === 'rect' &&
    base.kind === 'rect' &&
    cleanConfig.style === 'round' &&
    cleanConfig.smoothing <= 0.01 &&
    allEqual
  ) {
    const clampedR = Math.min(normalizedRadii[0], Math.floor(Math.min(base.width, base.height) / 2));
    obj.set({rx: clampedR, ry: clampedR});
    const aug = obj as CornerAugmentedObject;
    aug.creovaCornerBase = base;
    aug.creovaCornerConfig = cleanConfig;
    obj.setCoords();
    return {object: obj, replaced: false};
  }

  let pathD = '';
  if (base.kind === 'rect' || base.kind === 'polygon') {
    pathD = buildRoundedPolygonPathData(
      info.vertices,
      normalizedRadii,
      cleanConfig.style,
      cleanConfig.smoothing
    );
  } else {
    pathD = buildRoundedMixedPathData(
      base.segments,
      normalizedRadii,
      cleanConfig.style,
      cleanConfig.smoothing
    );
  }

  if (!pathD) return {object: obj, replaced: false};

  // Preserve exact world geometry position using Fabric transform matrix + pathOffset mapping
  const oldMat = obj.calcTransformMatrix();
  const nextPath = new Path(pathD, {
    originX: 'left',
    originY: 'top',
  });
  copyObjectStylingAndMetadata(obj, nextPath);

  const newOffset = nextPath.pathOffset ?? {x: 0, y: 0};
  const worldCenter = util.transformPoint(
    new Point(newOffset.x - currentOffset.x, newOffset.y - currentOffset.y),
    oldMat
  );
  nextPath.setPositionByOrigin(worldCenter, 'center', 'center');

  const augNext = nextPath as CornerAugmentedObject;
  augNext.creovaCornerBase = base;
  augNext.creovaCornerConfig = cleanConfig;
  nextPath.setCoords();

  return {object: nextPath, replaced: true};
}

function applyCornerToGroupRecursive(grp: Group, nextConfig: CornerConfig): Group {
  const kids = grp.removeAll();
  const updatedKids = kids.map((child) => {
    if (child instanceof Group) {
      return applyCornerToGroupRecursive(child, {...nextConfig, mode: 'uniform'});
    }
    const childInfo = getShapeCornerInfo(child);
    if (!childInfo.supported) return child;
    const perChildCfg: CornerConfig = {
      ...nextConfig,
      mode: 'uniform',
      radii: childInfo.vertices.map(() => Math.max(0, Math.round(nextConfig.uniformRadius))),
    };
    return applyCornerConfigToSingleObject(child, perChildCfg).object;
  });

  const nextGrp = new Group(updatedKids, {
    originX: grp.originX,
    originY: grp.originY,
    subTargetCheck: true,
    opacity: grp.opacity,
    shadow: grp.shadow,
    globalCompositeOperation: grp.globalCompositeOperation,
    visible: grp.visible,
    selectable: grp.selectable,
    evented: grp.evented,
    lockMovementX: grp.lockMovementX,
    lockMovementY: grp.lockMovementY,
    lockScalingX: grp.lockScalingX,
    lockScalingY: grp.lockScalingY,
    lockScalingFlip: grp.lockScalingFlip,
    lockRotation: grp.lockRotation,
    hasControls: grp.hasControls,
    clipPath: grp.clipPath,
  });

  const srcAug = grp as CornerAugmentedObject;
  const dstAug = nextGrp as CornerAugmentedObject;
  dstAug.lockUniScaling = srcAug.lockUniScaling;
  dstAug.creovaId = srcAug.creovaId;
  dstAug.creovaName = srcAug.creovaName;
  dstAug.creovaComponentId = srcAug.creovaComponentId;
  dstAug.creovaColorToken = srcAug.creovaColorToken;
  dstAug.creovaArtboardId = srcAug.creovaArtboardId;
  dstAug.creovaConstraints = srcAug.creovaConstraints;
  dstAug.creovaBlur = srcAug.creovaBlur;
  dstAug.creovaCornerConfig = {...nextConfig, mode: 'uniform'};
  nextGrp.setCoords();
  return nextGrp;
}

/**
 * Applies corner radius/style updates to the active canvas target (single shape, Group,
 * deep-selected Group child, or ActiveSelection multi-select) preserving z-order and coords.
 */
export function applyCornerConfigOnCanvas(
  canvas: Canvas,
  target: FabricObject,
  nextConfig: CornerConfig,
  prepareStyle?: (obj: FabricObject) => void
): FabricObject {
  // Multi-selection
  if (target instanceof ActiveSelection || target.type === 'activeselection') {
    const members = (target as ActiveSelection).getObjects();
    canvas.discardActiveObject();
    const updatedMembers = members.map((member) => {
      const idx = canvas.getObjects().indexOf(member);
      if (member instanceof Group) {
        const nextGrp = applyCornerToGroupRecursive(member, {...nextConfig, mode: 'uniform'});
        prepareStyle?.(nextGrp);
        if (idx >= 0) {
          canvas.remove(member);
          canvas.insertAt(idx, nextGrp);
        }
        return nextGrp;
      }
      const mInfo = getShapeCornerInfo(member);
      if (!mInfo.supported) return member;
      const memberCfg: CornerConfig = {
        ...nextConfig,
        mode: 'uniform',
        radii: mInfo.vertices.map(() => Math.max(0, Math.round(nextConfig.uniformRadius))),
      };
      const res = applyCornerConfigToSingleObject(member, memberCfg);
      if (res.replaced && idx >= 0) {
        prepareStyle?.(res.object);
        canvas.remove(member);
        canvas.insertAt(idx, res.object);
      }
      return res.object;
    });
    const nextSel = new ActiveSelection(updatedMembers, {canvas});
    prepareStyle?.(nextSel);
    canvas.setActiveObject(nextSel);
    canvas.requestRenderAll();
    return nextSel;
  }

  // Group (e.g. Arrow or grouped brand badge)
  if (target instanceof Group) {
    const idx = canvas.getObjects().indexOf(target);
    const nextGrp = applyCornerToGroupRecursive(target, nextConfig);
    prepareStyle?.(nextGrp);
    if (idx >= 0) {
      canvas.remove(target);
      canvas.insertAt(idx, nextGrp);
      canvas.setActiveObject(nextGrp);
    }
    canvas.requestRenderAll();
    return nextGrp;
  }

  // Deep-selected child inside a Group -> update within parent Group cleanly
  if (target.group && target.group instanceof Group) {
    const parentGrp = target.group;
    const pIdx = canvas.getObjects().indexOf(parentGrp);
    const kids = parentGrp.removeAll();
    const childIdx = kids.indexOf(target);
    const res = applyCornerConfigToSingleObject(target, nextConfig);
    prepareStyle?.(res.object);
    if (childIdx >= 0) {
      kids[childIdx] = res.object;
    }
    const nextGrp = new Group(kids, {
      originX: parentGrp.originX,
      originY: parentGrp.originY,
      subTargetCheck: true,
      interactive: true,
      opacity: parentGrp.opacity,
      shadow: parentGrp.shadow,
      globalCompositeOperation: parentGrp.globalCompositeOperation,
      visible: parentGrp.visible,
      clipPath: parentGrp.clipPath,
    });
    const sAug = parentGrp as CornerAugmentedObject;
    const dAug = nextGrp as CornerAugmentedObject;
    dAug.creovaId = sAug.creovaId;
    dAug.creovaName = sAug.creovaName;
    dAug.creovaArtboardId = sAug.creovaArtboardId;
    dAug.creovaConstraints = sAug.creovaConstraints;
    dAug.creovaBlur = sAug.creovaBlur;
    prepareStyle?.(nextGrp);
    if (pIdx >= 0) {
      canvas.remove(parentGrp);
      canvas.insertAt(pIdx, nextGrp);
    }
    canvas.setActiveObject(res.object);
    canvas.requestRenderAll();
    return res.object;
  }

  // Standard top-level shape (Rect, Polygon, Triangle, Star, Path)
  const idx = canvas.getObjects().indexOf(target);
  const res = applyCornerConfigToSingleObject(target, nextConfig);
  if (res.replaced && idx >= 0) {
    prepareStyle?.(res.object);
    canvas.remove(target);
    canvas.insertAt(idx, res.object);
    canvas.setActiveObject(res.object);
  }
  canvas.requestRenderAll();
  return res.object;
}

/**
 * Toggles or sets direct corner selection indices cleanly.
 * Plain click on an already-uniquely-selected corner deselects it; Shift+click toggles in/out.
 */
export function toggleCornerSelection(
  current: number[],
  index: number,
  additive: boolean,
  cornerCount: number
): number[] {
  if (index < 0 || index >= cornerCount) return current;
  if (additive) {
    return current.includes(index)
      ? current.filter((i) => i !== index)
      : [...current, index].sort((a, b) => a - b);
  }
  if (current.length === 1 && current[0] === index) {
    return [];
  }
  return [index];
}

/**
 * Builds a next CornerConfig where ONLY the specified `selectedIndices` are updated to `radius`,
 * keeping every unselected corner untouched (always preserving individual corner fidelity).
 */
export function applyRadiusToSelectedCorners(
  info: ShapeCornerInfo,
  selectedIndices: number[],
  radius: number,
  styleOverride?: CornerStyle
): CornerConfig {
  const cleanR = Math.max(0, Math.round(radius));
  const selectedSet = new Set(selectedIndices.filter((i) => i >= 0 && i < info.cornerCount));
  if (selectedSet.size === 0) {
    return {
      ...info.config,
      mode: 'uniform',
      uniformRadius: cleanR,
      radii: info.vertices.map(() => cleanR),
      style: styleOverride ?? info.config.style,
    };
  }
  const baseRadii = info.vertices.map((_, idx) =>
    info.config.mode === 'uniform'
      ? info.config.uniformRadius
      : info.config.radii[idx] ?? info.config.uniformRadius
  );
  const nextRadii = baseRadii.map((r, idx) => (selectedSet.has(idx) ? cleanR : r));
  return {
    ...info.config,
    mode: 'individual',
    uniformRadius: nextRadii[0] ?? cleanR,
    radii: nextRadii,
    style: styleOverride ?? info.config.style,
  };
}

/**
 * Applies a relative radius delta (used by on-canvas multi-corner handle drags) to ONLY
 * the specified `selectedIndices` (preserving per-corner offsets and leaving unselected corners untouched).
 */
export function applyDeltaToSelectedCorners(
  info: ShapeCornerInfo,
  selectedIndices: number[],
  delta: number,
  styleOverride?: CornerStyle
): CornerConfig {
  const selectedSet = new Set(selectedIndices.filter((i) => i >= 0 && i < info.cornerCount));
  const baseRadii = info.vertices.map((_, idx) =>
    info.config.mode === 'uniform'
      ? info.config.uniformRadius
      : info.config.radii[idx] ?? info.config.uniformRadius
  );
  if (selectedSet.size === 0) {
    const nextUniform = Math.max(0, Math.round((baseRadii[0] ?? info.config.uniformRadius) + delta));
    return {
      ...info.config,
      mode: 'uniform',
      uniformRadius: nextUniform,
      radii: info.vertices.map(() => nextUniform),
      style: styleOverride ?? info.config.style,
    };
  }
  const nextRadii = baseRadii.map((r, idx) =>
    selectedSet.has(idx) ? Math.max(0, Math.round(r + delta)) : r
  );
  return {
    ...info.config,
    mode: 'individual',
    uniformRadius: nextRadii[0] ?? 0,
    radii: nextRadii,
    style: styleOverride ?? info.config.style,
  };
}


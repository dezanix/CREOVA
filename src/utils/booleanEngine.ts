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

function pointInContours(p: Pt, contours: Pt[][]): boolean {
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

/**
 * Flattens any SVG path string (supporting M/L/H/V/C/Q/A/Z and multi-subpaths) into closed Pt[] rings.
 */
export function flattenSvgPathToContours(d: string, curveSteps = 14): Pt[][] {
  const tokens = d.match(/[a-zA-Z]|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const contours: Pt[][] = [];
  let cur: Pt[] = [];
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let i = 0;
  let cmd = '';

  const pushPt = (p: Pt) => {
    if (cur.length === 0 || ptDist(cur[cur.length - 1], p) > 0.08) {
      cur.push(p);
    }
  };

  const finishSubpath = () => {
    if (cur.length >= 2 && ptDist(cur[0], cur[cur.length - 1]) < 0.25) {
      cur.pop();
    }
    if (cur.length >= 3) {
      contours.push(cur);
    }
    cur = [];
  };

  const nextNum = () => Number(tokens[i++]);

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
      if (cur.length >= 3) finishSubpath();
      else cur = [];
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      cx = x;
      cy = y;
      startX = x;
      startY = y;
      cur.push({x, y});
      cmd = isRel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      cx = x;
      cy = y;
      pushPt({x, y});
    } else if (upper === 'H') {
      const x = nextNum() + (isRel ? cx : 0);
      cx = x;
      pushPt({x, y: cy});
    } else if (upper === 'V') {
      const y = nextNum() + (isRel ? cy : 0);
      cy = y;
      pushPt({x: cx, y});
    } else if (upper === 'Q') {
      const qx = nextNum() + (isRel ? cx : 0);
      const qy = nextNum() + (isRel ? cy : 0);
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      for (let s = 1; s <= curveSteps; s += 1) {
        const t = s / curveSteps;
        const u = 1 - t;
        pushPt({
          x: u * u * cx + 2 * u * t * qx + t * t * x,
          y: u * u * cy + 2 * u * t * qy + t * t * y,
        });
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
      for (let s = 1; s <= curveSteps; s += 1) {
        const t = s / curveSteps;
        const u = 1 - t;
        pushPt({
          x: u * u * u * cx + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
          y: u * u * u * cy + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y,
        });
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
      const arcPts = sampleSvgArc(cx, cy, rx, ry, rot, large, sweep, x, y, curveSteps);
      arcPts.forEach(pushPt);
      cx = x;
      cy = y;
    } else {
      i += 1;
    }
  }

  if (cur.length >= 3) finishSubpath();
  return contours;
}

/**
 * Extracts world-space closed contour rings from any FabricObject cleanly.
 */
export function extractObjectContours(obj: FabricObject, curveSteps = 14): Pt[][] {
  const d = objectToSvgPathData(obj);
  if (d) {
    const parsed = flattenSvgPathToContours(d, curveSteps);
    if (parsed.length > 0) return parsed;
  }

  // Fallback for explicit Rect or Polygon without canvas attached
  if (obj.type === 'rect') {
    const left = obj.left ?? 0;
    const top = obj.top ?? 0;
    const w = (obj.width ?? 100) * (obj.scaleX ?? 1);
    const h = (obj.height ?? 100) * (obj.scaleY ?? 1);
    const r = Math.min(w / 2, h / 2, ((obj as Rect).rx ?? 0) * (obj.scaleX ?? 1));
    if (r <= 0.1) {
      return [[{x: left, y: top}, {x: left + w, y: top}, {x: left + w, y: top + h}, {x: left, y: top + h}]];
    }
  }
  if (obj.type === 'polygon') {
    const poly = obj as Polygon;
    const pts = poly.points ?? [];
    if (pts.length >= 3) {
      const mat = obj.calcTransformMatrix();
      const off = poly.pathOffset ?? {x: 0, y: 0};
      return [
        pts.map((p) => {
          const tp = util.transformPoint(new Point(p.x - off.x, p.y - off.y), mat);
          return {x: tp.x, y: tp.y};
        }),
      ];
    }
  }
  return [];
}

interface RawSeg {
  a: Pt;
  b: Pt;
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

  for (let i = 0; i < sortedY.length - 1; i += 1) {
    if (sortedY[i + 1] - sortedY[i] < 0.05) continue;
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
      if (span > 0.05) {
        const cand = {x: (xs[k] + xs[k + 1]) * 0.5, y};
        if (pointInRing(cand, outer) && !holes.some((h) => pointInRing(cand, h))) {
          return cand;
        }
      }
    }
  }

  // Fallback centroid
  const cx = outer.reduce((s, p) => s + p.x, 0) / outer.length;
  const cy = outer.reduce((s, p) => s + p.y, 0) / outer.length;
  return {x: cx, y: cy};
}

/**
 * Core Planar Subdivision Arrangement Builder:
 * Splits all input contours at every proper crossing and collinear overlap, constructs a clean
 * DCEL planar graph, and extracts every minimal non-overlapping enclosed face + its shape mask.
 */
function buildPlanarFaces(shapeContours: Pt[][][]): {
  vertices: Pt[];
  halfEdges: HalfEdge[];
  faces: PlanarFace[];
} {
  const segs: RawSeg[] = [];
  for (const contours of shapeContours) {
    for (const ring of contours) {
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        if (ptDist(a, b) > SNAP_EPS) {
          segs.push({a, b});
        }
      }
    }
  }

  if (segs.length === 0) {
    return {vertices: [], halfEdges: [], faces: []};
  }

  const splitParams: number[][] = segs.map(() => [0, 1]);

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
      const denom = dx1 * dy2 - dy1 * dx2;

      if (Math.abs(denom) > 1e-6) {
        const t = ((s2.a.x - s1.a.x) * dy2 - (s2.a.y - s1.a.y) * dx2) / denom;
        const u = ((s2.a.x - s1.a.x) * dy1 - (s2.a.y - s1.a.y) * dx1) / denom;
        const tolT = SNAP_EPS / Math.sqrt(len1Sq);
        const len2 = Math.hypot(dx2, dy2) || 1;
        const tolU = SNAP_EPS / len2;
        if (t >= -tolT && t <= 1 + tolT && u >= -tolU && u <= 1 + tolU) {
          splitParams[i].push(Math.max(0, Math.min(1, t)));
          splitParams[j].push(Math.max(0, Math.min(1, u)));
        }
      } else {
        // Parallel/collinear endpoint projections
        const project = (p: Pt, ax: number, ay: number, dx: number, dy: number, lenSq: number) => {
          const tProj = ((p.x - ax) * dx + (p.y - ay) * dy) / lenSq;
          if (tProj < -0.01 || tProj > 1.01) return null;
          const px = ax + tProj * dx;
          const py = ay + tProj * dy;
          if (Math.hypot(p.x - px, p.y - py) <= SNAP_EPS) {
            return Math.max(0, Math.min(1, tProj));
          }
          return null;
        };
        const tA = project(s2.a, s1.a.x, s1.a.y, dx1, dy1, len1Sq);
        const tB = project(s2.b, s1.a.x, s1.a.y, dx1, dy1, len1Sq);
        if (tA !== null) splitParams[i].push(tA);
        if (tB !== null) splitParams[i].push(tB);

        const len2Sq = dx2 * dx2 + dy2 * dy2 || 1e-9;
        const uA = project(s1.a, s2.a.x, s2.a.y, dx2, dy2, len2Sq);
        const uB = project(s1.b, s2.a.x, s2.a.y, dx2, dy2, len2Sq);
        if (uA !== null) splitParams[j].push(uA);
        if (uB !== null) splitParams[j].push(uB);
      }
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

  // Emit unique undirected sub-edges
  const undirectedMap = new Map<string, {u: number; v: number}>();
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
        if (!undirectedMap.has(eKey)) {
          undirectedMap.set(eKey, {u: lo, v: hi});
        }
        prevVid = curVid;
      }
    }
  }

  // Prune degree-1 dangling spurs cleanly so face walk only traverses closed regions
  const activeEdges = new Map<string, {u: number; v: number}>(undirectedMap);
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
      faceId: -1,
    });
    halfEdges.push({
      id: h2,
      u: e.v,
      v: e.u,
      twin: h1,
      angle: Math.atan2(pU.y - pV.y, pU.x - pV.x),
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
      if (area > 0.5) {
        posCycles.push({ring, edges: cycleEdges, area});
      } else if (area < -0.5) {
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
      if (face.area > holeAbs + 0.5 && pointInRing(probe, face.outer)) {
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
    face.coveredShapes = shapeContours.map((contours) =>
      pointInContours(face.interiorPoint, contours)
    );
  }

  return {vertices, halfEdges, faces};
}

/**
 * Simplifies collinear runs in a closed ring (`tol` in px) cleanly without rounding corners.
 */
function simplifyCollinearRing(ring: Pt[], tol = 0.08): Pt[] {
  if (ring.length <= 3) return ring;
  const out: Pt[] = [];
  const n = ring.length;
  for (let i = 0; i < n; i += 1) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) {
      const dist = Math.abs(dx * (curr.y - prev.y) - dy * (curr.x - prev.x)) / len;
      if (dist <= tol && out.length + (n - i) > 3) {
        continue;
      }
    }
    out.push(curr);
  }
  return out.length >= 3 ? out : ring;
}

/**
 * Merges a selected set of minimal planar faces into minimal closed boundary loops,
 * dissolving all internal shared edges cleanly and preserving all holes.
 */
function mergeFacesToPathData(
  vertices: Pt[],
  halfEdges: HalfEdge[],
  keptFaceIds: Set<number>
): string {
  if (keptFaceIds.size === 0) return '';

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
  const loops: Pt[][] = [];

  for (const startId of keptEdges) {
    if (used.has(startId)) continue;
    const loopPts: Pt[] = [];
    let cur = startId;
    let guard = 0;

    while (!used.has(cur) && guard <= keptEdges.length + 2) {
      used.add(cur);
      const he = halfEdges[cur];
      loopPts.push(vertices[he.u]);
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
      const simplified = simplifyCollinearRing(loopPts);
      loops.push(simplified);
    }
  }

  return loops
    .map(
      (ring) =>
        ring.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') +
        ' Z'
    )
    .join(' ');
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

  const shapeContours = objects.map((obj) => extractObjectContours(obj));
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
    const results: Path[] = [];
    for (const face of faces) {
      if (!anyCovered(face.coveredShapes)) continue;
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
  mergeRegionIds: (regionIds: string[], subtract: boolean) => Array<{d: string; sourceIds: string[]; fill: string}>;
} {
  if (objects.length === 0) {
    return {regions: [], mergeRegionIds: () => []};
  }

  const shapeContours = objects.map((o) => extractObjectContours(o));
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
    const d = mergeFacesToPathData(vertices, halfEdges, new Set([face.id]));
    if (!d) continue;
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
    // - If subtract: remove `affectedFaceIds` from every covered object, emitting merged leftover contours per shape!
    // - If unite: merge `affectedFaceIds` into ONE combined contour, while subtracting `affectedFaceIds` from any source objects that still have untouched faces!
    const results: Array<{d: string; sourceIds: string[]; fill: string}> = [];

    if (!subtract) {
      const mergedD = mergeFacesToPathData(vertices, halfEdges, affectedFaceIds);
      const firstReg = regions.find((r) => selSet.has(r.id));
      if (mergedD) {
        results.push({
          d: mergedD,
          sourceIds: [...affectedSourceIndices].map((idx) => ids[idx]),
          fill: firstReg?.fill ?? '#8174D9',
        });
      }
    }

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
          });
        }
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

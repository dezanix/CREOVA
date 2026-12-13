import {type FabricObject, Path, Point, Polygon, Rect, util} from 'fabric';
import {computeAdvancedBoolean, extractObjectContours, pointInContours} from './booleanEngine';
import {preservePathWorldTransform} from './vectorNodeModel';

export interface VectorNode {
  index: number;
  command: string;
  x: number;
  y: number;
  cp1x?: number;
  cp1y?: number;
  cp2x?: number;
  cp2y?: number;
}

export type BooleanOp = 'union' | 'subtract' | 'intersect' | 'exclude';

export interface VectorGraphicPreset {
  id: string;
  name: string;
  category: 'Logo Marks' | 'Badges' | 'Shapes' | 'Frames' | 'Dividers';
  pathData: string;
  defaultFill: string;
}

/**
 * Normalizes a list of 2D points so its bounding box starts cleanly at (0, 0).
 */
export function normalizePolygonPoints(
  pts: Array<{x: number; y: number}>
): Array<{x: number; y: number}> {
  if (pts.length === 0) return pts;
  const minX = Math.min(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  return pts.map((p) => ({
    x: Math.round((p.x - minX) * 10) / 10,
    y: Math.round((p.y - minY) * 10) / 10,
  }));
}

export function fitPolygonPointsToBounds(
  pts: Array<{x: number; y: number}>,
  targetW: number,
  targetH: number
): Array<{x: number; y: number}> {
  const norm = normalizePolygonPoints(pts);
  if (norm.length === 0) return norm;
  const maxX = Math.max(...norm.map((p) => p.x)) || 1;
  const maxY = Math.max(...norm.map((p) => p.y)) || 1;
  return norm.map((p) => ({
    x: Math.round((p.x / maxX) * targetW * 10) / 10,
    y: Math.round((p.y / maxY) * targetH * 10) / 10,
  }));
}

export function createStarPoints(
  spikes = 5,
  outerRadius = 70,
  innerRadius = 32
): Array<{x: number; y: number}> {
  const pts: Array<{x: number; y: number}> = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = i * step - Math.PI / 2;
    pts.push({
      x: outerRadius + Math.cos(angle) * r,
      y: outerRadius + Math.sin(angle) * r,
    });
  }
  return normalizePolygonPoints(pts);
}

export function createRegularPolygonPoints(
  sides = 6,
  radius = 65
): Array<{x: number; y: number}> {
  const pts = Array.from({length: Math.max(3, sides)}, (_, i) => {
    const a = (i * Math.PI * 2) / sides - Math.PI / 2;
    return {
      x: radius + radius * Math.cos(a),
      y: radius + radius * Math.sin(a),
    };
  });
  return normalizePolygonPoints(pts);
}

export const VECTOR_GRAPHIC_PRESETS: VectorGraphicPreset[] = [
  {
    id: 'vec-prism-logo',
    name: 'Prism Logo Mark',
    category: 'Logo Marks',
    pathData: 'M 70 10 L 130 45 L 130 105 L 70 140 L 10 105 L 10 45 Z M 70 35 L 105 95 L 35 95 Z',
    defaultFill: '#8174D9',
  },
  {
    id: 'vec-spark-emblem',
    name: 'Spark Starburst',
    category: 'Logo Marks',
    pathData:
      'M 70 6 Q 76 62 134 70 Q 76 78 70 134 Q 64 78 6 70 Q 64 62 70 6 Z',
    defaultFill: '#343746',
  },
  {
    id: 'vec-crown',
    name: 'Studio Crown',
    category: 'Logo Marks',
    pathData:
      'M 15 110 L 5 40 L 42 68 L 70 20 L 98 68 L 135 40 L 125 110 Z',
    defaultFill: '#F59E0B',
  },
  {
    id: 'vec-leaf',
    name: 'Botanical Leaf',
    category: 'Logo Marks',
    pathData:
      'M 20 120 C 20 50 70 15 125 15 C 125 75 90 120 20 120 Z',
    defaultFill: '#10B981',
  },
  {
    id: 'vec-shield',
    name: 'Trust Shield',
    category: 'Badges',
    pathData:
      'M 70 10 L 125 30 L 125 72 C 125 106 96 128 70 138 C 44 128 15 106 15 72 L 15 30 Z',
    defaultFill: '#8174D9',
  },
  {
    id: 'vec-seal-badge',
    name: 'Award Seal',
    category: 'Badges',
    pathData:
      'M 70 8 L 86 24 L 108 18 L 114 40 L 134 50 L 124 70 L 134 90 L 114 100 L 108 122 L 86 116 L 70 132 L 54 116 L 32 122 L 26 100 L 6 90 L 16 70 L 6 50 L 26 40 L 32 18 L 54 24 Z',
    defaultFill: '#EC4899',
  },
  {
    id: 'vec-ribbon',
    name: 'Banner Ribbon',
    category: 'Badges',
    pathData:
      'M 10 35 L 170 35 L 152 60 L 170 85 L 10 85 L 28 60 Z',
    defaultFill: '#343746',
  },
  {
    id: 'vec-speech',
    name: 'Speech Callout',
    category: 'Shapes',
    pathData:
      'M 20 20 L 140 20 Q 155 20 155 35 L 155 90 Q 155 105 140 105 L 65 105 L 35 130 L 42 105 L 20 105 Q 5 105 5 90 L 5 35 Q 5 20 20 20 Z',
    defaultFill: '#C9E5FF',
  },
  {
    id: 'vec-arch-frame',
    name: 'Editorial Arch',
    category: 'Frames',
    pathData:
      'M 10 160 L 10 70 A 60 60 0 0 1 130 70 L 130 160 Z',
    defaultFill: '#FFD7C2',
  },
  {
    id: 'vec-wave',
    name: 'Organic Wave',
    category: 'Dividers',
    pathData:
      'M 0 60 C 60 10 120 110 180 60 C 240 10 300 110 360 60 L 360 130 L 0 130 Z',
    defaultFill: '#D8C8FF',
  },
];

function getWorldTopLeft(obj: FabricObject): {left: number; top: number} {
  if (obj.canvas && typeof obj.getPointByOrigin === 'function') {
    const pt = obj.getPointByOrigin('left', 'top');
    return {left: pt.x, top: pt.y};
  }
  return {left: obj.left ?? 0, top: obj.top ?? 0};
}

function fmtCoord(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/**
 * Converts a Rect, Circle, Ellipse, Polygon, or Path into an editable artboard-space SVG Path string.
 */
export function objectToSvgPathData(obj: FabricObject): string | null {
  const {left, top} = getWorldTopLeft(obj);
  const sx = obj.scaleX ?? 1;
  const sy = obj.scaleY ?? 1;

  if (obj.type === 'rect') {
    const uw = obj.width ?? 100;
    const uh = obj.height ?? 100;
    const w = uw * sx;
    const h = uh * sy;
    if (obj.canvas) {
      const mat = obj.calcTransformMatrix();
      const hw = uw / 2;
      const hh = uh / 2;
      const rawRx = (obj as Rect).rx || 0;
      const rawRy = (obj as Rect).ry || rawRx;
      const rx = Math.min(hw, rawRx);
      const ry = Math.min(hh, rawRy);
      const tx = (px: number, py: number) => util.transformPoint(new Point(px, py), mat);
      if (rx <= 0.1 || ry <= 0.1) {
        const corners = [tx(-hw, -hh), tx(hw, -hh), tx(hw, hh), tx(-hw, hh)];
        return `${corners.map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmtCoord(p.x)} ${fmtCoord(p.y)}`).join(' ')} Z`;
      }
      const p0 = tx(-hw + rx, -hh);
      const p1 = tx(hw - rx, -hh);
      const q1 = tx(hw, -hh);
      const p2 = tx(hw, -hh + ry);
      const p3 = tx(hw, hh - ry);
      const q2 = tx(hw, hh);
      const p4 = tx(hw - rx, hh);
      const p5 = tx(-hw + rx, hh);
      const q3 = tx(-hw, hh);
      const p6 = tx(-hw, hh - ry);
      const p7 = tx(-hw, -hh + ry);
      const q4 = tx(-hw, -hh);
      return [
        `M ${fmtCoord(p0.x)} ${fmtCoord(p0.y)}`,
        `L ${fmtCoord(p1.x)} ${fmtCoord(p1.y)}`,
        `Q ${fmtCoord(q1.x)} ${fmtCoord(q1.y)} ${fmtCoord(p2.x)} ${fmtCoord(p2.y)}`,
        `L ${fmtCoord(p3.x)} ${fmtCoord(p3.y)}`,
        `Q ${fmtCoord(q2.x)} ${fmtCoord(q2.y)} ${fmtCoord(p4.x)} ${fmtCoord(p4.y)}`,
        `L ${fmtCoord(p5.x)} ${fmtCoord(p5.y)}`,
        `Q ${fmtCoord(q3.x)} ${fmtCoord(q3.y)} ${fmtCoord(p6.x)} ${fmtCoord(p6.y)}`,
        `L ${fmtCoord(p7.x)} ${fmtCoord(p7.y)}`,
        `Q ${fmtCoord(q4.x)} ${fmtCoord(q4.y)} ${fmtCoord(p0.x)} ${fmtCoord(p0.y)}`,
        'Z',
      ].join(' ');
    }
    const rawRx = (obj as Rect).rx || 0;
    const rawRy = (obj as Rect).ry || rawRx;
    const rx = Math.min(w / 2, rawRx * Math.abs(sx));
    const ry = Math.min(h / 2, rawRy * Math.abs(sy));
    if (rx <= 0.05 || ry <= 0.05) {
      return `M ${fmtCoord(left)} ${fmtCoord(top)} L ${fmtCoord(left + w)} ${fmtCoord(top)} L ${fmtCoord(left + w)} ${fmtCoord(top + h)} L ${fmtCoord(left)} ${fmtCoord(top + h)} Z`;
    }
    return [
      `M ${fmtCoord(left + rx)} ${fmtCoord(top)}`,
      `L ${fmtCoord(left + w - rx)} ${fmtCoord(top)}`,
      `Q ${fmtCoord(left + w)} ${fmtCoord(top)} ${fmtCoord(left + w)} ${fmtCoord(top + ry)}`,
      `L ${fmtCoord(left + w)} ${fmtCoord(top + h - ry)}`,
      `Q ${fmtCoord(left + w)} ${fmtCoord(top + h)} ${fmtCoord(left + w - rx)} ${fmtCoord(top + h)}`,
      `L ${fmtCoord(left + rx)} ${fmtCoord(top + h)}`,
      `Q ${fmtCoord(left)} ${fmtCoord(top + h)} ${fmtCoord(left)} ${fmtCoord(top + h - ry)}`,
      `L ${fmtCoord(left)} ${fmtCoord(top + ry)}`,
      `Q ${fmtCoord(left)} ${fmtCoord(top)} ${fmtCoord(left + rx)} ${fmtCoord(top)}`,
      'Z',
    ].join(' ');
  }

  if (obj.type === 'triangle') {
    const uw = obj.width ?? 100;
    const uh = obj.height ?? 100;
    if (obj.canvas) {
      const mat = obj.calcTransformMatrix();
      const hw = uw / 2;
      const hh = uh / 2;
      const pts = [
        util.transformPoint(new Point(0, -hh), mat),
        util.transformPoint(new Point(hw, hh), mat),
        util.transformPoint(new Point(-hw, hh), mat),
      ];
      return `${pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmtCoord(p.x)} ${fmtCoord(p.y)}`).join(' ')} Z`;
    }
    const w = uw * sx;
    const h = uh * sy;
    return `M ${fmtCoord(left + w / 2)} ${fmtCoord(top)} L ${fmtCoord(left + w)} ${fmtCoord(top + h)} L ${fmtCoord(left)} ${fmtCoord(top + h)} Z`;
  }

  if (obj.type === 'circle' || obj.type === 'ellipse') {
    const k = 0.5522848;
    if (obj.canvas) {
      const mat = obj.calcTransformMatrix();
      const rx = (obj.width ?? 100) / 2;
      const ry = (obj.height ?? 100) / 2;
      const ox = rx * k;
      const oy = ry * k;
      const tx = (px: number, py: number) => util.transformPoint(new Point(px, py), mat);
      const t0 = tx(0, -ry);
      const c1 = tx(ox, -ry);
      const c2 = tx(rx, -oy);
      const t1 = tx(rx, 0);
      const c3 = tx(rx, oy);
      const c4 = tx(ox, ry);
      const t2 = tx(0, ry);
      const c5 = tx(-ox, ry);
      const c6 = tx(-rx, oy);
      const t3 = tx(-rx, 0);
      const c7 = tx(-rx, -oy);
      const c8 = tx(-ox, -ry);
      return [
        `M ${fmtCoord(t0.x)} ${fmtCoord(t0.y)}`,
        `C ${fmtCoord(c1.x)} ${fmtCoord(c1.y)} ${fmtCoord(c2.x)} ${fmtCoord(c2.y)} ${fmtCoord(t1.x)} ${fmtCoord(t1.y)}`,
        `C ${fmtCoord(c3.x)} ${fmtCoord(c3.y)} ${fmtCoord(c4.x)} ${fmtCoord(c4.y)} ${fmtCoord(t2.x)} ${fmtCoord(t2.y)}`,
        `C ${fmtCoord(c5.x)} ${fmtCoord(c5.y)} ${fmtCoord(c6.x)} ${fmtCoord(c6.y)} ${fmtCoord(t3.x)} ${fmtCoord(t3.y)}`,
        `C ${fmtCoord(c7.x)} ${fmtCoord(c7.y)} ${fmtCoord(c8.x)} ${fmtCoord(c8.y)} ${fmtCoord(t0.x)} ${fmtCoord(t0.y)}`,
        'Z',
      ].join(' ');
    }
    const w = (obj.width ?? 100) * sx;
    const h = (obj.height ?? 100) * sy;
    const rx = w / 2;
    const ry = h / 2;
    const cx = left + rx;
    const cy = top + ry;
    const ox = rx * k;
    const oy = ry * k;
    return [
      `M ${fmtCoord(cx)} ${fmtCoord(cy - ry)}`,
      `C ${fmtCoord(cx + ox)} ${fmtCoord(cy - ry)} ${fmtCoord(cx + rx)} ${fmtCoord(cy - oy)} ${fmtCoord(cx + rx)} ${fmtCoord(cy)}`,
      `C ${fmtCoord(cx + rx)} ${fmtCoord(cy + oy)} ${fmtCoord(cx + ox)} ${fmtCoord(cy + ry)} ${fmtCoord(cx)} ${fmtCoord(cy + ry)}`,
      `C ${fmtCoord(cx - ox)} ${fmtCoord(cy + ry)} ${fmtCoord(cx - rx)} ${fmtCoord(cy + oy)} ${fmtCoord(cx - rx)} ${fmtCoord(cy)}`,
      `C ${fmtCoord(cx - rx)} ${fmtCoord(cy - oy)} ${fmtCoord(cx - ox)} ${fmtCoord(cy - ry)} ${fmtCoord(cx)} ${fmtCoord(cy - ry)}`,
      'Z',
    ].join(' ');
  }

  if (obj.type === 'polygon') {
    const poly = obj as Polygon;
    const pts = poly.points ?? [];
    if (pts.length === 0) return null;
    if (obj.canvas) {
      const mat = obj.calcTransformMatrix();
      const offset = poly.pathOffset ?? {x: 0, y: 0};
      const cmds = pts.map((p, i) => {
        const tp = util.transformPoint(new Point(p.x - offset.x, p.y - offset.y), mat);
        return `${i === 0 ? 'M' : 'L'} ${fmtCoord(tp.x)} ${fmtCoord(tp.y)}`;
      });
      return `${cmds.join(' ')} Z`;
    }
    const minX = Math.min(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const cmds = pts.map((p, i) => {
      const px = left + (p.x - minX) * sx;
      const py = top + (p.y - minY) * sy;
      return `${i === 0 ? 'M' : 'L'} ${fmtCoord(px)} ${fmtCoord(py)}`;
    });
    return `${cmds.join(' ')} Z`;
  }

  if (obj.type === 'path') {
    const pathObj = obj as Path;
    const mat = pathObj.calcTransformMatrix();
    const offset = pathObj.pathOffset ?? {x: 0, y: 0};
    const tx = (x: number, y: number) =>
      util.transformPoint(new Point(x - offset.x, y - offset.y), mat);
    return pathObj.path
      .map((seg) => {
        const cmd = String(seg[0]);
        if (cmd === 'M' || cmd === 'L') {
          const p = tx(Number(seg[1]), Number(seg[2]));
          return `${cmd} ${fmtCoord(p.x)} ${fmtCoord(p.y)}`;
        }
        if (cmd === 'Q') {
          const c = tx(Number(seg[1]), Number(seg[2]));
          const p = tx(Number(seg[3]), Number(seg[4]));
          return `Q ${fmtCoord(c.x)} ${fmtCoord(c.y)} ${fmtCoord(p.x)} ${fmtCoord(p.y)}`;
        }
        if (cmd === 'C') {
          const c1 = tx(Number(seg[1]), Number(seg[2]));
          const c2 = tx(Number(seg[3]), Number(seg[4]));
          const p = tx(Number(seg[5]), Number(seg[6]));
          return `C ${fmtCoord(c1.x)} ${fmtCoord(c1.y)} ${fmtCoord(c2.x)} ${fmtCoord(c2.y)} ${fmtCoord(p.x)} ${fmtCoord(p.y)}`;
        }
        return cmd;
      })
      .join(' ');
  }

  return null;
}

export function extractPathNodes(pathObj: Path): VectorNode[] {
  const nodes: VectorNode[] = [];
  pathObj.path.forEach((seg, index) => {
    const cmd = String(seg[0]);
    if (cmd === 'M' || cmd === 'L') {
      nodes.push({index, command: cmd, x: Number(seg[1]), y: Number(seg[2])});
    } else if (cmd === 'Q') {
      nodes.push({
        index,
        command: cmd,
        cp1x: Number(seg[1]),
        cp1y: Number(seg[2]),
        x: Number(seg[3]),
        y: Number(seg[4]),
      });
    } else if (cmd === 'C') {
      nodes.push({
        index,
        command: cmd,
        cp1x: Number(seg[1]),
        cp1y: Number(seg[2]),
        cp2x: Number(seg[3]),
        cp2y: Number(seg[4]),
        x: Number(seg[5]),
        y: Number(seg[6]),
      });
    }
  });
  return nodes;
}

export function rebuildPathFromNodes(pathObj: Path, updatedNode: VectorNode): Path {
  const nextSegments = pathObj.path.map((seg, idx) => {
    if (idx !== updatedNode.index) return seg;
    const cmd = String(updatedNode.command || seg[0]);
    if (cmd === 'M' || cmd === 'L') {
      return [cmd, updatedNode.x, updatedNode.y];
    }
    if (cmd === 'Q') {
      return [
        'Q',
        updatedNode.cp1x ?? updatedNode.x - 20,
        updatedNode.cp1y ?? updatedNode.y - 20,
        updatedNode.x,
        updatedNode.y,
      ];
    }
    if (cmd === 'C') {
      return [
        'C',
        updatedNode.cp1x ?? updatedNode.x - 24,
        updatedNode.cp1y ?? updatedNode.y - 24,
        updatedNode.cp2x ?? updatedNode.x + 24,
        updatedNode.cp2y ?? updatedNode.y - 24,
        updatedNode.x,
        updatedNode.y,
      ];
    }
    return seg;
  });

  const d = nextSegments.map((s) => s.join(' ')).join(' ');
  const next = new Path(d, {
    originX: pathObj.originX ?? 'left',
    originY: pathObj.originY ?? 'top',
  });
  return preservePathWorldTransform(pathObj, next);
}

export function toggleNodeCurve(pathObj: Path, nodeIndex: number): Path {
  const nodes = extractPathNodes(pathObj);
  const target = nodes.find((n) => n.index === nodeIndex);
  if (!target || target.command === 'M') return pathObj;
  const nextNode: VectorNode =
    target.command === 'L'
      ? {
          ...target,
          command: 'Q',
          cp1x: target.x - 28,
          cp1y: target.y - 28,
        }
      : {
          index: target.index,
          command: 'L',
          x: target.x,
          y: target.y,
        };
  return rebuildPathFromNodes(pathObj, nextNode);
}

export function addPathNode(pathObj: Path): Path {
  const segments = [...pathObj.path];
  const lastDrawableIdx = [...segments].reverse().findIndex((s) => String(s[0]) !== 'Z');
  if (lastDrawableIdx === -1) return pathObj;
  const realIdx = segments.length - 1 - lastDrawableIdx;
  const seg = segments[realIdx];
  const x = Number(seg[seg.length - 2] ?? 0) + 40;
  const y = Number(seg[seg.length - 1] ?? 0) + 24;
  const hasZ = String(segments[segments.length - 1][0]) === 'Z';
  if (hasZ) {
    segments.splice(segments.length - 1, 0, ['L', x, y]);
  } else {
    segments.push(['L', x, y]);
  }
  const d = segments.map((s) => s.join(' ')).join(' ');
  const next = new Path(d, {
    originX: pathObj.originX ?? 'left',
    originY: pathObj.originY ?? 'top',
  });
  return preservePathWorldTransform(pathObj, next);
}

export function splitPathIntoSubpaths(pathObj: Path): string[] {
  const d = pathObj.path.map((s) => s.join(' ')).join(' ');
  const parts = d
    .split(/(?=[Mm]\s)/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) return parts;

  const nodes = extractPathNodes(pathObj);
  if (nodes.length < 4) return [d];
  const mid = Math.ceil(nodes.length / 2);
  const firstHalf = nodes.slice(0, mid + 1);
  const secondHalf = nodes.slice(mid);
  const toPath = (list: VectorNode[]) =>
    list
      .map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x} ${n.y}`)
      .join(' ') + ' Z';
  return [toPath(firstHalf), toPath(secondHalf)];
}

export function sampleObjectPolygon(obj: FabricObject, steps = 32): Array<{x: number; y: number}> {
  const {left, top} = getWorldTopLeft(obj);
  const w = (obj.width ?? 100) * (obj.scaleX ?? 1);
  const h = (obj.height ?? 100) * (obj.scaleY ?? 1);

  if (obj.type === 'circle' || obj.type === 'ellipse') {
    const center = obj.canvas ? obj.getCenterPoint() : {x: left + w / 2, y: top + h / 2};
    return Array.from({length: steps}, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return {x: center.x + (w / 2) * Math.cos(a), y: center.y + (h / 2) * Math.sin(a)};
    });
  }

  if (obj.type === 'polygon') {
    const poly = obj as Polygon;
    const pts = poly.points ?? [];
    if (obj.canvas) {
      const mat = obj.calcTransformMatrix();
      const offset = poly.pathOffset ?? {x: 0, y: 0};
      return pts.map((p) => {
        const tp = util.transformPoint(new Point(p.x - offset.x, p.y - offset.y), mat);
        return {x: tp.x, y: tp.y};
      });
    }
    const minX = Math.min(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    return pts.map((p) => ({
      x: left + (p.x - minX) * (obj.scaleX ?? 1),
      y: top + (p.y - minY) * (obj.scaleY ?? 1),
    }));
  }

  if (obj.type === 'path') {
    const pathObj = obj as Path;
    const nodes = extractPathNodes(pathObj);
    if (nodes.length >= 3) {
      if (obj.canvas) {
        const mat = obj.calcTransformMatrix();
        const offset = pathObj.pathOffset ?? {x: 0, y: 0};
        return nodes.map((n) => {
          const tp = util.transformPoint(new Point(n.x - offset.x, n.y - offset.y), mat);
          return {x: tp.x, y: tp.y};
        });
      }
      return nodes.map((n) => ({x: n.x, y: n.y}));
    }
  }

  if (obj.canvas) {
    const mat = obj.calcTransformMatrix();
    const hw = (obj.width ?? 100) / 2;
    const hh = (obj.height ?? 100) / 2;
    return [
      util.transformPoint(new Point(-hw, -hh), mat),
      util.transformPoint(new Point(hw, -hh), mat),
      util.transformPoint(new Point(hw, hh), mat),
      util.transformPoint(new Point(-hw, hh), mat),
    ].map((p) => ({x: p.x, y: p.y}));
  }

  return [
    {x: left, y: top},
    {x: left + w, y: top},
    {x: left + w, y: top + h},
    {x: left, y: top + h},
  ];
}

function pointInPolygon2D(x: number, y: number, poly: Array<{x: number; y: number}>): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Exact geometric hit test in artboard coordinates for Shape Builder hover & freeform dragging.
 */
export function isPointInsideShape(obj: FabricObject, x: number, y: number): boolean {
  const mat = obj.calcTransformMatrix();
  const inv = util.invertTransform(mat);
  const local = util.transformPoint(new Point(x, y), inv);
  const w = obj.width ?? 0;
  const h = obj.height ?? 0;

  if (obj.type === 'rect') {
    return Math.abs(local.x) <= w / 2 + 2 && Math.abs(local.y) <= h / 2 + 2;
  }

  if (obj.type === 'circle' || obj.type === 'ellipse') {
    const rx = Math.max(1, w / 2 + 2);
    const ry = Math.max(1, h / 2 + 2);
    return (local.x * local.x) / (rx * rx) + (local.y * local.y) / (ry * ry) <= 1;
  }

  if (obj.type === 'path') {
    const contours = extractObjectContours(obj, 12);
    if (contours.length > 0) {
      return pointInContours({x, y}, contours);
    }
  }

  if (obj.type === 'polygon' || obj.type === 'path') {
    const poly = sampleObjectPolygon(obj, 48);
    if (poly.length >= 3) {
      return pointInPolygon2D(x, y, poly);
    }
  }

  return obj.containsPoint(new Point(x, y));
}

function clipPolygonAxisAligned(
  subject: Array<{x: number; y: number}>,
  clipRect: {minX: number; minY: number; maxX: number; maxY: number}
): Array<{x: number; y: number}> {
  let output = [...subject];
  const edges: Array<{
    inside: (p: {x: number; y: number}) => boolean;
    intersect: (a: {x: number; y: number}, b: {x: number; y: number}) => {x: number; y: number};
  }> = [
    {
      inside: (p) => p.x >= clipRect.minX,
      intersect: (a, b) => {
        const t = (clipRect.minX - a.x) / (b.x - a.x || 1e-6);
        return {x: clipRect.minX, y: a.y + t * (b.y - a.y)};
      },
    },
    {
      inside: (p) => p.x <= clipRect.maxX,
      intersect: (a, b) => {
        const t = (clipRect.maxX - a.x) / (b.x - a.x || 1e-6);
        return {x: clipRect.maxX, y: a.y + t * (b.y - a.y)};
      },
    },
    {
      inside: (p) => p.y >= clipRect.minY,
      intersect: (a, b) => {
        const t = (clipRect.minY - a.y) / (b.y - a.y || 1e-6);
        return {x: a.x + t * (b.x - a.x), y: clipRect.minY};
      },
    },
    {
      inside: (p) => p.y <= clipRect.maxY,
      intersect: (a, b) => {
        const t = (clipRect.maxY - a.y) / (b.y - a.y || 1e-6);
        return {x: a.x + t * (b.x - a.x), y: clipRect.maxY};
      },
    },
  ];

  for (const edge of edges) {
    const input = output;
    output = [];
    if (input.length === 0) break;
    let s = input[input.length - 1];
    for (const e of input) {
      if (edge.inside(e)) {
        if (!edge.inside(s)) output.push(edge.intersect(s, e));
        output.push(e);
      } else if (edge.inside(s)) {
        output.push(edge.intersect(s, e));
      }
      s = e;
    }
  }
  return output;
}

function polygonToPathD(pts: Array<{x: number; y: number}>): string {
  if (pts.length === 0) return '';
  return (
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ') + ' Z'
  );
}

export function computeBooleanPath(
  objA: FabricObject,
  objB: FabricObject,
  op: BooleanOp
): Path {
  const res = computeAdvancedBoolean([objA, objB], op);
  if (res.length > 0) {
    return res[0];
  }
  const polyA = sampleObjectPolygon(objA);
  const polyB = sampleObjectPolygon(objB);
  const dA = objectToSvgPathData(objA) || polygonToPathD(polyA);
  const dB = objectToSvgPathData(objB) || polygonToPathD(polyB);
  return new Path(`${dA} ${dB}`, {
    originX: 'left',
    originY: 'top',
    fill: objA.fill ?? '#8174D9',
    stroke: objA.stroke,
    strokeWidth: objA.strokeWidth,
    fillRule: op === 'exclude' || op === 'subtract' ? 'evenodd' : 'nonzero',
  });
}

export interface BezierAnchor {
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
}

export function buildCubicSvgPath(anchors: BezierAnchor[], closed: boolean): string {
  if (anchors.length === 0) return '';
  if (anchors.length === 1) return `M ${Math.round(anchors[0].x)} ${Math.round(anchors[0].y)}`;

  const parts: string[] = [`M ${Math.round(anchors[0].x)} ${Math.round(anchors[0].y)}`];
  const segmentCount = closed ? anchors.length : anchors.length - 1;

  for (let i = 0; i < segmentCount; i += 1) {
    const cur = anchors[i];
    const next = anchors[(i + 1) % anchors.length];
    const hasOut = cur.outX !== undefined && cur.outY !== undefined;
    const hasIn = next.inX !== undefined && next.inY !== undefined;

    if (hasOut || hasIn) {
      const cp1x = Math.round(cur.outX ?? cur.x);
      const cp1y = Math.round(cur.outY ?? cur.y);
      const cp2x = Math.round(next.inX ?? next.x);
      const cp2y = Math.round(next.inY ?? next.y);
      parts.push(`C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${Math.round(next.x)} ${Math.round(next.y)}`);
    } else {
      parts.push(`L ${Math.round(next.x)} ${Math.round(next.y)}`);
    }
  }

  if (closed) parts.push('Z');
  return parts.join(' ');
}

/**
 * Illustrator-style Curvature Tool spline generator (Catmull-Rom -> Cubic Bezier).
 */
export function buildSmoothCurvaturePath(
  points: Array<{x: number; y: number}>,
  closed = false,
  tension = 0.5
): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${Math.round(points[0].x)} ${Math.round(points[0].y)}`;
  if (points.length === 2) {
    return `M ${Math.round(points[0].x)} ${Math.round(points[0].y)} L ${Math.round(points[1].x)} ${Math.round(points[1].y)}${closed ? ' Z' : ''}`;
  }

  const parts: string[] = [`M ${Math.round(points[0].x)} ${Math.round(points[0].y)}`];
  const n = points.length;
  const segments = closed ? n : n - 1;

  for (let i = 0; i < segments; i += 1) {
    const p0 = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = points[i % n];
    const p2 = points[(i + 1) % n];
    const p3 = points[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];

    const cp1x = Math.round(p1.x + ((p2.x - p0.x) / 6) * tension * 2);
    const cp1y = Math.round(p1.y + ((p2.y - p0.y) / 6) * tension * 2);
    const cp2x = Math.round(p2.x - ((p3.x - p1.x) / 6) * tension * 2);
    const cp2y = Math.round(p2.y - ((p3.y - p1.y) / 6) * tension * 2);
    parts.push(`C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${Math.round(p2.x)} ${Math.round(p2.y)}`);
  }

  if (closed) parts.push('Z');
  return parts.join(' ');
}

function parseHexRgb(color: unknown): [number, number, number] | null {
  if (typeof color !== 'string') return null;
  const clean = color.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function lerpHex(hexA: unknown, hexB: unknown, t: number): string {
  const rgbA = parseHexRgb(hexA) ?? [129, 116, 217];
  const rgbB = parseHexRgb(hexB) ?? rgbA;
  const r = Math.round(rgbA[0] + (rgbB[0] - rgbA[0]) * t);
  const g = Math.round(rgbA[1] + (rgbB[1] - rgbA[1]) * t);
  const b = Math.round(rgbA[2] + (rgbB[2] - rgbA[2]) * t);
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export async function createBlendSteps(
  objA: FabricObject,
  objB: FabricObject,
  steps = 5
): Promise<FabricObject[]> {
  const count = Math.max(1, Math.min(24, steps));
  const created: FabricObject[] = [];
  const leftA = objA.left ?? 0;
  const topA = objA.top ?? 0;
  const leftB = objB.left ?? 0;
  const topB = objB.top ?? 0;
  const sxA = objA.scaleX ?? 1;
  const syA = objA.scaleY ?? 1;
  const sxB = objB.scaleX ?? 1;
  const syB = objB.scaleY ?? 1;
  const angA = objA.angle ?? 0;
  const angB = objB.angle ?? 0;
  const opA = objA.opacity ?? 1;
  const opB = objB.opacity ?? 1;

  for (let i = 1; i <= count; i += 1) {
    const t = i / (count + 1);
    const clone = await objA.clone();
    clone.set({
      left: leftA + (leftB - leftA) * t,
      top: topA + (topB - topA) * t,
      scaleX: sxA + (sxB - sxA) * t,
      scaleY: syA + (syB - syA) * t,
      angle: angA + (angB - angA) * t,
      opacity: opA + (opB - opA) * t,
      fill: typeof objA.fill === 'string' && typeof objB.fill === 'string' ? lerpHex(objA.fill, objB.fill, t) : objA.fill,
    });
    created.push(clone);
  }
  return created;
}

/**
 * Constrains shape/line drawing endpoints when Shift is held:
 * - Linear tools (`draw-line`, `draw-arrow`): snaps angle cleanly to 45° increments.
 * - Box/radial shapes: locks an exact 1:1 aspect ratio square from the anchor origin.
 */
export function constrainDrawEndpoint(
  startX: number,
  startY: number,
  curX: number,
  curY: number,
  shiftKey: boolean,
  isLinear = false
): {x: number; y: number; constrained: boolean} {
  if (!shiftKey) {
    return {x: curX, y: curY, constrained: false};
  }
  const dx = curX - startX;
  const dy = curY - startY;
  if (isLinear) {
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return {x: curX, y: curY, constrained: true};
    const angle = Math.atan2(dy, dx);
    const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    return {
      x: startX + len * Math.cos(snappedAngle),
      y: startY + len * Math.sin(snappedAngle),
      constrained: true,
    };
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: startX + (dx >= 0 ? side : -side),
    y: startY + (dy >= 0 ? side : -side),
    constrained: true,
  };
}

/**
 * Constrains object drag movement (including Shift + Alt + Drag copies) strictly along
 * Horizontal (0°), Vertical (90°), or 45° Diagonal axes relative to the drag origin.
 */
export function constrainAxisMove(
  dx: number,
  dy: number
): {dx: number; dy: number; axis: 'x' | 'y' | 'diag'} {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  // tan(67.5°) ≈ 2.4142 cleanly partitions 0°, 45°, and 90° octants
  if (ax >= ay * 2.4142) {
    return {dx, dy: 0, axis: 'x'};
  }
  if (ay >= ax * 2.4142) {
    return {dx: 0, dy, axis: 'y'};
  }
  const step = (ax + ay) * 0.5;
  return {
    dx: (dx >= 0 ? 1 : -1) * step,
    dy: (dy >= 0 ? 1 : -1) * step,
    axis: 'diag',
  };
}


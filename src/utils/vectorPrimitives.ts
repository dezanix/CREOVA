import {type FabricObject, Path, Point, Polygon, util} from 'fabric';
import type {CreovaShapePrimitive} from '../types/vector';
import {createRegularPolygonPoints, createStarPoints, fitPolygonPointsToBounds} from './vectorEngine';

type PrimitiveAugmented = FabricObject & {
  creovaId?: string;
  creovaName?: string;
  creovaComponentId?: string;
  creovaColorToken?: string;
  creovaArtboardId?: string;
  creovaConstraints?: unknown;
  creovaBlur?: number;
  creovaShapePrimitive?: CreovaShapePrimitive;
  creovaStrokeConfig?: unknown;
  creovaAppearance?: unknown;
  creovaEffects?: unknown;
  creovaLockAspect?: boolean;
};

/**
 * Generates clean SVG path data for an Arc / Pie / Ring Donut primitive.
 */
export function buildArcPathData(
  rx: number,
  ry: number,
  startAngleDeg: number,
  endAngleDeg: number,
  innerRadiusRatio = 0
): string {
  const safeRx = Math.max(8, rx);
  const safeRy = Math.max(8, ry);
  const ratio = Math.max(0, Math.min(0.92, innerRadiusRatio));

  let sweep = endAngleDeg - startAngleDeg;
  if (Math.abs(sweep) < 1) sweep = 270;
  if (Math.abs(sweep) >= 359.9) sweep = 359.5;

  const startRad = (startAngleDeg * Math.PI) / 180;
  const endRad = ((startAngleDeg + sweep) * Math.PI) / 180;
  const cx = safeRx;
  const cy = safeRy;

  const x1 = cx + safeRx * Math.cos(startRad);
  const y1 = cy + safeRy * Math.sin(startRad);
  const x2 = cx + safeRx * Math.cos(endRad);
  const y2 = cy + safeRy * Math.sin(endRad);
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;

  if (ratio <= 0.02) {
    // Pie wedge
    return [
      `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
      `L ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${safeRx.toFixed(2)} ${safeRy.toFixed(2)} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  // Ring / Donut Arc
  const irx = safeRx * ratio;
  const iry = safeRy * ratio;
  const ix2 = cx + irx * Math.cos(endRad);
  const iy2 = cy + iry * Math.sin(endRad);
  const ix1 = cx + irx * Math.cos(startRad);
  const iy1 = cy + iry * Math.sin(startRad);

  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${safeRx.toFixed(2)} ${safeRy.toFixed(2)} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
    `A ${irx.toFixed(2)} ${iry.toFixed(2)} 0 ${largeArc} ${sweepFlag ? 0 : 1} ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Generates a smooth Archimedean multi-turn vector Spiral SVG path string.
 */
export function buildSpiralPathData(
  outerRadius: number,
  turns = 3.25,
  innerRatio = 0.06
): string {
  const safeR = Math.max(12, outerRadius);
  const safeTurns = Math.max(1, Math.min(8, turns));
  const totalSteps = Math.max(24, Math.round(safeTurns * 20));
  const cx = safeR;
  const cy = safeR;
  const startR = safeR * Math.max(0, Math.min(0.4, innerRatio));

  const pts: Array<{x: number; y: number}> = [];
  for (let i = 0; i <= totalSteps; i += 1) {
    const t = i / totalSteps;
    const angle = t * safeTurns * Math.PI * 2 - Math.PI / 2;
    const r = startR + (safeR - startR) * t;
    pts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }

  // Smooth Catmull-Rom cubic Bezier segments
  const parts: string[] = [`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    parts.push(
      `C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
    );
  }
  return parts.join(' ');
}

/**
 * Rebuilds a parameterized vector primitive in place on canvas while preserving
 * world center, scale/rotation, styling, and all `creova*` metadata.
 */
export function rebuildPrimitiveObject(
  obj: FabricObject,
  nextPrimitive: CreovaShapePrimitive
): FabricObject {
  const center = obj.canvas ? obj.getCenterPoint() : new Point(obj.left ?? 0, obj.top ?? 0);
  const src = obj as PrimitiveAugmented;

  let nextObj: FabricObject;
  if (nextPrimitive.kind === 'polygon') {
    const pts = fitPolygonPointsToBounds(
      createRegularPolygonPoints(nextPrimitive.sides, nextPrimitive.radius),
      nextPrimitive.radius * 2,
      nextPrimitive.radius * 2
    );
    nextObj = new Polygon(pts, {
      originX: 'left',
      originY: 'top',
      fill: obj.fill,
      stroke: obj.stroke,
      strokeWidth: obj.strokeWidth,
      strokeDashArray: obj.strokeDashArray,
      strokeLineCap: obj.strokeLineCap,
      strokeLineJoin: obj.strokeLineJoin,
      opacity: obj.opacity,
      angle: obj.angle,
      scaleX: obj.scaleX,
      scaleY: obj.scaleY,
      shadow: obj.shadow,
      globalCompositeOperation: obj.globalCompositeOperation,
      clipPath: obj.clipPath,
    });
  } else if (nextPrimitive.kind === 'star') {
    const pts = createStarPoints(
      nextPrimitive.points,
      nextPrimitive.outerRadius,
      Math.max(4, nextPrimitive.outerRadius * nextPrimitive.innerRatio)
    );
    nextObj = new Polygon(pts, {
      originX: 'left',
      originY: 'top',
      fill: obj.fill,
      stroke: obj.stroke,
      strokeWidth: obj.strokeWidth,
      strokeDashArray: obj.strokeDashArray,
      strokeLineCap: obj.strokeLineCap,
      strokeLineJoin: obj.strokeLineJoin,
      opacity: obj.opacity,
      angle: obj.angle,
      scaleX: obj.scaleX,
      scaleY: obj.scaleY,
      shadow: obj.shadow,
      globalCompositeOperation: obj.globalCompositeOperation,
      clipPath: obj.clipPath,
    });
  } else if (nextPrimitive.kind === 'arc') {
    const d = buildArcPathData(
      nextPrimitive.rx,
      nextPrimitive.ry,
      nextPrimitive.startAngle,
      nextPrimitive.endAngle,
      nextPrimitive.innerRadiusRatio
    );
    nextObj = new Path(d, {
      originX: 'left',
      originY: 'top',
      fill: obj.fill || '#8174D9',
      stroke: obj.stroke,
      strokeWidth: obj.strokeWidth,
      strokeDashArray: obj.strokeDashArray,
      strokeLineCap: obj.strokeLineCap,
      strokeLineJoin: obj.strokeLineJoin,
      opacity: obj.opacity,
      angle: obj.angle,
      scaleX: obj.scaleX,
      scaleY: obj.scaleY,
      shadow: obj.shadow,
      globalCompositeOperation: obj.globalCompositeOperation,
      clipPath: obj.clipPath,
    });
  } else if (nextPrimitive.kind === 'spiral') {
    const d = buildSpiralPathData(
      nextPrimitive.radius,
      nextPrimitive.turns,
      nextPrimitive.innerRatio
    );
    nextObj = new Path(d, {
      originX: 'left',
      originY: 'top',
      fill: '',
      stroke: obj.stroke || '#343746',
      strokeWidth: Math.max(2, obj.strokeWidth ?? 4),
      strokeDashArray: obj.strokeDashArray,
      strokeLineCap: 'round',
      strokeLineJoin: 'round',
      opacity: obj.opacity,
      angle: obj.angle,
      scaleX: obj.scaleX,
      scaleY: obj.scaleY,
      shadow: obj.shadow,
      globalCompositeOperation: obj.globalCompositeOperation,
      clipPath: obj.clipPath,
    });
  } else {
    return obj;
  }

  const dst = nextObj as PrimitiveAugmented;
  dst.creovaId = src.creovaId;
  dst.creovaName = src.creovaName;
  dst.creovaComponentId = src.creovaComponentId;
  dst.creovaColorToken = src.creovaColorToken;
  dst.creovaArtboardId = src.creovaArtboardId;
  dst.creovaConstraints = src.creovaConstraints;
  dst.creovaBlur = src.creovaBlur;
  dst.creovaStrokeConfig = src.creovaStrokeConfig;
  dst.creovaAppearance = src.creovaAppearance;
  dst.creovaEffects = src.creovaEffects;
  dst.creovaLockAspect = src.creovaLockAspect;
  dst.creovaShapePrimitive = nextPrimitive;

  nextObj.setPositionByOrigin(center, 'center', 'center');
  nextObj.setCoords();
  return nextObj;
}

/**
 * Computes normalized bounding path coordinates for an array of polyline points.
 */
export function buildPolylinePathData(
  pts: Array<{x: number; y: number}>,
  closed = false
): string {
  if (pts.length === 0) return '';
  const body = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');
  return closed && pts.length >= 3 ? `${body} Z` : body;
}

export function transformObjectLocalPointToWorld(
  obj: FabricObject,
  lx: number,
  ly: number
): {x: number; y: number} {
  const mat = obj.calcTransformMatrix();
  const off = (obj as unknown as {pathOffset?: {x: number; y: number}}).pathOffset ?? {x: 0, y: 0};
  const pt = util.transformPoint(new Point(lx - off.x, ly - off.y), mat);
  return {x: pt.x, y: pt.y};
}

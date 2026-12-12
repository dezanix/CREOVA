import {
  type Canvas,
  type FabricObject,
  Gradient,
  Path,
  Pattern,
  Point,
  Shadow,
  util,
} from 'fabric';
import type {
  ArrowheadKind,
  CreovaAppearance,
  CreovaEffectsConfig,
  CreovaStrokeConfig,
  EffectPresetDefinition,
  FillLayerItem,
  GradientStopItem,
  StrokeAlign,
  StrokeProfileKind,
} from '../types/vector';
import {extractObjectContours, flattenSvgPathToContours, type Pt} from './booleanEngine';
import {objectToSvgPathData} from './vectorEngine';
import {
  parsePathToSubpaths,
  preservePathWorldTransform,
  serializeSubpathsToPathData,
  type VectorSubpath,
} from './vectorNodeModel';

type AppearanceAugmented = FabricObject & {
  creovaId?: string;
  creovaName?: string;
  creovaArtboardId?: string;
  creovaStrokeConfig?: CreovaStrokeConfig;
  creovaAppearance?: CreovaAppearance;
  creovaEffects?: CreovaEffectsConfig;
  creovaBlur?: number;
};

export const DEFAULT_STROKE_CONFIG: CreovaStrokeConfig = {
  align: 'center',
  miterLimit: 4,
  startArrow: 'none',
  endArrow: 'none',
  widthProfile: 'uniform',
  opacity: 1,
};

export const DEFAULT_EFFECTS_CONFIG: CreovaEffectsConfig = {
  layerBlur: 0,
};

export const VECTOR_EFFECT_PRESETS: EffectPresetDefinition[] = [
  {
    id: 'preset-emboss',
    name: 'Soft Emboss',
    effects: {
      dropShadow: {enabled: true, color: 'rgba(52,55,70,0.24)', blur: 18, offsetX: 6, offsetY: 8},
      innerShadow: {enabled: true, color: 'rgba(255,255,255,0.65)', blur: 10, offsetX: -3, offsetY: -3},
      layerBlur: 0,
    },
  },
  {
    id: 'preset-neon',
    name: 'Neon Halo',
    effects: {
      dropShadow: {enabled: true, color: 'rgba(129,116,217,0.85)', blur: 28, offsetX: 0, offsetY: 0},
      layerBlur: 0,
    },
  },
  {
    id: 'preset-editorial',
    name: 'Editorial Offset',
    effects: {
      dropShadow: {enabled: true, color: '#343746', blur: 0, offsetX: 6, offsetY: 6},
      layerBlur: 0,
    },
  },
  {
    id: 'preset-echo',
    name: 'Transform Echo',
    effects: {
      layerBlur: 0,
      transformEffect: {enabled: true, copies: 3, offsetX: 10, offsetY: 10, scale: 0.94, rotate: 4},
    },
  },
];

function hexToRgba(hexOrColor: string, opacity: number): string {
  if (opacity >= 0.999) return hexOrColor;
  const clean = hexOrColor.trim();
  if (clean.startsWith('#')) {
    const raw = clean.slice(1);
    const full =
      raw.length === 3
        ? raw
            .split('')
            .map((c) => c + c)
            .join('')
        : raw.slice(0, 6);
    if (/^[0-9a-fA-F]{6}$/.test(full)) {
      const r = parseInt(full.slice(0, 2), 16);
      const g = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${opacity.toFixed(2)})`;
    }
  }
  return hexOrColor;
}

/**
 * Generates an offscreen Canvas Pattern for Conic (Angular) Gradients.
 */
export function buildConicGradientPattern(
  w: number,
  h: number,
  stops: GradientStopItem[],
  angleDeg = 0
): Pattern | string {
  const size = Math.max(64, Math.min(512, Math.round(Math.max(w, h))));
  if (typeof document === 'undefined') {
    return stops[0]?.color ?? '#8174D9';
  }
  const el = document.createElement('canvas');
  el.width = size;
  el.height = size;
  const ctx = el.getContext('2d');
  if (!ctx) return stops[0]?.color ?? '#8174D9';

  const startRad = ((angleDeg - 90) * Math.PI) / 180;
  if (typeof ctx.createConicGradient === 'function') {
    const grad = ctx.createConicGradient(startRad, size / 2, size / 2);
    stops.forEach((s) => {
      grad.addColorStop(Math.max(0, Math.min(1, s.offset)), hexToRgba(s.color, s.opacity));
    });
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    stops.forEach((s) => grad.addColorStop(Math.max(0, Math.min(1, s.offset)), hexToRgba(s.color, s.opacity)));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return new Pattern({source: el, repeat: 'no-repeat'});
}

/**
 * Generates an offscreen Canvas Pattern for repeatable vector pattern fills.
 */
export function buildVectorPatternFill(
  kind: 'dots' | 'stripes' | 'grid' | 'chevron',
  color = '#8174D9',
  scale = 1
): Pattern | string {
  if (typeof document === 'undefined') return color;
  const unit = Math.max(10, Math.round(18 * scale));
  const el = document.createElement('canvas');
  el.width = unit;
  el.height = unit;
  const ctx = el.getContext('2d');
  if (!ctx) return color;

  ctx.clearRect(0, 0, unit, unit);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, 2 * scale);

  if (kind === 'dots') {
    ctx.beginPath();
    ctx.arc(unit / 2, unit / 2, Math.max(2, unit * 0.2), 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'stripes') {
    ctx.beginPath();
    ctx.moveTo(-unit / 2, unit);
    ctx.lineTo(unit, -unit / 2);
    ctx.moveTo(0, unit * 1.5);
    ctx.lineTo(unit * 1.5, 0);
    ctx.stroke();
  } else if (kind === 'grid') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(unit, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, unit);
    ctx.stroke();
  } else if (kind === 'chevron') {
    ctx.beginPath();
    ctx.moveTo(0, unit * 0.7);
    ctx.lineTo(unit / 2, unit * 0.25);
    ctx.lineTo(unit, unit * 0.7);
    ctx.stroke();
  }

  return new Pattern({source: el, repeat: 'repeat'});
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [129, 116, 217];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

/**
 * Generates an interactive 2x2 Coons Bilinear Mesh Gradient Fabric Pattern.
 */
export function buildMeshGradientPattern(
  w: number,
  h: number,
  colors: [string, string, string, string]
): Pattern | string {
  if (typeof document === 'undefined') return colors[0];
  const size = Math.max(48, Math.min(180, Math.round(Math.max(w, h) * 0.5)));
  const el = document.createElement('canvas');
  el.width = size;
  el.height = size;
  const ctx = el.getContext('2d');
  if (!ctx) return colors[0];

  const c00 = parseHexRgb(colors[0]);
  const c10 = parseHexRgb(colors[1]);
  const c01 = parseHexRgb(colors[2]);
  const c11 = parseHexRgb(colors[3]);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y += 1) {
    const ty = y / Math.max(1, size - 1);
    for (let x = 0; x < size; x += 1) {
      const tx = x / Math.max(1, size - 1);
      const idx = (y * size + x) * 4;
      for (let ch = 0; ch < 3; ch += 1) {
        const top = c00[ch] + (c10[ch] - c00[ch]) * tx;
        const bot = c01[ch] + (c11[ch] - c01[ch]) * tx;
        data[idx + ch] = Math.round(top + (bot - top) * ty);
      }
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new Pattern({source: el, repeat: 'no-repeat'});
}

/**
 * Converts a FillLayerItem into a Fabric fill value (string | Gradient | Pattern).
 */
export function resolveFillLayerValue(
  obj: FabricObject,
  layer: FillLayerItem
): string | Gradient<'linear'> | Gradient<'radial'> | Pattern {
  if (!layer.visible || layer.kind === 'none') return '';
  const ow = Math.max(20, obj.width ?? 160);
  const oh = Math.max(20, obj.height ?? 160);

  if (layer.kind === 'solid') {
    return hexToRgba(layer.color ?? '#8174D9', layer.opacity);
  }
  if (layer.kind === 'linear' && layer.gradient) {
    const angle = layer.gradient.angle ?? 135;
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (ow / 2);
    const dy = Math.sin(rad) * (oh / 2);
    return new Gradient({
      type: 'linear',
      coords: {
        x1: ow / 2 - dx,
        y1: oh / 2 - dy,
        x2: ow / 2 + dx,
        y2: oh / 2 + dy,
      },
      colorStops: layer.gradient.stops.map((s) => ({
        offset: s.offset,
        color: hexToRgba(s.color, s.opacity * layer.opacity),
      })),
    });
  }
  if (layer.kind === 'radial' && layer.gradient) {
    const cx = (layer.gradient.cx ?? 0.5) * ow;
    const cy = (layer.gradient.cy ?? 0.5) * oh;
    return new Gradient({
      type: 'radial',
      coords: {
        x1: cx,
        y1: cy,
        r1: 4,
        x2: cx,
        y2: cy,
        r2: Math.max(ow, oh) * 0.58,
      },
      colorStops: layer.gradient.stops.map((s) => ({
        offset: s.offset,
        color: hexToRgba(s.color, s.opacity * layer.opacity),
      })),
    });
  }
  if (layer.kind === 'conic' && layer.gradient) {
    return buildConicGradientPattern(ow, oh, layer.gradient.stops, layer.gradient.angle);
  }
  if (layer.kind === 'pattern') {
    return buildVectorPatternFill(
      layer.patternKind ?? 'dots',
      hexToRgba(layer.patternColor ?? '#8174D9', layer.opacity),
      layer.patternScale ?? 1
    );
  }
  if (layer.kind === 'mesh') {
    return buildMeshGradientPattern(
      ow,
      oh,
      layer.meshColors ?? ['#8174D9', '#C9E5FF', '#FFD0E4', '#10B981']
    );
  }
  return layer.color ?? '#8174D9';
}

/**
 * Offsets a closed polygon ring (`delta > 0` expands outward; `delta < 0` shrinks inward)
 * with proper miter/round/bevel join handling.
 */
function offsetClosedRing(
  ring: Pt[],
  delta: number,
  join: 'miter' | 'round' | 'bevel' = 'miter',
  miterLimit = 4
): Pt[] {
  const n = ring.length;
  if (n < 3 || Math.abs(delta) < 0.05) return ring;

  // Ensure positive shoelace area (CW in Y-down screen space) so outward normal is consistent
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    area += a.x * b.y - b.x * a.y;
  }
  const orient = area >= 0 ? 1 : -1;

  const out: Pt[] = [];
  for (let i = 0; i < n; i += 1) {
    const pPrev = ring[(i - 1 + n) % n];
    const pCurr = ring[i];
    const pNext = ring[(i + 1) % n];

    const dx1 = pCurr.x - pPrev.x;
    const dy1 = pCurr.y - pPrev.y;
    const len1 = Math.hypot(dx1, dy1) || 1;
    // Outward normal for CW Y-down ring: (dy, -dx) normalized * orient
    const n1 = {x: (dy1 / len1) * orient, y: (-dx1 / len1) * orient};

    const dx2 = pNext.x - pCurr.x;
    const dy2 = pNext.y - pCurr.y;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const n2 = {x: (dy2 / len2) * orient, y: (-dx2 / len2) * orient};

    const p1 = {x: pCurr.x + n1.x * delta, y: pCurr.y + n1.y * delta};
    const p2 = {x: pCurr.x + n2.x * delta, y: pCurr.y + n2.y * delta};

    const bx = n1.x + n2.x;
    const by = n1.y + n2.y;
    const bLenSq = bx * bx + by * by;
    if (bLenSq < 1e-4) {
      out.push(p1);
      continue;
    }

    const cross = dx1 * dy2 - dy1 * dx2;
    const isOuterCorner = cross * orient * delta > 0;
    const sinHalf = Math.sqrt(bLenSq) / 2;
    const miterRatio = 1 / Math.max(0.08, sinHalf);

    if (isOuterCorner && join === 'bevel') {
      out.push(p1, p2);
    } else if (isOuterCorner && join === 'round') {
      const aStart = Math.atan2(n1.y * Math.sign(delta), n1.x * Math.sign(delta));
      let aEnd = Math.atan2(n2.y * Math.sign(delta), n2.x * Math.sign(delta));
      if (aEnd - aStart > Math.PI) aEnd -= Math.PI * 2;
      if (aEnd - aStart < -Math.PI) aEnd += Math.PI * 2;
      const steps = 4;
      for (let s = 0; s <= steps; s += 1) {
        const a = aStart + ((aEnd - aStart) * s) / steps;
        out.push({
          x: pCurr.x + Math.cos(a) * Math.abs(delta),
          y: pCurr.y + Math.sin(a) * Math.abs(delta),
        });
      }
    } else if (miterRatio > miterLimit) {
      out.push(p1, p2);
    } else {
      const scale = delta / (bLenSq * 0.5);
      out.push({
        x: pCurr.x + bx * scale,
        y: pCurr.y + by * scale,
      });
    }
  }
  return out;
}

/**
 * Generates an inset or outset Offset Path object cleanly from any selected Fabric vector object.
 */
export function createOffsetPathObject(
  obj: FabricObject,
  offsetPx: number,
  join: 'miter' | 'round' | 'bevel' = 'round',
  miterLimit = 4
): Path | null {
  const contours = extractObjectContours(obj, 18);
  if (contours.length === 0) return null;

  const dParts: string[] = [];
  for (const ring of contours) {
    const offsetRing = offsetClosedRing(ring, offsetPx, join, miterLimit);
    if (offsetRing.length >= 3) {
      dParts.push(
        offsetRing
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
          .join(' ') + ' Z'
      );
    }
  }
  if (dParts.length === 0) return null;

  return new Path(dParts.join(' '), {
    originX: 'left',
    originY: 'top',
    fill: offsetPx >= 0 ? obj.fill || '#8174D9' : '#FFFFFF',
    stroke: obj.stroke,
    strokeWidth: obj.strokeWidth,
    opacity: obj.opacity,
    fillRule: 'evenodd',
  });
}

function buildWidthProfileEnvelope(
  pts: Pt[],
  baseWidth: number,
  profile: StrokeProfileKind,
  cap: 'butt' | 'round' | 'square'
): {d: string} | null {
  if (pts.length < 2 || baseWidth <= 0) return null;

  const profileFactor = (t: number) => {
    if (profile === 'taper-both') return Math.max(0.08, Math.sin(t * Math.PI));
    if (profile === 'taper-end') return Math.max(0.06, 1 - t * 0.92);
    if (profile === 'callout-bulge') return 0.45 + 0.85 * Math.sin(t * Math.PI);
    return 1;
  };

  const leftSide: Pt[] = [];
  const rightSide: Pt[] = [];

  for (let i = 0; i < pts.length; i += 1) {
    const pPrev = pts[Math.max(0, i - 1)];
    const pCurr = pts[i];
    const pNext = pts[Math.min(pts.length - 1, i + 1)];
    const dx = pNext.x - pPrev.x;
    const dy = pNext.y - pPrev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const t = i / Math.max(1, pts.length - 1);
    const halfW = (baseWidth * 0.5) * profileFactor(t);

    leftSide.push({x: pCurr.x + nx * halfW, y: pCurr.y + ny * halfW});
    rightSide.push({x: pCurr.x - nx * halfW, y: pCurr.y - ny * halfW});
  }

  // Optional Square cap extension
  if (cap === 'square' && pts.length >= 2) {
    const hw = baseWidth * 0.5;
    const sDx = pts[1].x - pts[0].x;
    const sDy = pts[1].y - pts[0].y;
    const sLen = Math.hypot(sDx, sDy) || 1;
    leftSide[0] = {x: leftSide[0].x - (sDx / sLen) * hw, y: leftSide[0].y - (sDy / sLen) * hw};
    rightSide[0] = {x: rightSide[0].x - (sDx / sLen) * hw, y: rightSide[0].y - (sDy / sLen) * hw};

    const eDx = pts[pts.length - 1].x - pts[pts.length - 2].x;
    const eDy = pts[pts.length - 1].y - pts[pts.length - 2].y;
    const eLen = Math.hypot(eDx, eDy) || 1;
    const last = leftSide.length - 1;
    leftSide[last] = {x: leftSide[last].x + (eDx / eLen) * hw, y: leftSide[last].y + (eDy / eLen) * hw};
    rightSide[last] = {x: rightSide[last].x + (eDx / eLen) * hw, y: rightSide[last].y + (eDy / eLen) * hw};
  }

  const combined = [...leftSide, ...rightSide.reverse()];
  const d =
    combined
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') + ' Z';
  return {d};
}

/**
 * Generates clean SVG polygon path for an arrowhead marker tip.
 */
export function buildArrowheadPath(
  tip: Pt,
  dirX: number,
  dirY: number,
  kind: ArrowheadKind,
  strokeW: number
): string {
  if (kind === 'none') return '';
  const size = Math.max(9, strokeW * 3.1);
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;
  const px = -uy;
  const py = ux;

  if (kind === 'circle') {
    const r = size * 0.36;
    const cx = tip.x;
    const cy = tip.y;
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
  }
  if (kind === 'diamond') {
    const b = {x: tip.x - ux * size, y: tip.y - uy * size};
    const m = {x: tip.x - ux * (size * 0.5), y: tip.y - uy * (size * 0.5)};
    const s1 = {x: m.x + px * (size * 0.42), y: m.y + py * (size * 0.42)};
    const s2 = {x: m.x - px * (size * 0.42), y: m.y - py * (size * 0.42)};
    return `M ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${s1.x.toFixed(2)} ${s1.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)} L ${s2.x.toFixed(2)} ${s2.y.toFixed(2)} Z`;
  }
  if (kind === 'stealth') {
    const b1 = {x: tip.x - ux * size + px * (size * 0.48), y: tip.y - uy * size + py * (size * 0.48)};
    const notch = {x: tip.x - ux * (size * 0.68), y: tip.y - uy * (size * 0.68)};
    const b2 = {x: tip.x - ux * size - px * (size * 0.48), y: tip.y - uy * size - py * (size * 0.48)};
    return `M ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${b1.x.toFixed(2)} ${b1.y.toFixed(2)} L ${notch.x.toFixed(2)} ${notch.y.toFixed(2)} L ${b2.x.toFixed(2)} ${b2.y.toFixed(2)} Z`;
  }
  // triangle
  const b1 = {x: tip.x - ux * size + px * (size * 0.48), y: tip.y - uy * size + py * (size * 0.48)};
  const b2 = {x: tip.x - ux * size - px * (size * 0.48), y: tip.y - uy * size - py * (size * 0.48)};
  return `M ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${b1.x.toFixed(2)} ${b1.y.toFixed(2)} L ${b2.x.toFixed(2)} ${b2.y.toFixed(2)} Z`;
}

/**
 * Expands an object's stroke (including Align Inside/Center/Outside, Miter/Round/Bevel,
 * Width Profiles, and Start/End Arrowheads) into a standalone editable vector Path!
 */
export function expandStrokeToEditablePath(obj: FabricObject): Path | null {
  const sw = Math.max(1, (obj.strokeWidth ?? 2) * Math.max(obj.scaleX ?? 1, obj.scaleY ?? 1));
  const aug = obj as AppearanceAugmented;
  const strokeCfg = aug.creovaStrokeConfig ?? DEFAULT_STROKE_CONFIG;
  const strokeColor =
    typeof obj.stroke === 'string' && obj.stroke
      ? obj.stroke
      : typeof obj.fill === 'string' && obj.fill
      ? obj.fill
      : '#343746';

  const dRaw = objectToSvgPathData(obj);
  if (!dRaw && obj.type !== 'line') return null;

  const isClosed =
    Boolean(dRaw && /z/i.test(dRaw)) ||
    obj.type === 'rect' ||
    obj.type === 'circle' ||
    obj.type === 'ellipse' ||
    obj.type === 'polygon';
  const parts: string[] = [];

  if (isClosed && strokeCfg.widthProfile === 'uniform') {
    const contours = extractObjectContours(obj, 18);
    const join = (obj.strokeLineJoin as 'miter' | 'round' | 'bevel') || 'miter';
    const miter = obj.strokeMiterLimit ?? strokeCfg.miterLimit ?? 4;

    const deltaOuter =
      strokeCfg.align === 'inside'
        ? 0
        : strokeCfg.align === 'outside'
        ? sw
        : sw * 0.5;
    const deltaInner =
      strokeCfg.align === 'inside'
        ? -sw
        : strokeCfg.align === 'outside'
        ? 0
        : -sw * 0.5;

    for (const ring of contours) {
      const outer = deltaOuter === 0 ? ring : offsetClosedRing(ring, deltaOuter, join, miter);
      const inner = deltaInner === 0 ? ring : offsetClosedRing(ring, deltaInner, join, miter);
      if (outer.length >= 3) {
        parts.push(
          outer.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + ' Z'
        );
      }
      if (inner.length >= 3) {
        parts.push(
          [...inner]
            .reverse()
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
            .join(' ') + ' Z'
        );
      }
    }
  } else {
    // Open path or variable-width profile stroke
    const contours = dRaw
      ? flattenSvgPathToContours(dRaw.replace(/[zZ]/g, ''), 18)
      : [];
    // Fallback open polyline extraction if path has no Z
    let samplePts: Pt[] = contours[0] ?? [];
    if (samplePts.length < 2 && obj.type === 'path') {
      const subs = parsePathToSubpaths(obj as Path);
      if (subs[0]?.anchors.length >= 2) {
        const mat = obj.calcTransformMatrix();
        const off = (obj as Path).pathOffset ?? {x: 0, y: 0};
        const anchors = subs[0].anchors;
        samplePts = [];
        for (let i = 0; i < anchors.length - 1; i += 1) {
          const a1 = anchors[i];
          const a2 = anchors[i + 1];
          const steps = 12;
          for (let s = i === 0 ? 0 : 1; s <= steps; s += 1) {
            const t = s / steps;
            const u = 1 - t;
            const lx =
              u * u * u * a1.x +
              3 * u * u * t * (a1.outX ?? a1.x) +
              3 * u * t * t * (a2.inX ?? a2.x) +
              t * t * t * a2.x;
            const ly =
              u * u * u * a1.y +
              3 * u * u * t * (a1.outY ?? a1.y) +
              3 * u * t * t * (a2.inY ?? a2.y) +
              t * t * t * a2.y;
            const wp = util.transformPoint(new Point(lx - off.x, ly - off.y), mat);
            samplePts.push({x: wp.x, y: wp.y});
          }
        }
      }
    } else if (samplePts.length < 2 && obj.type === 'line') {
      const mat = obj.calcTransformMatrix();
      const l = obj as unknown as {x1: number; y1: number; x2: number; y2: number};
      const hw = ((l.x2 ?? 0) - (l.x1 ?? 0)) / 2;
      const hh = ((l.y2 ?? 0) - (l.y1 ?? 0)) / 2;
      const p1 = util.transformPoint(new Point(-hw, -hh), mat);
      const p2 = util.transformPoint(new Point(hw, hh), mat);
      samplePts = [{x: p1.x, y: p1.y}, {x: p2.x, y: p2.y}];
    }

    if (samplePts.length >= 2) {
      const cap = (obj.strokeLineCap as 'butt' | 'round' | 'square') || 'butt';
      const env = buildWidthProfileEnvelope(samplePts, sw, strokeCfg.widthProfile, cap);
      if (env) parts.push(env.d);
      if (strokeCfg.startArrow !== 'none') {
        const sDir = {x: samplePts[0].x - samplePts[1].x, y: samplePts[0].y - samplePts[1].y};
        parts.push(buildArrowheadPath(samplePts[0], sDir.x, sDir.y, strokeCfg.startArrow, sw));
      }
      if (strokeCfg.endArrow !== 'none') {
        const n = samplePts.length;
        const eDir = {x: samplePts[n - 1].x - samplePts[n - 2].x, y: samplePts[n - 1].y - samplePts[n - 2].y};
        parts.push(buildArrowheadPath(samplePts[n - 1], eDir.x, eDir.y, strokeCfg.endArrow, sw));
      }
    }
  }

  if (parts.length === 0) return null;
  return new Path(parts.filter(Boolean).join(' '), {
    originX: 'left',
    originY: 'top',
    fill: strokeColor,
    stroke: '',
    strokeWidth: 0,
    fillRule: 'evenodd',
    opacity: (obj.opacity ?? 1) * (strokeCfg.opacity ?? 1),
  });
}

function perpDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

function rdpFilter(pts: Pt[], tol: number): Pt[] {
  if (pts.length <= 2) return pts;
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > tol) {
    const left = rdpFilter(pts.slice(0, idx + 1), tol);
    const right = rdpFilter(pts.slice(idx), tol);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[pts.length - 1]];
}

/**
 * Simplifies anchor nodes of a Path using Ramer-Douglas-Peucker (`tolerance` px) cleanly.
 */
export function simplifyPathObject(pathObj: Path, tolerance = 6): Path {
  const subpaths = parsePathToSubpaths(pathObj);
  const nextSubs: VectorSubpath[] = subpaths.map((sp) => {
    if (sp.anchors.length <= 3) return sp;
    const pts = sp.anchors.map((a) => ({x: a.x, y: a.y}));
    const reduced = rdpFilter(pts, tolerance);
    const minKeep = sp.closed ? 3 : 2;
    const finalPts = reduced.length >= minKeep ? reduced : pts;
    return {
      closed: sp.closed,
      anchors: finalPts.map((p, i) => ({
        id: `simp-${i}`,
        x: p.x,
        y: p.y,
        mode: 'corner',
      })),
    };
  });
  const {d} = serializeSubpathsToPathData(nextSubs);
  const next = new Path(d, {
    originX: 'left',
    originY: 'top',
  });
  preservePathWorldTransform(pathObj, next);
  return next;
}

/**
 * Smooths all sharp anchor corners on a Path into continuous Catmull-Rom cubic curves.
 */
export function smoothPathObject(pathObj: Path, tension = 0.5): Path {
  const subpaths = parsePathToSubpaths(pathObj);
  const nextSubs: VectorSubpath[] = subpaths.map((sp) => {
    const n = sp.anchors.length;
    if (n < 3) return sp;
    const anchors = sp.anchors.map((a, i) => {
      const pPrev = sp.anchors[sp.closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const pNext = sp.anchors[sp.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const tx = ((pNext.x - pPrev.x) / 6) * tension * 2;
      const ty = ((pNext.y - pPrev.y) / 6) * tension * 2;
      return {
        ...a,
        inX: !sp.closed && i === 0 ? undefined : a.x - tx,
        inY: !sp.closed && i === 0 ? undefined : a.y - ty,
        outX: !sp.closed && i === n - 1 ? undefined : a.x + tx,
        outY: !sp.closed && i === n - 1 ? undefined : a.y + ty,
        mode: 'symmetric' as const,
      };
    });
    return {...sp, anchors};
  });
  const {d, nodeModes} = serializeSubpathsToPathData(nextSubs);
  const res = new Path(d, {
    originX: 'left',
    originY: 'top',
  });
  (res as unknown as {creovaNodeTypes?: unknown}).creovaNodeTypes = nodeModes;
  preservePathWorldTransform(pathObj, res);
  return res;
}

/**
 * Renders non-destructive extra Appearance layers (additional fills/strokes, inside/outside
 * strokes, arrowheads, inner shadows, and transform effect echoes) directly inside canvas `after:render`.
 */
export function drawVectorAppearanceAndEffectsOverlay(
  ctx: CanvasRenderingContext2D,
  canvas: Canvas
): void {
  const vpt = canvas.viewportTransform;
  if (!vpt) return;
  const objs = canvas.getObjects();
  if (objs.length === 0) return;

  ctx.save();
  ctx.transform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);

  for (const obj of objs) {
    if (obj.visible === false) continue;
    const aug = obj as AppearanceAugmented;
    const app = aug.creovaAppearance;
    const eff = aug.creovaEffects;
    const scfg = aug.creovaStrokeConfig;

    // 1. Extra Transform Effect Echo Copies (non-destructive)
    if (eff?.transformEffect?.enabled && eff.transformEffect.copies > 0) {
      const te = eff.transformEffect;
      const mat = obj.calcTransformMatrix();
      const d = objectToSvgPathData(obj);
      if (d) {
        const path2d = typeof Path2D !== 'undefined' ? new Path2D(d) : null;
        if (path2d) {
          const center = obj.getCenterPoint();
          for (let i = te.copies; i >= 1; i -= 1) {
            ctx.save();
            ctx.globalAlpha = Math.max(0.12, (obj.opacity ?? 1) * (1 - i / (te.copies + 1.4)));
            ctx.translate(center.x + te.offsetX * i, center.y + te.offsetY * i);
            ctx.rotate(((te.rotate * i) * Math.PI) / 180);
            const s = Math.pow(te.scale || 1, i);
            ctx.scale(s, s);
            ctx.translate(-center.x, -center.y);
            ctx.fillStyle = typeof obj.fill === 'string' && obj.fill ? obj.fill : '#8174D9';
            ctx.fill(path2d, 'evenodd');
            ctx.restore();
          }
          void mat;
        }
      }
    }

    // 2. Extra Appearance Fill Layers (index >= 1) and Extra Stroke Layers (index >= 1)
    if (app && ((app.fills && app.fills.length > 1) || (app.strokes && app.strokes.length > 1))) {
      const d = objectToSvgPathData(obj);
      if (d && typeof Path2D !== 'undefined') {
        const path2d = new Path2D(d);
        for (let i = 1; i < (app.fills?.length ?? 0); i += 1) {
          const fl = app.fills[i];
          if (!fl.visible || fl.kind === 'none') continue;
          ctx.save();
          ctx.globalAlpha = (obj.opacity ?? 1) * fl.opacity;
          if (fl.blendMode) ctx.globalCompositeOperation = fl.blendMode as GlobalCompositeOperation;
          ctx.fillStyle = fl.color ?? '#EC4899';
          ctx.fill(path2d, 'evenodd');
          ctx.restore();
        }
        for (let i = 1; i < (app.strokes?.length ?? 0); i += 1) {
          const st = app.strokes[i];
          if (!st.visible || st.width <= 0) continue;
          ctx.save();
          ctx.globalAlpha = (obj.opacity ?? 1) * st.opacity;
          ctx.strokeStyle = st.color;
          ctx.lineWidth = st.width;
          if (st.dashArray?.length) ctx.setLineDash(st.dashArray);
          ctx.stroke(path2d);
          ctx.restore();
        }
      }
    }

    // 3. Inner Shadow effect clipped inside object silhouette
    if (eff?.innerShadow?.enabled && typeof Path2D !== 'undefined') {
      const d = objectToSvgPathData(obj);
      if (d) {
        const path2d = new Path2D(d);
        ctx.save();
        ctx.clip(path2d, 'evenodd');
        ctx.shadowColor = eff.innerShadow.color;
        ctx.shadowBlur = eff.innerShadow.blur;
        ctx.shadowOffsetX = eff.innerShadow.offsetX;
        ctx.shadowOffsetY = eff.innerShadow.offsetY;
        ctx.strokeStyle = eff.innerShadow.color;
        ctx.lineWidth = Math.max(4, eff.innerShadow.blur * 0.6);
        ctx.stroke(path2d);
        ctx.restore();
      }
    }

    // 4. Start & End Arrowheads on Paths/Lines
    if (scfg && (scfg.startArrow !== 'none' || scfg.endArrow !== 'none') && typeof Path2D !== 'undefined') {
      const sw = Math.max(2, (obj.strokeWidth ?? 3) * Math.max(obj.scaleX ?? 1, obj.scaleY ?? 1));
      const strokeCol =
        typeof obj.stroke === 'string' && obj.stroke ? obj.stroke : '#343746';
      let pts: Pt[] = [];
      if (obj.type === 'line') {
        const mat = obj.calcTransformMatrix();
        const l = obj as unknown as {x1: number; y1: number; x2: number; y2: number};
        const hw = ((l.x2 ?? 0) - (l.x1 ?? 0)) / 2;
        const hh = ((l.y2 ?? 0) - (l.y1 ?? 0)) / 2;
        const p1 = util.transformPoint(new Point(-hw, -hh), mat);
        const p2 = util.transformPoint(new Point(hw, hh), mat);
        pts = [{x: p1.x, y: p1.y}, {x: p2.x, y: p2.y}];
      } else if (obj.type === 'path') {
        const subs = parsePathToSubpaths(obj as Path);
        if (subs[0]?.anchors.length >= 2) {
          const mat = obj.calcTransformMatrix();
          const off = (obj as Path).pathOffset ?? {x: 0, y: 0};
          const a = subs[0].anchors;
          const pFirst = util.transformPoint(new Point(a[0].x - off.x, a[0].y - off.y), mat);
          const pSecond = util.transformPoint(new Point((a[0].outX ?? a[1].x) - off.x, (a[0].outY ?? a[1].y) - off.y), mat);
          const pPenult = util.transformPoint(
            new Point((a[a.length - 1].inX ?? a[a.length - 2].x) - off.x, (a[a.length - 1].inY ?? a[a.length - 2].y) - off.y),
            mat
          );
          const pLast = util.transformPoint(
            new Point(a[a.length - 1].x - off.x, a[a.length - 1].y - off.y),
            mat
          );
          pts = [
            {x: pFirst.x, y: pFirst.y},
            {x: pSecond.x, y: pSecond.y},
            {x: pPenult.x, y: pPenult.y},
            {x: pLast.x, y: pLast.y},
          ];
        }
      }

      if (pts.length >= 2) {
        ctx.save();
        ctx.fillStyle = strokeCol;
        ctx.globalAlpha = obj.opacity ?? 1;
        if (scfg.startArrow !== 'none') {
          const arrowD = buildArrowheadPath(pts[0], pts[0].x - pts[1].x, pts[0].y - pts[1].y, scfg.startArrow, sw);
          if (arrowD) ctx.fill(new Path2D(arrowD));
        }
        if (scfg.endArrow !== 'none') {
          const n = pts.length;
          const arrowD = buildArrowheadPath(
            pts[n - 1],
            pts[n - 1].x - pts[n - 2].x,
            pts[n - 1].y - pts[n - 2].y,
            scfg.endArrow,
            sw
          );
          if (arrowD) ctx.fill(new Path2D(arrowD));
        }
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

/**
 * Applies structured Effects (`dropShadow`, `innerShadow`, `layerBlur`, `transformEffect`) onto a Fabric object.
 */
export function applyEffectsToObject(
  obj: FabricObject,
  effects: CreovaEffectsConfig
): Record<string, unknown> {
  const ds = effects.dropShadow;
  let shadow: Shadow | null = null;
  if (ds?.enabled) {
    shadow = new Shadow({
      color: ds.color,
      blur: ds.blur,
      offsetX: ds.offsetX,
      offsetY: ds.offsetY,
    });
  } else if (effects.layerBlur > 0) {
    shadow = new Shadow({
      color: typeof obj.fill === 'string' && obj.fill ? obj.fill : 'rgba(129,116,217,0.45)',
      blur: effects.layerBlur * 2,
      offsetX: 0,
      offsetY: 0,
    });
  }
  return {
    creovaEffects: effects,
    creovaBlur: effects.layerBlur,
    shadow,
  };
}

/**
 * Applies Stroke Alignment + Miter + Arrowhead + Profile config safely to Fabric properties.
 */
export function applyStrokeConfigPatch(
  cfg: CreovaStrokeConfig
): Record<string, unknown> {
  return {
    creovaStrokeConfig: cfg,
    strokeMiterLimit: Math.max(1, Math.min(20, cfg.miterLimit || 4)),
    strokeDashArray: cfg.dashPattern && cfg.dashPattern.length > 0 ? cfg.dashPattern : null,
  };
}

export function getStrokeAlignClipBehavior(align: StrokeAlign): string {
  if (align === 'inside') return 'Inset Stroke Clip';
  if (align === 'outside') return 'Outset Stroke Layer';
  return 'Centered Stroke';
}

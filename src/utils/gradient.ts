import {hexToRgb, generateRandomHex} from './color';
import type {GradientStop, GradientType} from '../types/creova';

export function formatStopRgba(stop: GradientStop): string {
  if (stop.opacity >= 1) return stop.color;
  const {r, g, b} = hexToRgb(stop.color);
  return `rgba(${r}, ${g}, ${b}, ${Number(stop.opacity.toFixed(2))})`;
}

export function buildGradientCSS(params: {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
}): string {
  const sorted = [...params.stops].sort((a, b) => a.position - b.position);
  const stopsStr = sorted
    .map((s) => `${formatStopRgba(s)} ${Math.max(0, Math.min(100, Math.round(s.position)))}%`)
    .join(', ');

  if (params.type === 'radial') {
    return `radial-gradient(circle at center, ${stopsStr})`;
  }
  if (params.type === 'conic') {
    return `conic-gradient(from ${Math.round(params.angle)}deg at 50% 50%, ${stopsStr})`;
  }
  return `linear-gradient(${Math.round(params.angle)}deg, ${stopsStr})`;
}

export function generateRandomStops(count = 3): GradientStop[] {
  const stops: GradientStop[] = [];
  for (let i = 0; i < count; i++) {
    stops.push({
      id: `stop-${Date.now()}-${i}`,
      color: generateRandomHex(),
      position: Math.round((i / Math.max(1, count - 1)) * 100),
      opacity: 1,
    });
  }
  return stops;
}

export const GRADIENT_PRESETS: Array<{
  name: string;
  type: GradientType;
  angle: number;
  stops: GradientStop[];
}> = [
  {
    name: 'Iris Silk',
    type: 'linear',
    angle: 135,
    stops: [
      {id: 'p1', color: '#8174D9', position: 0, opacity: 1},
      {id: 'p2', color: '#C9E5FF', position: 52, opacity: 1},
      {id: 'p3', color: '#FFD0E4', position: 100, opacity: 1},
    ],
  },
  {
    name: 'Mint Glacier',
    type: 'linear',
    angle: 145,
    stops: [
      {id: 'p4', color: '#C6F1DF', position: 0, opacity: 1},
      {id: 'p5', color: '#78C7C7', position: 100, opacity: 1},
    ],
  },
  {
    name: 'Peach Sorbet',
    type: 'linear',
    angle: 115,
    stops: [
      {id: 'p6', color: '#FFD7C2', position: 0, opacity: 1},
      {id: 'p7', color: '#FFB0C8', position: 50, opacity: 1},
      {id: 'p8', color: '#D8C8FF', position: 100, opacity: 1},
    ],
  },
  {
    name: 'Solar Halo',
    type: 'radial',
    angle: 0,
    stops: [
      {id: 'p9', color: '#FFF0B8', position: 0, opacity: 1},
      {id: 'p10', color: '#FFD7C2', position: 55, opacity: 1},
      {id: 'p11', color: '#D8C8FF', position: 100, opacity: 1},
    ],
  },
  {
    name: 'Prism Sweep',
    type: 'conic',
    angle: 45,
    stops: [
      {id: 'p12', color: '#D8C8FF', position: 0, opacity: 1},
      {id: 'p13', color: '#C9E5FF', position: 25, opacity: 1},
      {id: 'p14', color: '#C6F1DF', position: 50, opacity: 1},
      {id: 'p15', color: '#FFD0E4', position: 75, opacity: 1},
      {id: 'p16', color: '#D8C8FF', position: 100, opacity: 1},
    ],
  },
];

export async function exportGradientPngBlob(params: {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
  width?: number;
  height?: number;
}): Promise<Blob> {
  const w = params.width ?? 1200;
  const h = params.height ?? 800;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize canvas 2D context');

  const sorted = [...params.stops].sort((a, b) => a.position - b.position);

  let gradient: CanvasGradient;
  if (params.type === 'radial') {
    gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6);
  } else if (params.type === 'conic' && typeof ctx.createConicGradient === 'function') {
    gradient = ctx.createConicGradient(((params.angle - 90) * Math.PI) / 180, w / 2, h / 2);
  } else {
    const rad = ((params.angle - 90) * Math.PI) / 180;
    const len = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
    const cx = w / 2;
    const cy = h / 2;
    const dx = (Math.cos(rad) * len) / 2;
    const dy = (Math.sin(rad) * len) / 2;
    gradient = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  }

  for (const stop of sorted) {
    gradient.addColorStop(Math.max(0, Math.min(1, stop.position / 100)), formatStopRgba(stop));
  }

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode gradient PNG'));
    }, 'image/png');
  });
}

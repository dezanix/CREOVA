import type {Canvas, FabricObject} from 'fabric';
import {util} from 'fabric';
import type {CanvasGuide, CanvasPage} from '../types/creova';
import {
  findContainingOrNearestArtboard,
  normalizeArtboardPositions,
} from './canvasViewportEngine';
import type {SnapLine, SpacingBadge} from './smartSnapEngine';

export const FABRIC_CANVAS_CUSTOM_PROPS = [
  'creovaId',
  'creovaName',
  'creovaComponentId',
  'creovaColorToken',
  'creovaArtboardId',
  'creovaConstraints',
  'creovaBlur',
  'creovaCornerConfig',
  'creovaCornerBase',
  'creovaNodeTypes',
  'creovaShapePrimitive',
  'creovaStrokeConfig',
  'creovaAppearance',
  'creovaEffects',
  'creovaLockAspect',
];

export interface RenderOverlayState {
  artboards: CanvasPage[];
  activeArtboardId: string;
  workspaceBg: string;
  showGrid: boolean;
  showMargins: boolean;
  gridSize: number;
  guides: CanvasGuide[];
  snapLines: SnapLine[];
  spacings: SpacingBadge[];
  deepGroupParent?: FabricObject | null;
}

/**
 * Renders infinite workspace pasteboard grid, Artboard shadows, Artboard fills,
 * Artboard-scoped grids, and print safe margins inside Fabric's world transform.
 */
export function drawPasteboardAndArtboards(
  ctx: CanvasRenderingContext2D,
  canvas: Canvas,
  state: RenderOverlayState
): void {
  const vpt = canvas.viewportTransform;
  if (!vpt) return;
  const zoom = Math.max(0.08, vpt[0]);
  const w = canvas.getWidth();
  const h = canvas.getHeight();

  ctx.save();
  // Fill infinite pasteboard surface
  ctx.fillStyle = state.workspaceBg || '#E2E6EF';
  ctx.fillRect(0, 0, w, h);

  // Subtle infinite workspace dot matrix when zoomed in enough
  if (zoom >= 0.3) {
    const stepWorld = zoom >= 0.75 ? 40 : 80;
    const vpLeft = -vpt[4] / zoom;
    const vpTop = -vpt[5] / zoom;
    const vpRight = vpLeft + w / zoom;
    const vpBottom = vpTop + h / zoom;
    const startX = Math.floor(vpLeft / stepWorld) * stepWorld;
    const startY = Math.floor(vpTop / stepWorld) * stepWorld;

    ctx.fillStyle = 'rgba(52, 55, 70, 0.12)';
    for (let wx = startX; wx <= vpRight; wx += stepWorld) {
      const sx = wx * zoom + vpt[4];
      for (let wy = startY; wy <= vpBottom; wy += stepWorld) {
        const sy = wy * zoom + vpt[5];
        ctx.fillRect(sx - 0.75, sy - 0.75, 1.5, 1.5);
      }
    }
  }

  // Transform into world space to draw each Artboard cleanly
  ctx.transform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);

  for (const ab of state.artboards) {
    const ax = ab.x ?? 0;
    const ay = ab.y ?? 0;
    const isActive = ab.id === state.activeArtboardId;

    // Tactile elevation shadow under artboard
    ctx.save();
    ctx.shadowColor = isActive ? 'rgba(52, 55, 70, 0.22)' : 'rgba(52, 55, 70, 0.14)';
    ctx.shadowBlur = (isActive ? 28 : 16) / zoom;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = (isActive ? 10 : 5) / zoom;
    ctx.fillStyle = ab.background || '#FFFFFF';
    ctx.fillRect(ax, ay, ab.width, ab.height);
    ctx.restore();

    // Optional alignment grid inside Artboard
    if (state.showGrid && zoom >= 0.2) {
      const gs = Math.max(8, state.gridSize || 20);
      ctx.save();
      ctx.beginPath();
      ctx.rect(ax, ay, ab.width, ab.height);
      ctx.clip();
      ctx.strokeStyle = 'rgba(129, 116, 217, 0.14)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      for (let gx = ax + gs; gx < ax + ab.width; gx += gs) {
        ctx.moveTo(gx, ay);
        ctx.lineTo(gx, ay + ab.height);
      }
      for (let gy = ay + gs; gy < ay + ab.height; gy += gs) {
        ctx.moveTo(ax, gy);
        ctx.lineTo(ax + ab.width, gy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Print Safe Margins (36px)
    if (state.showMargins && ab.width > 80 && ab.height > 80) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
      ctx.lineWidth = 1.2 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(ax + 36, ay + 36, ab.width - 72, ab.height - 72);
      ctx.restore();
    }

    // Crisp Artboard border
    ctx.save();
    ctx.strokeStyle = isActive ? '#8174D9' : 'rgba(100, 116, 139, 0.35)';
    ctx.lineWidth = (isActive ? 2 : 1) / zoom;
    ctx.strokeRect(ax, ay, ab.width, ab.height);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders Smart Snap alignment lines, equal spacing distance pills, user guides,
 * and nested-group focus outlines on top of Fabric objects in after:render.
 */
export function drawSmartGuidesAndSpacings(
  ctx: CanvasRenderingContext2D,
  canvas: Canvas,
  state: RenderOverlayState
): void {
  const vpt = canvas.viewportTransform;
  if (!vpt) return;
  const zoom = Math.max(0.08, vpt[0]);
  const w = canvas.getWidth();
  const h = canvas.getHeight();

  ctx.save();

  // Deep-selection parent group indicator outline
  if (state.deepGroupParent) {
    const tl = state.deepGroupParent.getPointByOrigin('left', 'top');
    const gw = state.deepGroupParent.getScaledWidth();
    const gh = state.deepGroupParent.getScaledHeight();
    ctx.save();
    ctx.transform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);
    ctx.strokeStyle = '#8174D9';
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash([5 / zoom, 4 / zoom]);
    ctx.strokeRect(tl.x, tl.y, gw, gh);
    ctx.restore();
  }

  // User draggable ruler guides
  for (const g of state.guides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.85)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    if (g.axis === 'x') {
      const sx = g.position * zoom + vpt[4];
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
    } else {
      const sy = g.position * zoom + vpt[5];
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Smart alignment snap lines
  for (const line of state.snapLines) {
    ctx.save();
    ctx.strokeStyle =
      line.kind === 'center' || line.kind === 'artboard' ? '#EC4899' : '#6366F1';
    ctx.lineWidth = 1.25;
    ctx.setLineDash(line.kind === 'center' ? [5, 3] : []);
    ctx.beginPath();
    if (line.axis === 'x') {
      const sx = line.position * zoom + vpt[4];
      const sy1 = line.start * zoom + vpt[5];
      const sy2 = line.end * zoom + vpt[5];
      ctx.moveTo(sx, sy1 - 14);
      ctx.lineTo(sx, sy2 + 14);
    } else {
      const sy = line.position * zoom + vpt[5];
      const sx1 = line.start * zoom + vpt[4];
      const sx2 = line.end * zoom + vpt[4];
      ctx.moveTo(sx1 - 14, sy);
      ctx.lineTo(sx2 + 14, sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Equal-spacing distance badges (e.g. "24px")
  for (const sp of state.spacings) {
    const sx1 = sp.x1 * zoom + vpt[4];
    const sy1 = sp.y1 * zoom + vpt[5];
    const sx2 = sp.x2 * zoom + vpt[4];
    const sy2 = sp.y2 * zoom + vpt[5];
    const mx = (sx1 + sx2) / 2;
    const my = (sy1 + sy2) / 2;
    const label = `${Math.round(sp.distance)}px`;

    ctx.save();
    ctx.strokeStyle = '#EC4899';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();

    ctx.font = '600 10px "JetBrains Mono", monospace';
    const tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.roundRect(mx - tw / 2, my - 9, tw, 18, 5);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Serializes all objects on the infinite canvas into Artboard-local CanvasPage.fabricJson
 * payloads (preserving exact multi-artboard coordinates + backward compatibility with single-page exports).
 */
export function serializeMultiArtboardPages(
  canvas: Canvas,
  artboards: CanvasPage[],
  captureThumbnails = true
): {updatedPages: CanvasPage[]; fullWorldJson: string} {
  const fullWorldJson = JSON.stringify(canvas.toObject(FABRIC_CANVAS_CUSTOM_PROPS));
  const objs = canvas.getObjects();

  const buckets = new Map<string, Record<string, unknown>[]>();
  artboards.forEach((ab) => buckets.set(ab.id, []));

  for (const obj of objs) {
    const tl = obj.getPointByOrigin('left', 'top');
    const cx = tl.x + obj.getScaledWidth() / 2;
    const cy = tl.y + obj.getScaledHeight() / 2;
    const owner = findContainingOrNearestArtboard(artboards, cx, cy) ?? artboards[0];
    if (!owner) continue;

    (obj as unknown as {creovaArtboardId?: string}).creovaArtboardId = owner.id;
    const serialized = obj.toObject(FABRIC_CANVAS_CUSTOM_PROPS) as Record<string, unknown>;
    const ax = owner.x ?? 0;
    const ay = owner.y ?? 0;
    serialized.left = Number(serialized.left ?? tl.x) - ax;
    serialized.top = Number(serialized.top ?? tl.y) - ay;
    buckets.get(owner.id)!.push(serialized);
  }

  const prevVpt = captureThumbnails
    ? ([...canvas.viewportTransform] as typeof canvas.viewportTransform)
    : null;
  const active = captureThumbnails ? canvas.getActiveObject() : null;
  if (captureThumbnails) {
    if (active) canvas.discardActiveObject();
    (canvas as unknown as {__creovaExporting?: boolean}).__creovaExporting = true;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
  }

  const updatedPages = artboards.map((ab) => {
    const pageJson = JSON.stringify({
      version: '7.4.0',
      background: ab.background || '#FFFFFF',
      objects: buckets.get(ab.id) ?? [],
    });
    let thumbnail = ab.thumbnail;
    if (captureThumbnails) {
      const thumbScale = Math.min(0.24, 300 / Math.max(1, ab.width));
      try {
        thumbnail = canvas.toDataURL({
          format: 'png',
          multiplier: thumbScale,
          left: ab.x ?? 0,
          top: ab.y ?? 0,
          width: Math.max(1, ab.width),
          height: Math.max(1, ab.height),
        });
      } catch {
        // ignore thumbnail failures during hidden/disposed canvas frames
      }
    }
    return {
      ...ab,
      fabricJson: pageJson,
      thumbnail,
    };
  });

  if (captureThumbnails && prevVpt) {
    (canvas as unknown as {__creovaExporting?: boolean}).__creovaExporting = false;
    canvas.setViewportTransform(prevVpt);
    if (active) canvas.setActiveObject(active);
  }

  return {updatedPages, fullWorldJson};
}

/**
 * Loads one or multiple CanvasPages side-by-side onto a single infinite Fabric Canvas,
 * translating page-local object coordinates into world-space Artboard coordinates.
 */
export async function loadArtboardsIntoCanvas(
  canvas: Canvas,
  rawPages: CanvasPage[],
  prepareObject: (obj: FabricObject, fallbackName?: string, artboardId?: string) => void
): Promise<CanvasPage[]> {
  const normalized = normalizeArtboardPositions(rawPages);
  canvas.clear();

  for (const ab of normalized) {
    if (!ab.fabricJson) continue;
    try {
      const parsed = JSON.parse(ab.fabricJson) as {objects?: Array<Record<string, unknown>>};
      const rawObjs = parsed.objects ?? [];
      if (rawObjs.length === 0) continue;
      const enlivened = await util.enlivenObjects(rawObjs);
      const ax = ab.x ?? 0;
      const ay = ab.y ?? 0;
      for (const item of enlivened) {
        if (!(item && typeof (item as FabricObject).set === 'function')) continue;
        const fo = item as FabricObject;
        fo.set({
          left: (fo.left ?? 0) + ax,
          top: (fo.top ?? 0) + ay,
        });
        prepareObject(fo, fo.type, ab.id);
        canvas.add(fo);
      }
    } catch {
      // skip malformed page JSON safely
    }
  }

  return normalized;
}

import type {CanvasPage, ObjectConstraints} from '../types/creova';

export interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

export const MIN_CANVAS_ZOOM = 0.08;
export const MAX_CANVAS_ZOOM = 6;

export function clampZoom(z: number): number {
  return Math.max(MIN_CANVAS_ZOOM, Math.min(MAX_CANVAS_ZOOM, z));
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  cam: CameraState
): {x: number; y: number} {
  return {
    x: (screenX - cam.panX) / cam.zoom,
    y: (screenY - cam.panY) / cam.zoom,
  };
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  cam: CameraState
): {x: number; y: number} {
  return {
    x: worldX * cam.zoom + cam.panX,
    y: worldY * cam.zoom + cam.panY,
  };
}

/**
 * Computes the next pan+zoom camera state that keeps a focal screen point fixed
 * on its underlying world coordinate while zooming.
 */
export function zoomCameraAtPoint(
  current: CameraState,
  targetZoomRaw: number,
  anchorScreenX: number,
  anchorScreenY: number
): CameraState {
  const nextZoom = clampZoom(targetZoomRaw);
  const worldPt = screenToWorld(anchorScreenX, anchorScreenY, current);
  return {
    zoom: nextZoom,
    panX: anchorScreenX - worldPt.x * nextZoom,
    panY: anchorScreenY - worldPt.y * nextZoom,
  };
}

/**
 * Computes a fitted CameraState for any world-space bounding box inside a viewport of (vpW, vpH).
 */
export function computeFitCamera(
  bounds: {left: number; top: number; width: number; height: number},
  vpW: number,
  vpH: number,
  padding = 64,
  maxZoom = 1.25
): CameraState {
  const safeW = Math.max(1, bounds.width);
  const safeH = Math.max(1, bounds.height);
  const availW = Math.max(120, vpW - padding * 2);
  const availH = Math.max(120, vpH - padding * 2);
  const zoom = clampZoom(Math.min(availW / safeW, availH / safeH, maxZoom));
  const panX = (vpW - safeW * zoom) / 2 - bounds.left * zoom;
  const panY = (vpH - safeH * zoom) / 2 - bounds.top * zoom;
  return {zoom, panX, panY};
}

/**
 * Ensures all pages/artboards have deterministic side-by-side world coordinates.
 */
export function normalizeArtboardPositions(pages: CanvasPage[], gap = 120): CanvasPage[] {
  let cursorX = 0;
  return pages.map((p) => {
    const hasPos = typeof p.x === 'number' && typeof p.y === 'number';
    const ax = hasPos ? (p.x as number) : cursorX;
    const ay = hasPos ? (p.y as number) : 0;
    cursorX = Math.max(cursorX, ax + p.width + gap);
    return {...p, x: ax, y: ay};
  });
}

/**
 * Finds the next free side-by-side world slot when creating a new artboard.
 */
export function getNextArtboardSlot(pages: CanvasPage[], gap = 120): {x: number; y: number} {
  if (pages.length === 0) return {x: 0, y: 0};
  const maxRight = Math.max(...pages.map((p) => (p.x ?? 0) + p.width));
  const minTop = pages[0]?.y ?? 0;
  return {x: Math.round(maxRight + gap), y: Math.round(minTop)};
}

/**
 * Finds the artboard enclosing (cx, cy) or the closest artboard by center distance.
 */
export function findContainingOrNearestArtboard(
  pages: CanvasPage[],
  cx: number,
  cy: number
): CanvasPage | undefined {
  if (pages.length === 0) return undefined;
  const inside = pages.find((p) => {
    const ax = p.x ?? 0;
    const ay = p.y ?? 0;
    return cx >= ax && cx <= ax + p.width && cy >= ay && cy <= ay + p.height;
  });
  if (inside) return inside;
  let best = pages[0];
  let bestDist = Infinity;
  for (const p of pages) {
    const px = (p.x ?? 0) + p.width / 2;
    const py = (p.y ?? 0) + p.height / 2;
    const d = Math.hypot(cx - px, cy - py);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/**
 * Applies Figma-style responsive constraints to a child element when its parent Artboard/Frame resizes.
 */
export function applyResponsiveConstraints(
  childLocal: {left: number; top: number; width: number; height: number},
  oldParent: {width: number; height: number},
  newParent: {width: number; height: number},
  constraints: ObjectConstraints
): {left: number; top: number; width: number; height: number} {
  const dw = newParent.width - oldParent.width;
  const dh = newParent.height - oldParent.height;
  const sx = newParent.width / Math.max(1, oldParent.width);
  const sy = newParent.height / Math.max(1, oldParent.height);

  let {left, top, width, height} = childLocal;

  switch (constraints.horizontal) {
    case 'right':
      left += dw;
      break;
    case 'center':
      left += dw / 2;
      break;
    case 'scale':
      left *= sx;
      width *= sx;
      break;
    case 'left':
    default:
      break;
  }

  switch (constraints.vertical) {
    case 'bottom':
      top += dh;
      break;
    case 'center':
      top += dh / 2;
      break;
    case 'scale':
      top *= sy;
      height *= sy;
      break;
    case 'top':
    default:
      break;
  }

  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.max(4, Math.round(width)),
    height: Math.max(4, Math.round(height)),
  };
}

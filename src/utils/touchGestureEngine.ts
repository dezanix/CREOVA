import type {CameraState} from './canvasViewportEngine';

export interface TouchPointSnapshot {
  clientX: number;
  clientY: number;
}

export interface TouchPairMetrics {
  dist: number;
  midX: number;
  midY: number;
}

export interface PinchGestureSnapshot {
  startDist: number;
  startZoom: number;
  startMidX: number;
  startMidY: number;
  startPanX: number;
  startPanY: number;
}

/**
 * Computes distance and viewport-relative midpoint for two touch points.
 */
export function measureTouchPair(
  t1: TouchPointSnapshot,
  t2: TouchPointSnapshot,
  rect: {left: number; top: number}
): TouchPairMetrics {
  const dist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
  const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
  const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
  return {dist, midX, midY};
}

/**
 * Captures the initial two-finger anchor state so simultaneous pinch-zoom and
 * two-finger panning stay locked onto the world point beneath the fingertips.
 */
export function createPinchSnapshot(
  t1: TouchPointSnapshot,
  t2: TouchPointSnapshot,
  rect: {left: number; top: number},
  camera: CameraState
): PinchGestureSnapshot {
  const {dist, midX, midY} = measureTouchPair(t1, t2, rect);
  return {
    startDist: dist,
    startZoom: camera.zoom,
    startMidX: midX,
    startMidY: midY,
    startPanX: camera.panX,
    startPanY: camera.panY,
  };
}

/**
 * Computes next camera zoom and pan from a two-finger pinch + pan movement.
 * Keeps the world coordinate initially under startMid pinned under curPair.mid.
 */
export function computePinchCamera(
  snapshot: PinchGestureSnapshot,
  curPair: TouchPairMetrics,
  minZoom = 0.08,
  maxZoom = 6
): CameraState {
  const scaleRatio = curPair.dist / Math.max(10, snapshot.startDist);
  const nextZoom = Math.max(minZoom, Math.min(maxZoom, snapshot.startZoom * scaleRatio));
  const worldX = (snapshot.startMidX - snapshot.startPanX) / snapshot.startZoom;
  const worldY = (snapshot.startMidY - snapshot.startPanY) / snapshot.startZoom;
  return {
    zoom: nextZoom,
    panX: curPair.midX - worldX * nextZoom,
    panY: curPair.midY - worldY * nextZoom,
  };
}

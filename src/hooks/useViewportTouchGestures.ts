import {useEffect, useRef} from 'react';
import type {CameraState} from '../utils/canvasViewportEngine';
import {
  computePinchCamera,
  createPinchSnapshot,
  measureTouchPair,
  type PinchGestureSnapshot,
} from '../utils/touchGestureEngine';

interface UseViewportTouchGesturesOptions {
  viewportRef: React.RefObject<HTMLElement | null>;
  getCamera: () => CameraState;
  onCameraChange: (next: CameraState) => void;
  minZoom?: number;
  maxZoom?: number;
  longPressMs?: number;
  canLongPress?: () => boolean;
  onLongPress?: (detail: {clientX: number; clientY: number; target: EventTarget | null}) => void;
  onMultiTouchStart?: () => void;
  onMultiTouchEnd?: () => void;
  ignoredSelector?: string;
}

const DEFAULT_IGNORED_SELECTOR =
  'button, input, textarea, select, [data-testid="canvas-minimap"], [data-testid="slide-canvas-tool-dock"], [data-testid="canvas-context-menu"], [data-testid="slide-context-menu"], [data-touch-ignore="true"]';

/**
 * Attaches non-passive native touch listeners to support smooth two-finger
 * pinch-to-zoom, two-finger panning, and conflict-free optional long-press menus
 * on interactive design canvases and stage viewports.
 */
export function useViewportTouchGestures({
  viewportRef,
  getCamera,
  onCameraChange,
  minZoom = 0.08,
  maxZoom = 6,
  longPressMs = 540,
  canLongPress,
  onLongPress,
  onMultiTouchStart,
  onMultiTouchEnd,
  ignoredSelector = DEFAULT_IGNORED_SELECTOR,
}: UseViewportTouchGesturesOptions) {
  const pinchSnapshotRef = useRef<PinchGestureSnapshot | null>(null);
  const multiTouchActiveRef = useRef(false);
  const gestureCooldownUntilRef = useRef(0);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{x: number; y: number; target: EventTarget | null} | null>(null);

  const callbacksRef = useRef({
    getCamera,
    onCameraChange,
    canLongPress,
    onLongPress,
    onMultiTouchStart,
    onMultiTouchEnd,
  });
  callbacksRef.current = {
    getCamera,
    onCameraChange,
    canLongPress,
    onLongPress,
    onMultiTouchStart,
    onMultiTouchEnd,
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const clearLongPress = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      longPressOriginRef.current = null;
    };

    const beginOrReanchorPinch = (touches: TouchList) => {
      const rect = el.getBoundingClientRect();
      pinchSnapshotRef.current = createPinchSnapshot(
        touches[0],
        touches[1],
        rect,
        callbacksRef.current.getCamera()
      );
    };

    const endMultiTouchSession = () => {
      if (!multiTouchActiveRef.current) return;
      multiTouchActiveRef.current = false;
      pinchSnapshotRef.current = null;
      gestureCooldownUntilRef.current = performance.now() + 90;
      window.setTimeout(() => {
        callbacksRef.current.onMultiTouchEnd?.();
      }, 60);
    };

    const isIgnoredTarget = (target: EventTarget | null) => {
      const node = target as HTMLElement | null;
      return Boolean(node && typeof node.closest === 'function' && node.closest(ignoredSelector));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        clearLongPress();
        if (isIgnoredTarget(e.target) && !multiTouchActiveRef.current) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (!multiTouchActiveRef.current) {
          multiTouchActiveRef.current = true;
          callbacksRef.current.onMultiTouchStart?.();
        }
        beginOrReanchorPinch(e.touches);
        return;
      }

      if (e.touches.length === 1) {
        if (multiTouchActiveRef.current) return;
        if (isIgnoredTarget(e.target)) return;

        const {onLongPress: handleLongPress, canLongPress: checkCanLongPress} = callbacksRef.current;
        if (handleLongPress && (!checkCanLongPress || checkCanLongPress())) {
          const t = e.touches[0];
          clearLongPress();
          longPressOriginRef.current = {x: t.clientX, y: t.clientY, target: e.target};
          longPressTimerRef.current = window.setTimeout(() => {
            if (!multiTouchActiveRef.current && longPressOriginRef.current) {
              handleLongPress({
                clientX: longPressOriginRef.current.x,
                clientY: longPressOriginRef.current.y,
                target: longPressOriginRef.current.target,
              });
            }
            longPressTimerRef.current = null;
          }, longPressMs);
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2 && multiTouchActiveRef.current) {
        e.preventDefault();
        e.stopPropagation();
        const rect = el.getBoundingClientRect();
        if (!pinchSnapshotRef.current) {
          beginOrReanchorPinch(e.touches);
          return;
        }
        const pair = measureTouchPair(e.touches[0], e.touches[1], rect);
        const nextCam = computePinchCamera(pinchSnapshotRef.current, pair, minZoom, maxZoom);
        callbacksRef.current.onCameraChange(nextCam);
        return;
      }

      if (multiTouchActiveRef.current) {
        // One finger remaining during a multi-touch release: block stray scroll/drag
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (e.touches.length === 1 && longPressOriginRef.current) {
        const t = e.touches[0];
        if (
          Math.hypot(t.clientX - longPressOriginRef.current.x, t.clientY - longPressOriginRef.current.y) >
          8
        ) {
          clearLongPress();
        }
      }
    };

    const onTouchEndOrCancel = (e: TouchEvent) => {
      clearLongPress();
      if (e.touches.length === 2 && multiTouchActiveRef.current) {
        // Transitioned from 3+ fingers back down to 2: re-anchor cleanly without jump
        beginOrReanchorPinch(e.touches);
        return;
      }
      if (e.touches.length === 1 && multiTouchActiveRef.current) {
        // Wait until all fingers lift before re-enabling single-pointer editing
        pinchSnapshotRef.current = null;
        return;
      }
      if (e.touches.length === 0) {
        endMultiTouchSession();
      }
    };

    el.addEventListener('touchstart', onTouchStart, {passive: false, capture: true});
    el.addEventListener('touchmove', onTouchMove, {passive: false, capture: true});
    el.addEventListener('touchend', onTouchEndOrCancel, {passive: false, capture: true});
    el.addEventListener('touchcancel', onTouchEndOrCancel, {passive: false, capture: true});

    return () => {
      clearLongPress();
      el.removeEventListener('touchstart', onTouchStart, {capture: true});
      el.removeEventListener('touchmove', onTouchMove, {capture: true});
      el.removeEventListener('touchend', onTouchEndOrCancel, {capture: true});
      el.removeEventListener('touchcancel', onTouchEndOrCancel, {capture: true});
    };
  }, [ignoredSelector, longPressMs, maxZoom, minZoom, viewportRef]);

  return {
    isMultiTouchActive: () =>
      multiTouchActiveRef.current || performance.now() < gestureCooldownUntilRef.current,
  };
}

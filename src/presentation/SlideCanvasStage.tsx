import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlignCenterVertical,
  ArrowUpToLine,
  Circle as CircleIcon,
  Copy,
  Group as GroupIcon,
  Hand,
  Lock,
  Maximize2,
  Minus,
  MousePointer2,
  MoveUpRight,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Ungroup,
  Unlock,
  ZoomIn,
} from 'lucide-react';
import type {PresentationSlide, SlideElement} from '../types/creova';
import {constrainAxisMove, constrainDrawEndpoint} from '../utils/vectorEngine';
import {SlideObjectRenderer} from './SlideObjectRenderer';
import {useViewportTouchGestures} from '../hooks/useViewportTouchGestures';

export type SlideCanvasTool =
  | 'select'
  | 'pan'
  | 'zoom'
  | 'draw-text'
  | 'draw-rect'
  | 'draw-circle'
  | 'draw-triangle'
  | 'draw-star'
  | 'draw-line'
  | 'draw-arrow';

export interface SlideGuide {
  id: string;
  orientation: 'h' | 'v';
  position: number;
}

export interface SlideCamera {
  zoom: number;
  panX: number;
  panY: number;
}

interface SlideCanvasStageProps {
  slide: PresentationSlide;
  width: number;
  height: number;
  camera: SlideCamera;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  activeTool: SlideCanvasTool;
  spacePressed: boolean;
  selectedIds: string[];
  showGrid: boolean;
  snapToGrid: boolean;
  showRulers: boolean;
  showSmartGuides: boolean;
  guides: SlideGuide[];
  onChangeCamera: (next: SlideCamera) => void;
  onFitSlide: () => void;
  onChangeTool: (tool: SlideCanvasTool) => void;
  onChangeGuides: (guides: SlideGuide[]) => void;
  onSelectIds: (ids: string[]) => void;
  onUpdateElements: (updater: (els: SlideElement[]) => SlideElement[], commitHistory?: boolean) => void;
  onCreateDrawnElement: (
    tool: Exclude<SlideCanvasTool, 'select' | 'pan' | 'zoom'>,
    bounds: {x: number; y: number; w: number; h: number}
  ) => void;
  onContextAction: (
    action: 'duplicate' | 'copy' | 'paste' | 'front' | 'back' | 'lock' | 'group' | 'ungroup' | 'delete'
  ) => void;
  onAlignCenterH: () => void;
  onDropImageFiles: (files: FileList) => void;
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface SpacingGapVisual {
  axis: 'h' | 'v';
  x: number;
  y: number;
  length: number;
  label: string;
}

export const SlideCanvasStage: React.FC<SlideCanvasStageProps> = ({
  slide,
  width,
  height,
  camera,
  viewportRef,
  activeTool,
  spacePressed,
  selectedIds,
  showGrid,
  snapToGrid,
  showRulers,
  showSmartGuides,
  guides,
  onChangeCamera,
  onFitSlide,
  onChangeTool,
  onChangeGuides,
  onSelectIds,
  onUpdateElements,
  onCreateDrawnElement,
  onContextAction,
  onAlignCenterH,
  onDropImageFiles,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [viewportBox, setViewportBox] = useState({width: 820, height: 480});
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [smartGuideLines, setSmartGuideLines] = useState<{x: number[]; y: number[]}>({x: [], y: []});
  const [spacingGaps, setSpacingGaps] = useState<SpacingGapVisual[]>([]);
  const [marquee, setMarquee] = useState<{x1: number; y1: number; x2: number; y2: number} | null>(null);
  const [drawBox, setDrawBox] = useState<{
    x1: number;
    y1: number;
    rawX: number;
    rawY: number;
    x2: number;
    y2: number;
    shiftKey: boolean;
  } | null>(null);
  const [zoomBox, setZoomBox] = useState<{x1: number; y1: number; x2: number; y2: number} | null>(null);
  const [altPressed, setAltPressed] = useState(false);
  const [transformHud, setTransformHud] = useState<{x: number; y: number; text: string} | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{x: number; y: number} | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const elementsRef = useRef<SlideElement[]>([]);
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const activePointerAbortRef = useRef<(() => void) | null>(null);

  const {isMultiTouchActive} = useViewportTouchGestures({
    viewportRef,
    getCamera: () => cameraRef.current,
    onCameraChange: (next) => onChangeCamera(next),
    minZoom: 0.3,
    maxZoom: 2.6,
    onLongPress: ({clientX, clientY, target}) => {
      const targetEl = (target as HTMLElement | null)?.closest('[data-slide-element]');
      const elId = targetEl?.getAttribute('data-slide-element') || null;
      if (elId && !selectedIdsRef.current.includes(elId)) {
        const hit = elementsRef.current.find((item) => item.id === elId);
        if (hit) {
          const grouped = hit.groupId
            ? elementsRef.current.filter((other) => other.groupId === hit.groupId).map((o) => o.id)
            : [hit.id];
          onSelectIds(grouped);
        }
      }
      setCtxMenu({x: clientX, y: clientY});
    },
    onMultiTouchStart: () => {
      activePointerAbortRef.current?.();
      activePointerAbortRef.current = null;
      setMarquee(null);
      setDrawBox(null);
      setZoomBox(null);
      setIsPanning(false);
      setSmartGuideLines({x: [], y: []});
      setSpacingGaps([]);
      setTransformHud(null);
    },
  });

  const shiftPressedRef = useRef(false);
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltPressed(true);
      if (e.key === 'Shift') {
        shiftPressedRef.current = true;
        setDrawBox((prev) => {
          if (!prev) return null;
          const isLin = activeToolRef.current === 'draw-line' || activeToolRef.current === 'draw-arrow';
          const pt = constrainDrawEndpoint(prev.x1, prev.y1, prev.rawX, prev.rawY, true, isLin);
          return {...prev, x2: pt.x, y2: pt.y, shiftKey: true};
        });
      }
      if (e.key === 'Escape') setCtxMenu(null);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltPressed(false);
      if (e.key === 'Shift') {
        shiftPressedRef.current = false;
        setDrawBox((prev) => (prev ? {...prev, x2: prev.rawX, y2: prev.rawY, shiftKey: false} : null));
      }
    };
    const onBlur = () => {
      setAltPressed(false);
      shiftPressedRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!ctxMenu) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      if (e.button === 2) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="slide-context-menu"]')) return;
      setCtxMenu(null);
    };
    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => window.removeEventListener('pointerdown', onOutsidePointerDown, true);
  }, [ctxMenu]);

  const elements = useMemo(
    () => [...(slide.elements ?? [])].sort((a, b) => a.zIndex - b.zIndex),
    [slide.elements]
  );
  elementsRef.current = elements;

  // Measure viewport dimensions for minimap & wheel/toolbar positioning
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const sync = () => {
      setViewportBox({
        width: Math.max(240, el.clientWidth),
        height: Math.max(180, el.clientHeight),
      });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewportRef]);

  // Smooth Ctrl/Cmd + Wheel cursor-centered zoom & trackpad pan
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || activeTool === 'zoom') {
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0022);
        const nextZoom = Math.min(2.6, Math.max(0.3, camera.zoom * factor));
        const wx = (sx - camera.panX) / camera.zoom;
        const wy = (sy - camera.panY) / camera.zoom;
        onChangeCamera({
          zoom: nextZoom,
          panX: sx - wx * nextZoom,
          panY: sy - wy * nextZoom,
        });
      } else {
        onChangeCamera({
          ...camera,
          panX: camera.panX - e.deltaX,
          panY: camera.panY - e.deltaY,
        });
      }
    };
    vp.addEventListener('wheel', onWheel, {passive: false});
    return () => vp.removeEventListener('wheel', onWheel);
  }, [activeTool, camera, onChangeCamera, viewportRef]);

  const toSlideCoords = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return {x: 0, y: 0};
    return {
      x: (clientX - rect.left - camera.panX) / camera.zoom,
      y: (clientY - rect.top - camera.panY) / camera.zoom,
    };
  };

  const snapCoord = (val: number) => (snapToGrid ? Math.round(val / 10) * 10 : Math.round(val));

  const startViewportPan = (clientX: number, clientY: number) => {
    setIsPanning(true);
    const startX = clientX;
    const startY = clientY;
    const origPanX = camera.panX;
    const origPanY = camera.panY;

    const onMove = (ev: PointerEvent) => {
      onChangeCamera({
        ...camera,
        panX: origPanX + (ev.clientX - startX),
        panY: origPanY + (ev.clientY - startY),
      });
    };
    const cleanup = () => {
      setIsPanning(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      if (activePointerAbortRef.current === cleanup) activePointerAbortRef.current = null;
    };
    activePointerAbortRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
  };

  const startDrag = (e: React.PointerEvent, el: SlideElement) => {
    if (!e.isPrimary || isMultiTouchActive()) return;
    if (e.button === 2) {
      e.stopPropagation();
      return;
    }
    if (spacePressed || activeTool === 'pan' || e.button === 1) {
      e.stopPropagation();
      startViewportPan(e.clientX, e.clientY);
      return;
    }
    if (activeTool.startsWith('draw-') || activeTool === 'zoom') {
      return;
    }
    if (el.locked || editingTextId === el.id) return;
    e.stopPropagation();
    setCtxMenu(null);

    let activeSelection = selectedIds;
    if (e.shiftKey) {
      activeSelection = selectedIds.includes(el.id)
        ? selectedIds.filter((id) => id !== el.id)
        : [...selectedIds, el.id];
      onSelectIds(activeSelection);
    } else if (!selectedIds.includes(el.id)) {
      const grouped = el.groupId
        ? elements.filter((other) => other.groupId === el.groupId).map((o) => o.id)
        : [el.id];
      activeSelection = grouped;
      onSelectIds(activeSelection);
    }

    const startPt = toSlideCoords(e.clientX, e.clientY);
    const snapshots = elements
      .filter((item) => activeSelection.includes(item.id) && !item.locked)
      .map((item) => ({...item}));
    if (snapshots.length === 0) return;

    const siblings = elements.filter((other) => !activeSelection.includes(other.id) && !other.hidden);
    const vCustom = guides.filter((g) => g.orientation === 'v').map((g) => g.position);
    const hCustom = guides.filter((g) => g.orientation === 'h').map((g) => g.position);
    const altRequested = e.altKey;
    let committed = false;
    let duplicated = false;

    const onMove = (ev: PointerEvent) => {
      const cur = toSlideCoords(ev.clientX, ev.clientY);
      let dx = cur.x - startPt.x;
      let dy = cur.y - startPt.y;
      if (!committed && Math.hypot(dx, dy) <= 2) return;

      const isShift = Boolean(ev.shiftKey || shiftPressedRef.current);
      let lockedAxis: 'x' | 'y' | 'diag' | null = null;
      if (isShift) {
        const locked = constrainAxisMove(dx, dy);
        dx = locked.dx;
        dy = locked.dy;
        lockedAxis = locked.axis;
      }

      const gx: number[] = [];
      const gy: number[] = [];
      const gaps: SpacingGapVisual[] = [];

      if (snapshots.length === 1) {
        const primary = snapshots[0];
        let nx = primary.x + dx;
        let ny = primary.y + dy;

        if (showSmartGuides && lockedAxis !== 'diag') {
          const cx = nx + primary.w / 2;
          const cy = ny + primary.h / 2;
          const rx = nx + primary.w;
          const by = ny + primary.h;
          const vTargets = [
            0,
            width / 2,
            width,
            ...vCustom,
            ...siblings.flatMap((s) => [s.x, s.x + s.w / 2, s.x + s.w]),
          ];
          const hTargets = [
            0,
            height / 2,
            height,
            ...hCustom,
            ...siblings.flatMap((s) => [s.y, s.y + s.h / 2, s.y + s.h]),
          ];

          if (lockedAxis !== 'y') {
            for (const vt of vTargets) {
              if (Math.abs(cx - vt) < 6) {
                nx = vt - primary.w / 2;
                gx.push(vt);
                break;
              }
              if (Math.abs(nx - vt) < 6) {
                nx = vt;
                gx.push(vt);
                break;
              }
              if (Math.abs(rx - vt) < 6) {
                nx = vt - primary.w;
                gx.push(vt);
                break;
              }
            }
          }
          if (lockedAxis !== 'x') {
            for (const ht of hTargets) {
              if (Math.abs(cy - ht) < 6) {
                ny = ht - primary.h / 2;
                gy.push(ht);
                break;
              }
              if (Math.abs(ny - ht) < 6) {
                ny = ht;
                gy.push(ht);
                break;
              }
              if (Math.abs(by - ht) < 6) {
                ny = ht - primary.h;
                gy.push(ht);
                break;
              }
            }
          }

          if (lockedAxis === 'x') {
            gy.push(primary.y + primary.h / 2);
          } else if (lockedAxis === 'y') {
            gx.push(primary.x + primary.w / 2);
          }

          // Smart spacing gap indicators with overlapping-band siblings
          if (!lockedAxis) {
            const horizNeighbors = siblings.filter(
              (s) => !(ny + primary.h < s.y || ny > s.y + s.h)
            );
            const leftSib = horizNeighbors
              .filter((s) => s.x + s.w <= nx)
              .sort((a, b) => b.x + b.w - (a.x + a.w))[0];
            const rightSib = horizNeighbors
              .filter((s) => s.x >= nx + primary.w)
              .sort((a, b) => a.x - b.x)[0];
            if (leftSib && rightSib) {
              const gapL = Math.round(nx - (leftSib.x + leftSib.w));
              const gapR = Math.round(rightSib.x - (nx + primary.w));
              if (Math.abs(gapL - gapR) <= 4 && gapL > 4) {
                const midY = ny + primary.h / 2;
                gaps.push(
                  {axis: 'h', x: leftSib.x + leftSib.w, y: midY, length: gapL, label: `${gapL}px`},
                  {axis: 'h', x: nx + primary.w, y: midY, length: gapR, label: `${gapR}px`}
                );
              }
            }
          }
        }

        if (lockedAxis !== 'y') {
          dx = (snapToGrid && gx.length === 0 && lockedAxis !== 'diag' ? snapCoord(nx) : nx) - primary.x;
        }
        if (lockedAxis !== 'x') {
          dy = (snapToGrid && gy.length === 0 && lockedAxis !== 'diag' ? snapCoord(ny) : ny) - primary.y;
        }
        const axisSuffix =
          lockedAxis === 'x'
            ? ' · H Lock'
            : lockedAxis === 'y'
            ? ' · V Lock'
            : lockedAxis === 'diag'
            ? ' · 45°'
            : '';
        setTransformHud({
          x: Math.round(primary.x + dx),
          y: Math.round(primary.y + dy),
          text: `${Math.round(primary.x + dx)}, ${Math.round(primary.y + dy)}${axisSuffix}${duplicated || altRequested || ev.altKey ? ' · Copy' : ''}`,
        });
      }

      setSmartGuideLines({x: gx, y: gy});
      setSpacingGaps(gaps);
      const shouldSpawnClones = !duplicated && (altRequested || ev.altKey);
      if (shouldSpawnClones) {
        duplicated = true;
      }
      const shouldCommit = !committed;
      committed = true;
      onUpdateElements(
        (curEls) => {
          const moved = curEls.map((item) => {
            const snap = snapshots.find((s) => s.id === item.id);
            return snap ? {...item, x: Math.round(snap.x + dx), y: Math.round(snap.y + dy)} : item;
          });
          if (!shouldSpawnClones) return moved;
          const maxZ = moved.reduce((m, elItem) => Math.max(m, elItem.zIndex || 0), 0);
          const stationaryClones: SlideElement[] = snapshots.map((snap, idx) => ({
            ...(JSON.parse(JSON.stringify(snap)) as SlideElement),
            id: `el-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            name: `${snap.name || snap.kind} copy`,
          }));
          const bumpedMoved = moved.map((item) =>
            snapshots.some((s) => s.id === item.id)
              ? {...item, zIndex: maxZ + 1 + snapshots.findIndex((s) => s.id === item.id)}
              : item
          );
          return [...stationaryClones, ...bumpedMoved];
        },
        shouldCommit
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (activePointerAbortRef.current === onUp) activePointerAbortRef.current = null;
      setSmartGuideLines({x: [], y: []});
      setSpacingGaps([]);
      setTransformHud(null);
    };

    activePointerAbortRef.current = onUp;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent, el: SlideElement, dir: HandleDir) => {
    if (el.locked || !e.isPrimary || isMultiTouchActive()) return;
    e.stopPropagation();
    const startPt = toSlideCoords(e.clientX, e.clientY);
    const orig = {x: el.x, y: el.y, w: el.w, h: el.h};
    const ratio = orig.w / Math.max(1, orig.h);
    let committed = false;

    const onMove = (ev: PointerEvent) => {
      const cur = toSlideCoords(ev.clientX, ev.clientY);
      const dx = cur.x - startPt.x;
      const dy = cur.y - startPt.y;
      let {x, y, w, h} = orig;

      if (dir.includes('e')) w = Math.max(20, orig.w + dx);
      if (dir.includes('s')) h = Math.max(14, orig.h + dy);
      if (dir.includes('w')) {
        const nextW = Math.max(20, orig.w - dx);
        x = orig.x + (orig.w - nextW);
        w = nextW;
      }
      if (dir.includes('n')) {
        const nextH = Math.max(14, orig.h - dy);
        y = orig.y + (orig.h - nextH);
        h = nextH;
      }

      // Shift keeps aspect ratio on corner drags
      if (ev.shiftKey && dir.length === 2) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          const nextH = Math.max(14, w / ratio);
          if (dir.includes('n')) y = orig.y + (orig.h - nextH);
          h = nextH;
        } else {
          const nextW = Math.max(20, h * ratio);
          if (dir.includes('w')) x = orig.x + (orig.w - nextW);
          w = nextW;
        }
      }

      setTransformHud({
        x: Math.round(x),
        y: Math.round(y),
        text: `${Math.round(w)} × ${Math.round(h)}`,
      });
      const shouldCommit = !committed;
      committed = true;
      onUpdateElements(
        (curEls) =>
          curEls.map((item) =>
            item.id === el.id
              ? {...item, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h)}
              : item
          ),
        shouldCommit
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setTransformHud(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startRotate = (e: React.PointerEvent, el: SlideElement) => {
    if (el.locked || !e.isPrimary || isMultiTouchActive()) return;
    e.stopPropagation();
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    let committed = false;

    const onMove = (ev: PointerEvent) => {
      const pt = toSlideCoords(ev.clientX, ev.clientY);
      let deg = Math.round((Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI + 90);
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      setTransformHud({
        x: Math.round(el.x),
        y: Math.round(el.y - 24),
        text: `${deg}°`,
      });
      const shouldCommit = !committed;
      committed = true;
      onUpdateElements(
        (curEls) => curEls.map((item) => (item.id === el.id ? {...item, rotation: deg} : item)),
        shouldCommit
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setTransformHud(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startCreateGuideFromRuler = (e: React.PointerEvent, orientation: 'h' | 'v') => {
    e.stopPropagation();
    const guideId = `guide-${Date.now()}`;
    const initPt = toSlideCoords(e.clientX, e.clientY);
    const pos = Math.round(orientation === 'h' ? initPt.y : initPt.x);
    onChangeGuides([...guides, {id: guideId, orientation, position: pos}]);

    const onMove = (ev: PointerEvent) => {
      const pt = toSlideCoords(ev.clientX, ev.clientY);
      const nextPos = Math.round(orientation === 'h' ? pt.y : pt.x);
      onChangeGuides(
        guides.filter((g) => g.id !== guideId).concat({id: guideId, orientation, position: nextPos})
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startMoveExistingGuide = (e: React.PointerEvent, guide: SlideGuide) => {
    e.stopPropagation();
    const onMove = (ev: PointerEvent) => {
      const pt = toSlideCoords(ev.clientX, ev.clientY);
      const nextPos = Math.round(guide.orientation === 'h' ? pt.y : pt.x);
      onChangeGuides(
        guides.map((g) => (g.id === guide.id ? {...g, position: nextPos} : g))
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleViewportPointerDown = (e: React.PointerEvent) => {
    if (!e.isPrimary || isMultiTouchActive()) return;
    setCtxMenu(null);
    if (e.button === 2) return;
    if (spacePressed || activeTool === 'pan' || e.button === 1) {
      startViewportPan(e.clientX, e.clientY);
      return;
    }

    if (activeTool === 'zoom') {
      const start = toSlideCoords(e.clientX, e.clientY);
      const startClient = {x: e.clientX, y: e.clientY};
      setZoomBox({x1: start.x, y1: start.y, x2: start.x, y2: start.y});

      const onMove = (ev: PointerEvent) => {
        const pt = toSlideCoords(ev.clientX, ev.clientY);
        setZoomBox({x1: start.x, y1: start.y, x2: pt.x, y2: pt.y});
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const end = toSlideCoords(ev.clientX, ev.clientY);
        setZoomBox(null);
        const distScreen = Math.hypot(ev.clientX - startClient.x, ev.clientY - startClient.y);
        const rect = viewportRef.current?.getBoundingClientRect();
        if (!rect) return;

        if (distScreen > 14 && !ev.altKey) {
          const minX = Math.min(start.x, end.x);
          const maxX = Math.max(start.x, end.x);
          const minY = Math.min(start.y, end.y);
          const maxY = Math.max(start.y, end.y);
          const boxW = Math.max(24, maxX - minX);
          const boxH = Math.max(24, maxY - minY);
          const nextZoom = Math.min(
            2.6,
            Math.max(0.3, Math.min((viewportBox.width - 48) / boxW, (viewportBox.height - 64) / boxH))
          );
          const cxWorld = (minX + maxX) / 2;
          const cyWorld = (minY + maxY) / 2;
          onChangeCamera({
            zoom: nextZoom,
            panX: viewportBox.width / 2 - cxWorld * nextZoom,
            panY: viewportBox.height / 2 - cyWorld * nextZoom,
          });
        } else {
          const sx = ev.clientX - rect.left;
          const sy = ev.clientY - rect.top;
          const factor = ev.altKey ? 0.8 : 1.25;
          const nextZoom = Math.min(2.6, Math.max(0.3, camera.zoom * factor));
          const wx = (sx - camera.panX) / camera.zoom;
          const wy = (sy - camera.panY) / camera.zoom;
          onChangeCamera({
            zoom: nextZoom,
            panX: sx - wx * nextZoom,
            panY: sy - wy * nextZoom,
          });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    if (activeTool.startsWith('draw-')) {
      const start = toSlideCoords(e.clientX, e.clientY);
      const isLinear = activeTool === 'draw-line' || activeTool === 'draw-arrow';
      const isShiftInit = Boolean(e.shiftKey || shiftPressedRef.current);
      setDrawBox({
        x1: start.x,
        y1: start.y,
        rawX: start.x,
        rawY: start.y,
        x2: start.x,
        y2: start.y,
        shiftKey: isShiftInit,
      });

      const onMove = (ev: PointerEvent) => {
        const pt = toSlideCoords(ev.clientX, ev.clientY);
        const isShift = Boolean(ev.shiftKey || shiftPressedRef.current);
        const cPt = constrainDrawEndpoint(start.x, start.y, pt.x, pt.y, isShift, isLinear);
        setDrawBox({
          x1: start.x,
          y1: start.y,
          rawX: pt.x,
          rawY: pt.y,
          x2: cPt.x,
          y2: cPt.y,
          shiftKey: isShift,
        });
        const dx = Math.abs(cPt.x - start.x);
        const dy = Math.abs(cPt.y - start.y);
        if (dx > 2 || dy > 2) {
          setTransformHud({
            x: Math.round(Math.min(start.x, cPt.x)),
            y: Math.round(Math.min(start.y, cPt.y)),
            text: isLinear
              ? `${Math.round(Math.hypot(cPt.x - start.x, cPt.y - start.y))}px${isShift ? ' · 45°' : ''}`
              : `${Math.round(dx)} × ${Math.round(dy)}${isShift ? ' · 1:1' : ''}`,
          });
        }
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const pt = toSlideCoords(ev.clientX, ev.clientY);
        const isShift = Boolean(ev.shiftKey || shiftPressedRef.current);
        const end = constrainDrawEndpoint(start.x, start.y, pt.x, pt.y, isShift, isLinear);
        setDrawBox(null);
        setTransformHud(null);
        const rawW = Math.abs(end.x - start.x);
        const rawH = Math.abs(end.y - start.y);
        const toolKind = activeTool as Exclude<SlideCanvasTool, 'select' | 'pan' | 'zoom'>;
        if (rawW < 10 && rawH < 10) {
          onCreateDrawnElement(toolKind, {
            x: Math.round(start.x),
            y: Math.round(start.y),
            w: toolKind === 'draw-text' ? 340 : toolKind === 'draw-line' || toolKind === 'draw-arrow' ? 220 : 180,
            h: toolKind === 'draw-text' ? 88 : toolKind === 'draw-line' ? 24 : 130,
          });
        } else {
          onCreateDrawnElement(toolKind, {
            x: Math.round(Math.min(start.x, end.x)),
            y: Math.round(Math.min(start.y, end.y)),
            w: Math.max(24, Math.round(rawW)),
            h: Math.max(18, Math.round(rawH)),
          });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // Marquee selection
    setEditingTextId(null);
    onSelectIds([]);
    const start = toSlideCoords(e.clientX, e.clientY);
    setMarquee({x1: start.x, y1: start.y, x2: start.x, y2: start.y});

    const onMove = (ev: PointerEvent) => {
      const pt = toSlideCoords(ev.clientX, ev.clientY);
      setMarquee({x1: start.x, y1: start.y, x2: pt.x, y2: pt.y});
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (activePointerAbortRef.current === abort) activePointerAbortRef.current = null;
    };

    const abort = () => {
      cleanup();
      setMarquee(null);
    };

    const onUp = (ev: PointerEvent) => {
      cleanup();
      const end = toSlideCoords(ev.clientX, ev.clientY);
      setMarquee(null);
      const minX = Math.min(start.x, end.x);
      const maxX = Math.max(start.x, end.x);
      const minY = Math.min(start.y, end.y);
      const maxY = Math.max(start.y, end.y);
      if (maxX - minX > 8 && maxY - minY > 8) {
        const hits = elements
          .filter(
            (item) =>
              !item.hidden &&
              item.x + item.w >= minX &&
              item.x <= maxX &&
              item.y + item.h >= minY &&
              item.y <= maxY
          )
          .map((item) => item.id);
        if (hits.length > 0) onSelectIds(hits);
      }
    };

    activePointerAbortRef.current = abort;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selectedObjects = useMemo(
    () => elements.filter((el) => selectedIds.includes(el.id)),
    [elements, selectedIds]
  );
  const primarySelected = selectedObjects[0] ?? null;

  const stageTools: Array<{
    id: SlideCanvasTool;
    title: string;
    icon: React.ComponentType<{className?: string}>;
  }> = [
    {id: 'select', title: 'Select Tool (V)', icon: MousePointer2},
    {id: 'pan', title: 'Hand Pan Tool (H)', icon: Hand},
    {id: 'zoom', title: 'Zoom Tool (Z): Click Zoom In · Alt+Click Zoom Out · Drag to Zoom Region', icon: ZoomIn},
    {id: 'draw-text', title: 'Draw Text Box (T)', icon: Type},
    {id: 'draw-rect', title: 'Draw Rectangle (R)', icon: Square},
    {id: 'draw-circle', title: 'Draw Circle (O)', icon: CircleIcon},
    {id: 'draw-triangle', title: 'Draw Triangle', icon: Triangle},
    {id: 'draw-star', title: 'Draw Star', icon: Star},
    {id: 'draw-line', title: 'Draw Line (L)', icon: Minus},
    {id: 'draw-arrow', title: 'Draw Arrow', icon: MoveUpRight},
  ];

  return (
    <div
      data-testid="presentation-stage-container"
      onPointerDown={handleViewportPointerDown}
      onContextMenu={(e) => {
        e.preventDefault();
        setCtxMenu({x: e.clientX, y: e.clientY});
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) onDropImageFiles(e.dataTransfer.files);
      }}
      className="relative h-full w-full select-none overflow-hidden touch-none"
      style={{
        cursor:
          spacePressed || activeTool === 'pan'
            ? isPanning
              ? 'grabbing'
              : 'grab'
            : activeTool === 'zoom'
              ? altPressed
                ? 'zoom-out'
                : 'zoom-in'
              : activeTool.startsWith('draw-')
                ? 'crosshair'
                : 'default',
        backgroundImage:
          'radial-gradient(circle, rgba(129, 116, 217, 0.16) 1px, transparent 1px)',
        backgroundSize: `${Math.max(14, 24 * camera.zoom)}px ${Math.max(14, 24 * camera.zoom)}px`,
        backgroundPosition: `${camera.panX % 24}px ${camera.panY % 24}px`,
      }}
    >
      {/* Top & Left Interactive Rulers */}
      {showRulers && (
        <>
          <div
            onPointerDown={(e) => startCreateGuideFromRuler(e, 'h')}
            title="Drag down to add horizontal guide"
            className="absolute top-0 left-5 right-0 h-5 z-20 bg-[var(--bg-surface)]/95 border-b border-[var(--border-hairline)] cursor-row-resize overflow-hidden"
          >
            {Array.from({length: Math.ceil(width / 100) + 1}, (_, i) => {
              const xScreen = camera.panX + i * 100 * camera.zoom - 20;
              return (
                <span
                  key={i}
                  style={{left: xScreen}}
                  className="absolute top-0 bottom-0 border-l border-[var(--border-hairline)] pl-1 text-[9px] font-mono-tabular text-[var(--text-muted)]"
                >
                  {i * 100}
                </span>
              );
            })}
          </div>
          <div
            onPointerDown={(e) => startCreateGuideFromRuler(e, 'v')}
            title="Drag right to add vertical guide"
            className="absolute top-5 left-0 bottom-0 w-5 z-20 bg-[var(--bg-surface)]/95 border-r border-[var(--border-hairline)] cursor-col-resize overflow-hidden"
          >
            {Array.from({length: Math.ceil(height / 100) + 1}, (_, i) => {
              const yScreen = camera.panY + i * 100 * camera.zoom - 20;
              return (
                <span
                  key={i}
                  style={{top: yScreen}}
                  className="absolute left-0 right-0 border-t border-[var(--border-hairline)] pt-0.5 text-[8px] font-mono-tabular text-[var(--text-muted)] text-center"
                >
                  {i * 100}
                </span>
              );
            })}
          </div>
          <div className="absolute top-0 left-0 h-5 w-5 z-30 bg-[var(--bg-surface)] border-r border-b border-[var(--border-hairline)]" />
        </>
      )}

      {/* Transformed Slide Artboard */}
      <div
        ref={stageRef}
        data-testid="slide-canvas-stage"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width,
          height,
          transform: `translate(${camera.panX}px, ${camera.panY}px) scale(${camera.zoom})`,
          transformOrigin: 'top left',
          backgroundColor: slide.background || '#EEF0F5',
          backgroundImage: slide.backgroundImage
            ? `url(${slide.backgroundImage})`
            : slide.backgroundGradient,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          borderRadius: 12,
          boxShadow: '0 22px 55px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(129, 116, 217, 0.18)',
        }}
      >
        {/* Slide Label Pill above slide */}
        <div
          className="pointer-events-none absolute -top-7 left-0 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]"
          style={{transform: `scale(${1 / Math.max(0.45, camera.zoom)})`, transformOrigin: 'bottom left'}}
        >
          <span>{slide.title}</span>
          <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
            {width} × {height}
          </span>
        </div>

        {/* Slide Grid */}
        {showGrid && (
          <div
            className="pointer-events-none absolute inset-0 rounded-xl"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(129,116,217,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(129,116,217,0.14) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />
        )}

        {/* Custom Draggable Guides */}
        {guides.map((g) =>
          g.orientation === 'h' ? (
            <div
              key={g.id}
              onPointerDown={(e) => startMoveExistingGuide(e, g)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onChangeGuides(guides.filter((item) => item.id !== g.id));
              }}
              title="Drag to move guide · Double-click to remove"
              style={{top: g.position}}
              className="absolute -left-20 -right-20 h-1 -translate-y-0.5 cursor-row-resize z-40 group"
            >
              <div className="h-px w-full bg-cyan-500/80 group-hover:bg-cyan-400" />
            </div>
          ) : (
            <div
              key={g.id}
              onPointerDown={(e) => startMoveExistingGuide(e, g)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onChangeGuides(guides.filter((item) => item.id !== g.id));
              }}
              title="Drag to move guide · Double-click to remove"
              style={{left: g.position}}
              className="absolute -top-20 -bottom-20 w-1 -translate-x-0.5 cursor-col-resize z-40 group"
            >
              <div className="w-px h-full bg-cyan-500/80 group-hover:bg-cyan-400" />
            </div>
          )
        )}

        {/* Slide Elements */}
        {elements.map((el) => {
          const isSelected = selectedIds.includes(el.id);
          const isEditing = editingTextId === el.id;
          const isHovered = hoveredId === el.id && !isSelected;
          return (
            <div
              key={el.id}
              onPointerEnter={() => setHoveredId(el.id)}
              onPointerLeave={() => setHoveredId((prev) => (prev === el.id ? null : prev))}
              onPointerDown={(e) => startDrag(e, el)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (el.kind === 'text' && !el.locked) {
                  setEditingTextId(el.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!selectedIds.includes(el.id)) {
                  const grouped = el.groupId
                    ? elements.filter((other) => other.groupId === el.groupId).map((o) => o.id)
                    : [el.id];
                  onSelectIds(grouped);
                }
                setCtxMenu({x: e.clientX, y: e.clientY});
              }}
              style={{
                position: 'absolute',
                left: el.x,
                top: el.y,
                width: el.w,
                height: el.h,
                transform: `rotate(${el.rotation || 0}deg)`,
                opacity: el.opacity ?? 1,
                zIndex: el.zIndex,
                cursor:
                  spacePressed || activeTool === 'pan'
                    ? 'grab'
                    : el.locked
                      ? 'not-allowed'
                      : isEditing
                        ? 'text'
                        : 'move',
                outline: isSelected
                  ? '2px solid #7EA8FF'
                  : isHovered
                    ? '1px dashed rgba(126, 168, 255, 0.7)'
                    : 'none',
                outlineOffset: 1,
              }}
              data-slide-element={el.id}
            >
              <div
                className={`h-full w-full ${
                  activeTool !== 'select' || spacePressed ? 'pointer-events-none' : ''
                }`}
              >
                <SlideObjectRenderer
                  element={el}
                  isEditing={isEditing}
                onTextChange={(nextText) =>
                  onUpdateElements(
                    (curEls) =>
                      curEls.map((item) => (item.id === el.id ? {...item, text: nextText} : item)),
                    false
                  )
                }
                onBlurText={() => {
                  setEditingTextId(null);
                  onUpdateElements((curEls) => curEls, true);
                }}
                onCellChange={(ri, ci, val) => {
                  onUpdateElements(
                    (curEls) =>
                      curEls.map((item) => {
                        if (item.id !== el.id || !item.table) return item;
                        const nextRows = item.table.rows.map((r, rIdx) =>
                          rIdx === ri ? r.map((c, cIdx) => (cIdx === ci ? val : c)) : r
                        );
                        return {...item, table: {...item.table, rows: nextRows}};
                      }),
                    true
                  );
                }}
                />
              </div>

              {isSelected && !el.locked && !isEditing && (
                <>
                  {/* Rotation Handle */}
                  <div
                    onPointerDown={(e) => startRotate(e, el)}
                    title="Rotate (Hold Shift for 15° steps)"
                    className="absolute -top-7 left-1/2 -translate-x-1/2 h-4 w-4 xl:h-3.5 xl:w-3.5 rounded-full bg-white border-2 border-[#7EA8FF] cursor-grab shadow after:content-[''] after:absolute after:-inset-2.5"
                  />
                  <div className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 w-0.5 h-3.5 bg-[#7EA8FF]" />

                  {/* 8 Resize Handles */}
                  {(
                    [
                      {dir: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize'},
                      {dir: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'},
                      {dir: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize'},
                      {dir: 'e', cls: 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize'},
                      {dir: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize'},
                      {dir: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'},
                      {dir: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize'},
                      {dir: 'w', cls: 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize'},
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.dir}
                      onPointerDown={(e) => startResize(e, el, h.dir)}
                      className={`absolute h-3.5 w-3.5 xl:h-3 xl:w-3 rounded-xs bg-white border-2 border-[#7EA8FF] shadow-sm after:content-[''] after:absolute after:-inset-2.5 ${h.cls}`}
                    />
                  ))}
                </>
              )}
            </div>
          );
        })}

        {/* Smart Alignment Guides */}
        {smartGuideLines.x.map((gx, i) => (
          <div
            key={`gx-${i}`}
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-pink-500 z-50"
            style={{left: gx}}
          />
        ))}
        {smartGuideLines.y.map((gy, i) => (
          <div
            key={`gy-${i}`}
            className="pointer-events-none absolute left-0 right-0 h-px bg-pink-500 z-50"
            style={{top: gy}}
          />
        ))}

        {/* Smart Equal-Spacing Indicators */}
        {spacingGaps.map((gap, i) => (
          <div
            key={`gap-${i}`}
            className="pointer-events-none absolute z-50 flex items-center justify-center"
            style={{
              left: gap.x,
              top: gap.y - 10,
              width: Math.max(12, gap.length),
              height: 20,
            }}
          >
            <div className="w-full h-px bg-pink-500 relative flex items-center justify-center">
              <span className="bg-pink-500 text-white text-[9px] font-mono-tabular px-1 rounded">
                {gap.label}
              </span>
            </div>
          </div>
        ))}

        {/* Live Drag-to-Draw Rubber Band Preview */}
        {drawBox && (
          <svg
            className="pointer-events-none absolute inset-0 overflow-visible z-50"
            width={width}
            height={height}
          >
            {(() => {
              const bx = Math.min(drawBox.x1, drawBox.x2);
              const by = Math.min(drawBox.y1, drawBox.y2);
              const bw = Math.max(4, Math.abs(drawBox.x2 - drawBox.x1));
              const bh = Math.max(4, Math.abs(drawBox.y2 - drawBox.y1));
              return (
                <>
                  {activeTool === 'draw-rect' || activeTool === 'draw-text' ? (
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      rx={activeTool === 'draw-rect' ? 8 : 4}
                      fill={activeTool === 'draw-text' ? 'rgba(126,168,255,0.12)' : 'rgba(129,116,217,0.28)'}
                      stroke="#7EA8FF"
                      strokeWidth={2 / camera.zoom}
                      strokeDasharray={activeTool === 'draw-text' ? '5 3' : undefined}
                    />
                  ) : activeTool === 'draw-circle' ? (
                    <ellipse
                      cx={bx + bw / 2}
                      cy={by + bh / 2}
                      rx={bw / 2}
                      ry={bh / 2}
                      fill="rgba(129,116,217,0.28)"
                      stroke="#7EA8FF"
                      strokeWidth={2 / camera.zoom}
                    />
                  ) : activeTool === 'draw-triangle' ? (
                    <polygon
                      points={`${bx + bw / 2},${by} ${bx + bw},${by + bh} ${bx},${by + bh}`}
                      fill="rgba(129,116,217,0.28)"
                      stroke="#7EA8FF"
                      strokeWidth={2 / camera.zoom}
                    />
                  ) : activeTool === 'draw-star' ? (
                    <polygon
                      points={`${bx + bw * 0.5},${by} ${bx + bw * 0.62},${by + bh * 0.36} ${bx + bw},${by + bh * 0.38} ${bx + bw * 0.69},${by + bh * 0.6} ${bx + bw * 0.78},${by + bh} ${bx + bw * 0.5},${by + bh * 0.76} ${bx + bw * 0.22},${by + bh} ${bx + bw * 0.31},${by + bh * 0.6} ${bx},${by + bh * 0.38} ${bx + bw * 0.38},${by + bh * 0.36}`}
                      fill="rgba(129,116,217,0.28)"
                      stroke="#7EA8FF"
                      strokeWidth={2 / camera.zoom}
                    />
                  ) : (
                    <line
                      x1={drawBox.x1}
                      y1={drawBox.y1}
                      x2={drawBox.x2}
                      y2={drawBox.y2}
                      stroke="#7EA8FF"
                      strokeWidth={3 / camera.zoom}
                      strokeLinecap="round"
                    />
                  )}
                </>
              );
            })()}
          </svg>
        )}

        {/* Live Transform HUD Pill */}
        {transformHud && (
          <div
            style={{
              left: transformHud.x,
              top: transformHud.y - 28 / camera.zoom,
              transform: `scale(${1 / camera.zoom})`,
              transformOrigin: 'bottom left',
            }}
            className="pointer-events-none absolute z-50 rounded-lg bg-slate-900/90 px-2 py-0.5 text-[10px] font-mono-tabular font-semibold text-white shadow"
          >
            {transformHud.text}
          </div>
        )}

        {/* Marquee Multi-Select Box */}
        {marquee && (
          <div
            className="pointer-events-none absolute border border-[#7EA8FF] bg-[#7EA8FF]/15 z-50"
            style={{
              left: Math.min(marquee.x1, marquee.x2),
              top: Math.min(marquee.y1, marquee.y2),
              width: Math.abs(marquee.x2 - marquee.x1),
              height: Math.abs(marquee.y2 - marquee.y1),
            }}
          />
        )}

        {/* Zoom Region Drag Marquee Box */}
        {zoomBox && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-[#8174D9] bg-[#8174D9]/12 z-50"
            style={{
              left: Math.min(zoomBox.x1, zoomBox.x2),
              top: Math.min(zoomBox.y1, zoomBox.y2),
              width: Math.abs(zoomBox.x2 - zoomBox.x1),
              height: Math.abs(zoomBox.y2 - zoomBox.y1),
            }}
          />
        )}
      </div>

      {/* Bottom Floating Stage Canvas Tool Dock */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        data-testid="slide-canvas-tool-dock"
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 neu-surface-sm rounded-2xl px-2 py-1.5 flex items-center gap-1 shadow-lg max-w-[calc(100%-1.5rem)] overflow-x-auto no-scrollbar"
      >
        {stageTools.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onChangeTool(tool.id)}
              title={tool.title}
              aria-label={tool.title}
              data-testid={`slide-tool-${tool.id}`}
              className={`rounded-xl p-1.5 min-h-[36px] min-w-[36px] xl:min-h-0 xl:min-w-0 flex items-center justify-center shrink-0 transition cursor-pointer ${
                isActive ? 'neu-inset-sm text-[var(--accent)]' : 'hover:bg-[var(--accent-soft)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}
        <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5 shrink-0" />
        <button
          type="button"
          onClick={onFitSlide}
          title="Fit Slide to Viewport (Ctrl+0)"
          aria-label="Fit Slide to Viewport"
          data-testid="slide-tool-fit"
          className="rounded-xl p-1.5 min-h-[36px] min-w-[36px] xl:min-h-0 xl:min-w-0 flex items-center justify-center shrink-0 transition cursor-pointer hover:bg-[var(--accent-soft)]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        {guides.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeGuides([])}
            title="Clear custom ruler guides"
            className="neu-btn rounded-xl px-2 py-1 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ml-1"
          >
            Clear Guides
          </button>
        )}
      </div>

      {/* Right-click Object Context Menu (with Quick Contextual Toolbar) */}
      {ctxMenu && (
        <div
          data-testid="slide-context-menu"
          className="fixed z-50 neu-surface rounded-2xl p-2 w-64 max-w-[calc(100vw-24px)] max-h-[72dvh] overflow-y-auto shadow-xl text-xs space-y-0.5"
          style={{
            left: Math.max(12, Math.min(ctxMenu.x, window.innerWidth - 268)),
            top: Math.max(12, Math.min(ctxMenu.y, window.innerHeight - 360)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {primarySelected && (
            <div
              data-testid="slide-floating-toolbar"
              className="flex flex-wrap items-center gap-1 pb-2 mb-1.5 border-b border-[var(--border-hairline)]"
            >
              {(primarySelected.kind === 'shape' || primarySelected.kind === 'text') && (
                <label
                  title="Quick Color"
                  onClick={(e) => e.stopPropagation()}
                  className="h-6 w-6 rounded-lg overflow-hidden cursor-pointer border border-white/60 shrink-0 flex items-center justify-center"
                >
                  <input
                    type="color"
                    value={
                      primarySelected.kind === 'text'
                        ? primarySelected.color || '#0F172A'
                        : primarySelected.fill || '#8174D9'
                    }
                    onChange={(e) => {
                      const next = e.target.value;
                      onUpdateElements(
                        (els) =>
                          els.map((el) =>
                            selectedIds.includes(el.id)
                              ? el.kind === 'text'
                                ? {...el, color: next}
                                : {...el, fill: next}
                              : el
                          ),
                        true
                      );
                    }}
                    className="h-8 w-8 -m-1 border-0 bg-transparent cursor-pointer"
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() => {
                  onContextAction('duplicate');
                  setCtxMenu(null);
                }}
                className="neu-btn rounded-lg p-1.5 cursor-pointer"
                title="Duplicate (Ctrl+D)"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              {selectedIds.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    onContextAction('group');
                    setCtxMenu(null);
                  }}
                  className="neu-btn rounded-lg p-1.5 cursor-pointer"
                  title="Group (Ctrl+G)"
                >
                  <GroupIcon className="h-3.5 w-3.5" />
                </button>
              )}
              {primarySelected.groupId && (
                <button
                  type="button"
                  onClick={() => {
                    onContextAction('ungroup');
                    setCtxMenu(null);
                  }}
                  className="neu-btn rounded-lg p-1.5 cursor-pointer"
                  title="Ungroup (Ctrl+Shift+G)"
                >
                  <Ungroup className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onAlignCenterH();
                  setCtxMenu(null);
                }}
                className="neu-btn rounded-lg p-1.5 cursor-pointer"
                title="Center Horizontally on Slide"
              >
                <AlignCenterVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onContextAction('front');
                  setCtxMenu(null);
                }}
                className="neu-btn rounded-lg p-1.5 cursor-pointer"
                title="Bring to Front"
              >
                <ArrowUpToLine className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onContextAction('lock');
                  setCtxMenu(null);
                }}
                className="neu-btn rounded-lg p-1.5 cursor-pointer"
                title={primarySelected.locked ? 'Unlock' : 'Lock'}
              >
                {primarySelected.locked ? (
                  <Lock className="h-3.5 w-3.5 text-amber-500" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onContextAction('delete');
                  setCtxMenu(null);
                }}
                className="neu-btn rounded-lg p-1.5 text-[var(--status-danger)] cursor-pointer"
                title="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {[
            {label: 'Duplicate (Ctrl+D)', action: 'duplicate'},
            {label: 'Copy (Ctrl+C)', action: 'copy'},
            {label: 'Paste (Ctrl+V)', action: 'paste'},
            {label: 'Bring to Front', action: 'front'},
            {label: 'Send to Back', action: 'back'},
            {label: 'Group (Ctrl+G)', action: 'group'},
            {label: 'Ungroup (Ctrl+Shift+G)', action: 'ungroup'},
            {label: 'Lock / Unlock', action: 'lock'},
            {label: 'Delete', action: 'delete'},
          ].map((item) => (
            <button
              key={item.action}
              type="button"
              onClick={() => {
                onContextAction(item.action as Parameters<typeof onContextAction>[0]);
                setCtxMenu(null);
              }}
              className={`w-full text-left px-3 py-1.5 rounded-xl hover:bg-[var(--accent-soft)] cursor-pointer ${
                item.action === 'delete' ? 'text-[var(--status-danger)] font-semibold' : ''
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

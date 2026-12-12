import React, {useMemo, useRef, useState} from 'react';
import {Minimize2, Maximize2} from 'lucide-react';
import type {CanvasPage} from '../../types/creova';
import type {CameraState} from '../../utils/canvasViewportEngine';
import type {WorldRect} from '../../utils/spatialIndex';

interface CanvasMinimapProps {
  artboards: CanvasPage[];
  activeArtboardId: string;
  objectBounds: WorldRect[];
  camera: CameraState;
  viewportSize: {width: number; height: number};
  onPanToWorldPoint: (worldX: number, worldY: number) => void;
}

const MAP_W = 196;
const MAP_H = 124;

export const CanvasMinimap: React.FC<CanvasMinimapProps> = ({
  artboards,
  activeArtboardId,
  objectBounds,
  camera,
  viewportSize,
  onPanToWorldPoint,
}) => {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const worldView = useMemo(() => {
    const vpLeft = -camera.panX / camera.zoom;
    const vpTop = -camera.panY / camera.zoom;
    const vpW = viewportSize.width / camera.zoom;
    const vpH = viewportSize.height / camera.zoom;
    return {left: vpLeft, top: vpTop, width: vpW, height: vpH, right: vpLeft + vpW, bottom: vpTop + vpH};
  }, [camera, viewportSize]);

  const extent = useMemo(() => {
    let minX = worldView.left;
    let minY = worldView.top;
    let maxX = worldView.right;
    let maxY = worldView.bottom;

    for (const ab of artboards) {
      const ax = ab.x ?? 0;
      const ay = ab.y ?? 0;
      minX = Math.min(minX, ax);
      minY = Math.min(minY, ay);
      maxX = Math.max(maxX, ax + ab.width);
      maxY = Math.max(maxY, ay + ab.height);
    }
    for (const r of objectBounds) {
      minX = Math.min(minX, r.left);
      minY = Math.min(minY, r.top);
      maxX = Math.max(maxX, r.right);
      maxY = Math.max(maxY, r.bottom);
    }

    const pad = 280;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    const width = Math.max(400, maxX - minX);
    const height = Math.max(260, maxY - minY);
    const scale = Math.min((MAP_W - 12) / width, (MAP_H - 12) / height);
    const offsetX = (MAP_W - width * scale) / 2;
    const offsetY = (MAP_H - height * scale) / 2;
    return {minX, minY, scale, offsetX, offsetY};
  }, [artboards, objectBounds, worldView]);

  const toWorldFromClient = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return {x: 0, y: 0};
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - extent.offsetX) / extent.scale + extent.minX,
      y: (sy - extent.offsetY) / extent.scale + extent.minY,
    };
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="neu-surface-sm rounded-xl px-2.5 py-1.5 text-[10px] font-semibold flex items-center gap-1.5 cursor-pointer shadow-md"
        title="Show canvas minimap"
      >
        <Maximize2 className="h-3 w-3 text-[var(--accent)]" />
        <span>Minimap</span>
      </button>
    );
  }

  const projectX = (wx: number) => (wx - extent.minX) * extent.scale + extent.offsetX;
  const projectY = (wy: number) => (wy - extent.minY) * extent.scale + extent.offsetY;

  return (
    <div
      className="neu-surface rounded-2xl p-2 shadow-lg select-none"
      data-testid="canvas-minimap"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[10px] font-semibold text-[var(--text-muted)]">
          Minimap · {artboards.length} artboard{artboards.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer p-0.5"
          title="Minimize minimap"
        >
          <Minimize2 className="h-3 w-3" />
        </button>
      </div>
      <svg
        ref={svgRef}
        width={MAP_W}
        height={MAP_H}
        className="neu-inset-sm rounded-xl cursor-crosshair block touch-none"
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          const pt = toWorldFromClient(e.clientX, e.clientY);
          onPanToWorldPoint(pt.x, pt.y);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const pt = toWorldFromClient(e.clientX, e.clientY);
          onPanToWorldPoint(pt.x, pt.y);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
        }}
      >
        {/* Artboards */}
        {artboards.map((ab) => {
          const ax = projectX(ab.x ?? 0);
          const ay = projectY(ab.y ?? 0);
          const aw = Math.max(6, ab.width * extent.scale);
          const ah = Math.max(6, ab.height * extent.scale);
          const isActive = ab.id === activeArtboardId;
          return (
            <rect
              key={ab.id}
              x={ax}
              y={ay}
              width={aw}
              height={ah}
              rx={2}
              fill={ab.background || '#FFFFFF'}
              stroke={isActive ? '#8174D9' : '#94A3B8'}
              strokeWidth={isActive ? 1.5 : 0.8}
            />
          );
        })}

        {/* Object footprints (capped to 400 dots in minimap for speed) */}
        {objectBounds.slice(0, 400).map((b, idx) => (
          <rect
            key={idx}
            x={projectX(b.left)}
            y={projectY(b.top)}
            width={Math.max(2, (b.right - b.left) * extent.scale)}
            height={Math.max(2, (b.bottom - b.top) * extent.scale)}
            fill="rgba(129, 116, 217, 0.45)"
          />
        ))}

        {/* Active viewport frame */}
        <rect
          x={projectX(worldView.left)}
          y={projectY(worldView.top)}
          width={Math.max(8, worldView.width * extent.scale)}
          height={Math.max(8, worldView.height * extent.scale)}
          rx={2}
          fill="rgba(126, 168, 255, 0.18)"
          stroke="#4F46E5"
          strokeWidth={1.4}
        />
      </svg>
    </div>
  );
};

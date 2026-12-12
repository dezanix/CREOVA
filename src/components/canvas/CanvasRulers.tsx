import React from 'react';
import type {CanvasGuide} from '../../types/creova';
import type {CameraState} from '../../utils/canvasViewportEngine';

interface CanvasRulersProps {
  visible: boolean;
  camera: CameraState;
  viewportSize: {width: number; height: number};
  guides: CanvasGuide[];
  onAddGuide: (axis: 'x' | 'y', position: number) => void;
  onRemoveGuide: (id: string) => void;
}

function getTickStep(zoom: number): number {
  const targetWorld = 90 / Math.max(0.08, zoom);
  const steps = [25, 50, 100, 200, 250, 500, 1000, 2000];
  return steps.find((s) => s >= targetWorld) ?? 2000;
}

export const CanvasRulers: React.FC<CanvasRulersProps> = ({
  visible,
  camera,
  viewportSize,
  guides,
  onAddGuide,
  onRemoveGuide,
}) => {
  if (!visible || viewportSize.width <= 0 || viewportSize.height <= 0) return null;

  const step = getTickStep(camera.zoom);
  const worldLeft = -camera.panX / camera.zoom;
  const worldRight = worldLeft + viewportSize.width / camera.zoom;
  const worldTop = -camera.panY / camera.zoom;
  const worldBottom = worldTop + viewportSize.height / camera.zoom;

  const startX = Math.floor(worldLeft / step) * step;
  const startY = Math.floor(worldTop / step) * step;

  const xTicks: number[] = [];
  for (let wx = startX; wx <= worldRight && xTicks.length < 40; wx += step) {
    xTicks.push(wx);
  }

  const yTicks: number[] = [];
  for (let wy = startY; wy <= worldBottom && yTicks.length < 40; wy += step) {
    yTicks.push(wy);
  }

  return (
    <>
      {/* Corner intersection box */}
      <div
        className="absolute top-0 left-0 z-20 h-6 w-6 neu-surface-sm border-r border-b border-[var(--border-hairline)] flex items-center justify-center text-[8px] font-mono-tabular text-[var(--text-muted)] select-none"
        title="Click rulers to add guides"
      >
        px
      </div>

      {/* Horizontal Top Ruler (click adds vertical X guide at world X) */}
      <div
        className="absolute top-0 left-6 right-0 z-20 h-6 bg-[var(--surface-base)]/85 backdrop-blur-xs border-b border-[var(--border-hairline)] overflow-hidden select-none cursor-crosshair"
        title="Click top ruler to drop a vertical guide"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const sx = e.clientX - rect.left + 24;
          const worldX = Math.round((sx - camera.panX) / camera.zoom);
          onAddGuide('x', worldX);
        }}
      >
        {xTicks.map((wx) => {
          const sx = wx * camera.zoom + camera.panX - 24;
          if (sx < -20 || sx > viewportSize.width) return null;
          return (
            <div
              key={wx}
              style={{left: sx}}
              className="absolute bottom-0 h-3 border-l border-[var(--text-muted)]/45 pl-1 text-[9px] font-mono-tabular text-[var(--text-muted)] pointer-events-none"
            >
              {Math.round(wx)}
            </div>
          );
        })}
        {guides
          .filter((g) => g.axis === 'x')
          .map((g) => {
            const sx = g.position * camera.zoom + camera.panX - 24;
            return (
              <button
                key={g.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveGuide(g.id);
                }}
                style={{left: sx - 5}}
                className="absolute top-0.5 h-5 w-2.5 rounded-sm bg-cyan-500 text-white text-[8px] leading-none flex items-center justify-center cursor-pointer"
                title={`Guide X=${g.position}px (click to remove)`}
              >
                ×
              </button>
            );
          })}
      </div>

      {/* Vertical Left Ruler (click adds horizontal Y guide at world Y) */}
      <div
        className="absolute top-6 bottom-0 left-0 z-20 w-6 bg-[var(--surface-base)]/85 backdrop-blur-xs border-r border-[var(--border-hairline)] overflow-hidden select-none cursor-crosshair"
        title="Click left ruler to drop a horizontal guide"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const sy = e.clientY - rect.top + 24;
          const worldY = Math.round((sy - camera.panY) / camera.zoom);
          onAddGuide('y', worldY);
        }}
      >
        {yTicks.map((wy) => {
          const sy = wy * camera.zoom + camera.panY - 24;
          if (sy < -20 || sy > viewportSize.height) return null;
          return (
            <div
              key={wy}
              style={{top: sy}}
              className="absolute right-0 w-3 border-t border-[var(--text-muted)]/45 pt-0.5 text-[8px] font-mono-tabular text-[var(--text-muted)] leading-none pointer-events-none"
            >
              <span className="block -rotate-90 origin-top-left translate-y-4 -translate-x-1">
                {Math.round(wy)}
              </span>
            </div>
          );
        })}
        {guides
          .filter((g) => g.axis === 'y')
          .map((g) => {
            const sy = g.position * camera.zoom + camera.panY - 24;
            return (
              <button
                key={g.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveGuide(g.id);
                }}
                style={{top: sy - 5}}
                className="absolute left-0.5 w-5 h-2.5 rounded-sm bg-cyan-500 text-white text-[8px] leading-none flex items-center justify-center cursor-pointer"
                title={`Guide Y=${g.position}px (click to remove)`}
              >
                ×
              </button>
            );
          })}
      </div>
    </>
  );
};

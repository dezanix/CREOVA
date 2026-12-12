import React, {useMemo, useRef, useState} from 'react';
import {Gradient, type Path, Point, type TMat2D, util} from 'fabric';
import type {CameraState} from '../../utils/canvasViewportEngine';
import {
  type AnchorRef,
  findNearestPathSegment,
  insertNodeOnSegment,
  moveAnchorOrHandle,
  parsePathToSubpaths,
  setAnchorsMode,
  translateSelectedAnchors,
  type VectorSubpath,
} from '../../utils/vectorNodeModel';

interface DirectNodeOverlayProps {
  pathObj: Path;
  camera: CameraState;
  viewportSize: {width: number; height: number};
  toWorldCoords: (clientX: number, clientY: number) => {x: number; y: number};
  selectedAnchorRefs: AnchorRef[];
  onSelectAnchorRefs: (refs: AnchorRef[]) => void;
  onReplaceSubpaths: (subpaths: VectorSubpath[], commitHistory: boolean, actionLabel?: string) => void;
  onSelectObjectAtWorldPt?: (wx: number, wy: number) => void;
  stayInNodeMode?: boolean;
}

function sameRef(a: AnchorRef, b: AnchorRef): boolean {
  return a.subpathIndex === b.subpathIndex && a.anchorIndex === b.anchorIndex;
}

export const DirectNodeOverlay: React.FC<DirectNodeOverlayProps> = ({
  pathObj,
  camera,
  viewportSize,
  toWorldCoords,
  selectedAnchorRefs,
  onSelectAnchorRefs,
  onReplaceSubpaths,
  onSelectObjectAtWorldPt,
  stayInNodeMode = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const latestSubpathsRef = useRef<VectorSubpath[] | null>(null);
  const [dragging, setDragging] = useState<{
    kind: 'anchor' | 'in' | 'out' | 'marquee';
    primaryRef?: AnchorRef;
    startWorld: {x: number; y: number};
    curWorld: {x: number; y: number};
    snapshotSubpaths: VectorSubpath[];
    snapshotInvMat: TMat2D;
    snapshotOffset: {x: number; y: number};
  } | null>(null);

  const [segHover, setSegHover] = useState<{
    subpathIndex: number;
    segIndex: number;
    t: number;
    worldPt: {x: number; y: number};
  } | null>(null);

  const mat = pathObj.calcTransformMatrix();
  const invMat = util.invertTransform(mat);
  const offset = pathObj.pathOffset ?? {x: 0, y: 0};

  const toLocalWith = (
    wx: number,
    wy: number,
    targetInvMat: TMat2D,
    targetOffset: {x: number; y: number}
  ) => {
    const lp = util.transformPoint(new Point(wx, wy), targetInvMat);
    return {x: lp.x + targetOffset.x, y: lp.y + targetOffset.y};
  };

  const toLocal = (wx: number, wy: number) => toLocalWith(wx, wy, invMat, offset);

  const toWorld = (lx: number, ly: number) => {
    const wp = util.transformPoint(new Point(lx - offset.x, ly - offset.y), mat);
    return {x: wp.x, y: wp.y};
  };

  const captureSvgPointer = (pointerId: number) => {
    try {
      svgRef.current?.setPointerCapture?.(pointerId);
    } catch {
      // ignore synthetic events
    }
  };

  const releaseSvgPointer = (pointerId: number) => {
    try {
      if (svgRef.current?.hasPointerCapture?.(pointerId)) {
        svgRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      // ignore synthetic events
    }
  };

  const subpaths = useMemo(() => parsePathToSubpaths(pathObj), [pathObj]);

  const worldSubpaths = useMemo(() => {
    return subpaths.map((sp, spIdx) => ({
      closed: sp.closed,
      anchors: sp.anchors.map((a, aIdx) => ({
        anchor: a,
        ref: {subpathIndex: spIdx, anchorIndex: aIdx},
        wAnchor: toWorld(a.x, a.y),
        wIn: a.inX !== undefined && a.inY !== undefined ? toWorld(a.inX, a.inY) : null,
        wOut: a.outX !== undefined && a.outY !== undefined ? toWorld(a.outX, a.outY) : null,
      })),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subpaths, pathObj]);

  const outlinePathD = useMemo(() => {
    return worldSubpaths
      .map((sp) => {
        const list = sp.anchors;
        if (list.length === 0) return '';
        const parts: string[] = [`M ${list[0].wAnchor.x.toFixed(1)} ${list[0].wAnchor.y.toFixed(1)}`];
        const count = sp.closed ? list.length : list.length - 1;
        for (let i = 0; i < count; i += 1) {
          const cur = list[i];
          const next = list[(i + 1) % list.length];
          if (cur.wOut || next.wIn) {
            const c1 = cur.wOut ?? cur.wAnchor;
            const c2 = next.wIn ?? next.wAnchor;
            parts.push(
              `C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${next.wAnchor.x.toFixed(1)} ${next.wAnchor.y.toFixed(1)}`
            );
          } else {
            parts.push(`L ${next.wAnchor.x.toFixed(1)} ${next.wAnchor.y.toFixed(1)}`);
          }
        }
        if (sp.closed) parts.push('Z');
        return parts.join(' ');
      })
      .join(' ');
  }, [worldSubpaths]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
      data-testid="direct-node-overlay"
      className="absolute inset-0 h-full w-full z-20 cursor-default touch-none"
      onPointerDown={(e) => {
        if (e.button === 2) return;
        e.stopPropagation();
        const pt = toWorldCoords(e.clientX, e.clientY);

        // If hovering over a segment edge -> Insert Node via de Casteljau split!
        if (segHover) {
          const {subpaths: updated, inserted} = insertNodeOnSegment(
            subpaths,
            segHover.subpathIndex,
            segHover.segIndex,
            segHover.t
          );
          if (inserted) {
            onSelectAnchorRefs([inserted]);
            onReplaceSubpaths(updated, true, 'Insert Anchor Node');
            setSegHover(null);
            return;
          }
        }

        captureSvgPointer(e.pointerId);
        latestSubpathsRef.current = null;
        // Start marquee box selection for nodes (or switch object if Alt+Click outside)
        setDragging({
          kind: 'marquee',
          startWorld: pt,
          curWorld: pt,
          snapshotSubpaths: subpaths,
          snapshotInvMat: [...invMat] as TMat2D,
          snapshotOffset: {x: offset.x, y: offset.y},
        });
      }}
      onPointerMove={(e) => {
        const pt = toWorldCoords(e.clientX, e.clientY);

        if (!dragging) {
          const lp = toLocal(pt.x, pt.y);
          const hitSeg = findNearestPathSegment(subpaths, lp.x, lp.y, 10 / camera.zoom);
          if (hitSeg) {
            setSegHover({
              subpathIndex: hitSeg.subpathIndex,
              segIndex: hitSeg.segIndex,
              t: hitSeg.t,
              worldPt: toWorld(hitSeg.point.x, hitSeg.point.y),
            });
          } else {
            setSegHover(null);
          }
          return;
        }

        if (dragging.kind === 'marquee') {
          setDragging({...dragging, curWorld: pt});
          return;
        }

        if (dragging.kind === 'anchor' && dragging.primaryRef) {
          const startL = toLocalWith(
            dragging.startWorld.x,
            dragging.startWorld.y,
            dragging.snapshotInvMat,
            dragging.snapshotOffset
          );
          const curL = toLocalWith(
            pt.x,
            pt.y,
            dragging.snapshotInvMat,
            dragging.snapshotOffset
          );
          const dx = curL.x - startL.x;
          const dy = curL.y - startL.y;

          const activeSet = selectedAnchorRefs.some((r) => sameRef(r, dragging.primaryRef!))
            ? selectedAnchorRefs
            : [dragging.primaryRef];
          const updated = translateSelectedAnchors(
            dragging.snapshotSubpaths,
            activeSet,
            dx,
            dy
          );
          latestSubpathsRef.current = updated;
          onReplaceSubpaths(updated, false);
          return;
        }

        if ((dragging.kind === 'in' || dragging.kind === 'out') && dragging.primaryRef) {
          const curL = toLocalWith(
            pt.x,
            pt.y,
            dragging.snapshotInvMat,
            dragging.snapshotOffset
          );
          const updated = moveAnchorOrHandle(
            dragging.snapshotSubpaths,
            dragging.primaryRef,
            dragging.kind,
            curL.x,
            curL.y,
            e.altKey
          );
          latestSubpathsRef.current = updated;
          onReplaceSubpaths(updated, false);
        }
      }}
      onPointerUp={(e) => {
        if (!dragging) return;
        releaseSvgPointer(e.pointerId);
        const pt = toWorldCoords(e.clientX, e.clientY);

        if (dragging.kind === 'marquee') {
          const dragDist = Math.hypot(
            pt.x - dragging.startWorld.x,
            pt.y - dragging.startWorld.y
          );
          if (dragDist < 4 / camera.zoom) {
            if (e.shiftKey) {
              // keep selection
            } else if (stayInNodeMode) {
              onSelectAnchorRefs([]);
            } else if (onSelectObjectAtWorldPt) {
              onSelectObjectAtWorldPt(pt.x, pt.y);
            } else {
              onSelectAnchorRefs([]);
            }
          } else {
            const minX = Math.min(dragging.startWorld.x, pt.x);
            const maxX = Math.max(dragging.startWorld.x, pt.x);
            const minY = Math.min(dragging.startWorld.y, pt.y);
            const maxY = Math.max(dragging.startWorld.y, pt.y);
            const inside: AnchorRef[] = [];
            worldSubpaths.forEach((sp) => {
              sp.anchors.forEach((item) => {
                if (
                  item.wAnchor.x >= minX &&
                  item.wAnchor.x <= maxX &&
                  item.wAnchor.y >= minY &&
                  item.wAnchor.y <= maxY
                ) {
                  inside.push(item.ref);
                }
              });
            });
            onSelectAnchorRefs(inside);
          }
          latestSubpathsRef.current = null;
          setDragging(null);
          return;
        }

        // Commit the exact final subpaths from this drag + push undo snapshot
        const movedDist = Math.hypot(
          pt.x - dragging.startWorld.x,
          pt.y - dragging.startWorld.y
        );
        if (movedDist >= 1.5 / camera.zoom) {
          const finalSubs = latestSubpathsRef.current ?? parsePathToSubpaths(pathObj);
          onReplaceSubpaths(finalSubs, true, 'Edit Vector Node');
        }
        latestSubpathsRef.current = null;
        setDragging(null);
      }}
      onPointerCancel={(e) => {
        if (!dragging) return;
        releaseSvgPointer(e.pointerId);
        latestSubpathsRef.current = null;
        setDragging(null);
      }}
    >
      <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
        {/* Crisp Vector Path Spine Highlight */}
        {outlinePathD && (
          <path
            d={outlinePathD}
            fill="none"
            stroke="#6366F1"
            strokeWidth={1.6 / camera.zoom}
          />
        )}

        {/* Segment Click-to-Insert-Node Preview Dot */}
        {segHover && !dragging && (
          <g className="pointer-events-none">
            <circle
              cx={segHover.worldPt.x}
              cy={segHover.worldPt.y}
              r={5.5 / camera.zoom}
              fill="#10B981"
              stroke="#FFFFFF"
              strokeWidth={1.8 / camera.zoom}
            />
          </g>
        )}

        {/* Anchors & Handles */}
        {worldSubpaths.map((sp) =>
          sp.anchors.map(({anchor, ref, wAnchor, wIn, wOut}) => {
            const isSelected = selectedAnchorRefs.some((r) => sameRef(r, ref));
            const isSmooth = anchor.mode === 'smooth' || anchor.mode === 'symmetric';
            const size = (isSelected ? 11 : 9) / camera.zoom;

            return (
              <g key={`${ref.subpathIndex}:${ref.anchorIndex}`}>
                {/* Render Handles when anchor is selected or already has curve handles */}
                {(isSelected || wIn) && wIn && (
                  <>
                    <line
                      x1={wAnchor.x}
                      y1={wAnchor.y}
                      x2={wIn.x}
                      y2={wIn.y}
                      stroke="#06B6D4"
                      strokeWidth={1.5 / camera.zoom}
                    />
                    <g
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        captureSvgPointer(e.pointerId);
                        latestSubpathsRef.current = null;
                        if (!isSelected) onSelectAnchorRefs([ref]);
                        const pt = toWorldCoords(e.clientX, e.clientY);
                        setDragging({
                          kind: 'in',
                          primaryRef: ref,
                          startWorld: pt,
                          curWorld: pt,
                          snapshotSubpaths: subpaths,
                          snapshotInvMat: [...invMat] as TMat2D,
                          snapshotOffset: {x: offset.x, y: offset.y},
                        });
                      }}
                    >
                      <circle
                        cx={wIn.x}
                        cy={wIn.y}
                        r={16 / camera.zoom}
                        fill="transparent"
                      />
                      <circle
                        cx={wIn.x}
                        cy={wIn.y}
                        r={5 / camera.zoom}
                        fill="#06B6D4"
                        stroke="#FFFFFF"
                        strokeWidth={1.8 / camera.zoom}
                        data-testid={`node-handle-in-${ref.subpathIndex}-${ref.anchorIndex}`}
                      />
                    </g>
                  </>
                )}

                {(isSelected || wOut) && wOut && (
                  <>
                    <line
                      x1={wAnchor.x}
                      y1={wAnchor.y}
                      x2={wOut.x}
                      y2={wOut.y}
                      stroke="#EC4899"
                      strokeWidth={1.5 / camera.zoom}
                    />
                    <g
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        captureSvgPointer(e.pointerId);
                        latestSubpathsRef.current = null;
                        if (!isSelected) onSelectAnchorRefs([ref]);
                        const pt = toWorldCoords(e.clientX, e.clientY);
                        setDragging({
                          kind: 'out',
                          primaryRef: ref,
                          startWorld: pt,
                          curWorld: pt,
                          snapshotSubpaths: subpaths,
                          snapshotInvMat: [...invMat] as TMat2D,
                          snapshotOffset: {x: offset.x, y: offset.y},
                        });
                      }}
                    >
                      <circle
                        cx={wOut.x}
                        cy={wOut.y}
                        r={16 / camera.zoom}
                        fill="transparent"
                      />
                      <circle
                        cx={wOut.x}
                        cy={wOut.y}
                        r={5 / camera.zoom}
                        fill="#EC4899"
                        stroke="#FFFFFF"
                        strokeWidth={1.8 / camera.zoom}
                        data-testid={`node-handle-out-${ref.subpathIndex}-${ref.anchorIndex}`}
                      />
                    </g>
                  </>
                )}

                {/* Anchor Point Marker: circle for smooth/symmetric, square for corner */}
                <g
                  className="cursor-move"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    const nextMode =
                      anchor.mode === 'corner'
                        ? 'smooth'
                        : anchor.mode === 'smooth'
                        ? 'symmetric'
                        : 'corner';
                    onReplaceSubpaths(
                      setAnchorsMode(subpaths, [ref], nextMode),
                      true,
                      `Convert Node (${nextMode})`
                    );
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    captureSvgPointer(e.pointerId);
                    latestSubpathsRef.current = null;
                    const pt = toWorldCoords(e.clientX, e.clientY);
                    if (e.shiftKey) {
                      const nextRefs = isSelected
                        ? selectedAnchorRefs.filter((r) => !sameRef(r, ref))
                        : [...selectedAnchorRefs, ref];
                      onSelectAnchorRefs(nextRefs);
                    } else if (!isSelected) {
                      onSelectAnchorRefs([ref]);
                    }
                    setDragging({
                      kind: 'anchor',
                      primaryRef: ref,
                      startWorld: pt,
                      curWorld: pt,
                      snapshotSubpaths: subpaths,
                      snapshotInvMat: [...invMat] as TMat2D,
                      snapshotOffset: {x: offset.x, y: offset.y},
                    });
                  }}
                >
                  <circle
                    cx={wAnchor.x}
                    cy={wAnchor.y}
                    r={16 / camera.zoom}
                    fill="transparent"
                  />
                  {isSmooth ? (
                    <circle
                      cx={wAnchor.x}
                      cy={wAnchor.y}
                      r={size * 0.52}
                      fill={isSelected ? '#8174D9' : '#FFFFFF'}
                      stroke={isSelected ? '#FFFFFF' : '#8174D9'}
                      strokeWidth={2 / camera.zoom}
                      data-testid={`node-anchor-${ref.subpathIndex}-${ref.anchorIndex}`}
                      data-node-selected={isSelected ? 'true' : 'false'}
                    />
                  ) : (
                    <rect
                      x={wAnchor.x - size / 2}
                      y={wAnchor.y - size / 2}
                      width={size}
                      height={size}
                      rx={1.5 / camera.zoom}
                      fill={isSelected ? '#8174D9' : '#FFFFFF'}
                      stroke={isSelected ? '#FFFFFF' : '#8174D9'}
                      strokeWidth={2 / camera.zoom}
                      data-testid={`node-anchor-${ref.subpathIndex}-${ref.anchorIndex}`}
                      data-node-selected={isSelected ? 'true' : 'false'}
                    />
                  )}
                </g>
              </g>
            );
          })
        )}

        {/* Node Box Marquee */}
        {dragging?.kind === 'marquee' && (
          <rect
            x={Math.min(dragging.startWorld.x, dragging.curWorld.x)}
            y={Math.min(dragging.startWorld.y, dragging.curWorld.y)}
            width={Math.abs(dragging.curWorld.x - dragging.startWorld.x)}
            height={Math.abs(dragging.curWorld.y - dragging.startWorld.y)}
            fill="rgba(129, 116, 217, 0.14)"
            stroke="#8174D9"
            strokeWidth={1.5 / camera.zoom}
            strokeDasharray="4 3"
          />
        )}
      </g>
    </svg>
  );
};

interface GradientCanvasHandleOverlayProps {
  selectedObject: Path | import('fabric').FabricObject;
  camera: CameraState;
  viewportSize: {width: number; height: number};
  toWorldCoords: (clientX: number, clientY: number) => {x: number; y: number};
  onUpdateGradientCoords: (coords: {x1: number; y1: number; x2: number; y2: number}, commit: boolean) => void;
}

export const GradientCanvasHandleOverlay: React.FC<GradientCanvasHandleOverlayProps> = ({
  selectedObject,
  camera,
  viewportSize,
  toWorldCoords,
  onUpdateGradientCoords,
}) => {
  const [draggingEnd, setDraggingEnd] = useState<'start' | 'end' | null>(null);

  if (!(selectedObject.fill instanceof Gradient)) return null;
  const grad = selectedObject.fill;
  const ow = selectedObject.width ?? 160;
  const oh = selectedObject.height ?? 160;
  const mat = selectedObject.calcTransformMatrix();
  const inv = util.invertTransform(mat);

  const c1x = Number(grad.coords?.x1 ?? 0) - ow / 2;
  const c1y = Number(grad.coords?.y1 ?? 0) - oh / 2;
  const c2x = Number(grad.coords?.x2 ?? ow) - ow / 2;
  const c2y = Number(grad.coords?.y2 ?? oh) - oh / 2;

  const wp1 = util.transformPoint(new Point(c1x, c1y), mat);
  const wp2 = util.transformPoint(new Point(c2x, c2y), mat);

  const stops = grad.colorStops ?? [];
  const startCol = stops[0]?.color ?? '#8174D9';
  const endCol = stops[stops.length - 1]?.color ?? '#FFD0E4';

  return (
    <svg
      viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
      data-testid="gradient-handles-overlay"
      className="absolute inset-0 h-full w-full pointer-events-none z-20"
      onPointerMove={(e) => {
        if (!draggingEnd) return;
        const wpt = toWorldCoords(e.clientX, e.clientY);
        const lpt = util.transformPoint(new Point(wpt.x, wpt.y), inv);
        const lx = lpt.x + ow / 2;
        const ly = lpt.y + oh / 2;
        const cur1x = Number(grad.coords?.x1 ?? 0);
        const cur1y = Number(grad.coords?.y1 ?? 0);
        const cur2x = Number(grad.coords?.x2 ?? ow);
        const cur2y = Number(grad.coords?.y2 ?? oh);
        onUpdateGradientCoords(
          draggingEnd === 'start'
            ? {x1: lx, y1: ly, x2: cur2x, y2: cur2y}
            : {x1: cur1x, y1: cur1y, x2: lx, y2: ly},
          false
        );
      }}
      onPointerUp={() => {
        if (!draggingEnd) return;
        const cur1x = Number(grad.coords?.x1 ?? 0);
        const cur1y = Number(grad.coords?.y1 ?? 0);
        const cur2x = Number(grad.coords?.x2 ?? ow);
        const cur2y = Number(grad.coords?.y2 ?? oh);
        onUpdateGradientCoords({x1: cur1x, y1: cur1y, x2: cur2x, y2: cur2y}, true);
        setDraggingEnd(null);
      }}
    >
      <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
        <line
          x1={wp1.x}
          y1={wp1.y}
          x2={wp2.x}
          y2={wp2.y}
          stroke="#FFFFFF"
          strokeWidth={3 / camera.zoom}
        />
        <line
          x1={wp1.x}
          y1={wp1.y}
          x2={wp2.x}
          y2={wp2.y}
          stroke="#343746"
          strokeWidth={1.4 / camera.zoom}
        />
        <circle
          cx={wp1.x}
          cy={wp1.y}
          r={7 / camera.zoom}
          fill={startCol}
          stroke="#FFFFFF"
          strokeWidth={2.5 / camera.zoom}
          className="pointer-events-auto cursor-move"
          onPointerDown={(e) => {
            e.stopPropagation();
            setDraggingEnd('start');
          }}
        />
        <circle
          cx={wp2.x}
          cy={wp2.y}
          r={7 / camera.zoom}
          fill={endCol}
          stroke="#FFFFFF"
          strokeWidth={2.5 / camera.zoom}
          className="pointer-events-auto cursor-move"
          onPointerDown={(e) => {
            e.stopPropagation();
            setDraggingEnd('end');
          }}
        />
      </g>
    </svg>
  );
};

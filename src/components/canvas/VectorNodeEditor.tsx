import React, {useState} from 'react';
import type {FabricObject, Path} from 'fabric';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowLeftRight,
  Expand,
  Layers,
  Link2,
  Move,
  Plus,
  Scissors,
  Sparkles,
  Spline,
  Trash2,
  Unlink,
} from 'lucide-react';
import type {NodeHandleMode} from '../../types/vector';
import type {BooleanOpExtended} from '../../utils/booleanEngine';
import {
  type BooleanOp,
  type VectorNode,
  extractPathNodes,
} from '../../utils/vectorEngine';
import {type AnchorRef, parsePathToSubpaths} from '../../utils/vectorNodeModel';
import {NumberStepper} from '../common/NumberStepper';

interface VectorNodeEditorProps {
  selectedObject: FabricObject | null;
  multiCount: number;
  editNodesOnCanvas: boolean;
  onToggleEditNodesOnCanvas: () => void;
  onConvertToPath: () => void;
  onUpdateNode: (node: VectorNode) => void;
  onToggleNodeCurve: (nodeIndex: number) => void;
  onAddNode: () => void;
  onSplitPath: () => void;
  onBooleanOp: (op: BooleanOp) => void;
  onExtendedBooleanOp?: (op: BooleanOpExtended) => void;
  onCombineCompound?: () => void;
  onSeparateCompound?: () => void;
  selectedAnchorRefs?: AnchorRef[];
  onSetNodesMode?: (mode: NodeHandleMode) => void;
  onDeleteSelectedNodes?: () => void;
  onBreakAtNode?: () => void;
  onJoinEndpoints?: () => void;
  onReversePath?: () => void;
  onAlignNodes?: (
    action: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom' | 'dist-x' | 'dist-y'
  ) => void;
  onOffsetPath?: (offsetPx: number, join: 'miter' | 'round' | 'bevel') => void;
  onSimplifyPath?: (tolerance: number) => void;
  onSmoothPath?: (tension: number) => void;
  onExpandStroke?: () => void;
  onExpandAppearance?: () => void;
  onCreateBlend?: (steps: number) => void;
  onMakeClippingMask?: () => void;
  onReleaseClippingMask?: () => void;
}

export const VectorNodeEditor: React.FC<VectorNodeEditorProps> = ({
  selectedObject,
  multiCount,
  editNodesOnCanvas,
  onToggleEditNodesOnCanvas,
  onConvertToPath,
  onUpdateNode,
  onToggleNodeCurve,
  onAddNode,
  onSplitPath,
  onBooleanOp,
  onExtendedBooleanOp,
  onCombineCompound,
  onSeparateCompound,
  selectedAnchorRefs = [],
  onSetNodesMode,
  onDeleteSelectedNodes,
  onBreakAtNode,
  onJoinEndpoints,
  onReversePath,
  onAlignNodes,
  onOffsetPath,
  onSimplifyPath,
  onSmoothPath,
  onExpandStroke,
  onExpandAppearance,
  onCreateBlend,
  onMakeClippingMask,
  onReleaseClippingMask,
}) => {
  const [offsetPx, setOffsetPx] = useState(12);
  const [offsetJoin, setOffsetJoin] = useState<'round' | 'miter' | 'bevel'>('round');
  const [simplifyTol, setSimplifyTol] = useState(6);

  const isPath = selectedObject?.type === 'path';
  const nodes = isPath ? extractPathNodes(selectedObject as Path) : [];
  const subpaths = isPath ? parsePathToSubpaths(selectedObject as Path) : [];
  const hasClipMask = Boolean(selectedObject?.clipPath);

  const runBoolean = (op: BooleanOpExtended) => {
    if (onExtendedBooleanOp) {
      onExtendedBooleanOp(op);
    } else if (op === 'union' || op === 'subtract' || op === 'intersect' || op === 'exclude') {
      onBooleanOp(op);
    }
  };

  return (
    <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
          <Spline className="h-3.5 w-3.5 text-[var(--accent)]" />
          Pathfinder, Blend &amp; Vector Tools
        </span>
        {selectedObject && !isPath && (
          <button
            type="button"
            onClick={onConvertToPath}
            className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            Convert to Path
          </button>
        )}
      </div>

      {/* Full 8-Op Planar Boolean Matrix */}
      <div className="space-y-1.5" data-testid="boolean-ops-panel">
        <div className="grid grid-cols-4 gap-1">
          {(['union', 'subtract', 'intersect', 'exclude'] as BooleanOpExtended[]).map((op) => (
            <button
              key={op}
              type="button"
              disabled={multiCount < 2}
              onClick={() => runBoolean(op)}
              className="neu-btn rounded-xl py-1.5 text-[10px] font-semibold capitalize cursor-pointer disabled:opacity-40"
              title={multiCount < 2 ? 'Select 2 shapes for Pathfinder boolean' : op}
            >
              {op}
            </button>
          ))}
        </div>
        {onExtendedBooleanOp && (
          <div className="grid grid-cols-4 gap-1">
            {(['divide', 'split', 'trim', 'outline'] as BooleanOpExtended[]).map((op) => (
              <button
                key={op}
                type="button"
                disabled={multiCount < 2}
                onClick={() => runBoolean(op)}
                className="neu-btn rounded-xl py-1 text-[10px] font-semibold capitalize cursor-pointer disabled:opacity-40"
                title={
                  op === 'divide'
                    ? 'Divide overlapping shapes into non-overlapping minimal faces'
                    : op === 'split'
                    ? 'Split shapes into face pieces keeping styling'
                    : op === 'trim'
                    ? 'Trim underlying shapes with top shape'
                    : 'Extract outline segments from overlapping paths'
                }
              >
                {op}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Compound Path Combine/Separate + Blend + Clipping Mask */}
      <div className="grid grid-cols-2 gap-1.5">
        {onCombineCompound && (
          <button
            type="button"
            disabled={multiCount < 2}
            onClick={onCombineCompound}
            className="neu-btn rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40"
            title="Combine selected shapes into a Compound Path (Ctrl+8)"
          >
            Combine Compound
          </button>
        )}
        {onSeparateCompound && (
          <button
            type="button"
            disabled={!isPath || subpaths.length < 2}
            onClick={onSeparateCompound}
            className="neu-btn rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40"
            title="Separate multi-subpath Compound Path into independent objects"
          >
            Separate Paths
          </button>
        )}
        {onCreateBlend && (
          <button
            type="button"
            disabled={multiCount < 2}
            onClick={() => onCreateBlend(5)}
            className="neu-btn rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40"
            title="Blend Tool (W): Interpolate shape & color transitions between 2 objects"
          >
            Blend (5 steps)
          </button>
        )}
        {hasClipMask && onReleaseClippingMask ? (
          <button
            type="button"
            onClick={onReleaseClippingMask}
            className="neu-btn rounded-xl py-1.5 text-[10px] font-semibold text-[var(--accent)] flex items-center justify-center gap-1 cursor-pointer"
          >
            <Layers className="h-3 w-3" />
            <span>Release Mask</span>
          </button>
        ) : (
          onMakeClippingMask && (
            <button
              type="button"
              disabled={multiCount < 2}
              onClick={onMakeClippingMask}
              className="neu-btn rounded-xl py-1.5 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              title="Clipping Mask (Ctrl+7): Clip bottom layer inside top shape"
            >
              <Layers className="h-3 w-3" />
              <span>Clip Mask</span>
            </button>
          )
        )}
      </div>

      {/* Offset Path & Expand Utilities for any selected vector object */}
      {selectedObject && (onOffsetPath || onExpandStroke || onExpandAppearance) && (
        <div className="neu-inset-sm rounded-2xl p-2 space-y-2">
          <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
            Vector Operations
          </div>
          {onOffsetPath && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <NumberStepper
                  size="xs"
                  surface="raised"
                  unit="px"
                  ariaLabel="Offset path distance"
                  min={-120}
                  max={120}
                  value={offsetPx}
                  onChange={(val) => setOffsetPx(val)}
                  className="flex-1"
                />
                <select
                  value={offsetJoin}
                  onChange={(e) => setOffsetJoin(e.target.value as 'round' | 'miter' | 'bevel')}
                  className="neu-surface-sm rounded-xl px-2 py-1.5 text-[10px] font-medium outline-none"
                >
                  <option value="round">Round</option>
                  <option value="miter">Miter</option>
                  <option value="bevel">Bevel</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => onOffsetPath(offsetPx, offsetJoin)}
                className="neu-btn w-full rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Apply Offset Path
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            {onExpandStroke && (
              <button
                type="button"
                onClick={onExpandStroke}
                className="neu-btn rounded-xl py-1 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                title="Convert stroke, dashes & arrowheads into editable filled geometry"
              >
                <Expand className="h-3 w-3" />
                <span>Expand Stroke</span>
              </button>
            )}
            {onExpandAppearance && (
              <button
                type="button"
                onClick={onExpandAppearance}
                className="neu-btn rounded-xl py-1 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                title="Flatten multi-fill, multi-stroke & transform echoes into separate paths"
              >
                <Sparkles className="h-3 w-3" />
                <span>Expand Appearance</span>
              </button>
            )}
          </div>
        </div>
      )}

      {isPath && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onToggleEditNodesOnCanvas}
            className={`w-full rounded-xl py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              editNodesOnCanvas ? 'neu-btn-accent' : 'neu-btn'
            }`}
          >
            <Move className="h-3.5 w-3.5" />
            <span>{editNodesOnCanvas ? 'Done Editing Canvas Nodes' : 'Direct Edit Nodes on Canvas'}</span>
          </button>

          {/* Direct Node Selection Tools: Mode, Break, Join, Reverse, Simplify, Smooth */}
          <div className="neu-inset-sm rounded-2xl p-2 space-y-2">
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>
                {selectedAnchorRefs.length > 0
                  ? `${selectedAnchorRefs.length} node${selectedAnchorRefs.length > 1 ? 's' : ''} selected`
                  : `${subpaths.length} subpath${subpaths.length === 1 ? '' : 's'} · ${nodes.length} anchors`}
              </span>
              {onReversePath && (
                <button
                  type="button"
                  onClick={onReversePath}
                  className="neu-btn rounded-lg px-2 py-0.5 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                  title="Reverse Path Direction (Shift+R)"
                >
                  <ArrowLeftRight className="h-2.5 w-2.5" />
                  <span>Reverse</span>
                </button>
              )}
            </div>

            {onSetNodesMode && (
              <div className="grid grid-cols-3 gap-1">
                {(['corner', 'smooth', 'symmetric'] as NodeHandleMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={selectedAnchorRefs.length === 0}
                    onClick={() => onSetNodesMode(mode)}
                    className="neu-btn rounded-lg py-1 text-[10px] font-semibold capitalize cursor-pointer disabled:opacity-40"
                    title={`Convert selected nodes to ${mode}`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-1">
              {onJoinEndpoints && (
                <button
                  type="button"
                  onClick={onJoinEndpoints}
                  className="neu-btn rounded-lg py-1 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  title="Join Endpoints (Ctrl+J)"
                >
                  <Link2 className="h-2.5 w-2.5" />
                  <span>Join</span>
                </button>
              )}
              {onBreakAtNode && (
                <button
                  type="button"
                  disabled={selectedAnchorRefs.length === 0}
                  onClick={onBreakAtNode}
                  className="neu-btn rounded-lg py-1 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  title="Break path at selected node"
                >
                  <Unlink className="h-2.5 w-2.5" />
                  <span>Break</span>
                </button>
              )}
              {onDeleteSelectedNodes && (
                <button
                  type="button"
                  disabled={selectedAnchorRefs.length === 0}
                  onClick={onDeleteSelectedNodes}
                  className="neu-btn rounded-lg py-1 text-[10px] font-semibold text-[var(--status-danger)] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  title="Delete selected anchor nodes"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            {onAlignNodes && selectedAnchorRefs.length >= 2 && (
              <div className="space-y-1 pt-1 border-t border-[var(--border-hairline)]">
                <div className="text-[9px] text-[var(--text-muted)] font-semibold">
                  Align / Distribute Nodes
                </div>
                <div className="grid grid-cols-6 gap-1">
                  <button type="button" onClick={() => onAlignNodes('left')} className="neu-btn rounded p-1 flex justify-center cursor-pointer" title="Align Nodes Left">
                    <AlignStartVertical className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => onAlignNodes('center-x')} className="neu-btn rounded p-1 flex justify-center cursor-pointer" title="Align Nodes Center X">
                    <AlignCenterVertical className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => onAlignNodes('right')} className="neu-btn rounded p-1 flex justify-center cursor-pointer" title="Align Nodes Right">
                    <AlignEndVertical className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => onAlignNodes('top')} className="neu-btn rounded p-1 flex justify-center cursor-pointer" title="Align Nodes Top">
                    <AlignStartHorizontal className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => onAlignNodes('center-y')} className="neu-btn rounded p-1 flex justify-center cursor-pointer" title="Align Nodes Middle Y">
                    <AlignCenterHorizontal className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => onAlignNodes('bottom')} className="neu-btn rounded p-1 flex justify-center cursor-pointer" title="Align Nodes Bottom">
                    <AlignEndHorizontal className="h-3 w-3" />
                  </button>
                </div>
                {selectedAnchorRefs.length >= 3 && (
                  <div className="grid grid-cols-2 gap-1">
                    <button type="button" onClick={() => onAlignNodes('dist-x')} className="neu-btn rounded py-0.5 text-[9px] font-semibold cursor-pointer">
                      Distribute Nodes H
                    </button>
                    <button type="button" onClick={() => onAlignNodes('dist-y')} className="neu-btn rounded py-0.5 text-[9px] font-semibold cursor-pointer">
                      Distribute Nodes V
                    </button>
                  </div>
                )}
              </div>
            )}

            {(onSimplifyPath || onSmoothPath) && (
              <div className="space-y-1.5 pt-1.5 border-t border-[var(--border-hairline)]">
                {onSimplifyPath && (
                  <div className="flex items-center gap-2">
                    <NumberStepper
                      size="xs"
                      surface="raised"
                      unit="px"
                      min={1}
                      max={30}
                      ariaLabel="Simplify tolerance"
                      title="Simplify tolerance (px)"
                      value={simplifyTol}
                      onChange={(val) => setSimplifyTol(Math.max(1, val))}
                      className="w-28 shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => onSimplifyPath(simplifyTol)}
                      className="neu-btn flex-1 rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer"
                    >
                      Simplify
                    </button>
                  </div>
                )}
                {onSmoothPath && (
                  <button
                    type="button"
                    onClick={() => onSmoothPath(0.5)}
                    className="neu-btn w-full rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer"
                  >
                    Smooth Path Curves
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[var(--text-muted)]">
              Anchor Nodes ({nodes.length})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onAddNode}
                className="neu-btn rounded-lg px-2 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Node
              </button>
              <button
                type="button"
                onClick={onSplitPath}
                className="neu-btn rounded-lg px-2 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Scissors className="h-3 w-3" />
                Split
              </button>
            </div>
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
            {nodes.map((node) => (
              <div
                key={node.index}
                className="neu-inset-sm rounded-xl p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                  <span className="font-semibold text-[var(--accent)]">
                    #{node.index} · {node.command}
                  </span>
                  {(node.command === 'L' || node.command === 'Q') && (
                    <button
                      type="button"
                      onClick={() => onToggleNodeCurve(node.index)}
                      className="neu-btn rounded px-1.5 py-0.5 text-[9px] font-sans font-semibold cursor-pointer"
                      title="Toggle straight line / Bezier curve"
                    >
                      {node.command === 'L' ? 'To Curve' : 'To Line'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <NumberStepper
                    size="xs"
                    surface="raised"
                    prefix="X"
                    ariaLabel={`Node ${node.index} X`}
                    value={Math.round(node.x)}
                    onChange={(val) => onUpdateNode({...node, x: val})}
                  />
                  <NumberStepper
                    size="xs"
                    surface="raised"
                    prefix="Y"
                    ariaLabel={`Node ${node.index} Y`}
                    value={Math.round(node.y)}
                    onChange={(val) => onUpdateNode({...node, y: val})}
                  />
                </div>
                {(node.cp1x !== undefined || node.cp2x !== undefined) && (
                  <div className="grid grid-cols-2 gap-2">
                    <NumberStepper
                      size="xs"
                      surface="raised"
                      prefix="C1X"
                      title="Control Point 1 X"
                      ariaLabel={`Node ${node.index} CP1 X`}
                      value={Math.round(node.cp1x ?? node.x)}
                      onChange={(val) => onUpdateNode({...node, cp1x: val})}
                    />
                    <NumberStepper
                      size="xs"
                      surface="raised"
                      prefix="C1Y"
                      title="Control Point 1 Y"
                      ariaLabel={`Node ${node.index} CP1 Y`}
                      value={Math.round(node.cp1y ?? node.y)}
                      onChange={(val) => onUpdateNode({...node, cp1y: val})}
                    />
                    {node.command === 'C' && (
                      <>
                        <NumberStepper
                          size="xs"
                          surface="raised"
                          prefix="C2X"
                          title="Control Point 2 X"
                          ariaLabel={`Node ${node.index} CP2 X`}
                          value={Math.round(node.cp2x ?? node.x)}
                          onChange={(val) => onUpdateNode({...node, cp2x: val})}
                        />
                        <NumberStepper
                          size="xs"
                          surface="raised"
                          prefix="C2Y"
                          title="Control Point 2 Y"
                          ariaLabel={`Node ${node.index} CP2 Y`}
                          value={Math.round(node.cp2y ?? node.y)}
                          onChange={(val) => onUpdateNode({...node, cp2y: val})}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

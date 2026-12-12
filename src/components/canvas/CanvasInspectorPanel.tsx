import React, {useState} from 'react';
import type {FabricObject} from 'fabric';
import {Gradient, Shadow} from 'fabric';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Italic,
  LayoutGrid,
  Link2,
  Link2Off,
  Plus,
  SlidersHorizontal,
  Trash2,
  Underline,
} from 'lucide-react';
import type {
  ArrowheadKind,
  CreovaAppearance,
  CreovaEffectsConfig,
  CreovaShapePrimitive,
  CreovaStrokeConfig,
  FillLayerItem,
  NodeHandleMode,
  StrokeAlign,
  StrokeProfileKind,
} from '../../types/vector';
import type {BooleanOpExtended} from '../../utils/booleanEngine';
import type {AutoLayoutConfig, CanvasPage, DesignTokenRecord, HorizontalConstraint, ObjectConstraints, VerticalConstraint} from '../../types/creova';
import type {SnapConfig} from '../../utils/smartSnapEngine';
import {DEFAULT_AUTO_LAYOUT} from '../../utils/autoLayoutEngine';
import type {BooleanOp, VectorNode} from '../../utils/vectorEngine';
import {
  type CornerConfig,
  type CornerStyle,
  applyRadiusToSelectedCorners,
  getShapeCornerInfo,
  toggleCornerSelection,
} from '../../utils/cornerRadiusEngine';
import {
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_STROKE_CONFIG,
  VECTOR_EFFECT_PRESETS,
  applyEffectsToObject,
  applyStrokeConfigPatch,
  buildConicGradientPattern,
  buildMeshGradientPattern,
  buildVectorPatternFill,
  resolveFillLayerValue,
} from '../../utils/vectorAppearanceEngine';
import type {AnchorRef} from '../../utils/vectorNodeModel';
import {loadGoogleFont} from '../../utils/fontManager';
import {NumberStepper} from '../common/NumberStepper';
import {SliderNumberInput} from '../common/SliderNumberInput';
import {FontPickerControl} from '../ui/FontPickerControl';
import {VectorNodeEditor} from './VectorNodeEditor';

export type AlignAction =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom'
  | 'dist-h'
  | 'dist-v';

export interface ImageAdjustmentState {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  grayscale: boolean;
}

interface CanvasInspectorPanelProps {
  selectedObject: FabricObject | null;
  multiCount: number;
  activeArtboard?: CanvasPage;
  artboardsCount?: number;
  canvasWidth: number;
  canvasHeight: number;
  canvasBackground: string;
  showGrid: boolean;
  snapConfig: SnapConfig;
  showMargins: boolean;
  workspaceBg: string;
  guidesCount?: number;
  editNodesOnCanvas: boolean;
  tokens: DesignTokenRecord[];
  onUpdateObject: (patch: Record<string, unknown>) => void;
  onUpdateCanvasDoc: (patch: {
    name?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    background?: string;
  }) => void;
  onAddArtboard?: (preset?: {name: string; width: number; height: number}) => void;
  onDuplicateArtboard?: () => void;
  onDeleteArtboard?: () => void;
  onToggleGrid: () => void;
  onUpdateSnapConfig: (patch: Partial<SnapConfig>) => void;
  onUpdateWorkspaceBg: (color: string) => void;
  onClearGuides?: () => void;
  onToggleMargins: () => void;
  onToggleEditNodesOnCanvas: () => void;
  onAlign: (action: AlignAction) => void;
  onFlip: (axis: 'x' | 'y') => void;
  onZOrder: (action: 'front' | 'forward' | 'backward' | 'back') => void;
  onApplyAutoLayout: (config: AutoLayoutConfig) => void;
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
  onUpdatePrimitive?: (next: CreovaShapePrimitive) => void;
  showGradientHandles?: boolean;
  onToggleGradientHandles?: () => void;
  onApplyImageAdjustments: (adj: ImageAdjustmentState) => void;
  onCreateBlend?: (steps: number) => void;
  onMakeClippingMask?: () => void;
  onReleaseClippingMask?: () => void;
  onToggleTextOnPath?: () => void;
  onTouchTypeStyle?: (patch: {deltaSize?: number; deltaY?: number; fill?: string}) => void;
  onApplyCornerConfig?: (config: CornerConfig, commitHistory?: boolean) => void;
  selectedCornerIndices?: number[];
  onSelectCornerIndices?: (indices: number[]) => void;
  hoveredCornerIndex?: number | null;
  onHoverCornerIndex?: (index: number | null) => void;
  revision: number;
}

const DEFAULT_IMG_ADJ: ImageAdjustmentState = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  blur: 0,
  grayscale: false,
};

export const CanvasInspectorPanel: React.FC<CanvasInspectorPanelProps> = ({
  selectedObject,
  multiCount,
  activeArtboard,
  artboardsCount = 1,
  canvasWidth,
  canvasHeight,
  canvasBackground,
  showGrid,
  snapConfig,
  showMargins,
  workspaceBg,
  guidesCount = 0,
  editNodesOnCanvas,
  tokens,
  onUpdateObject,
  onUpdateCanvasDoc,
  onAddArtboard,
  onDuplicateArtboard,
  onDeleteArtboard,
  onToggleGrid,
  onUpdateSnapConfig,
  onUpdateWorkspaceBg,
  onClearGuides,
  onToggleMargins,
  onToggleEditNodesOnCanvas,
  onAlign,
  onFlip,
  onZOrder,
  onApplyAutoLayout,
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
  onUpdatePrimitive,
  showGradientHandles = false,
  onToggleGradientHandles,
  onApplyImageAdjustments,
  onCreateBlend,
  onMakeClippingMask,
  onReleaseClippingMask,
  onToggleTextOnPath,
  onTouchTypeStyle,
  onApplyCornerConfig,
  selectedCornerIndices = [],
  onSelectCornerIndices,
  hoveredCornerIndex = null,
  onHoverCornerIndex,
}) => {
  const [autoLayout, setAutoLayout] = useState<AutoLayoutConfig>(DEFAULT_AUTO_LAYOUT);
  const [gradStart, setGradStart] = useState('#8174D9');
  const [gradMid, setGradMid] = useState('#C9E5FF');
  const [gradEnd, setGradEnd] = useState('#FFD0E4');
  const [gradAngle, setGradAngle] = useState(135);
  const [gradMode, setGradMode] = useState<'linear' | 'radial' | 'conic'>('linear');
  const [patternKind, setPatternKind] = useState<'dots' | 'stripes' | 'grid' | 'chevron'>('dots');
  const [meshColors, setMeshColors] = useState<[string, string, string, string]>([
    '#8174D9',
    '#C9E5FF',
    '#FFD0E4',
    '#10B981',
  ]);
  const [customDashText, setCustomDashText] = useState('');
  const [imgAdj, setImgAdj] = useState<ImageAdjustmentState>(DEFAULT_IMG_ADJ);
  const [touchColor, setTouchColor] = useState('#EC4899');
  const [lockAspect, setLockAspect] = useState(false);

  const colorTokens = tokens.filter((t) => t.type === 'color');
  const fontTokens = tokens.filter((t) => t.type === 'typography');
  const abX = activeArtboard?.x ?? 0;
  const abY = activeArtboard?.y ?? 0;

  if (!selectedObject) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Artboard &amp; Canvas Setup
          </div>
          {onAddArtboard && (
            <button
              type="button"
              onClick={() => onAddArtboard()}
              className="neu-btn-accent rounded-lg px-2 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              <span>Artboard</span>
            </button>
          )}
        </div>

        {/* Active Artboard Name + Quick Duplicate/Delete */}
        {activeArtboard && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={activeArtboard.name}
                onChange={(e) => onUpdateCanvasDoc({name: e.target.value})}
                className="neu-inset-sm flex-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold outline-none"
                aria-label="Artboard Name"
              />
              {onDuplicateArtboard && (
                <button
                  type="button"
                  onClick={onDuplicateArtboard}
                  className="neu-btn rounded-xl p-1.5 cursor-pointer"
                  title="Duplicate active artboard"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              )}
              {onDeleteArtboard && artboardsCount > 1 && (
                <button
                  type="button"
                  onClick={onDeleteArtboard}
                  className="neu-btn rounded-xl p-1.5 text-[var(--status-danger)] cursor-pointer"
                  title="Delete active artboard"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">World X</label>
                <NumberStepper
                  size="xs"
                  ariaLabel="Artboard World X"
                  value={Math.round(abX)}
                  onChange={(val) => onUpdateCanvasDoc({x: val})}
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">World Y</label>
                <NumberStepper
                  size="xs"
                  ariaLabel="Artboard World Y"
                  value={Math.round(abY)}
                  onChange={(val) => onUpdateCanvasDoc({y: val})}
                />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Width (px)</label>
            <NumberStepper
              size="xs"
              min={64}
              max={8192}
              ariaLabel="Artboard width"
              value={canvasWidth}
              onChange={(val) => onUpdateCanvasDoc({width: val || 1280})}
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Height (px)</label>
            <NumberStepper
              size="xs"
              min={64}
              max={8192}
              ariaLabel="Artboard height"
              value={canvasHeight}
              onChange={(val) => onUpdateCanvasDoc({height: val || 720})}
            />
          </div>
        </div>

        {/* Quick Graphic Format Presets (resize active or spawn new) */}
        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1.5">Artboard Presets</div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              {label: 'Desktop Frame', w: 1440, h: 900},
              {label: 'Mobile Frame', w: 390, h: 844},
              {label: 'A4 CV / Poster', w: 794, h: 1123},
              {label: 'Logo 1:1', w: 1000, h: 1000},
              {label: 'Event Poster', w: 1080, h: 1528},
              {label: 'Business Card', w: 1050, h: 600},
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onUpdateCanvasDoc({width: p.w, height: p.h})}
                className="neu-btn rounded-xl px-2 py-1.5 text-[10px] font-semibold text-left cursor-pointer"
              >
                <div className="truncate">{p.label}</div>
                <div className="font-mono-tabular text-[9px] text-[var(--text-muted)]">
                  {p.w}×{p.h}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-1">
              Artboard Fill
            </label>
            <div className="neu-inset-sm flex items-center gap-1.5 rounded-xl px-2 py-1">
              <input
                type="color"
                value={canvasBackground.startsWith('#') ? canvasBackground : '#FFFFFF'}
                onChange={(e) => onUpdateCanvasDoc({background: e.target.value.toUpperCase()})}
                className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={canvasBackground}
                onChange={(e) => onUpdateCanvasDoc({background: e.target.value})}
                className="font-mono-tabular w-full bg-transparent text-[11px] outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-1">
              Pasteboard BG
            </label>
            <div className="neu-inset-sm flex items-center gap-1.5 rounded-xl px-2 py-1">
              <input
                type="color"
                value={workspaceBg.startsWith('#') ? workspaceBg : '#E2E6EF'}
                onChange={(e) => onUpdateWorkspaceBg(e.target.value.toUpperCase())}
                className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
              />
              <span className="font-mono-tabular text-[11px] truncate">{workspaceBg}</span>
            </div>
          </div>
        </div>

        {colorTokens.length > 0 && (
          <div>
            <div className="text-[11px] text-[var(--text-muted)] mb-1.5">
              Apply Background Token
            </div>
            <div className="flex flex-wrap gap-1.5">
              {colorTokens.map((tok) => (
                <button
                  key={tok.id}
                  type="button"
                  onClick={() => onUpdateCanvasDoc({background: tok.value})}
                  className="h-6 w-6 rounded-lg border border-white/80 cursor-pointer"
                  style={{backgroundColor: tok.value}}
                  title={`${tok.name}: ${tok.value}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Guides, Grid & Smart Snapping Sensitivity */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
          <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Snapping &amp; Guides
          </div>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Smart Snap (Edges &amp; Centers)</span>
            <input
              type="checkbox"
              checked={snapConfig.enabled && snapConfig.snapToObjects}
              onChange={(e) =>
                onUpdateSnapConfig({enabled: e.target.checked || snapConfig.snapToGrid, snapToObjects: e.target.checked})
              }
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Equal Spacing Indicators</span>
            <input
              type="checkbox"
              checked={snapConfig.snapToSpacing}
              onChange={(e) => onUpdateSnapConfig({snapToSpacing: e.target.checked})}
            />
          </label>
          <SliderNumberInput
            compact
            label="Snap Sensitivity"
            ariaLabel="Snap sensitivity px"
            unit="px"
            min={3}
            max={18}
            hardMin={1}
            value={snapConfig.sensitivityPx}
            onChange={(val) => onUpdateSnapConfig({sensitivityPx: Math.round(val)})}
          />
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Show Alignment Grid</span>
            <input type="checkbox" checked={showGrid} onChange={onToggleGrid} />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Snap to Grid ({snapConfig.gridSize}px)</span>
            <input
              type="checkbox"
              checked={snapConfig.snapToGrid}
              onChange={(e) =>
                onUpdateSnapConfig({enabled: e.target.checked || snapConfig.snapToObjects, snapToGrid: e.target.checked})
              }
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Print Safe Margins (36px)</span>
            <input type="checkbox" checked={showMargins} onChange={onToggleMargins} />
          </label>
          {onClearGuides && guidesCount > 0 && (
            <button
              type="button"
              onClick={onClearGuides}
              className="neu-btn w-full rounded-xl py-1.5 text-[11px] font-semibold cursor-pointer"
            >
              Clear {guidesCount} Custom Guide{guidesCount === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const worldLeft = selectedObject.left ?? 0;
  const worldTop = selectedObject.top ?? 0;
  const x = Math.round(worldLeft - abX);
  const y = Math.round(worldTop - abY);
  const w = Math.max(1, Math.round((selectedObject.width ?? 0) * (selectedObject.scaleX ?? 1)));
  const h = Math.max(1, Math.round((selectedObject.height ?? 0) * (selectedObject.scaleY ?? 1)));
  const constraints: ObjectConstraints = (
    selectedObject as unknown as {creovaConstraints?: ObjectConstraints}
  ).creovaConstraints ?? {horizontal: 'left', vertical: 'top'};
  const layerBlur = Number(
    ((selectedObject as unknown as {creovaBlur?: number}).creovaBlur ?? 0)
  );
  const angle = Math.round(selectedObject.angle ?? 0);
  const opacity = Number((selectedObject.opacity ?? 1).toFixed(2));
  const strokeWidth = Math.round(selectedObject.strokeWidth ?? 0);
  const stroke = typeof selectedObject.stroke === 'string' ? selectedObject.stroke : '#343746';
  const strokeDash = selectedObject.strokeDashArray
    ? selectedObject.strokeDashArray.join(',')
    : 'solid';
  const strokeCap = selectedObject.strokeLineCap ?? 'butt';
  const strokeJoin = selectedObject.strokeLineJoin ?? 'miter';

  const strokeConfig: CreovaStrokeConfig =
    (selectedObject as unknown as {creovaStrokeConfig?: CreovaStrokeConfig}).creovaStrokeConfig ??
    DEFAULT_STROKE_CONFIG;
  const appearance: CreovaAppearance =
    (selectedObject as unknown as {creovaAppearance?: CreovaAppearance}).creovaAppearance ?? {
      fills: [],
      strokes: [],
    };
  const effectsConfig: CreovaEffectsConfig =
    (selectedObject as unknown as {creovaEffects?: CreovaEffectsConfig}).creovaEffects ??
    DEFAULT_EFFECTS_CONFIG;
  const shapePrimitive = (
    selectedObject as unknown as {creovaShapePrimitive?: CreovaShapePrimitive}
  ).creovaShapePrimitive;

  const isGradientFill = selectedObject.fill instanceof Gradient || gradMode === 'conic';
  const hasNoFill = selectedObject.fill === '' || selectedObject.fill === 'transparent' || selectedObject.fill === null;
  const solidFill = typeof selectedObject.fill === 'string' && selectedObject.fill ? selectedObject.fill : '#8174D9';

  const cornerInfo = getShapeCornerInfo(selectedObject);

  const isText =
    selectedObject.type === 'i-text' ||
    selectedObject.type === 'textbox' ||
    selectedObject.type === 'text';
  const isImage = selectedObject.type === 'image';

  const textObj = selectedObject as unknown as {
    text?: string;
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: string | number;
    fontStyle?: string;
    underline?: boolean;
    textAlign?: string;
    charSpacing?: number;
    lineHeight?: number;
  };

  const hasShadow = !!selectedObject.shadow;
  const shadowObj = selectedObject.shadow as Shadow | null;
  const blendMode = (selectedObject.globalCompositeOperation as string) || 'source-over';
  const skewX = Math.round(selectedObject.skewX ?? 0);
  const skewY = Math.round(selectedObject.skewY ?? 0);
  const hasTextPath = Boolean((selectedObject as unknown as {path?: unknown}).path);

  const applyGradientFill = (
    startHex: string,
    midHex: string,
    endHex: string,
    mode: 'linear' | 'radial' | 'conic' = gradMode,
    angleDeg = gradAngle
  ) => {
    setGradStart(startHex);
    setGradMid(midHex);
    setGradEnd(endHex);
    setGradMode(mode);
    setGradAngle(angleDeg);
    const ow = Math.max(20, selectedObject.width ?? 160);
    const oh = Math.max(20, selectedObject.height ?? 160);
    if (mode === 'conic') {
      const conicPat = buildConicGradientPattern(
        ow,
        oh,
        [
          {id: 's1', color: startHex, offset: 0, opacity: 1},
          {id: 's2', color: midHex, offset: 0.5, opacity: 1},
          {id: 's3', color: endHex, offset: 1, opacity: 1},
        ],
        angleDeg
      );
      onUpdateObject({fill: conicPat});
      return;
    }
    const rad = (angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad) * (ow / 2);
    const dy = Math.sin(rad) * (oh / 2);
    const grad =
      mode === 'radial'
        ? new Gradient({
            type: 'radial',
            coords: {
              x1: ow / 2,
              y1: oh / 2,
              r1: 4,
              x2: ow / 2,
              y2: oh / 2,
              r2: Math.max(ow, oh) / 2,
            },
            colorStops: [
              {offset: 0, color: startHex},
              {offset: 0.5, color: midHex},
              {offset: 1, color: endHex},
            ],
          })
        : new Gradient({
            type: 'linear',
            coords: {
              x1: ow / 2 - dx,
              y1: oh / 2 - dy,
              x2: ow / 2 + dx,
              y2: oh / 2 + dy,
            },
            colorStops: [
              {offset: 0, color: startHex},
              {offset: 0.5, color: midHex},
              {offset: 1, color: endHex},
            ],
          });
    onUpdateObject({fill: grad});
  };

  const updateDashPattern = (val: string) => {
    if (val === 'solid') onUpdateObject({strokeDashArray: null, creovaStrokeConfig: {...strokeConfig, dashPattern: undefined}});
    else if (val === '12,8') onUpdateObject({strokeDashArray: [12, 8], creovaStrokeConfig: {...strokeConfig, dashPattern: [12, 8]}});
    else if (val === '3,6') onUpdateObject({strokeDashArray: [3, 6], creovaStrokeConfig: {...strokeConfig, dashPattern: [3, 6]}});
    else if (val === '14,6,3,6') onUpdateObject({strokeDashArray: [14, 6, 3, 6], creovaStrokeConfig: {...strokeConfig, dashPattern: [14, 6, 3, 6]}});
  };

  const patchStrokeConfig = (patch: Partial<CreovaStrokeConfig>) => {
    const nextCfg: CreovaStrokeConfig = {...strokeConfig, ...patch};
    onUpdateObject(applyStrokeConfigPatch(nextCfg));
  };

  const patchEffectsConfig = (patch: Partial<CreovaEffectsConfig>) => {
    const nextEff: CreovaEffectsConfig = {...effectsConfig, ...patch};
    onUpdateObject(applyEffectsToObject(selectedObject, nextEff));
  };

  const updateImgAdj = (patch: Partial<ImageAdjustmentState>) => {
    const next = {...imgAdj, ...patch};
    setImgAdj(next);
    onApplyImageAdjustments(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-secondary)] capitalize">
          {multiCount > 1 ? `${multiCount} Objects Selected` : `${selectedObject.type} Properties`}
        </span>
      </div>

      {/* Alignment, Distribution, Z-Order & Flip */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-6 gap-1">
          <button type="button" onClick={() => onAlign('left')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Align Left">
            <AlignStartVertical className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onAlign('center-h')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Align Center X">
            <AlignCenterVertical className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onAlign('right')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Align Right">
            <AlignEndVertical className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onAlign('top')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Align Top">
            <AlignStartHorizontal className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onAlign('center-v')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Align Middle Y">
            <AlignCenterHorizontal className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onAlign('bottom')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Align Bottom">
            <AlignEndHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Arrange Z-Order & Flip */}
        <div className="grid grid-cols-6 gap-1">
          <button type="button" onClick={() => onZOrder('front')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Bring to Front">
            <ArrowUpToLine className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onZOrder('forward')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Bring Forward">
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onZOrder('backward')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Send Backward">
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onZOrder('back')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Send to Back">
            <ArrowDownToLine className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onFlip('x')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Flip Horizontal">
            <FlipHorizontal2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onFlip('y')} className="neu-btn rounded-lg p-1.5 flex justify-center cursor-pointer" title="Flip Vertical">
            <FlipVertical2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {multiCount >= 2 && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => onAlign('dist-h')} className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer">
                Distribute H
              </button>
              <button type="button" onClick={() => onAlign('dist-v')} className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer">
                Distribute V
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(['union', 'subtract', 'intersect', 'exclude'] as BooleanOp[]).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => onBooleanOp(op)}
                  className="neu-btn rounded-lg py-1 text-[10px] font-semibold capitalize cursor-pointer"
                >
                  {op}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Position, Size & Aspect Ratio Lock */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">X (Artboard)</label>
            <NumberStepper
              size="xs"
              ariaLabel="X position"
              value={x}
              onChange={(val) => onUpdateObject({left: abX + val})}
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Y (Artboard)</label>
            <NumberStepper
              size="xs"
              ariaLabel="Y position"
              value={y}
              onChange={(val) => onUpdateObject({top: abY + val})}
            />
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
          <div className="min-w-0">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Width</label>
            <NumberStepper
              size="xs"
              min={4}
              ariaLabel="Object width"
              value={w}
              onChange={(val) => {
                const nextW = Math.max(4, val);
                const baseW = selectedObject.width || 1;
                const nextScaleX = nextW / baseW;
                if (lockAspect && w > 0) {
                  const ratio = nextW / w;
                  const baseH = selectedObject.height || 1;
                  onUpdateObject({
                    scaleX: nextScaleX,
                    scaleY: Math.max(4, h * ratio) / baseH,
                  });
                } else {
                  onUpdateObject({scaleX: nextScaleX});
                }
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !lockAspect;
              setLockAspect(next);
              onUpdateObject({lockUniScaling: next});
            }}
            className={`rounded-xl p-2 mb-0.5 cursor-pointer ${
              lockAspect ? 'neu-inset text-[var(--accent)]' : 'neu-btn text-[var(--text-muted)]'
            }`}
            title={lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
            aria-label="Toggle aspect ratio lock"
          >
            {lockAspect ? <Link2 className="h-3.5 w-3.5" /> : <Link2Off className="h-3.5 w-3.5" />}
          </button>
          <div className="min-w-0">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Height</label>
            <NumberStepper
              size="xs"
              min={4}
              ariaLabel="Object height"
              value={h}
              onChange={(val) => {
                const nextH = Math.max(4, val);
                const baseH = selectedObject.height || 1;
                const nextScaleY = nextH / baseH;
                if (lockAspect && h > 0) {
                  const ratio = nextH / h;
                  const baseW = selectedObject.width || 1;
                  onUpdateObject({
                    scaleY: nextScaleY,
                    scaleX: Math.max(4, w * ratio) / baseW,
                  });
                } else {
                  onUpdateObject({scaleY: nextScaleY});
                }
              }}
            />
          </div>
        </div>

        {/* Responsive Constraints (applied when Artboard resizes) */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">Constraint H</label>
            <select
              value={constraints.horizontal}
              onChange={(e) =>
                onUpdateObject({
                  creovaConstraints: {
                    ...constraints,
                    horizontal: e.target.value as HorizontalConstraint,
                  },
                })
              }
              className="neu-inset-sm w-full rounded-lg px-2 py-1 text-[10px] outline-none"
            >
              <option value="left">Pin Left</option>
              <option value="right">Pin Right</option>
              <option value="center">Center H</option>
              <option value="scale">Scale H</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">Constraint V</label>
            <select
              value={constraints.vertical}
              onChange={(e) =>
                onUpdateObject({
                  creovaConstraints: {
                    ...constraints,
                    vertical: e.target.value as VerticalConstraint,
                  },
                })
              }
              className="neu-inset-sm w-full rounded-lg px-2 py-1 text-[10px] outline-none"
            >
              <option value="top">Pin Top</option>
              <option value="bottom">Pin Bottom</option>
              <option value="center">Center V</option>
              <option value="scale">Scale V</option>
            </select>
          </div>
        </div>
      </div>

      {/* Rotation & Opacity */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] text-[var(--text-muted)] mb-1">Rotation</label>
          <NumberStepper
            size="xs"
            unit="°"
            ariaLabel="Object rotation"
            value={angle}
            onChange={(val) => onUpdateObject({angle: val})}
          />
        </div>
        <SliderNumberInput
          compact
          label="Opacity"
          ariaLabel="Object opacity percentage"
          unit="%"
          min={0}
          max={100}
          step={5}
          scale={100}
          hardMin={0}
          hardMax={100}
          value={opacity}
          onChange={(val) => onUpdateObject({opacity: val})}
        />
      </div>

      {/* Photoshop Blending Mode & Warp/Skew */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] text-[var(--text-muted)] shrink-0">Blend Mode</label>
          <select
            value={blendMode}
            onChange={(e) => onUpdateObject({globalCompositeOperation: e.target.value})}
            className="neu-inset-sm rounded-xl px-2.5 py-1 text-[11px] font-medium outline-none w-36"
          >
            <option value="source-over">Normal</option>
            <option value="multiply">Multiply</option>
            <option value="screen">Screen</option>
            <option value="overlay">Overlay</option>
            <option value="darken">Darken</option>
            <option value="lighten">Lighten</option>
            <option value="soft-light">Soft Light</option>
            <option value="color-dodge">Color Dodge</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SliderNumberInput
            compact
            label="Warp Skew X"
            ariaLabel="Warp skew X degrees"
            unit="°"
            min={-45}
            max={45}
            value={skewX}
            onChange={(val) => onUpdateObject({skewX: val})}
          />
          <SliderNumberInput
            compact
            label="Warp Skew Y"
            ariaLabel="Warp skew Y degrees"
            unit="°"
            min={-45}
            max={45}
            value={skewY}
            onChange={(val) => onUpdateObject({skewY: val})}
          />
        </div>
      </div>

      {/* Editable Shape Primitive Controls (Polygon, Star, Arc/Donut, Spiral) */}
      {shapePrimitive && onUpdatePrimitive && (
        <div
          data-testid="primitive-params-panel"
          className="space-y-2 pt-2 border-t border-[var(--border-hairline)]"
        >
          <div className="text-xs font-semibold text-[var(--text-secondary)] capitalize">
            {shapePrimitive.kind} Shape Parameters
          </div>
          {shapePrimitive.kind === 'polygon' && (
            <SliderNumberInput
              compact
              label="Sides"
              sliderAriaLabel="Polygon sides"
              ariaLabel="Polygon custom sides"
              min={3}
              max={24}
              hardMin={3}
              value={shapePrimitive.sides}
              onChange={(val) =>
                onUpdatePrimitive({...shapePrimitive, sides: Math.max(3, Math.round(val))})
              }
            />
          )}
          {shapePrimitive.kind === 'star' && (
            <div className="grid grid-cols-2 gap-2">
              <SliderNumberInput
                compact
                label="Points"
                sliderAriaLabel="Star points"
                ariaLabel="Star custom points"
                min={3}
                max={20}
                hardMin={3}
                value={shapePrimitive.points}
                onChange={(val) =>
                  onUpdatePrimitive({...shapePrimitive, points: Math.max(3, Math.round(val))})
                }
              />
              <SliderNumberInput
                compact
                label="Inner Ratio"
                sliderAriaLabel="Star inner ratio"
                ariaLabel="Star custom inner ratio"
                unit="%"
                min={15}
                max={85}
                scale={100}
                hardMin={1}
                hardMax={99}
                value={shapePrimitive.innerRatio}
                onChange={(val) =>
                  onUpdatePrimitive({...shapePrimitive, innerRatio: val})
                }
              />
            </div>
          )}
          {shapePrimitive.kind === 'arc' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] text-[var(--text-muted)] mb-1">Start (°)</label>
                  <NumberStepper
                    size="xs"
                    unit="°"
                    ariaLabel="Arc start angle"
                    value={Math.round(shapePrimitive.startAngle)}
                    onChange={(val) => onUpdatePrimitive({...shapePrimitive, startAngle: val})}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--text-muted)] mb-1">End (°)</label>
                  <NumberStepper
                    size="xs"
                    unit="°"
                    ariaLabel="Arc end angle"
                    value={Math.round(shapePrimitive.endAngle)}
                    onChange={(val) => onUpdatePrimitive({...shapePrimitive, endAngle: val})}
                  />
                </div>
              </div>
              <SliderNumberInput
                compact
                label="Donut Inner Hole"
                sliderAriaLabel="Arc inner hole ratio"
                ariaLabel="Arc custom inner hole"
                unit="%"
                min={0}
                max={88}
                scale={100}
                hardMin={0}
                hardMax={99}
                value={shapePrimitive.innerRadiusRatio}
                onChange={(val) =>
                  onUpdatePrimitive({...shapePrimitive, innerRadiusRatio: val})
                }
              />
            </div>
          )}
          {shapePrimitive.kind === 'spiral' && (
            <div className="grid grid-cols-2 gap-2">
              <SliderNumberInput
                compact
                label="Turns"
                sliderAriaLabel="Spiral turns"
                ariaLabel="Spiral custom turns"
                min={1}
                max={8}
                step={0.25}
                hardMin={0.25}
                value={shapePrimitive.turns}
                onChange={(val) => onUpdatePrimitive({...shapePrimitive, turns: val})}
              />
              <SliderNumberInput
                compact
                label="Inner Start"
                sliderAriaLabel="Spiral inner start"
                ariaLabel="Spiral custom inner start"
                unit="%"
                min={0}
                max={40}
                scale={100}
                hardMin={0}
                hardMax={99}
                value={shapePrimitive.innerRatio}
                onChange={(val) => onUpdatePrimitive({...shapePrimitive, innerRatio: val})}
              />
            </div>
          )}
        </div>
      )}

      {/* Fill + Gradients (Linear / Radial / Conic) + Pattern + Mesh + Multi-Fill Stack */}
      {!isImage && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Fill</span>
            <div className="flex items-center gap-0.5 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => onUpdateObject({fill: ''})}
                className={`rounded-lg px-1.5 py-0.5 text-[10px] cursor-pointer ${
                  hasNoFill ? 'neu-inset-sm text-[var(--accent)] font-semibold' : ''
                }`}
              >
                None
              </button>
              <button
                type="button"
                onClick={() => {
                  setGradMode('linear');
                  onUpdateObject({fill: solidFill});
                }}
                className={`rounded-lg px-1.5 py-0.5 text-[10px] cursor-pointer ${
                  !hasNoFill && !isGradientFill ? 'neu-inset-sm text-[var(--accent)] font-semibold' : ''
                }`}
              >
                Solid
              </button>
              <button
                type="button"
                onClick={() => applyGradientFill(gradStart, gradMid, gradEnd, gradMode, gradAngle)}
                className={`rounded-lg px-1.5 py-0.5 text-[10px] cursor-pointer ${
                  isGradientFill ? 'neu-inset-sm text-[var(--accent)] font-semibold' : ''
                }`}
              >
                Gradient
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateObject({
                    fill: buildVectorPatternFill(patternKind, solidFill, 1),
                  })
                }
                className="rounded-lg px-1.5 py-0.5 text-[10px] cursor-pointer neu-btn"
                title="Apply Vector Pattern Fill"
              >
                Pattern
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateObject({
                    fill: buildMeshGradientPattern(
                      selectedObject.width ?? 180,
                      selectedObject.height ?? 180,
                      meshColors
                    ),
                  })
                }
                className="rounded-lg px-1.5 py-0.5 text-[10px] cursor-pointer neu-btn"
                title="Apply 4-Corner Mesh Gradient"
              >
                Mesh
              </button>
            </div>
          </div>

          {!isGradientFill ? (
            <>
              <div className="neu-inset-sm flex items-center gap-2 rounded-xl px-2.5 py-1.5">
                <input
                  type="color"
                  value={solidFill.startsWith('#') ? solidFill : '#8174D9'}
                  onChange={(e) => onUpdateObject({fill: e.target.value.toUpperCase()})}
                  className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={hasNoFill ? 'transparent' : solidFill}
                  onChange={(e) => onUpdateObject({fill: e.target.value})}
                  className="font-mono-tabular w-full bg-transparent text-xs outline-none"
                />
              </div>
              {colorTokens.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {colorTokens.map((tok) => (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() => onUpdateObject({fill: tok.value, creovaColorToken: tok.id})}
                      className="h-5 w-5 rounded-md border border-white/80 cursor-pointer"
                      style={{backgroundColor: tok.value}}
                      title={`Token ${tok.name}: ${tok.value}`}
                    />
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5 items-center">
                <select
                  value={patternKind}
                  onChange={(e) => {
                    const nextP = e.target.value as 'dots' | 'stripes' | 'grid' | 'chevron';
                    setPatternKind(nextP);
                    onUpdateObject({fill: buildVectorPatternFill(nextP, solidFill, 1)});
                  }}
                  className="neu-inset-sm rounded-lg px-2 py-1 text-[10px] outline-none"
                  aria-label="Vector pattern style"
                >
                  <option value="dots">Pattern: Dots</option>
                  <option value="stripes">Pattern: Stripes</option>
                  <option value="grid">Pattern: Grid</option>
                  <option value="chevron">Pattern: Chevron</option>
                </select>
                <div className="flex items-center gap-1 justify-end">
                  {meshColors.map((mc, idx) => (
                    <input
                      key={idx}
                      type="color"
                      value={mc}
                      onChange={(e) => {
                        const nextMesh = [...meshColors] as [string, string, string, string];
                        nextMesh[idx] = e.target.value.toUpperCase();
                        setMeshColors(nextMesh);
                        onUpdateObject({
                          fill: buildMeshGradientPattern(
                            selectedObject.width ?? 180,
                            selectedObject.height ?? 180,
                            nextMesh
                          ),
                        });
                      }}
                      className="h-5 w-5 rounded border-0 bg-transparent cursor-pointer"
                      title={`Mesh corner ${idx + 1}`}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                <div className="neu-inset-sm flex items-center gap-1 rounded-lg px-1.5 py-1">
                  <input
                    type="color"
                    value={gradStart}
                    onChange={(e) =>
                      applyGradientFill(e.target.value.toUpperCase(), gradMid, gradEnd, gradMode, gradAngle)
                    }
                    className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
                    aria-label="Gradient Start"
                  />
                  <span className="font-mono-tabular text-[9px] truncate">Start</span>
                </div>
                <div className="neu-inset-sm flex items-center gap-1 rounded-lg px-1.5 py-1">
                  <input
                    type="color"
                    value={gradMid}
                    onChange={(e) =>
                      applyGradientFill(gradStart, e.target.value.toUpperCase(), gradEnd, gradMode, gradAngle)
                    }
                    className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
                    aria-label="Gradient Midpoint"
                  />
                  <span className="font-mono-tabular text-[9px] truncate">Mid</span>
                </div>
                <div className="neu-inset-sm flex items-center gap-1 rounded-lg px-1.5 py-1">
                  <input
                    type="color"
                    value={gradEnd}
                    onChange={(e) =>
                      applyGradientFill(gradStart, gradMid, e.target.value.toUpperCase(), gradMode, gradAngle)
                    }
                    className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
                    aria-label="Gradient End"
                  />
                  <span className="font-mono-tabular text-[9px] truncate">End</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 items-center">
                <select
                  value={gradMode}
                  onChange={(e) =>
                    applyGradientFill(
                      gradStart,
                      gradMid,
                      gradEnd,
                      e.target.value as 'linear' | 'radial' | 'conic',
                      gradAngle
                    )
                  }
                  className="neu-inset-sm rounded-lg px-2 py-1 text-[10px] outline-none"
                >
                  <option value="linear">Linear Mesh</option>
                  <option value="radial">Radial Glow</option>
                  <option value="conic">Conic Sweep</option>
                </select>
                <SliderNumberInput
                  compact
                  label="Angle"
                  ariaLabel="Gradient angle degrees"
                  unit="°"
                  min={0}
                  max={360}
                  value={gradAngle}
                  onChange={(val) =>
                    applyGradientFill(gradStart, gradMid, gradEnd, gradMode, val)
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => applyGradientFill('#8174D9', '#C9E5FF', '#FFD0E4', 'linear', 135)}
                  className="neu-btn rounded-xl py-1 text-[10px] cursor-pointer"
                >
                  Iris Silk
                </button>
                <button
                  type="button"
                  onClick={() => applyGradientFill('#FF6B6B', '#F59E0B', '#FFD0E4', 'radial', 90)}
                  className="neu-btn rounded-xl py-1 text-[10px] cursor-pointer"
                >
                  Poster Neon
                </button>
              </div>
              {onToggleGradientHandles && selectedObject.fill instanceof Gradient && (
                <button
                  type="button"
                  onClick={onToggleGradientHandles}
                  className={`w-full rounded-xl py-1 text-[10px] font-semibold cursor-pointer ${
                    showGradientHandles ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
                  }`}
                >
                  {showGradientHandles ? 'Hide Canvas Gradient Handles' : 'Edit Gradient on Canvas'}
                </button>
              )}
            </div>
          )}

          {/* Extra Appearance Stack (Multi-Fill & Multi-Stroke Layers) */}
          <div className="neu-inset-sm rounded-xl p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>Appearance Stack</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextFill: FillLayerItem = {
                      id: `fill-${Date.now()}`,
                      visible: true,
                      kind: 'solid',
                      color: '#EC4899',
                      opacity: 0.45,
                    };
                    const nextApp: CreovaAppearance = {
                      ...appearance,
                      fills: [...appearance.fills, nextFill],
                    };
                    onUpdateObject({
                      creovaAppearance: nextApp,
                      fill: selectedObject.fill || resolveFillLayerValue(selectedObject, nextFill),
                    });
                  }}
                  className="neu-btn rounded px-1.5 py-0.5 text-[9px] font-semibold cursor-pointer"
                >
                  + Fill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextApp: CreovaAppearance = {
                      ...appearance,
                      strokes: [
                        ...appearance.strokes,
                        {
                          id: `str-${Date.now()}`,
                          visible: true,
                          color: '#343746',
                          width: Math.max(2, strokeWidth + 4),
                          align: 'outside',
                          opacity: 0.9,
                        },
                      ],
                    };
                    onUpdateObject({creovaAppearance: nextApp});
                  }}
                  className="neu-btn rounded px-1.5 py-0.5 text-[9px] font-semibold cursor-pointer"
                >
                  + Stroke
                </button>
              </div>
            </div>
            {(appearance.fills.length > 0 || appearance.strokes.length > 0) && (
              <div className="space-y-1">
                {appearance.fills.map((fl, idx) => (
                  <div key={fl.id} className="flex items-center justify-between gap-1 text-[10px]">
                    <input
                      type="color"
                      value={fl.color ?? '#EC4899'}
                      onChange={(e) => {
                        const nextFills = appearance.fills.map((item, i) =>
                          i === idx ? {...item, color: e.target.value.toUpperCase()} : item
                        );
                        onUpdateObject({creovaAppearance: {...appearance, fills: nextFills}});
                      }}
                      className="h-4 w-5 rounded border-0 bg-transparent cursor-pointer"
                    />
                    <span className="flex-1 truncate font-mono-tabular">Overlay Fill {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateObject({
                          creovaAppearance: {
                            ...appearance,
                            fills: appearance.fills.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      className="text-[var(--status-danger)] px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {appearance.strokes.map((st, idx) => (
                  <div key={st.id} className="flex items-center justify-between gap-2 text-[10px]">
                    <input
                      type="color"
                      value={st.color}
                      onChange={(e) => {
                        const nextStrokes = appearance.strokes.map((item, i) =>
                          i === idx ? {...item, color: e.target.value.toUpperCase()} : item
                        );
                        onUpdateObject({creovaAppearance: {...appearance, strokes: nextStrokes}});
                      }}
                      className="h-5 w-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <NumberStepper
                      size="xs"
                      surface="raised"
                      min={1}
                      max={40}
                      unit="px"
                      ariaLabel={`Layer stroke ${idx + 1} width`}
                      value={st.width}
                      onChange={(val) => {
                        const nextStrokes = appearance.strokes.map((item, i) =>
                          i === idx ? {...item, width: val} : item
                        );
                        onUpdateObject({creovaAppearance: {...appearance, strokes: nextStrokes}});
                      }}
                      className="w-28 shrink-0"
                    />
                    <span className="flex-1 truncate">Stroke {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateObject({
                          creovaAppearance: {
                            ...appearance,
                            strokes: appearance.strokes.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      className="text-[var(--status-danger)] px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Illustrator Pro Stroke Styling (Align, Miter Limit, Dash, Arrowheads, Width Profile) */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 items-end">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Stroke Color</label>
            <div className="neu-inset-sm flex items-center gap-1.5 rounded-xl px-2.5 py-1.5">
              <input
                type="color"
                value={stroke.startsWith('#') ? stroke : '#343746'}
                onChange={(e) => onUpdateObject({stroke: e.target.value.toUpperCase()})}
                className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
              />
              <span className="font-mono-tabular text-[11px] truncate">{stroke}</span>
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Stroke Width</label>
            <NumberStepper
              size="xs"
              min={0}
              max={64}
              unit="px"
              ariaLabel="Stroke width"
              value={strokeWidth}
              onChange={(val) => onUpdateObject({strokeWidth: val})}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">Dash</label>
            <select
              value={strokeDash}
              onChange={(e) => updateDashPattern(e.target.value)}
              className="neu-inset-sm w-full rounded-lg px-1.5 py-1 text-[10px] outline-none"
            >
              <option value="solid">Solid</option>
              <option value="12,8">Dashed</option>
              <option value="3,6">Dotted</option>
              <option value="14,6,3,6">Dash-Dot</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">Cap</label>
            <select
              value={strokeCap}
              onChange={(e) => onUpdateObject({strokeLineCap: e.target.value})}
              className="neu-inset-sm w-full rounded-lg px-1.5 py-1 text-[10px] outline-none"
            >
              <option value="butt">Butt</option>
              <option value="round">Round</option>
              <option value="square">Square</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">Join</label>
            <select
              value={strokeJoin}
              onChange={(e) => onUpdateObject({strokeLineJoin: e.target.value})}
              className="neu-inset-sm w-full rounded-lg px-1.5 py-1 text-[10px] outline-none"
            >
              <option value="miter">Miter</option>
              <option value="round">Round</option>
              <option value="bevel">Bevel</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-1">Align</label>
            <select
              value={strokeConfig.align}
              onChange={(e) => patchStrokeConfig({align: e.target.value as StrokeAlign})}
              className="neu-inset-sm w-full rounded-xl px-2 py-1.5 text-[11px] outline-none"
              aria-label="Stroke align"
            >
              <option value="center">Center</option>
              <option value="inside">Inside</option>
              <option value="outside">Outside</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-1">Profile</label>
            <select
              value={strokeConfig.widthProfile}
              onChange={(e) =>
                patchStrokeConfig({widthProfile: e.target.value as StrokeProfileKind})
              }
              className="neu-inset-sm w-full rounded-xl px-2 py-1.5 text-[11px] outline-none"
              aria-label="Stroke width profile"
            >
              <option value="uniform">Uniform</option>
              <option value="taper-both">Taper Both</option>
              <option value="taper-end">Taper End</option>
              <option value="callout-bulge">Bulge</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--text-muted)] shrink-0">Miter Limit</span>
          <NumberStepper
            size="xs"
            min={1}
            max={20}
            ariaLabel="Stroke miter limit"
            value={Math.round(strokeConfig.miterLimit ?? 4)}
            onChange={(val) => patchStrokeConfig({miterLimit: val || 4})}
            className="w-36"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">Start Arrow</label>
            <select
              value={strokeConfig.startArrow}
              onChange={(e) => patchStrokeConfig({startArrow: e.target.value as ArrowheadKind})}
              className="neu-inset-sm w-full rounded-lg px-1.5 py-1 text-[10px] outline-none"
              aria-label="Start arrowhead"
            >
              <option value="none">None</option>
              <option value="triangle">Triangle</option>
              <option value="stealth">Stealth</option>
              <option value="circle">Circle</option>
              <option value="diamond">Diamond</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">End Arrow</label>
            <select
              value={strokeConfig.endArrow}
              onChange={(e) => patchStrokeConfig({endArrow: e.target.value as ArrowheadKind})}
              className="neu-inset-sm w-full rounded-lg px-1.5 py-1 text-[10px] outline-none"
              aria-label="End arrowhead"
            >
              <option value="none">None</option>
              <option value="triangle">Triangle</option>
              <option value="stealth">Stealth</option>
              <option value="circle">Circle</option>
              <option value="diamond">Diamond</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            placeholder="Custom dash e.g. 10,4,2,4"
            value={customDashText}
            onChange={(e) => setCustomDashText(e.target.value)}
            onBlur={() => {
              const nums = customDashText
                .split(/[\s,]+/)
                .map((n) => Number(n.trim()))
                .filter((n) => Number.isFinite(n) && n > 0);
              if (nums.length > 0) {
                patchStrokeConfig({dashPattern: nums});
              }
            }}
            className="neu-inset-sm font-mono-tabular flex-1 rounded-lg px-2 py-1 text-[10px] outline-none"
          />
          {onExpandStroke && strokeWidth > 0 && (
            <button
              type="button"
              onClick={onExpandStroke}
              className="neu-btn rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Expand
            </button>
          )}
        </div>
      </div>

      {/* Advanced Universal Corner Radius & Geometry System */}
      {cornerInfo.supported && onApplyCornerConfig && (
        <div
          data-testid="corner-radius-panel"
          className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]"
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Corners</span>
              <span className="rounded-md bg-[var(--accent)]/12 px-1.5 py-0.5 text-[9px] font-mono-tabular font-semibold text-[var(--accent)]">
                {cornerInfo.isGroupOrMulti
                  ? 'All shapes'
                  : cornerInfo.isStarLike
                  ? `${cornerInfo.cornerCount} pts · Star`
                  : `${cornerInfo.cornerCount} corners`}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {(cornerInfo.config.radii.some((v) => v > 0) ||
                cornerInfo.config.uniformRadius > 0 ||
                cornerInfo.config.style !== 'round' ||
                cornerInfo.config.smoothing > 0) && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyCornerConfig(
                      {
                        mode: 'uniform',
                        uniformRadius: 0,
                        radii: cornerInfo.config.radii.map(() => 0),
                        style: 'round',
                        smoothing: 0,
                      },
                      true
                    )
                  }
                  className="text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
                  title="Reset all corners to 0px"
                >
                  Reset
                </button>
              )}
              {!cornerInfo.isGroupOrMulti && cornerInfo.cornerCount >= 3 && (
                <button
                  type="button"
                  aria-label="Toggle independent corners"
                  onClick={() => {
                    const nextMode =
                      cornerInfo.config.mode === 'uniform' ? 'individual' : 'uniform';
                    const baseR = cornerInfo.config.uniformRadius;
                    onApplyCornerConfig(
                      {
                        ...cornerInfo.config,
                        mode: nextMode,
                        radii:
                          nextMode === 'individual'
                            ? cornerInfo.config.radii.map((v) => (v > 0 ? v : baseR))
                            : cornerInfo.config.radii.map(() => baseR),
                      },
                      true
                    );
                  }}
                  className={`rounded-lg p-1 cursor-pointer flex items-center gap-1 text-[10px] font-semibold ${
                    cornerInfo.config.mode === 'individual'
                      ? 'neu-inset text-[var(--accent)]'
                      : 'neu-btn text-[var(--text-muted)]'
                  }`}
                  title={
                    cornerInfo.config.mode === 'individual'
                      ? 'Independent corners active (click to link all corners)'
                      : 'Linked uniform corners (click to edit every corner individually)'
                  }
                >
                  {cornerInfo.config.mode === 'individual' ? (
                    <Link2Off className="h-3 w-3" />
                  ) : (
                    <Link2 className="h-3 w-3" />
                  )}
                  <span>{cornerInfo.config.mode === 'individual' ? 'Split' : 'Link'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Corner Style Selector */}
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                {
                  id: 'round' as CornerStyle,
                  label: 'Round',
                  icon: (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M3 13 V8 A5 5 0 0 1 8 3 H13" strokeLinecap="round" />
                    </svg>
                  ),
                },
                {
                  id: 'squircle' as CornerStyle,
                  label: 'Squircle',
                  icon: (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M3 13 C3 5 5 3 13 3" strokeLinecap="round" />
                    </svg>
                  ),
                },
                {
                  id: 'chamfer' as CornerStyle,
                  label: 'Chamfer',
                  icon: (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M3 13 V8 L8 3 H13" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ),
                },
                {
                  id: 'scoop' as CornerStyle,
                  label: 'Scoop',
                  icon: (
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M3 13 V8 Q8 8 8 3 H13" strokeLinecap="round" />
                    </svg>
                  ),
                },
              ] as const
            ).map((st) => {
              const active = cornerInfo.config.style === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    onApplyCornerConfig(
                      {
                        ...cornerInfo.config,
                        style: st.id,
                        smoothing:
                          st.id === 'squircle' && cornerInfo.config.smoothing < 0.6
                            ? 0.65
                            : cornerInfo.config.smoothing,
                      },
                      true
                    )
                  }
                  className={`rounded-xl py-1.5 px-1 flex flex-col items-center gap-0.5 text-[9px] font-semibold cursor-pointer ${
                    active ? 'neu-inset text-[var(--accent)]' : 'neu-btn text-[var(--text-secondary)]'
                  }`}
                  title={`${st.label} corner profile`}
                >
                  {st.icon}
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>

          {/* Direct Multi-Corner Selector Bar (Select 1, multiple, or opposite corners directly) */}
          {!cornerInfo.isGroupOrMulti && cornerInfo.vertices.length >= 3 && onSelectCornerIndices && (
            <div className="neu-inset-sm rounded-2xl p-2 space-y-1.5" data-testid="direct-corner-selector">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                  Select Specific Corners
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectCornerIndices(cornerInfo.vertices.map((v) => v.index))}
                    className="text-[9px] font-semibold text-[var(--accent)] cursor-pointer hover:underline"
                  >
                    All
                  </button>
                  {cornerInfo.isRectLike && (
                    <button
                      type="button"
                      onClick={() => onSelectCornerIndices([0, 2])}
                      className="text-[9px] font-semibold text-[var(--text-muted)] cursor-pointer hover:underline"
                    >
                      Diag
                    </button>
                  )}
                  {selectedCornerIndices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onSelectCornerIndices([])}
                      className="text-[9px] font-semibold text-[var(--text-muted)] cursor-pointer hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {cornerInfo.vertices.map((v) => {
                  const isSel = selectedCornerIndices.includes(v.index);
                  const shortName = cornerInfo.isRectLike
                    ? ['TL', 'TR', 'BR', 'BL'][v.index] ?? `C${v.index + 1}`
                    : cornerInfo.isStarLike
                    ? v.isOuterSpike
                      ? `T${Math.floor(v.index / 2) + 1}`
                      : `V${Math.floor(v.index / 2) + 1}`
                    : `C${v.index + 1}`;
                  return (
                    <button
                      key={v.index}
                      type="button"
                      aria-label={`Select corner ${v.label}`}
                      aria-pressed={isSel}
                      onMouseEnter={() => onHoverCornerIndex?.(v.index)}
                      onMouseLeave={() => onHoverCornerIndex?.(null)}
                      onClick={(e) =>
                        onSelectCornerIndices(
                          toggleCornerSelection(
                            selectedCornerIndices,
                            v.index,
                            e.shiftKey || selectedCornerIndices.length > 0,
                            cornerInfo.cornerCount
                          )
                        )
                      }
                      className={`rounded-lg px-2 py-1 text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                        isSel
                          ? 'neu-btn-accent ring-1 ring-pink-400'
                          : 'neu-btn text-[var(--text-secondary)]'
                      }`}
                    >
                      {shortName}
                    </button>
                  );
                })}
              </div>

              {selectedCornerIndices.length > 0 && (
                <div className="space-y-2.5 pt-2.5 mt-1 border-t border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[10px] font-semibold text-[var(--accent)] shrink-0">
                      Selected Corners ({selectedCornerIndices.length})
                    </span>
                    <NumberStepper
                      size="xs"
                      surface="raised"
                      unit="px"
                      ariaLabel="Selected corners radius"
                      min={0}
                      max={Math.max(120, cornerInfo.maxRadius)}
                      value={Math.round(
                        cornerInfo.config.radii[selectedCornerIndices[0]] ??
                          cornerInfo.config.uniformRadius
                      )}
                      onChange={(r) => {
                        onApplyCornerConfig(
                          applyRadiusToSelectedCorners(cornerInfo, selectedCornerIndices, r),
                          true
                        );
                      }}
                      className="w-36 shrink-0"
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Selected corners radius slider"
                    min={0}
                    max={Math.max(24, cornerInfo.maxRadius)}
                    value={Math.min(
                      Math.max(24, cornerInfo.maxRadius),
                      Math.round(
                        cornerInfo.config.radii[selectedCornerIndices[0]] ??
                          cornerInfo.config.uniformRadius
                      )
                    )}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      onApplyCornerConfig(
                        applyRadiusToSelectedCorners(cornerInfo, selectedCornerIndices, r),
                        true
                      );
                    }}
                    className="neu-range w-full"
                  />
                </div>
              )}
            </div>
          )}

          {/* Uniform Mode Controls */}
          {(cornerInfo.config.mode === 'uniform' || cornerInfo.isGroupOrMulti) && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">All Corners</span>
                <NumberStepper
                  size="sm"
                  unit="px"
                  ariaLabel="Uniform corner radius"
                  min={0}
                  max={Math.max(120, cornerInfo.maxRadius)}
                  value={cornerInfo.config.uniformRadius}
                  onChange={(r) => {
                    onApplyCornerConfig(
                      {
                        ...cornerInfo.config,
                        mode: 'uniform',
                        uniformRadius: r,
                        radii: cornerInfo.config.radii.map(() => r),
                      },
                      true
                    );
                  }}
                  className="w-36 shrink-0"
                />
              </div>
              <input
                type="range"
                aria-label="Uniform corner radius slider"
                min={0}
                max={Math.max(24, cornerInfo.maxRadius)}
                value={Math.min(Math.max(24, cornerInfo.maxRadius), cornerInfo.config.uniformRadius)}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  onApplyCornerConfig(
                    {
                      ...cornerInfo.config,
                      mode: 'uniform',
                      uniformRadius: r,
                      radii: cornerInfo.config.radii.map(() => r),
                    },
                    true
                  );
                }}
                className="neu-range w-full"
              />
              <div className="grid grid-cols-5 gap-1">
                {[0, 8, 16, 32, cornerInfo.maxRadius].map((presetR, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      onApplyCornerConfig(
                        {
                          ...cornerInfo.config,
                          mode: 'uniform',
                          uniformRadius: presetR,
                          radii: cornerInfo.config.radii.map(() => presetR),
                        },
                        true
                      )
                    }
                    className={`rounded-lg py-1 text-[10px] font-mono-tabular cursor-pointer ${
                      cornerInfo.config.uniformRadius === presetR
                        ? 'neu-inset text-[var(--accent)] font-semibold'
                        : 'neu-btn'
                    }`}
                  >
                    {idx === 4 ? 'Max' : presetR}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Individual Per-Corner Controls */}
          {cornerInfo.config.mode === 'individual' && !cornerInfo.isGroupOrMulti && (
            <div className="space-y-2">
              {/* Smart Outer Tips / Inner Valleys batch controls for Stars & Bursts */}
              {cornerInfo.isStarLike && (
                <div className="neu-inset-sm rounded-2xl p-2 space-y-1.5">
                  <div className="text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Star Quick Controls
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <SliderNumberInput
                      compact
                      label="Outer Tips"
                      sliderAriaLabel="Star outer tips radius"
                      ariaLabel="Outer tips custom px"
                      unit="px"
                      min={0}
                      max={Math.max(
                        8,
                        ...cornerInfo.vertices
                          .filter((v) => v.isOuterSpike)
                          .map((v) => v.maxCornerRadius)
                      )}
                      hardMin={0}
                      value={cornerInfo.config.radii[0] ?? 0}
                      onChange={(val) => {
                        const nextRadii = cornerInfo.vertices.map((v, idx) =>
                          v.isOuterSpike ? val : cornerInfo.config.radii[idx] ?? 0
                        );
                        onApplyCornerConfig(
                          {...cornerInfo.config, mode: 'individual', radii: nextRadii},
                          true
                        );
                      }}
                    />
                    <SliderNumberInput
                      compact
                      label="Inner Valleys"
                      sliderAriaLabel="Star inner valleys radius"
                      ariaLabel="Inner valleys custom px"
                      unit="px"
                      min={0}
                      max={Math.max(
                        8,
                        ...cornerInfo.vertices
                          .filter((v) => !v.isOuterSpike)
                          .map((v) => v.maxCornerRadius)
                      )}
                      hardMin={0}
                      value={cornerInfo.config.radii[1] ?? 0}
                      onChange={(val) => {
                        const nextRadii = cornerInfo.vertices.map((v, idx) =>
                          !v.isOuterSpike ? val : cornerInfo.config.radii[idx] ?? 0
                        );
                        onApplyCornerConfig(
                          {...cornerInfo.config, mode: 'individual', radii: nextRadii},
                          true
                        );
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Per-Corner Grid (2x2 physical layout for Rects, indexed grid for Polygons/Stars/Paths) */}
              <div className="grid grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-0.5">
                {(cornerInfo.isRectLike
                  ? [0, 1, 3, 2].map((idx) => cornerInfo.vertices[idx]).filter(Boolean)
                  : cornerInfo.vertices
                ).map((v) => {
                  const val = Math.round(cornerInfo.config.radii[v.index] ?? 0);
                  const isHighlighted = hoveredCornerIndex === v.index;
                  return (
                    <div
                      key={v.index}
                      onMouseEnter={() => onHoverCornerIndex?.(v.index)}
                      onMouseLeave={() => onHoverCornerIndex?.(null)}
                      className={`rounded-2xl p-2.5 space-y-2 transition-shadow ${
                        isHighlighted
                          ? 'neu-inset ring-1 ring-[var(--accent)]'
                          : 'neu-inset-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-semibold text-[var(--text-secondary)] truncate">
                          {v.label}
                        </span>
                        <span className="text-[9px] font-mono-tabular text-[var(--text-muted)] shrink-0">
                          px
                        </span>
                      </div>
                      <NumberStepper
                        size="xs"
                        surface="raised"
                        ariaLabel={`${v.label} corner radius`}
                        min={0}
                        max={Math.max(8, v.maxCornerRadius * 2)}
                        value={val}
                        onFocus={() => onHoverCornerIndex?.(v.index)}
                        onBlur={() => onHoverCornerIndex?.(null)}
                        onChange={(nextVal) => {
                          const nextRadii = [...cornerInfo.config.radii];
                          nextRadii[v.index] = nextVal;
                          onApplyCornerConfig(
                            {
                              ...cornerInfo.config,
                              mode: 'individual',
                              radii: nextRadii,
                            },
                            true
                          );
                        }}
                      />
                      <input
                        type="range"
                        min={0}
                        max={Math.max(12, v.maxCornerRadius)}
                        value={Math.min(Math.max(12, v.maxCornerRadius), val)}
                        onMouseDown={() => onHoverCornerIndex?.(v.index)}
                        onMouseUp={() => onHoverCornerIndex?.(null)}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          const nextRadii = [...cornerInfo.config.radii];
                          nextRadii[v.index] = nextVal;
                          onApplyCornerConfig(
                            {
                              ...cornerInfo.config,
                              mode: 'individual',
                              radii: nextRadii,
                            },
                            true
                          );
                        }}
                        className="neu-range w-full"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Corner Smoothing (Squircle / iOS curvature continuity) */}
          {(cornerInfo.config.style === 'round' || cornerInfo.config.style === 'squircle') && (
            <SliderNumberInput
              compact
              label="Corner Smoothing"
              sliderAriaLabel="Corner smoothing"
              ariaLabel="Corner smoothing percentage"
              unit="%"
              min={0}
              max={100}
              scale={100}
              hardMin={0}
              hardMax={100}
              value={cornerInfo.config.smoothing}
              onChange={(val) =>
                onApplyCornerConfig(
                  {
                    ...cornerInfo.config,
                    smoothing: val,
                  },
                  true
                )
              }
            />
          )}
        </div>
      )}

      {/* Canva Image Adjustments */}
      {isImage && (
        <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
              Photo Adjustments
            </span>
            <button
              type="button"
              onClick={() => updateImgAdj(DEFAULT_IMG_ADJ)}
              className="text-[10px] font-semibold text-[var(--accent)] cursor-pointer hover:underline"
            >
              Reset
            </button>
          </div>

          <SliderNumberInput
            compact
            label="Brightness"
            ariaLabel="Image brightness percentage"
            unit="%"
            min={-50}
            max={50}
            step={5}
            scale={100}
            hardMin={-100}
            hardMax={100}
            value={imgAdj.brightness}
            onChange={(val) => updateImgAdj({brightness: val})}
          />

          <SliderNumberInput
            compact
            label="Contrast"
            ariaLabel="Image contrast percentage"
            unit="%"
            min={-50}
            max={50}
            step={5}
            scale={100}
            hardMin={-100}
            hardMax={100}
            value={imgAdj.contrast}
            onChange={(val) => updateImgAdj({contrast: val})}
          />

          <SliderNumberInput
            compact
            label="Saturation"
            ariaLabel="Image saturation percentage"
            unit="%"
            min={-100}
            max={100}
            step={10}
            scale={100}
            hardMin={-100}
            hardMax={200}
            value={imgAdj.saturation}
            onChange={(val) => updateImgAdj({saturation: val})}
          />

          <SliderNumberInput
            compact
            label="Blur"
            ariaLabel="Image blur percentage"
            unit="%"
            min={0}
            max={40}
            step={2}
            scale={100}
            hardMin={0}
            value={imgAdj.blur}
            onChange={(val) => updateImgAdj({blur: val})}
          />

          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Black & White (Grayscale)</span>
            <input
              type="checkbox"
              checked={imgAdj.grayscale}
              onChange={(e) => updateImgAdj({grayscale: e.target.checked})}
            />
          </label>

          {/* Photoshop Color Mood Presets */}
          <div className="pt-1">
            <div className="text-[10px] text-[var(--text-muted)] mb-1">Color Grading Moods</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateImgAdj({brightness: 0.05, contrast: 0.18, saturation: 0.25, blur: 0, grayscale: false})
                }
                className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer"
              >
                Warm Cinema
              </button>
              <button
                type="button"
                onClick={() =>
                  updateImgAdj({brightness: -0.05, contrast: 0.3, saturation: 0.65, blur: 0, grayscale: false})
                }
                className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer"
              >
                Neon Pop
              </button>
              <button
                type="button"
                onClick={() =>
                  updateImgAdj({brightness: 0.08, contrast: -0.15, saturation: -0.35, blur: 0, grayscale: false})
                }
                className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer"
              >
                Vintage Matte
              </button>
              <button
                type="button"
                onClick={() =>
                  updateImgAdj({brightness: 0, contrast: 0.35, saturation: 0, blur: 0, grayscale: true})
                }
                className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer"
              >
                Noir Contrast
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photoshop Blending Options: Drop Shadow, Outer Glow, Inner Shadow, Echo & Presets */}
      <div className="space-y-2 pt-1 border-t border-[var(--border-hairline)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold">Shadow &amp; Effects</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdateObject({
                  shadow: hasShadow
                    ? null
                    : new Shadow({color: 'rgba(52,55,70,0.28)', blur: 18, offsetX: 6, offsetY: 8}),
                })
              }
              className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                hasShadow && (shadowObj?.offsetY ?? 0) !== 0 ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
              }`}
            >
              Drop Shadow
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateObject({
                  shadow: new Shadow({color: 'rgba(129,116,217,0.85)', blur: 28, offsetX: 0, offsetY: 0}),
                })
              }
              className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                hasShadow && shadowObj?.offsetX === 0 && shadowObj?.offsetY === 0
                  ? 'neu-inset-sm text-[var(--accent)]'
                  : 'neu-btn'
              }`}
            >
              Outer Glow
            </button>
          </div>
        </div>
        {hasShadow && shadowObj && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label className="text-[10px] text-[var(--text-muted)]">Shadow Color</label>
              <input
                type="color"
                value={typeof shadowObj.color === 'string' && shadowObj.color.startsWith('#') ? shadowObj.color : '#8174D9'}
                onChange={(e) =>
                  onUpdateObject({
                    shadow: new Shadow({
                      color: e.target.value,
                      blur: shadowObj.blur,
                      offsetX: shadowObj.offsetX,
                      offsetY: shadowObj.offsetY,
                    }),
                  })
                }
                className="neu-inset-sm h-7 w-20 rounded-lg p-0.5 cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">Blur</label>
                <NumberStepper
                  size="xs"
                  unit="px"
                  min={0}
                  max={80}
                  ariaLabel="Shadow blur"
                  value={Math.round(shadowObj.blur ?? 18)}
                  onChange={(val) =>
                    onUpdateObject({
                      shadow: new Shadow({
                        color: shadowObj.color,
                        blur: val,
                        offsetX: shadowObj.offsetX,
                        offsetY: shadowObj.offsetY,
                      }),
                    })
                  }
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">Offset Y</label>
                <NumberStepper
                  size="xs"
                  unit="px"
                  min={-40}
                  max={40}
                  ariaLabel="Shadow offset Y"
                  value={Math.round(shadowObj.offsetY ?? 8)}
                  onChange={(val) =>
                    onUpdateObject({
                      shadow: new Shadow({
                        color: shadowObj.color,
                        blur: shadowObj.blur,
                        offsetX: shadowObj.offsetX,
                        offsetY: val,
                      }),
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* Inner Shadow & Transform Echo Controls */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              const cur = effectsConfig.innerShadow;
              patchEffectsConfig({
                innerShadow: cur?.enabled
                  ? {...cur, enabled: false}
                  : {enabled: true, color: 'rgba(52,55,70,0.35)', blur: 10, offsetX: 3, offsetY: 3},
              });
            }}
            className={`rounded-lg py-1 text-[10px] font-semibold cursor-pointer ${
              effectsConfig.innerShadow?.enabled ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
            }`}
          >
            Inner Shadow
          </button>
          <button
            type="button"
            onClick={() => {
              const cur = effectsConfig.transformEffect;
              patchEffectsConfig({
                transformEffect: cur?.enabled
                  ? {...cur, enabled: false}
                  : {enabled: true, copies: 3, offsetX: 12, offsetY: 12, scale: 0.94, rotate: 4},
              });
            }}
            className={`rounded-lg py-1 text-[10px] font-semibold cursor-pointer ${
              effectsConfig.transformEffect?.enabled ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
            }`}
          >
            Transform Echo
          </button>
        </div>

        {/* 1-Click Effect Presets */}
        <div className="grid grid-cols-2 gap-1">
          {VECTOR_EFFECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdateObject(applyEffectsToObject(selectedObject, preset.effects))}
              className="neu-btn rounded-lg py-1 px-1.5 text-[10px] font-semibold cursor-pointer truncate"
            >
              {preset.name}
            </button>
          ))}
        </div>

        {/* Layer Soft Glow / Vector Blur */}
        <SliderNumberInput
          compact
          label="Soft Layer Blur"
          ariaLabel="Soft layer blur px"
          unit="px"
          min={0}
          max={24}
          hardMin={0}
          value={layerBlur}
          onChange={(val) => {
            onUpdateObject({
              creovaBlur: val,
              shadow:
                val > 0
                  ? new Shadow({
                      color:
                        typeof selectedObject.fill === 'string'
                          ? selectedObject.fill
                          : 'rgba(129,116,217,0.45)',
                      blur: val * 2,
                      offsetX: 0,
                      offsetY: 0,
                    })
                  : null,
            });
          }}
        />
      </div>

      {/* Typography Pro */}
      {isText && (
        <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Typography</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateObject({
                    fontWeight:
                      textObj.fontWeight === '700' || textObj.fontWeight === 700 || textObj.fontWeight === 'bold'
                        ? '400'
                        : '700',
                  })
                }
                className={`rounded-lg p-1 cursor-pointer ${
                  textObj.fontWeight === '700' || textObj.fontWeight === 700 || textObj.fontWeight === 'bold'
                    ? 'neu-inset-sm text-[var(--accent)]'
                    : 'neu-btn'
                }`}
                title="Bold"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateObject({
                    fontStyle: textObj.fontStyle === 'italic' ? 'normal' : 'italic',
                  })
                }
                className={`rounded-lg p-1 cursor-pointer ${
                  textObj.fontStyle === 'italic'
                    ? 'neu-inset-sm text-[var(--accent)]'
                    : 'neu-btn'
                }`}
                title="Italic"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateObject({underline: !textObj.underline})}
                className={`rounded-lg p-1 cursor-pointer ${
                  textObj.underline ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
                }`}
                title="Underline"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const cur = textObj.text ?? '';
                  const isUpper = cur === cur.toUpperCase();
                  onUpdateObject({
                    text: isUpper ? cur.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : cur.toUpperCase(),
                  });
                }}
                className="neu-btn rounded-lg px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                title="Toggle Uppercase / Title Case"
              >
                AA
              </button>
            </div>
          </div>
          <FontPickerControl
            value={textObj.fontFamily ?? 'Plus Jakarta Sans'}
            onChange={async (fontName) => {
              await loadGoogleFont(fontName);
              onUpdateObject({fontFamily: fontName});
            }}
            extraOptions={fontTokens.map((t) => ({
              label: `Token: ${t.name} (${t.value})`,
              value: t.value,
            }))}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">Size</label>
              <NumberStepper
                size="xs"
                unit="px"
                min={8}
                max={240}
                ariaLabel="Font size"
                value={Math.round(textObj.fontSize ?? 32)}
                onChange={(val) => onUpdateObject({fontSize: val})}
              />
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">Align</label>
              <select
                value={textObj.textAlign ?? 'left'}
                onChange={(e) => onUpdateObject({textAlign: e.target.value})}
                className="neu-inset-sm w-full rounded-xl px-2.5 py-2 text-xs outline-none"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">Tracking</label>
              <NumberStepper
                size="xs"
                min={-100}
                max={800}
                step={20}
                ariaLabel="Letter spacing"
                value={Math.round(textObj.charSpacing ?? 0)}
                onChange={(val) => onUpdateObject({charSpacing: val})}
              />
            </div>
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-1">Line Height</label>
              <NumberStepper
                size="xs"
                min={0.7}
                max={2.8}
                step={0.05}
                ariaLabel="Line height"
                value={Number((textObj.lineHeight ?? 1.16).toFixed(2))}
                onChange={(val) => onUpdateObject({lineHeight: val})}
              />
            </div>
          </div>

          {/* Illustrator Type on Path & Touch Type (Shift+T) */}
          {(onToggleTextOnPath || onTouchTypeStyle) && (
            <div className="space-y-1.5 pt-1.5 border-t border-[var(--border-hairline)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                  Illustrator Poster Type
                </span>
                {onToggleTextOnPath && (
                  <button
                    type="button"
                    onClick={onToggleTextOnPath}
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                      hasTextPath ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
                    }`}
                    title="Type on a Path Tool: Curve text along an arc"
                  >
                    {hasTextPath ? 'Straighten Path' : 'Type on Arc Path'}
                  </button>
                )}
              </div>
              {onTouchTypeStyle && (
                <div className="neu-inset-sm rounded-xl p-2 space-y-1">
                  <div className="text-[9px] text-[var(--text-muted)]">
                    Touch Type (highlights selected chars or 1st letter)
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onTouchTypeStyle({deltaSize: 8})}
                      className="neu-btn rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer"
                    >
                      Char +
                    </button>
                    <button
                      type="button"
                      onClick={() => onTouchTypeStyle({deltaSize: -6})}
                      className="neu-btn rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer"
                    >
                      Char -
                    </button>
                    <button
                      type="button"
                      onClick={() => onTouchTypeStyle({deltaY: -6})}
                      className="neu-btn rounded-lg px-2 py-1 text-[10px] cursor-pointer"
                      title="Raise baseline"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => onTouchTypeStyle({deltaY: 6})}
                      className="neu-btn rounded-lg px-2 py-1 text-[10px] cursor-pointer"
                      title="Lower baseline"
                    >
                      ↓
                    </button>
                    <input
                      type="color"
                      value={touchColor}
                      onChange={(e) => {
                        setTouchColor(e.target.value);
                        onTouchTypeStyle({fill: e.target.value});
                      }}
                      className="h-6 w-7 rounded border-0 bg-transparent cursor-pointer ml-auto"
                      title="Character Color"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Auto Layout Rules */}
      {(multiCount >= 2 || selectedObject.type === 'group') && (
        <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5 text-[var(--accent)]" />
              Auto Layout
            </span>
            <button
              type="button"
              onClick={() => onApplyAutoLayout(autoLayout)}
              className="neu-btn-accent rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
            >
              Apply
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={autoLayout.direction}
              onChange={(e) =>
                setAutoLayout((a) => ({...a, direction: e.target.value as 'horizontal' | 'vertical'}))
              }
              className="neu-inset-sm rounded-xl px-2 py-1 text-[11px] outline-none"
            >
              <option value="horizontal">Row (Horizontal)</option>
              <option value="vertical">Col (Vertical)</option>
            </select>
            <select
              value={autoLayout.sizingMode}
              onChange={(e) =>
                setAutoLayout((a) => ({...a, sizingMode: e.target.value as 'fixed' | 'hug' | 'fill'}))
              }
              className="neu-inset-sm rounded-xl px-2 py-1 text-[11px] outline-none"
            >
              <option value="hug">Hug Contents</option>
              <option value="fill">Fill Container</option>
              <option value="fixed">Fixed Size</option>
            </select>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">Gap</label>
                <NumberStepper
                  size="xs"
                  unit="px"
                  min={0}
                  max={120}
                  ariaLabel="Auto layout gap"
                  value={autoLayout.gap}
                  onChange={(val) => setAutoLayout((a) => ({...a, gap: val}))}
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">Pad</label>
                <NumberStepper
                  size="xs"
                  unit="px"
                  min={0}
                  max={120}
                  ariaLabel="Auto layout padding"
                  value={autoLayout.paddingLeft}
                  onChange={(p) => {
                    setAutoLayout((a) => ({
                      ...a,
                      paddingTop: p,
                      paddingRight: p,
                      paddingBottom: p,
                      paddingLeft: p,
                    }));
                  }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] text-[var(--text-muted)]">Align Items</label>
              <select
                value={autoLayout.alignItems}
                onChange={(e) =>
                  setAutoLayout((a) => ({
                    ...a,
                    alignItems: e.target.value as 'start' | 'center' | 'end',
                  }))
                }
                className="neu-inset-sm w-36 rounded-xl px-2 py-1.5 text-[11px] outline-none"
              >
                <option value="start">Start</option>
                <option value="center">Center</option>
                <option value="end">End</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Vector Node, Pathfinder, Blend & Clipping Mask */}
      <VectorNodeEditor
        selectedObject={selectedObject}
        multiCount={multiCount}
        editNodesOnCanvas={editNodesOnCanvas}
        onToggleEditNodesOnCanvas={onToggleEditNodesOnCanvas}
        onConvertToPath={onConvertToPath}
        onUpdateNode={onUpdateNode}
        onToggleNodeCurve={onToggleNodeCurve}
        onAddNode={onAddNode}
        onSplitPath={onSplitPath}
        onBooleanOp={onBooleanOp}
        onExtendedBooleanOp={onExtendedBooleanOp}
        onCombineCompound={onCombineCompound}
        onSeparateCompound={onSeparateCompound}
        selectedAnchorRefs={selectedAnchorRefs}
        onSetNodesMode={onSetNodesMode}
        onDeleteSelectedNodes={onDeleteSelectedNodes}
        onBreakAtNode={onBreakAtNode}
        onJoinEndpoints={onJoinEndpoints}
        onReversePath={onReversePath}
        onAlignNodes={onAlignNodes}
        onOffsetPath={onOffsetPath}
        onSimplifyPath={onSimplifyPath}
        onSmoothPath={onSmoothPath}
        onExpandStroke={onExpandStroke}
        onExpandAppearance={onExpandAppearance}
        onCreateBlend={onCreateBlend}
        onMakeClippingMask={onMakeClippingMask}
        onReleaseClippingMask={onReleaseClippingMask}
      />
    </div>
  );
};

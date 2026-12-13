import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActiveSelection,
  Canvas,
  Circle,
  Ellipse,
  FabricImage,
  FabricObject,
  Group,
  IText,
  Line,
  Path,
  PencilBrush,
  Point,
  Polygon,
  Rect,
  Shadow,
  Textbox,
  filters,
  util,
} from 'fabric';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Brush,
  Check,
  Circle as CircleIcon,
  Copy,
  Diamond,
  Download,
  FileCode2,
  Frame,
  Grid,
  Hand,
  Hexagon,
  History,
  ImagePlus,
  Keyboard,
  Layers,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  MousePointerClick,
  Octagon,
  Palette,
  PanelLeftClose,
  PanelRightClose,
  PenTool,
  Pentagon,
  PieChart,
  Plus,
  Ruler,
  Save,
  Shapes,
  Sliders,
  Sparkles,
  Spline,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {createProjectWithDocument, db, saveDocumentSnapshot} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {
  AutoLayoutConfig,
  BrandKitRecord,
  CanvasElementRecord,
  CanvasGuide,
  CanvasPage,
  DesignTokenRecord,
  HistoryEntry,
  ObjectConstraints,
  ProjectRecord,
} from '../types/creova';
import type {CreovaAppearance, CreovaEffectsConfig, CreovaShapePrimitive, NodeHandleMode} from '../types/vector';
import {applyAutoLayoutToObjects} from '../utils/autoLayoutEngine';
import {
  type BooleanOpExtended,
  combineIntoCompoundPath,
  computeAdvancedBoolean,
  extractShapeBuilderRegions,
  pointInContours,
  separateCompoundPath,
} from '../utils/booleanEngine';
import {
  drawPasteboardAndArtboards,
  drawSmartGuidesAndSpacings,
  FABRIC_CANVAS_CUSTOM_PROPS,
  loadArtboardsIntoCanvas,
  type RenderOverlayState,
  serializeMultiArtboardPages,
} from '../utils/canvasRenderHelpers';
import {
  applyResponsiveConstraints,
  type CameraState,
  clampZoom,
  computeFitCamera,
  findContainingOrNearestArtboard,
  getNextArtboardSlot,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  normalizeArtboardPositions,
  screenToWorld,
  zoomCameraAtPoint,
} from '../utils/canvasViewportEngine';
import {useViewportTouchGestures} from '../hooks/useViewportTouchGestures';
import {
  computeSmartSnap,
  DEFAULT_SNAP_CONFIG,
  type SnapConfig,
  type SnapLine,
  type SpacingBadge,
} from '../utils/smartSnapEngine';
import {
  getFabricObjectWorldRect,
  SpatialHashGrid,
  type WorldRect,
} from '../utils/spatialIndex';
import {importSvgToFabricObjects} from '../utils/svgInteroperability';
import {
  addPathNode,
  type BezierAnchor,
  type BooleanOp,
  buildCubicSvgPath,
  buildSmoothCurvaturePath,
  constrainAxisMove,
  constrainDrawEndpoint,
  createBlendSteps,
  createRegularPolygonPoints,
  createStarPoints,
  extractPathNodes,
  fitPolygonPointsToBounds,
  isPointInsideShape,
  objectToSvgPathData,
  rebuildPathFromNodes,
  splitPathIntoSubpaths,
  toggleNodeCurve,
  VECTOR_GRAPHIC_PRESETS,
  type VectorGraphicPreset,
  type VectorNode,
} from '../utils/vectorEngine';
import {
  createOffsetPathObject,
  drawVectorAppearanceAndEffectsOverlay,
  expandStrokeToEditablePath,
  resolveFillLayerValue,
  simplifyPathObject,
  smoothPathObject,
} from '../utils/vectorAppearanceEngine';
import {
  alignOrDistributeAnchors,
  type AnchorRef,
  breakSubpathAtAnchor,
  buildFabricPathFromSubpaths,
  deleteSelectedAnchors,
  joinSelectedEndpoints,
  parsePathToSubpaths,
  reverseSubpaths,
  setAnchorsMode,
  translateSelectedAnchors,
  type VectorSubpath,
} from '../utils/vectorNodeModel';
import {
  buildArcPathData,
  buildPolylinePathData,
  buildSpiralPathData,
  rebuildPrimitiveObject,
} from '../utils/vectorPrimitives';
import {
  applyCornerConfigOnCanvas,
  applyDeltaToSelectedCorners,
  applyRadiusToSelectedCorners,
  computeLiveCornerHandles,
  type CornerConfig,
  getShapeCornerInfo,
  toggleCornerSelection,
} from '../utils/cornerRadiusEngine';
import {CanvasFloatingToolbar} from '../components/canvas/CanvasFloatingToolbar';
import {
  CanvasInspectorPanel,
  type AlignAction,
  type ImageAdjustmentState,
} from '../components/canvas/CanvasInspectorPanel';
import {CanvasLayersPanel, type LayerItem} from '../components/canvas/CanvasLayersPanel';
import {CanvasMinimap} from '../components/canvas/CanvasMinimap';
import {CanvasRulers} from '../components/canvas/CanvasRulers';
import {CanvasShortcutsModal} from '../components/canvas/CanvasShortcutsModal';
import {DirectNodeOverlay, GradientCanvasHandleOverlay} from '../components/canvas/DirectNodeOverlay';
import {ExportModal} from '../components/canvas/ExportModal';

type DrawShapeKind =
  | 'rect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'pentagon'
  | 'polygon'
  | 'octagon'
  | 'diamond'
  | 'star'
  | 'star8'
  | 'arc'
  | 'spiral'
  | 'polyline'
  | 'line'
  | 'arrow'
  | 'text';
type CanvasTool =
  | 'select'
  | 'node-select'
  | 'pan'
  | 'zoom'
  | 'pen'
  | 'bezier'
  | 'curvature'
  | 'shape-builder'
  | `draw-${DrawShapeKind}`
  | 'place-preset';
type RightTab = 'inspector' | 'layers';
type LeftDrawerTab = 'elements' | 'text' | 'brand' | null;

const ILLUSTRATOR_SELECTION_CHROME = {
  borderColor: '#7EA8FF',
  borderScaleFactor: 1.25,
  borderOpacityWhenMoving: 0.78,
  cornerColor: 'rgba(255, 255, 255, 0.92)',
  cornerStrokeColor: '#7EA8FF',
  cornerStyle: 'rect' as const,
  cornerSize: 9,
  touchCornerSize: 28,
  transparentCorners: false,
  padding: 0,
};

function applyIllustratorSelectionStyle(obj: FabricObject): void {
  const isVectorHitShape = [
    'path',
    'polygon',
    'triangle',
    'circle',
    'ellipse',
    'rect',
    'polyline',
    'line',
  ].includes(obj.type || '');
  const hasVisibleFill = Boolean(
    obj.fill && obj.fill !== 'transparent' && obj.fill !== 'none'
  );
  obj.set({
    ...ILLUSTRATOR_SELECTION_CHROME,
    ...(isVectorHitShape ? {perPixelTargetFind: hasVisibleFill} : {}),
  });
  const mtr = obj.controls?.mtr;
  if (mtr) {
    mtr.offsetY = -24;
    mtr.withConnection = true;
  }
}

function getSvgPathOffset(pathData: string): {minX: number; minY: number} {
  try {
    const tmp = new Path(pathData, {originX: 'left', originY: 'top'});
    return {minX: tmp.left ?? 0, minY: tmp.top ?? 0};
  } catch {
    return {minX: 0, minY: 0};
  }
}

interface NamedFabricObject extends FabricObject {
  creovaId?: string;
  creovaName?: string;
  creovaColorToken?: string;
  creovaArtboardId?: string;
  creovaConstraints?: ObjectConstraints;
  creovaBlur?: number;
  creovaShapePrimitive?: CreovaShapePrimitive;
  creovaAppearance?: CreovaAppearance;
  creovaEffects?: CreovaEffectsConfig;
}

export const DesignCanvasWorkspace: React.FC = () => {
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const setActiveProjectId = useAppStore((s) => s.setActiveProjectId);
  const setSaveStatus = useAppStore((s) => s.setSaveStatus);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addToast = useAppStore((s) => s.addToast);
  const canvasUndoTrigger = useAppStore((s) => s.canvasUndoTrigger);
  const canvasRedoTrigger = useAppStore((s) => s.canvasRedoTrigger);
  const canvasSaveTrigger = useAppStore((s) => s.canvasSaveTrigger);

  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const svgInputRef = useRef<HTMLInputElement | null>(null);
  const clipboardRef = useRef<FabricObject | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const spatialGridRef = useRef(new SpatialHashGrid<FabricObject>(256));
  const cameraRef = useRef<CameraState>({zoom: 0.65, panX: 40, panY: 40});
  const cameraAnimRafRef = useRef<number | null>(null);
  const syncRafRef = useRef<number | null>(null);
  const dragSessionRef = useRef<{
    target: FabricObject;
    origLeft: number;
    origTop: number;
    origCenter: {x: number; y: number};
    altRequested: boolean;
    cloneSpawned: boolean;
    memberSnapshots: Array<{
      obj: FabricObject;
      cx: number;
      cy: number;
      scaleX: number;
      scaleY: number;
      angle: number;
      skewX: number;
      skewY: number;
    }>;
  } | null>(null);
  const spaceDownRef = useRef(false);
  const shiftDownRef = useRef(false);
  const isPanDraggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  }>({active: false, startX: 0, startY: 0, panX: 0, panY: 0});
  const artboardDragRef = useRef<{
    artboardId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    childOrig: Array<{obj: FabricObject; left: number; top: number}>;
  } | null>(null);

  const activeSnapVisualsRef = useRef<{lines: SnapLine[]; spacings: SpacingBadge[]}>({
    lines: [],
    spacings: [],
  });
  const deepGroupParentRef = useRef<Group | null>(null);

  const historyStackRef = useRef<string[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const isRestoringHistoryRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);

  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [documentId, setDocumentId] = useState<string>('');
  const [pages, setPages] = useState<CanvasPage[]>([]);
  const [activePageId, setActivePageId] = useState<string>('');
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [pageNameDraft, setPageNameDraft] = useState('');

  const [viewportSize, setViewportSize] = useState<{width: number; height: number}>({
    width: 900,
    height: 600,
  });
  const [camera, setCamera] = useState<CameraState>({zoom: 0.65, panX: 40, panY: 40});
  const [workspaceBg, setWorkspaceBg] = useState('#E2E6EF');
  const [guides, setGuides] = useState<CanvasGuide[]>([]);
  const [snapConfig, setSnapConfig] = useState<SnapConfig>(() => ({
    ...DEFAULT_SNAP_CONFIG,
    snapToGrid: settings.snapToGrid,
  }));

  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [spacePressed, setSpacePressed] = useState(false);
  const [showRulers, setShowRulers] = useState(true);
  const [showMargins, setShowMargins] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [layers, setLayers] = useState<LayerItem[]>([]);
  const [objectBoundsList, setObjectBoundsList] = useState<WorldRect[]>([]);
  const [selectedObject, setSelectedObject] = useState<FabricObject | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deepParentName, setDeepParentName] = useState<string | null>(null);
  const [inspectorRevision, setInspectorRevision] = useState(0);
  const [selectedCornerIndices, setSelectedCornerIndices] = useState<number[]>([]);
  const [cornerMultiSelectMode, setCornerMultiSelectMode] = useState(false);
  const [hoveredCornerIndex, setHoveredCornerIndex] = useState<number | null>(null);
  const [selectedAnchorRefs, setSelectedAnchorRefs] = useState<AnchorRef[]>([]);
  const [showGradientHandles, setShowGradientHandles] = useState(false);
  const lastSelectedCreovaIdRef = useRef<string | null>(null);
  const suppressSelectionClearRef = useRef(false);
  const [isObjectTransforming, setIsObjectTransforming] = useState(false);
  const isTransformingRef = useRef(false);
  const [isCornerDragging, setIsCornerDragging] = useState(false);
  const isCornerDraggingRef = useRef(false);
  const [cornerDragHud, setCornerDragHud] = useState<{
    handleIndex: number;
    label: string;
    radius: number;
    screenX: number;
    screenY: number;
  } | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>('inspector');
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<LeftDrawerTab>(null);
  const [elementCat, setElementCat] = useState<'All' | VectorGraphicPreset['category']>('All');
  const [rightPanelOpen, setRightPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [exportOpen, setExportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [dbHistory, setDbHistory] = useState<HistoryEntry[]>([]);

  const [tokens, setTokens] = useState<DesignTokenRecord[]>([]);
  const [brandKits, setBrandKits] = useState<BrandKitRecord[]>([]);

  // Vector Pen, Curvature, Brush, Shape Builder & Click-to-Place State
  const [bezierAnchors, setBezierAnchors] = useState<BezierAnchor[]>([]);
  const [bezierDragIdx, setBezierDragIdx] = useState<number | null>(null);
  const [bezierHover, setBezierHover] = useState<{x: number; y: number} | null>(null);
  const [curvaturePoints, setCurvaturePoints] = useState<Array<{x: number; y: number}>>([]);
  const [pendingPreset, setPendingPreset] = useState<VectorGraphicPreset | null>(null);
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false);
  const [shapesMenuPos, setShapesMenuPos] = useState<{top: number; left: number}>({top: 220, left: 84});
  const shapesBtnRef = useRef<HTMLButtonElement | null>(null);
  const [lastShapeKind, setLastShapeKind] = useState<DrawShapeKind>('rect');
  const [drawBox, setDrawBox] = useState<{
    startX: number;
    startY: number;
    rawX: number;
    rawY: number;
    curX: number;
    curY: number;
    shiftKey: boolean;
  } | null>(null);
  const [shapeBuilderPath, setShapeBuilderPath] = useState<Array<{x: number; y: number}>>([]);
  const [shapeBuilderTouchedIds, setShapeBuilderTouchedIds] = useState<string[]>([]);
  const [shapeBuilderTouchedRegionIds, setShapeBuilderTouchedRegionIds] = useState<string[]>([]);
  const [shapeBuilderMarquee, setShapeBuilderMarquee] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const [shapeBuilderScopeIds, setShapeBuilderScopeIds] = useState<string[] | null>(null);
  const [shapeBuilderFillMode, setShapeBuilderFillMode] = useState<'source' | 'custom'>('source');
  const [shapeBuilderCustomFill, setShapeBuilderCustomFill] = useState('#8174D9');
  const [shapeBuilderHoverPt, setShapeBuilderHoverPt] = useState<{
    x: number;
    y: number;
    alt: boolean;
  } | null>(null);
  const [shapeBuilderMode, setShapeBuilderMode] = useState<'unite' | 'subtract'>('unite');
  const [brushSize, setBrushSize] = useState(5);
  const [brushColor, setBrushColor] = useState('#8174D9');
  const [brushGlow, setBrushGlow] = useState(false);

  const [editNodesOnCanvas, setEditNodesOnCanvas] = useState(false);
  const editNodesOnCanvasRef = useRef(editNodesOnCanvas);
  editNodesOnCanvasRef.current = editNodesOnCanvas;

  const [svgDialogOpen, setSvgDialogOpen] = useState(false);
  const [svgRawInput, setSvgRawInput] = useState(
    '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="48" fill="#8174D9"/><circle cx="60" cy="60" r="22" fill="#FFD0E4"/></svg>'
  );
  const [contextMenu, setContextMenu] = useState<{x: number; y: number} | null>(null);
  const contextMenuRef = useRef(contextMenu);
  contextMenuRef.current = contextMenu;
  const zoomMenuOpenRef = useRef(zoomMenuOpen);
  zoomMenuOpenRef.current = zoomMenuOpen;

  useEffect(() => {
    if (!contextMenu) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      if (e.button === 2) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="canvas-context-menu"]')) return;
      setContextMenu(null);
    };
    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => window.removeEventListener('pointerdown', onOutsidePointerDown, true);
  }, [contextMenu]);

  // Live Refs read directly inside Fabric render hooks (zero stale closures, zero drag re-renders!)
  const pagesRef = useRef<CanvasPage[]>(pages);
  pagesRef.current = pages;
  const activePageIdRef = useRef<string>(activePageId);
  activePageIdRef.current = activePageId;
  const workspaceBgRef = useRef(workspaceBg);
  workspaceBgRef.current = workspaceBg;
  const guidesRef = useRef(guides);
  guidesRef.current = guides;
  const showGridRef = useRef(settings.showGrid);
  showGridRef.current = settings.showGrid;
  const showMarginsRef = useRef(showMargins);
  showMarginsRef.current = showMargins;
  const snapConfigRef = useRef(snapConfig);
  snapConfigRef.current = snapConfig;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;

  const activeArtboard = useMemo(
    () => pages.find((p) => p.id === activePageId) ?? pages[0],
    [pages, activePageId]
  );
  const canvasWidth = activeArtboard?.width ?? (settings.defaultCanvasWidth || 1280);
  const canvasHeight = activeArtboard?.height ?? (settings.defaultCanvasHeight || 720);
  const canvasBackground = activeArtboard?.background ?? '#FFFFFF';

  const createUniqueObjId = useCallback(
    () => `obj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    []
  );

  const assignFreshObjectIds = useCallback(
    (obj: FabricObject) => {
      (obj as NamedFabricObject).creovaId = createUniqueObjId();
      if (obj instanceof Group) {
        obj.getObjects().forEach((child) => assignFreshObjectIds(child));
      }
    },
    [createUniqueObjId]
  );

  const ensureMetadata = useCallback(
    (obj: FabricObject, fallbackType?: string, artboardIdOverride?: string): NamedFabricObject => {
      const o = obj as NamedFabricObject;
      if (!o.creovaId) {
        o.creovaId = createUniqueObjId();
      }
      if (!o.creovaName) {
        o.creovaName = `${fallbackType || o.type || 'Layer'}`;
      }
      if (!o.creovaArtboardId) {
        if (artboardIdOverride) {
          o.creovaArtboardId = artboardIdOverride;
        } else {
          const tl = obj.getPointByOrigin('left', 'top');
          const owner =
            findContainingOrNearestArtboard(
              pagesRef.current,
              tl.x + obj.getScaledWidth() / 2,
              tl.y + obj.getScaledHeight() / 2
            ) ?? pagesRef.current[0];
          if (owner) o.creovaArtboardId = owner.id;
        }
      }
      if (obj instanceof Group) {
        obj.set({subTargetCheck: true});
      }
      applyIllustratorSelectionStyle(obj);
      return o;
    },
    [createUniqueObjId]
  );

  const rebuildSpatialAndLayers = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getObjects();
    const spatialEntries = [];
    const boundsList: WorldRect[] = [];
    const mapped: LayerItem[] = [];
    const seenIds = new Set<string>();

    const deduplicateGroupChildren = (grp: Group) => {
      grp.getObjects().forEach((child) => {
        const cMeta = child as NamedFabricObject;
        if (!cMeta.creovaId || seenIds.has(cMeta.creovaId)) {
          cMeta.creovaId = createUniqueObjId();
        }
        seenIds.add(cMeta.creovaId);
        if (child instanceof Group) deduplicateGroupChildren(child);
      });
    };

    for (let i = 0; i < objs.length; i += 1) {
      const obj = objs[i];
      const meta = ensureMetadata(obj);
      if (seenIds.has(meta.creovaId!)) {
        meta.creovaId = createUniqueObjId();
      }
      seenIds.add(meta.creovaId!);
      if (obj instanceof Group) {
        deduplicateGroupChildren(obj);
      }
      const rect = getFabricObjectWorldRect(obj);
      boundsList.push(rect);
      spatialEntries.push({
        id: meta.creovaId!,
        order: i,
        bounds: rect,
        item: obj,
      });
      mapped.push({
        id: meta.creovaId!,
        name: meta.creovaName!,
        type: obj.type || 'object',
        artboardId: meta.creovaArtboardId,
        visible: obj.visible !== false,
        locked: obj.selectable === false,
        opacity: obj.opacity ?? 1,
        blendMode: (obj.globalCompositeOperation as string) || 'source-over',
        index: i,
        ref: obj,
      });
    }

    spatialGridRef.current.rebuild(spatialEntries);
    setObjectBoundsList(boundsList);
    setLayers(mapped.reverse());
  }, [ensureMetadata]);

  const scheduleSpatialAndLayersSync = useCallback(() => {
    if (syncRafRef.current) cancelAnimationFrame(syncRafRef.current);
    syncRafRef.current = requestAnimationFrame(() => {
      syncRafRef.current = null;
      rebuildSpatialAndLayers();
    });
  }, [rebuildSpatialAndLayers]);

  const applyCameraImmediate = useCallback((next: CameraState) => {
    const clamped: CameraState = {
      zoom: clampZoom(next.zoom),
      panX: next.panX,
      panY: next.panY,
    };
    cameraRef.current = clamped;
    const c = fabricRef.current;
    if (c) {
      c.setViewportTransform([clamped.zoom, 0, 0, clamped.zoom, clamped.panX, clamped.panY]);
      c.requestRenderAll();
    }
    setCamera(clamped);
  }, []);

  const {isMultiTouchActive} = useViewportTouchGestures({
    viewportRef,
    getCamera: () => cameraRef.current,
    onCameraChange: applyCameraImmediate,
    minZoom: MIN_CANVAS_ZOOM,
    maxZoom: MAX_CANVAS_ZOOM,
    canLongPress: () => activeToolRef.current === 'select',
    onLongPress: ({clientX, clientY}) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      const c = fabricRef.current;
      if (rect && c) {
        const pt = screenToWorld(clientX - rect.left, clientY - rect.top, cameraRef.current);
        const hit = c
          .getObjects()
          .slice()
          .reverse()
          .find((obj) => obj.visible !== false && obj.selectable !== false && isPointInsideShape(obj, pt.x, pt.y));
        if (hit && !c.getActiveObjects().includes(hit)) {
          c.setActiveObject(hit);
          c.requestRenderAll();
        }
      }
      setContextMenu({x: clientX, y: clientY});
    },
    onMultiTouchStart: () => {
      isPanDraggingRef.current.active = false;
      artboardDragRef.current = null;
      setDrawBox(null);
      setShapeBuilderPath([]);
      setShapeBuilderTouchedIds([]);
      setBezierDragIdx(null);
      const c = fabricRef.current;
      if (c) {
        c.selection = false;
        c.skipTargetFind = true;
        c.isDrawingMode = false;
        const fc = c as unknown as {_currentTransform?: unknown; _groupSelector?: unknown};
        if (fc._currentTransform) fc._currentTransform = null;
        if (fc._groupSelector) fc._groupSelector = null;
        c.requestRenderAll();
      }
    },
    onMultiTouchEnd: () => {
      const c = fabricRef.current;
      if (c) {
        const panning = activeToolRef.current === 'pan' || spaceDownRef.current;
        c.selection = !panning && activeToolRef.current === 'select';
        c.skipTargetFind = panning;
        c.isDrawingMode = !panning && activeToolRef.current === 'pen';
        c.requestRenderAll();
      }
    },
  });

  const animateCameraTo = useCallback(
    (target: CameraState, durationMs = 210) => {
      if (cameraAnimRafRef.current) cancelAnimationFrame(cameraAnimRafRef.current);
      const start = {...cameraRef.current};
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / durationMs);
        const ease = 1 - Math.pow(1 - p, 3);
        applyCameraImmediate({
          zoom: start.zoom + (target.zoom - start.zoom) * ease,
          panX: start.panX + (target.panX - start.panX) * ease,
          panY: start.panY + (target.panY - start.panY) * ease,
        });
        if (p < 1) {
          cameraAnimRafRef.current = requestAnimationFrame(step);
        } else {
          cameraAnimRafRef.current = null;
        }
      };
      cameraAnimRafRef.current = requestAnimationFrame(step);
    },
    [applyCameraImmediate]
  );

  const fitArtboardToViewport = useCallback(
    (ab?: CanvasPage, immediate = false) => {
      const target = ab ?? pagesRef.current.find((p) => p.id === activePageIdRef.current) ?? pagesRef.current[0];
      const vp = viewportRef.current;
      const vpW = vp?.clientWidth || viewportSize.width || 900;
      const vpH = vp?.clientHeight || viewportSize.height || 600;
      const bounds = target
        ? {left: target.x ?? 0, top: target.y ?? 0, width: target.width, height: target.height}
        : {left: 0, top: 0, width: 1280, height: 720};
      const next = computeFitCamera(bounds, vpW, vpH, 68, 1);
      if (immediate) applyCameraImmediate(next);
      else animateCameraTo(next);
    },
    [animateCameraTo, applyCameraImmediate, viewportSize.height, viewportSize.width]
  );

  const fitAllArtboardsToViewport = useCallback(() => {
    const list = pagesRef.current;
    if (list.length === 0) return;
    const minX = Math.min(...list.map((p) => p.x ?? 0));
    const minY = Math.min(...list.map((p) => p.y ?? 0));
    const maxX = Math.max(...list.map((p) => (p.x ?? 0) + p.width));
    const maxY = Math.max(...list.map((p) => (p.y ?? 0) + p.height));
    const vp = viewportRef.current;
    const vpW = vp?.clientWidth || viewportSize.width || 900;
    const vpH = vp?.clientHeight || viewportSize.height || 600;
    animateCameraTo(computeFitCamera({left: minX, top: minY, width: maxX - minX, height: maxY - minY}, vpW, vpH, 72, 1.25));
  }, [animateCameraTo, viewportSize.height, viewportSize.width]);

  const fitSelectionToViewport = useCallback(() => {
    const c = fabricRef.current;
    const active = c?.getActiveObject();
    if (!c || !active) {
      fitArtboardToViewport();
      return;
    }
    const rect = getFabricObjectWorldRect(active);
    const vp = viewportRef.current;
    const vpW = vp?.clientWidth || viewportSize.width || 900;
    const vpH = vp?.clientHeight || viewportSize.height || 600;
    animateCameraTo(
      computeFitCamera(
        {
          left: rect.left,
          top: rect.top,
          width: Math.max(24, rect.right - rect.left),
          height: Math.max(24, rect.bottom - rect.top),
        },
        vpW,
        vpH,
        96,
        2.5
      )
    );
  }, [animateCameraTo, fitArtboardToViewport, viewportSize.height, viewportSize.width]);

  const zoomAtClientPoint = useCallback(
    (targetZoomRaw: number, clientX?: number, clientY?: number) => {
      const vp = viewportRef.current;
      const rect = vp?.getBoundingClientRect();
      const sx = rect ? (clientX !== undefined ? clientX - rect.left : rect.width / 2) : 450;
      const sy = rect ? (clientY !== undefined ? clientY - rect.top : rect.height / 2) : 300;
      const next = zoomCameraAtPoint(cameraRef.current, targetZoomRaw, sx, sy);
      applyCameraImmediate(next);
    },
    [applyCameraImmediate]
  );

  const loadTokensAndKits = useCallback(async () => {
    const [toks, kits] = await Promise.all([
      db.tokens.toArray(),
      db.brandKits.toArray(),
    ]);
    setTokens(toks);
    setBrandKits(kits);
  }, []);

  useEffect(() => {
    void loadTokensAndKits();
  }, [loadTokensAndKits]);

  const persistCurrentDocument = useCallback(
    async (
      actionLabel?: string,
      overridePages?: CanvasPage[],
      overrideActivePageId?: string,
      overrideGuides?: CanvasGuide[]
    ) => {
      const c = fabricRef.current;
      if (!c || !project || !documentId) return;

      setSaveStatus('saving');
      try {
        const curPages = normalizeArtboardPositions(overridePages ?? pagesRef.current);
        const curActiveId = overrideActivePageId ?? activePageIdRef.current ?? curPages[0]?.id ?? '';
        suppressSelectionClearRef.current = true;
        let updatedPages: CanvasPage[];
        let fullWorldJson: string;
        try {
          ({updatedPages, fullWorldJson} = serializeMultiArtboardPages(c, curPages, true));
        } finally {
          suppressSelectionClearRef.current = false;
        }

        const activeAb = updatedPages.find((p) => p.id === curActiveId) ?? updatedPages[0];
        const objs = c.getObjects();
        const elements: CanvasElementRecord[] = objs.map((obj, idx) => {
          const meta = ensureMetadata(obj);
          return {
            id: meta.creovaId!,
            documentId,
            type: obj.type || 'object',
            name: meta.creovaName!,
            properties: obj.toObject(FABRIC_CANVAS_CUSTOM_PROPS) as Record<string, unknown>,
            zIndex: idx,
          };
        });

        setPages(updatedPages);
        await saveDocumentSnapshot({
          projectId: project.id,
          documentId,
          width: activeAb?.width ?? canvasWidth,
          height: activeAb?.height ?? canvasHeight,
          background: activeAb?.background ?? canvasBackground,
          fabricJson: activeAb?.fabricJson || fullWorldJson,
          elements,
          thumbnail: activeAb?.thumbnail || '',
          actionLabel,
          pages: updatedPages,
          activePageId: curActiveId,
          guides: overrideGuides ?? guidesRef.current,
        });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    },
    [canvasBackground, canvasHeight, canvasWidth, documentId, ensureMetadata, project, setSaveStatus]
  );

  const pushHistorySnapshot = useCallback(
    (actionLabel = 'Edit') => {
      const c = fabricRef.current;
      if (!c || isRestoringHistoryRef.current) return;
      const snapshot = JSON.stringify({
        canvas: c.toObject(FABRIC_CANVAS_CUSTOM_PROPS),
        pages: pagesRef.current.map((p) => ({...p, fabricJson: '', thumbnail: undefined})),
      });
      const stack = historyStackRef.current.slice(0, historyIndexRef.current + 1);
      if (stack[stack.length - 1] === snapshot) return;
      stack.push(snapshot);
      const limit = Math.max(10, settings.historyLimit || 40);
      if (stack.length > limit) stack.shift();
      historyStackRef.current = stack;
      historyIndexRef.current = stack.length - 1;

      setSaveStatus('unsaved');
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = window.setTimeout(() => {
        void persistCurrentDocument(actionLabel);
      }, 650);
    },
    [persistCurrentDocument, setSaveStatus, settings.historyLimit]
  );

  const restoreHistoryAt = useCallback(
    async (index: number) => {
      const c = fabricRef.current;
      if (!c || index < 0 || index >= historyStackRef.current.length) return;
      const wasEditingNodes = editNodesOnCanvasRef.current;
      const prevActiveId = (c.getActiveObject() as NamedFabricObject | null)?.creovaId;
      isRestoringHistoryRef.current = true;
      historyIndexRef.current = index;
      const raw = JSON.parse(historyStackRef.current[index]) as {
        canvas?: Record<string, unknown>;
        pages?: CanvasPage[];
        objects?: Array<Record<string, unknown>>;
      };
      const canvasJson = raw.canvas ?? raw;
      await c.loadFromJSON(canvasJson);
      c.getObjects().forEach((o) => ensureMetadata(o));
      if (raw.pages && raw.pages.length > 0) {
        const merged = raw.pages.map((rp) => {
          const existing = pagesRef.current.find((ep) => ep.id === rp.id);
          return {...existing, ...rp};
        });
        setPages(merged);
      }
      c.setViewportTransform([
        cameraRef.current.zoom,
        0,
        0,
        cameraRef.current.zoom,
        cameraRef.current.panX,
        cameraRef.current.panY,
      ]);
      const restoredPath =
        wasEditingNodes && prevActiveId
          ? c
              .getObjects()
              .find(
                (o) =>
                  (o as NamedFabricObject).creovaId === prevActiveId && o.type === 'path'
              ) ?? null
          : null;
      if (restoredPath) {
        applyIllustratorSelectionStyle(restoredPath);
        c.setActiveObject(restoredPath);
        setSelectedObject(restoredPath);
        setSelectedIds([prevActiveId!]);
        setEditNodesOnCanvas(true);
      } else {
        setSelectedObject(null);
        setSelectedIds([]);
        setEditNodesOnCanvas(false);
      }
      c.requestRenderAll();
      rebuildSpatialAndLayers();
      setDeepParentName(null);
      isRestoringHistoryRef.current = false;
      void persistCurrentDocument('History Restore');
    },
    [ensureMetadata, persistCurrentDocument, rebuildSpatialAndLayers]
  );

  const releaseDeepSelectionGroup = useCallback(() => {
    if (deepGroupParentRef.current) {
      deepGroupParentRef.current.set({interactive: false});
      deepGroupParentRef.current = null;
      setDeepParentName(null);
    }
  }, []);

  const selectDeepChild = useCallback(
    (parentGroup: Group, child: FabricObject) => {
      const c = fabricRef.current;
      if (!c) return;
      releaseDeepSelectionGroup();
      parentGroup.set({subTargetCheck: true, interactive: true});
      deepGroupParentRef.current = parentGroup;
      setDeepParentName((parentGroup as NamedFabricObject).creovaName || 'Group');
      applyIllustratorSelectionStyle(child);
      c.setActiveObject(child);
      c.requestRenderAll();
    },
    [releaseDeepSelectionGroup]
  );

  // ResizeObserver keeps the infinite Fabric viewport synced to container size
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const applySize = () => {
      const w = Math.max(240, Math.floor(vp.clientWidth));
      const h = Math.max(240, Math.floor(vp.clientHeight));
      setViewportSize({width: w, height: h});
      const c = fabricRef.current;
      if (c) {
        c.setDimensions({width: w, height: h});
        c.requestRenderAll();
      }
    };
    applySize();
    const ro = new ResizeObserver(applySize);
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  // Initialize Single Infinite Fabric Canvas with Viewport Culling + Smart Snap + Multi-Artboard Renderers
  useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;

    Object.assign(FabricObject.ownDefaults, ILLUSTRATOR_SELECTION_CHROME);
    Object.assign(ActiveSelection.ownDefaults, ILLUSTRATOR_SELECTION_CHROME);
    Object.assign(Group.ownDefaults, {subTargetCheck: true, interactive: false});

    const vp = viewportRef.current;
    const initW = Math.max(240, vp?.clientWidth || 900);
    const initH = Math.max(240, vp?.clientHeight || 600);

    const canvas = new Canvas(el, {
      width: initW,
      height: initH,
      backgroundColor: 'transparent',
      preserveObjectStacking: true,
      selection: true,
      targetFindTolerance: 10,
      selectionColor: 'rgba(126, 168, 255, 0.14)',
      selectionBorderColor: '#7EA8FF',
      selectionLineWidth: 1.25,
      stopContextMenu: false,
      fireRightClick: true,
    });
    fabricRef.current = canvas;

    // SpatialHashGrid O(k) Viewport Culling for 2,000+ objects
    const origChoose = canvas._chooseObjectsToRender.bind(canvas);
    (canvas as unknown as {_chooseObjectsToRender: () => FabricObject[]})._chooseObjectsToRender = () => {
      const all = canvas.getObjects();
      if (
        (canvas as unknown as {__creovaExporting?: boolean}).__creovaExporting ||
        all.length <= 100 ||
        spatialGridRef.current.size === 0
      ) {
        return origChoose();
      }
      const coords = canvas.vptCoords;
      if (!coords) return origChoose();
      const z = Math.max(0.08, canvas.getZoom());
      const pad = 120 / z;
      const visibleEntries = spatialGridRef.current.queryRect({
        left: Math.min(coords.tl.x, coords.bl.x) - pad,
        top: Math.min(coords.tl.y, coords.tr.y) - pad,
        right: Math.max(coords.tr.x, coords.br.x) + pad,
        bottom: Math.max(coords.bl.y, coords.br.y) + pad,
      });
      const active = canvas.getActiveObjects();
      const chosen: FabricObject[] = [];
      const seen = new Set<FabricObject>();
      for (let i = 0; i < visibleEntries.length; i += 1) {
        const obj = visibleEntries[i].item;
        if (obj.visible !== false) {
          chosen.push(obj);
          seen.add(obj);
        }
      }
      for (let i = 0; i < active.length; i += 1) {
        if (!seen.has(active[i]) && active[i].canvas === canvas) {
          chosen.push(active[i]);
        }
      }
      return chosen;
    };

    const buildOverlayState = (): RenderOverlayState => ({
      artboards: pagesRef.current,
      activeArtboardId: activePageIdRef.current,
      workspaceBg: workspaceBgRef.current,
      showGrid: showGridRef.current,
      showMargins: showMarginsRef.current,
      gridSize: snapConfigRef.current.gridSize,
      guides: guidesRef.current,
      snapLines: activeSnapVisualsRef.current.lines,
      spacings: activeSnapVisualsRef.current.spacings,
      deepGroupParent: deepGroupParentRef.current,
    });

    canvas.on('before:render', (opt) => {
      if ((canvas as unknown as {__creovaExporting?: boolean}).__creovaExporting) return;
      if (opt?.ctx) {
        drawPasteboardAndArtboards(opt.ctx, canvas, buildOverlayState());
      }
    });

    canvas.on('after:render', (opt) => {
      if (opt?.ctx) {
        drawVectorAppearanceAndEffectsOverlay(opt.ctx, canvas);
      }
      if ((canvas as unknown as {__creovaExporting?: boolean}).__creovaExporting) return;
      if (opt?.ctx) {
        drawSmartGuidesAndSpacings(opt.ctx, canvas, buildOverlayState());
      }
    });

    const updateSelection = () => {
      const active = canvas.getActiveObjects();
      const first = canvas.getActiveObject() ?? null;
      if (
        deepGroupParentRef.current &&
        first &&
        first.group !== deepGroupParentRef.current
      ) {
        releaseDeepSelectionGroup();
      }
      if (first) {
        applyIllustratorSelectionStyle(first);
        const tl = first.getPointByOrigin('left', 'top');
        const owner = findContainingOrNearestArtboard(
          pagesRef.current,
          tl.x + first.getScaledWidth() / 2,
          tl.y + first.getScaledHeight() / 2
        );
        if (owner && owner.id !== activePageIdRef.current) {
          setActivePageId(owner.id);
        }
      }
      active.forEach(applyIllustratorSelectionStyle);
      const nextCid = first ? ensureMetadata(first).creovaId ?? null : null;
      if (nextCid !== lastSelectedCreovaIdRef.current) {
        lastSelectedCreovaIdRef.current = nextCid;
        setSelectedCornerIndices([]);
        setCornerMultiSelectMode(false);
        setSelectedAnchorRefs([]);
        setShowGradientHandles(false);
      }
      setSelectedObject(first);
      setSelectedIds(active.map((o) => ensureMetadata(o).creovaId!));
      if (first?.type !== 'path') {
        setEditNodesOnCanvas(false);
      }
      setInspectorRevision((r) => r + 1);
    };

    canvas.on('selection:created', updateSelection);
    canvas.on('selection:updated', updateSelection);
    canvas.on('selection:cleared', () => {
      if (suppressSelectionClearRef.current) return;
      releaseDeepSelectionGroup();
      lastSelectedCreovaIdRef.current = null;
      setSelectedObject(null);
      setSelectedIds([]);
      setSelectedCornerIndices([]);
      setCornerMultiSelectMode(false);
      setSelectedAnchorRefs([]);
      setShowGradientHandles(false);
      setEditNodesOnCanvas(false);
      setInspectorRevision((r) => r + 1);
    });

    // Stable Alt+Drag duplicate, Shift axis lock & Ctrl/Cmd + Click deep group selection
    canvas.on('mouse:down', (opt) => {
      const me = opt.e as MouseEvent;
      if (me.button !== 2) {
        setContextMenu(null);
      }
      if (
        spaceDownRef.current ||
        (activeToolRef.current !== 'select' && activeToolRef.current !== 'node-select')
      ) {
        dragSessionRef.current = null;
        return;
      }

      // Ctrl/Cmd + Click into a Group -> Deep Select child!
      if ((me.ctrlKey || me.metaKey) && opt.target instanceof Group && opt.subTargets && opt.subTargets.length > 0) {
        const sub = opt.subTargets[0];
        if (sub && sub !== opt.target) {
          dragSessionRef.current = null;
          selectDeepChild(opt.target, sub);
          return;
        }
      }

      if (opt.target && opt.target.selectable !== false && me.button !== 2) {
        const target = opt.target;
        const memberSnapshots =
          target instanceof ActiveSelection
            ? target.getObjects().map((member) => {
                const dec = util.qrDecompose(member.calcTransformMatrix());
                return {
                  obj: member,
                  cx: dec.translateX,
                  cy: dec.translateY,
                  scaleX: dec.scaleX,
                  scaleY: dec.scaleY,
                  angle: dec.angle,
                  skewX: dec.skewX,
                  skewY: dec.skewY,
                };
              })
            : [];
        dragSessionRef.current = {
          target,
          origLeft: target.left ?? 0,
          origTop: target.top ?? 0,
          origCenter: target.getCenterPoint(),
          altRequested: Boolean(me.altKey),
          cloneSpawned: false,
          memberSnapshots,
        };
      } else {
        dragSessionRef.current = null;
      }
    });

    canvas.on('mouse:dblclick', (opt) => {
      if (opt.target instanceof Group && opt.subTargets && opt.subTargets.length > 0) {
        const sub = opt.subTargets[0];
        if (sub && sub !== opt.target) {
          selectDeepChild(opt.target, sub);
        }
      }
    });

    canvas.on('mouse:up', () => {
      dragSessionRef.current = null;
      if (isTransformingRef.current) {
        isTransformingRef.current = false;
        setIsObjectTransforming(false);
      }
      if (activeSnapVisualsRef.current.lines.length > 0 || activeSnapVisualsRef.current.spacings.length > 0) {
        activeSnapVisualsRef.current = {lines: [], spacings: []};
        canvas.requestRenderAll();
      }
    });

    canvas.on('object:added', (e) => {
      if (e.target) ensureMetadata(e.target);
      if (isRestoringHistoryRef.current) return;
      scheduleSpatialAndLayersSync();
      pushHistorySnapshot('Add Object');
    });

    canvas.on('object:removed', () => {
      if (isRestoringHistoryRef.current) return;
      scheduleSpatialAndLayersSync();
      pushHistorySnapshot('Remove Object');
    });

    canvas.on('object:modified', (e) => {
      if (isTransformingRef.current) {
        isTransformingRef.current = false;
        setIsObjectTransforming(false);
      }
      activeSnapVisualsRef.current = {lines: [], spacings: []};
      if (e.target) {
        const tl = e.target.getPointByOrigin('left', 'top');
        const owner = findContainingOrNearestArtboard(
          pagesRef.current,
          tl.x + e.target.getScaledWidth() / 2,
          tl.y + e.target.getScaledHeight() / 2
        );
        if (owner) {
          (e.target as NamedFabricObject).creovaArtboardId = owner.id;
        }
      }
      scheduleSpatialAndLayersSync();
      setInspectorRevision((r) => r + 1);
      pushHistorySnapshot('Modify Object');
    });

    const markTransforming = () => {
      if (!isTransformingRef.current) {
        isTransformingRef.current = true;
        setIsObjectTransforming(true);
      }
    };

    canvas.on('object:scaling', markTransforming);
    canvas.on('object:rotating', markTransforming);

    canvas.on('object:moving', (e) => {
      markTransforming();
      const target = e.target;
      if (!target) return;

      const sess = dragSessionRef.current;
      const moveEv = e.e as MouseEvent | undefined;
      let lockedAxis: 'x' | 'y' | 'diag' | null = null;

      if (sess && sess.target === target) {
        const rawDx = (target.left ?? 0) - sess.origLeft;
        const rawDy = (target.top ?? 0) - sess.origTop;
        const altHeld = sess.altRequested || Boolean(moveEv?.altKey);

        // Spawn duplicate cleanly only after real drag movement (>2px), never on Alt+Click
        if (altHeld && !sess.cloneSpawned && Math.hypot(rawDx, rawDy) > 2) {
          sess.cloneSpawned = true;
          void (async () => {
            isRestoringHistoryRef.current = true;
            try {
              if (target instanceof ActiveSelection && sess.memberSnapshots.length > 0) {
                for (const snap of sess.memberSnapshots) {
                  const clone = await snap.obj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
                  assignFreshObjectIds(clone);
                  clone.set({
                    scaleX: snap.scaleX,
                    scaleY: snap.scaleY,
                    angle: snap.angle,
                    skewX: snap.skewX,
                    skewY: snap.skewY,
                  });
                  clone.setPositionByOrigin(new Point(snap.cx, snap.cy), 'center', 'center');
                  clone.setCoords();
                  ensureMetadata(
                    clone,
                    `${(snap.obj as NamedFabricObject).creovaName || snap.obj.type} copy`
                  );
                  canvas.add(clone);
                  canvas.sendObjectBackwards(clone);
                }
              } else {
                const clone = await target.clone(FABRIC_CANVAS_CUSTOM_PROPS);
                assignFreshObjectIds(clone);
                clone.set({left: sess.origLeft, top: sess.origTop});
                clone.setCoords();
                ensureMetadata(
                  clone,
                  `${(target as NamedFabricObject).creovaName || target.type} copy`
                );
                canvas.add(clone);
                canvas.sendObjectBackwards(clone);
              }
            } finally {
              isRestoringHistoryRef.current = false;
            }
            scheduleSpatialAndLayersSync();
            canvas.requestRenderAll();
          })();
        }

        const shiftHeld = Boolean(moveEv?.shiftKey) || shiftDownRef.current;
        if (shiftHeld) {
          const locked = constrainAxisMove(rawDx, rawDy);
          lockedAxis = locked.axis;
          target.set({
            left: sess.origLeft + locked.dx,
            top: sess.origTop + locked.dy,
          });
          target.setCoords();
        }
      }

      const cfg = snapConfigRef.current;
      const centerNow = target.getCenterPoint();
      const axisOriginLines: SnapLine[] = [];
      if (sess && sess.target === target && lockedAxis === 'x') {
        axisOriginLines.push({
          axis: 'y',
          position: sess.origCenter.y,
          start: Math.min(sess.origCenter.x, centerNow.x),
          end: Math.max(sess.origCenter.x, centerNow.x),
          kind: 'center',
        });
      } else if (sess && sess.target === target && lockedAxis === 'y') {
        axisOriginLines.push({
          axis: 'x',
          position: sess.origCenter.x,
          start: Math.min(sess.origCenter.y, centerNow.y),
          end: Math.max(sess.origCenter.y, centerNow.y),
          kind: 'center',
        });
      }

      if (!cfg.enabled) {
        activeSnapVisualsRef.current = {lines: axisOriginLines, spacings: []};
        return;
      }

      const movingRect = getFabricObjectWorldRect(target);
      const pad = 400;
      const activeIdSet = new Set(
        target instanceof ActiveSelection
          ? target.getObjects().map((o) => (o as NamedFabricObject).creovaId)
          : [(target as NamedFabricObject).creovaId]
      );
      const candidates = spatialGridRef.current
        .queryRect({
          left: movingRect.left - pad,
          top: movingRect.top - pad,
          right: movingRect.right + pad,
          bottom: movingRect.bottom + pad,
        })
        .filter((entry) => !activeIdSet.has(entry.id) && entry.item.visible !== false)
        .map((entry) => entry.bounds);

      const snap = computeSmartSnap(
        movingRect,
        candidates,
        pagesRef.current,
        guidesRef.current,
        cfg,
        cameraRef.current.zoom
      );

      let snapDx = snap.dx;
      let snapDy = snap.dy;
      let filteredLines = snap.lines;
      if (lockedAxis === 'x') {
        snapDy = 0;
        filteredLines = [...snap.lines.filter((l) => l.axis === 'x'), ...axisOriginLines];
      } else if (lockedAxis === 'y') {
        snapDx = 0;
        filteredLines = [...snap.lines.filter((l) => l.axis === 'y'), ...axisOriginLines];
      } else if (lockedAxis === 'diag') {
        snapDx = 0;
        snapDy = 0;
        filteredLines = [];
      }

      if (snapDx !== 0 || snapDy !== 0) {
        target.set({
          left: (target.left ?? 0) + snapDx,
          top: (target.top ?? 0) + snapDy,
        });
        target.setCoords();
      }
      activeSnapVisualsRef.current = {
        lines: filteredLines,
        spacings: lockedAxis ? [] : snap.spacings,
      };
    });

    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      if (cameraAnimRafRef.current) cancelAnimationFrame(cameraAnimRafRef.current);
      if (syncRafRef.current) cancelAnimationFrame(syncRafRef.current);
      void canvas.dispose();
      fabricRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load or bootstrap active project document (Multi-Artboard side-by-side layout)
  useEffect(() => {
    const loadOrCreateProject = async () => {
      const c = fabricRef.current;
      if (!c) return;

      let targetProj: ProjectRecord | undefined;
      if (activeProjectId) {
        targetProj = await db.projects.get(activeProjectId);
      }
      if (!targetProj) {
        targetProj = await db.projects.orderBy('updatedAt').reverse().first();
      }

      if (!targetProj) {
        const newId = `proj-${Date.now()}`;
        const created = await createProjectWithDocument({
          id: newId,
          name: 'Studio Canvas',
          templateName: 'Custom Canvas',
          width: settings.defaultCanvasWidth || 1280,
          height: settings.defaultCanvasHeight || 720,
          background: '#FFFFFF',
        });
        targetProj = created.project;
        setActiveProjectId(created.project.id);
      }

      const doc = await db.documents.where('projectId').equals(targetProj.id).first();
      setProject(targetProj);

      if (doc) {
        setDocumentId(doc.id);
        setGuides(doc.guides ?? []);

        const rawPages: CanvasPage[] =
          doc.pages && doc.pages.length > 0
            ? doc.pages
            : [
                {
                  id: `page-${doc.id}`,
                  name: 'Artboard 1',
                  x: 0,
                  y: 0,
                  width: doc.width,
                  height: doc.height,
                  background: doc.background,
                  fabricJson: doc.fabricJson ?? '',
                  thumbnail: targetProj.thumbnail,
                },
              ];

        const initPageId =
          doc.activePageId && rawPages.some((p) => p.id === doc.activePageId)
            ? doc.activePageId
            : rawPages[0].id;

        isRestoringHistoryRef.current = true;
        const normalized = await loadArtboardsIntoCanvas(c, rawPages, ensureMetadata);
        isRestoringHistoryRef.current = false;

        setPages(normalized);
        setActivePageId(initPageId);

        const activeAb = normalized.find((p) => p.id === initPageId) ?? normalized[0];
        fitArtboardToViewport(activeAb, true);
        rebuildSpatialAndLayers();

        const initialSnap = JSON.stringify({
          canvas: c.toObject(FABRIC_CANVAS_CUSTOM_PROPS),
          pages: normalized.map((p) => ({...p, fabricJson: '', thumbnail: undefined})),
        });
        historyStackRef.current = [initialSnap];
        historyIndexRef.current = 0;
      }
    };

    void loadOrCreateProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectId]);

  // Tool & Spacebar Panning Cursor updates
  useEffect(() => {
    const c = fabricRef.current;
    if (!c) return;

    const panning = activeTool === 'pan' || spacePressed;
    c.isDrawingMode = !panning && activeTool === 'pen';
    c.selection = !panning && activeTool === 'select';
    c.skipTargetFind = panning;
    c.defaultCursor = panning
      ? 'grab'
      : activeTool === 'zoom'
      ? 'zoom-in'
      : activeTool === 'select'
      ? 'default'
      : 'crosshair';

    if (activeTool === 'pen' && !panning) {
      const brush = new PencilBrush(c);
      brush.color = brushColor;
      brush.width = brushSize;
      if (brushGlow) {
        brush.shadow = new Shadow({color: brushColor, blur: 18, offsetX: 0, offsetY: 0});
      }
      c.freeDrawingBrush = brush;
    }
    if (activeTool !== 'bezier') {
      setBezierAnchors([]);
      setBezierDragIdx(null);
      setBezierHover(null);
    }
    if (activeTool !== 'curvature') {
      setCurvaturePoints([]);
      setBezierHover(null);
    }
    if (!activeTool.startsWith('draw-') && activeTool !== 'place-preset') {
      setDrawBox(null);
    }
    if (activeTool === 'shape-builder') {
      const selectedShapes = c
        .getActiveObjects()
        .filter((obj) => obj.selectable !== false && obj.visible !== false);
      if (selectedShapes.length >= 2) {
        setShapeBuilderScopeIds(selectedShapes.map((o) => ensureMetadata(o).creovaId!));
      } else {
        setShapeBuilderScopeIds(null);
      }
      setShapeBuilderPath([]);
      setShapeBuilderTouchedIds([]);
      setShapeBuilderTouchedRegionIds([]);
      setShapeBuilderMarquee(null);
    } else {
      setShapeBuilderPath([]);
      setShapeBuilderTouchedIds([]);
      setShapeBuilderTouchedRegionIds([]);
      setShapeBuilderMarquee(null);
      setShapeBuilderHoverPt(null);
      setShapeBuilderScopeIds(null);
    }
    c.requestRenderAll();
  }, [activeTool, brushColor, brushGlow, brushSize, ensureMetadata, spacePressed]);

  // Trigger re-render when grid/margins/guides/workspaceBg/activePageId change
  useEffect(() => {
    fabricRef.current?.requestRenderAll();
  }, [activePageId, guides, pages, settings.showGrid, showMargins, workspaceBg]);

  // Commit Cubic Bezier Pen Path
  const commitBezierPath = useCallback(
    (closed: boolean, anchorsOverride?: BezierAnchor[]) => {
      const c = fabricRef.current;
      const list = anchorsOverride ?? bezierAnchors;
      if (!c || list.length < 2) {
        setBezierAnchors([]);
        setBezierDragIdx(null);
        setActiveTool('select');
        return;
      }
      const d = buildCubicSvgPath(list, closed);
      const pathObj = new Path(d, {
        fill: closed ? '#D8C8FF' : '',
        stroke: '#343746',
        strokeWidth: 3,
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
      });
      ensureMetadata(pathObj, closed ? 'Bezier Shape' : 'Bezier Path', activePageIdRef.current);
      c.add(pathObj);
      c.setActiveObject(pathObj);
      c.requestRenderAll();
      setBezierAnchors([]);
      setBezierDragIdx(null);
      setBezierHover(null);
      setActiveTool('select');
      addToast({type: 'success', title: closed ? 'Closed Bezier shape created' : 'Bezier path created'});
    },
    [addToast, bezierAnchors, ensureMetadata]
  );

  // Commit Curvature Tool Smooth Path
  const commitCurvaturePath = useCallback(
    (closed: boolean) => {
      const c = fabricRef.current;
      if (!c || curvaturePoints.length < 2) {
        setCurvaturePoints([]);
        setActiveTool('select');
        return;
      }
      const d = buildSmoothCurvaturePath(curvaturePoints, closed);
      const pathObj = new Path(d, {
        fill: closed ? '#C6F1DF' : '',
        stroke: '#343746',
        strokeWidth: 3,
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
      });
      ensureMetadata(pathObj, closed ? 'Curvature Shape' : 'Smooth Curve', activePageIdRef.current);
      c.add(pathObj);
      c.setActiveObject(pathObj);
      c.requestRenderAll();
      setCurvaturePoints([]);
      setBezierHover(null);
      setActiveTool('select');
      addToast({type: 'success', title: 'Smooth vector curve created'});
    },
    [addToast, curvaturePoints, ensureMetadata]
  );

  // Topbar Undo / Redo / Save triggers
  useEffect(() => {
    if (canvasUndoTrigger > 0) {
      void restoreHistoryAt(historyIndexRef.current - 1);
    }
  }, [canvasUndoTrigger, restoreHistoryAt]);

  useEffect(() => {
    if (canvasRedoTrigger > 0) {
      void restoreHistoryAt(historyIndexRef.current + 1);
    }
  }, [canvasRedoTrigger, restoreHistoryAt]);

  useEffect(() => {
    if (canvasSaveTrigger > 0) {
      void persistCurrentDocument('Manual Save');
      addToast({type: 'success', title: 'Project saved locally'});
    }
  }, [canvasSaveTrigger, persistCurrentDocument, addToast]);

  const handleGroupSelected = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (active.length < 2) {
      addToast({type: 'info', title: 'Select 2 or more objects to group'});
      return;
    }
    c.discardActiveObject();
    active.forEach((o) => c.remove(o));
    const group = new Group(active, {subTargetCheck: true, interactive: false});
    ensureMetadata(group, 'Group', activePageIdRef.current);
    c.add(group);
    c.setActiveObject(group);
    c.requestRenderAll();
  }, [addToast, ensureMetadata]);

  const handleUngroupSelected = useCallback(() => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObject();
    if (active && active instanceof Group) {
      releaseDeepSelectionGroup();
      const items = active.removeAll();
      c.remove(active);
      items.forEach((item) => {
        ensureMetadata(item);
        c.add(item);
      });
      c.setActiveObject(new ActiveSelection(items, {canvas: c}));
      c.requestRenderAll();
    }
  }, [ensureMetadata, releaseDeepSelectionGroup]);

  // Global Keyboard Shortcuts (Space+Pan, Zoom Fits, Group/Ungroup, Nudging, Copy/Paste, Shortcuts ?)
  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isEditingInput = tag === 'input' || tag === 'textarea' || tag === 'select';
      const c = fabricRef.current;
      const activeObj = c?.getActiveObject();
      const isEditingText = (activeObj as unknown as {isEditing?: boolean})?.isEditing;

      if (e.key === 'Shift') {
        shiftDownRef.current = true;
        setDrawBox((prev) => {
          if (!prev) return null;
          const isLin = activeToolRef.current === 'draw-line' || activeToolRef.current === 'draw-arrow';
          const constrained = constrainDrawEndpoint(
            prev.startX,
            prev.startY,
            prev.rawX,
            prev.rawY,
            true,
            isLin
          );
          return {...prev, curX: constrained.x, curY: constrained.y, shiftKey: true};
        });
      }

      if (isEditingInput || isEditingText) return;
      if (!c) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!spaceDownRef.current) {
          spaceDownRef.current = true;
          setSpacePressed(true);
        }
        return;
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (activeTool === 'bezier') {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitBezierPath(false);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setBezierAnchors([]);
          setBezierDragIdx(null);
          setBezierHover(null);
          setActiveTool('select');
          return;
        }
      }

      if (activeTool === 'curvature') {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitCurvaturePath(false);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setCurvaturePoints([]);
          setBezierHover(null);
          setActiveTool('select');
          return;
        }
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === '0') {
        e.preventDefault();
        zoomAtClientPoint(1);
        return;
      }
      if (mod && e.key === '1') {
        e.preventDefault();
        fitAllArtboardsToViewport();
        return;
      }
      if (!mod && e.shiftKey && e.key === '!') {
        e.preventDefault();
        fitArtboardToViewport();
        return;
      }
      if (mod && e.key === '2') {
        e.preventDefault();
        fitSelectionToViewport();
        return;
      }
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        zoomAtClientPoint(cameraRef.current.zoom * 1.2);
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        zoomAtClientPoint(cameraRef.current.zoom / 1.2);
        return;
      }
      if (mod && e.key === '7') {
        e.preventDefault();
        void handleMakeClippingMask();
        return;
      }
      if (mod && e.key === '8') {
        e.preventDefault();
        handleCombineCompound();
        return;
      }
      if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleJoinEndpoints();
        return;
      }
      if (!mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleReversePath();
        return;
      }
      if (mod && e.key.toLowerCase() === 'g' && !e.shiftKey) {
        e.preventDefault();
        handleGroupSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'g' && e.shiftKey) {
        e.preventDefault();
        handleUngroupSelected();
        return;
      }
      if (!mod && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setActiveTool((cur) => (cur === 'shape-builder' ? 'select' : 'shape-builder'));
      } else if (!mod && e.key.toLowerCase() === 'v') {
        setEditNodesOnCanvas(false);
        setPendingPreset(null);
        setActiveTool('select');
      } else if (!mod && e.key.toLowerCase() === 'a') {
        setActiveTool((cur) => (cur === 'node-select' ? 'select' : 'node-select'));
      } else if (!mod && e.key.toLowerCase() === 'p') {
        setActiveTool('bezier');
      } else if (!mod && e.key.toLowerCase() === 'h') {
        setActiveTool('pan');
      } else if (!mod && e.key.toLowerCase() === 'z') {
        setActiveTool('zoom');
      } else if (!mod && e.key.toLowerCase() === 'b') {
        setActiveTool('pen');
      } else if (!mod && e.key.toLowerCase() === 't') {
        setActiveTool('draw-text');
      } else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        await restoreHistoryAt(historyIndexRef.current - 1);
      } else if (mod && e.key.toLowerCase() === 'z' && e.shiftKey) {
        e.preventDefault();
        await restoreHistoryAt(historyIndexRef.current + 1);
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        await persistCurrentDocument('Manual Save');
        addToast({type: 'success', title: 'Project saved locally'});
      } else if (mod && e.key.toLowerCase() === 'd' && activeObj) {
        e.preventDefault();
        const cloned = await activeObj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
        assignFreshObjectIds(cloned);
        cloned.set({left: (activeObj.left ?? 0) + 24, top: (activeObj.top ?? 0) + 24});
        ensureMetadata(cloned, `${activeObj.type} copy`);
        c.add(cloned);
        c.setActiveObject(cloned);
        c.requestRenderAll();
      } else if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const objs = c.getObjects().filter((o) => o.selectable !== false && o.visible !== false);
        if (objs.length > 0) {
          c.setActiveObject(new ActiveSelection(objs, {canvas: c}));
          c.requestRenderAll();
        }
      } else if (mod && e.key.toLowerCase() === 'c' && activeObj) {
        clipboardRef.current = await activeObj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
      } else if (mod && e.key.toLowerCase() === 'v' && clipboardRef.current) {
        const pasted = await clipboardRef.current.clone(FABRIC_CANVAS_CUSTOM_PROPS);
        assignFreshObjectIds(pasted);
        pasted.set({left: (pasted.left ?? 0) + 20, top: (pasted.top ?? 0) + 20});
        ensureMetadata(pasted);
        c.add(pasted);
        c.setActiveObject(pasted);
        c.requestRenderAll();
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        (activeTool === 'node-select' || editNodesOnCanvas) &&
        activeObj?.type === 'path' &&
        selectedAnchorRefs.length > 0
      ) {
        e.preventDefault();
        handleDeleteSelectedNodes();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && activeObj) {
        e.preventDefault();
        const activeObjects = c.getActiveObjects();
        activeObjects.forEach((o) => c.remove(o));
        c.discardActiveObject();
        c.requestRenderAll();
      } else if (
        (activeTool === 'node-select' || editNodesOnCanvas) &&
        activeObj?.type === 'path' &&
        selectedAnchorRefs.length > 0 &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const updatedSubs = translateSelectedAnchors(
          parsePathToSubpaths(activeObj as Path),
          selectedAnchorRefs,
          dx,
          dy
        );
        replaceActiveSubpaths(updatedSubs, true, 'Nudge Vector Node');
      } else if (activeObj && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        activeObj.set({
          left: (activeObj.left ?? 0) + dx,
          top: (activeObj.top ?? 0) + dy,
        });
        activeObj.setCoords();
        c.requestRenderAll();
        scheduleSpatialAndLayersSync();
        setInspectorRevision((r) => r + 1);
        pushHistorySnapshot('Nudge');
      } else if (e.key === 'Escape') {
        if (contextMenuRef.current || zoomMenuOpenRef.current) {
          setContextMenu(null);
          setZoomMenuOpen(false);
        } else if (editNodesOnCanvasRef.current) {
          setEditNodesOnCanvas(false);
          setSelectedAnchorRefs([]);
        } else if (activeToolRef.current !== 'select') {
          setPendingPreset(null);
          setActiveTool('select');
        } else {
          c.discardActiveObject();
          c.requestRenderAll();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        shiftDownRef.current = false;
        setDrawBox((prev) => {
          if (!prev) return null;
          return {...prev, curX: prev.rawX, curY: prev.rawY, shiftKey: false};
        });
      }
      if (e.code === 'Space' && spaceDownRef.current) {
        spaceDownRef.current = false;
        setSpacePressed(false);
      }
    };

    const onBlur = () => {
      shiftDownRef.current = false;
      if (spaceDownRef.current) {
        spaceDownRef.current = false;
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTool,
    addToast,
    commitBezierPath,
    commitCurvaturePath,
    fitAllArtboardsToViewport,
    fitArtboardToViewport,
    fitSelectionToViewport,
    handleGroupSelected,
    handleUngroupSelected,
    persistCurrentDocument,
    pushHistorySnapshot,
    restoreHistoryAt,
    zoomAtClientPoint,
  ]);

  // Multi-Artboard Side-by-Side Management
  const selectAndFocusArtboard = (targetPageId: string) => {
    const ab = pagesRef.current.find((p) => p.id === targetPageId);
    if (!ab) return;
    setActivePageId(ab.id);
    fitArtboardToViewport(ab);
  };

  const handleAddArtboard = async (preset?: {name: string; width: number; height: number}) => {
    const slot = getNextArtboardSlot(pagesRef.current, 120);
    const newId = `page-${Date.now()}`;
    const newPage: CanvasPage = {
      id: newId,
      name: preset ? preset.name : `Page ${pagesRef.current.length + 1}`,
      x: slot.x,
      y: slot.y,
      width: preset?.width ?? canvasWidth,
      height: preset?.height ?? canvasHeight,
      background: '#FFFFFF',
      fabricJson: '',
    };
    const nextPages = [...pagesRef.current, newPage];
    setPages(nextPages);
    setActivePageId(newId);
    fitArtboardToViewport(newPage);
    await persistCurrentDocument('Add Artboard', nextPages, newId);
    addToast({type: 'success', title: `Added ${newPage.name}`});
  };

  const handleDuplicateArtboard = async () => {
    const c = fabricRef.current;
    if (!c || !activeArtboard) return;
    const slot = getNextArtboardSlot(pagesRef.current, 120);
    const newId = `page-${Date.now()}`;
    const copy: CanvasPage = {
      ...activeArtboard,
      id: newId,
      name: `${activeArtboard.name} Copy`,
      x: slot.x,
      y: slot.y,
    };

    const ax = activeArtboard.x ?? 0;
    const ay = activeArtboard.y ?? 0;
    const dx = slot.x - ax;
    const dy = slot.y - ay;

    isRestoringHistoryRef.current = true;
    const children = c.getObjects().filter((obj) => {
      const meta = ensureMetadata(obj);
      return meta.creovaArtboardId === activeArtboard.id;
    });
    for (const child of children) {
      const cloned = await child.clone(FABRIC_CANVAS_CUSTOM_PROPS);
      cloned.set({
        left: (child.left ?? 0) + dx,
        top: (child.top ?? 0) + dy,
      });
      (cloned as NamedFabricObject).creovaId = `obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      (cloned as NamedFabricObject).creovaArtboardId = newId;
      ensureMetadata(cloned);
      c.add(cloned);
    }
    isRestoringHistoryRef.current = false;

    const nextPages = [...pagesRef.current, copy];
    setPages(nextPages);
    setActivePageId(newId);
    rebuildSpatialAndLayers();
    fitArtboardToViewport(copy);
    await persistCurrentDocument('Duplicate Artboard', nextPages, newId);
    addToast({type: 'success', title: `Duplicated ${copy.name}`});
  };

  const handleDeleteArtboard = async (pageId: string) => {
    const c = fabricRef.current;
    if (pagesRef.current.length <= 1) {
      addToast({type: 'warning', title: 'Document must contain at least one artboard'});
      return;
    }
    const nextPages = pagesRef.current.filter((p) => p.id !== pageId);
    if (c) {
      isRestoringHistoryRef.current = true;
      const toRemove = c.getObjects().filter((o) => (o as NamedFabricObject).creovaArtboardId === pageId);
      toRemove.forEach((o) => c.remove(o));
      isRestoringHistoryRef.current = false;
      rebuildSpatialAndLayers();
    }
    const nextActive = activePageId === pageId ? nextPages[0].id : activePageId;
    setPages(nextPages);
    setActivePageId(nextActive);
    fitArtboardToViewport(nextPages.find((p) => p.id === nextActive));
    await persistCurrentDocument('Delete Artboard', nextPages, nextActive);
  };

  const handleReorderArtboard = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= pagesRef.current.length) return;
    const next = [...pagesRef.current];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setPages(next);
    await persistCurrentDocument('Reorder Artboards', next, activePageId);
  };

  // Alignment & Distribution (scoped to Active Artboard for single item)
  const handleAlign = (action: AlignAction) => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getActiveObjects();
    if (objs.length === 0) return;

    const getW = (o: FabricObject) => o.getScaledWidth();
    const getH = (o: FabricObject) => o.getScaledHeight();
    const getTL = (o: FabricObject) => o.getPointByOrigin('left', 'top');
    const setTL = (o: FabricObject, x: number, y: number) => {
      o.setPositionByOrigin(new Point(x, y), 'left', 'top');
      o.setCoords();
    };

    if (objs.length === 1) {
      const o = objs[0];
      const ow = getW(o);
      const oh = getH(o);
      const tl = getTL(o);
      const owner =
        findContainingOrNearestArtboard(pagesRef.current, tl.x + ow / 2, tl.y + oh / 2) ??
        activeArtboard;
      const ax = owner?.x ?? 0;
      const ay = owner?.y ?? 0;
      const aw = owner?.width ?? canvasWidth;
      const ah = owner?.height ?? canvasHeight;
      let nx = tl.x;
      let ny = tl.y;
      if (action === 'left') nx = ax;
      if (action === 'center-h') nx = Math.round(ax + (aw - ow) / 2);
      if (action === 'right') nx = ax + aw - ow;
      if (action === 'top') ny = ay;
      if (action === 'center-v') ny = Math.round(ay + (ah - oh) / 2);
      if (action === 'bottom') ny = ay + ah - oh;
      setTL(o, nx, ny);
    } else {
      const bounds = objs.map((o) => {
        const tl = getTL(o);
        return {o, left: tl.x, top: tl.y, w: getW(o), h: getH(o)};
      });
      const minX = Math.min(...bounds.map((b) => b.left));
      const maxX = Math.max(...bounds.map((b) => b.left + b.w));
      const minY = Math.min(...bounds.map((b) => b.top));
      const maxY = Math.max(...bounds.map((b) => b.top + b.h));

      if (action === 'dist-h' && objs.length >= 2) {
        const sorted = [...bounds].sort((a, b) => a.left - b.left);
        const totalW = sorted.reduce((acc, b) => acc + b.w, 0);
        const gap = Math.max(0, (maxX - minX - totalW) / (sorted.length - 1));
        let cursor = minX;
        sorted.forEach((b) => {
          setTL(b.o, Math.round(cursor), b.top);
          cursor += b.w + gap;
        });
      } else if (action === 'dist-v' && objs.length >= 2) {
        const sorted = [...bounds].sort((a, b) => a.top - b.top);
        const totalH = sorted.reduce((acc, b) => acc + b.h, 0);
        const gap = Math.max(0, (maxY - minY - totalH) / (sorted.length - 1));
        let cursor = minY;
        sorted.forEach((b) => {
          setTL(b.o, b.left, Math.round(cursor));
          cursor += b.h + gap;
        });
      } else {
        bounds.forEach((b) => {
          let nx = b.left;
          let ny = b.top;
          if (action === 'left') nx = minX;
          if (action === 'center-h') nx = Math.round((minX + maxX - b.w) / 2);
          if (action === 'right') nx = maxX - b.w;
          if (action === 'top') ny = minY;
          if (action === 'center-v') ny = Math.round((minY + maxY - b.h) / 2);
          if (action === 'bottom') ny = maxY - b.h;
          setTL(b.o, nx, ny);
        });
      }
    }

    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Align Objects');
  };

  // Flip & Z-Order
  const handleFlip = (axis: 'x' | 'y') => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    if (axis === 'x') obj.set('flipX', !obj.flipX);
    else obj.set('flipY', !obj.flipY);
    obj.setCoords();
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot(`Flip ${axis.toUpperCase()}`);
  };

  const handleZOrder = (action: 'front' | 'forward' | 'backward' | 'back') => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    if (action === 'front') c.bringObjectToFront(obj);
    else if (action === 'forward') c.bringObjectForward(obj);
    else if (action === 'backward') c.sendObjectBackwards(obj);
    else if (action === 'back') c.sendObjectToBack(obj);
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Arrange Z-Order');
  };

  // Canva Image Adjustments
  const handleApplyImageAdjustments = (adj: ImageAdjustmentState) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'image') return;
    const img = obj as FabricImage;
    const nextFilters = [];
    if (adj.brightness !== 0) nextFilters.push(new filters.Brightness({brightness: adj.brightness}));
    if (adj.contrast !== 0) nextFilters.push(new filters.Contrast({contrast: adj.contrast}));
    if (adj.saturation !== 0) nextFilters.push(new filters.Saturation({saturation: adj.saturation}));
    if (adj.blur > 0) nextFilters.push(new filters.Blur({blur: adj.blur}));
    if (adj.grayscale) nextFilters.push(new filters.Grayscale());
    img.filters = nextFilters;
    img.applyFilters();
    c.requestRenderAll();
    pushHistorySnapshot('Image Adjustment');
  };

  // Auto Layout
  const handleApplyAutoLayout = (config: AutoLayoutConfig) => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (active.length === 1 && active[0] instanceof Group) {
      const grp = active[0];
      const children = grp.getObjects();
      applyAutoLayoutToObjects(children, config);
      grp.setCoords();
      c.requestRenderAll();
      scheduleSpatialAndLayersSync();
      pushHistorySnapshot('Auto Layout Group');
      addToast({type: 'success', title: 'Auto Layout applied to group'});
      return;
    }
    if (active.length >= 2) {
      applyAutoLayoutToObjects(active, config);
      c.requestRenderAll();
      scheduleSpatialAndLayersSync();
      setInspectorRevision((r) => r + 1);
      pushHistorySnapshot('Auto Layout');
      addToast({type: 'success', title: 'Auto Layout applied'});
    }
  };

  // Vector Node Editing & Booleans
  const handleConvertToPath = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    if (obj.type === 'path') {
      setEditNodesOnCanvas(true);
      return;
    }
    const d = objectToSvgPathData(obj);
    if (!d) {
      addToast({type: 'info', title: 'Selected object cannot be converted to vector path'});
      return;
    }
    const srcMeta = obj as NamedFabricObject;
    const pathObj = new Path(d, {
      originX: 'left',
      originY: 'top',
      fill: obj.fill ?? '#8174D9',
      stroke: obj.stroke,
      strokeWidth: obj.strokeWidth,
      strokeDashArray: obj.strokeDashArray ? [...obj.strokeDashArray] : undefined,
      strokeLineCap: obj.strokeLineCap,
      strokeLineJoin: obj.strokeLineJoin,
      strokeUniform: true,
      opacity: obj.opacity,
      shadow: obj.shadow ?? undefined,
    });
    const dstMeta = ensureMetadata(
      pathObj,
      `${srcMeta.creovaName || 'Vector'} Path`,
      srcMeta.creovaArtboardId
    );
    if (srcMeta.creovaId) {
      dstMeta.creovaId = srcMeta.creovaId;
    }
    dstMeta.creovaAppearance = srcMeta.creovaAppearance;
    dstMeta.creovaEffects = srcMeta.creovaEffects;
    (dstMeta as unknown as {creovaStrokeConfig?: unknown}).creovaStrokeConfig = (
      srcMeta as unknown as {creovaStrokeConfig?: unknown}
    ).creovaStrokeConfig;
    applyIllustratorSelectionStyle(pathObj);
    pathObj.setCoords();

    const idx = c.getObjects().indexOf(obj);
    isRestoringHistoryRef.current = true;
    suppressSelectionClearRef.current = true;
    c.remove(obj);
    if (idx >= 0) c.insertAt(idx, pathObj);
    else c.add(pathObj);
    c.setActiveObject(pathObj);
    suppressSelectionClearRef.current = false;
    isRestoringHistoryRef.current = false;
    setSelectedObject(pathObj);
    setEditNodesOnCanvas(true);
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Convert to Path');
    addToast({type: 'success', title: 'Converted to editable vector path'});
  };

  const replaceActivePath = (obj: Path, nextPath: Path) => {
    const c = fabricRef.current;
    if (!c) return;
    const src = obj as NamedFabricObject;
    const dst = nextPath as NamedFabricObject;
    dst.creovaId = src.creovaId;
    dst.creovaName = src.creovaName;
    dst.creovaArtboardId = src.creovaArtboardId;
    dst.creovaAppearance = src.creovaAppearance;
    dst.creovaEffects = src.creovaEffects;
    (dst as unknown as {creovaStrokeConfig?: unknown}).creovaStrokeConfig = (
      src as unknown as {creovaStrokeConfig?: unknown}
    ).creovaStrokeConfig;
    applyIllustratorSelectionStyle(nextPath);
    nextPath.setCoords();
    const idx = c.getObjects().indexOf(obj);
    isRestoringHistoryRef.current = true;
    suppressSelectionClearRef.current = true;
    c.remove(obj);
    if (idx >= 0) c.insertAt(idx, nextPath);
    else c.add(nextPath);
    c.setActiveObject(nextPath);
    suppressSelectionClearRef.current = false;
    isRestoringHistoryRef.current = false;
    setSelectedObject(nextPath);
    c.requestRenderAll();
    setInspectorRevision((r) => r + 1);
  };

  const replaceActiveSubpaths = (
    nextSubpaths: VectorSubpath[],
    commitHistory = true,
    actionLabel = 'Edit Vector Path'
  ) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const nextPath = buildFabricPathFromSubpaths(obj as Path, nextSubpaths);
    replaceActivePath(obj as Path, nextPath);
    scheduleSpatialAndLayersSync();
    if (commitHistory) {
      pushHistorySnapshot(actionLabel);
    }
  };

  const handleSetNodesMode = (mode: NodeHandleMode) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path' || selectedAnchorRefs.length === 0) return;
    const updated = setAnchorsMode(parsePathToSubpaths(obj as Path), selectedAnchorRefs, mode);
    replaceActiveSubpaths(updated, true, `Convert Nodes (${mode})`);
  };

  const handleDeleteSelectedNodes = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path' || selectedAnchorRefs.length === 0) return;
    const updated = deleteSelectedAnchors(parsePathToSubpaths(obj as Path), selectedAnchorRefs);
    if (updated.length === 0) {
      c.remove(obj);
      c.discardActiveObject();
      setSelectedAnchorRefs([]);
      c.requestRenderAll();
      pushHistorySnapshot('Remove Empty Path');
      return;
    }
    setSelectedAnchorRefs([]);
    replaceActiveSubpaths(updated, true, 'Delete Anchor Nodes');
  };

  const handleBreakAtNode = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path' || selectedAnchorRefs.length === 0) return;
    const updated = breakSubpathAtAnchor(parsePathToSubpaths(obj as Path), selectedAnchorRefs[0]);
    setSelectedAnchorRefs([]);
    replaceActiveSubpaths(updated, true, 'Break Path at Anchor');
  };

  const handleJoinEndpoints = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const updated = joinSelectedEndpoints(parsePathToSubpaths(obj as Path), selectedAnchorRefs);
    replaceActiveSubpaths(updated, true, 'Join Path Endpoints');
  };

  const handleReversePath = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const updated = reverseSubpaths(parsePathToSubpaths(obj as Path));
    replaceActiveSubpaths(updated, true, 'Reverse Path Direction');
  };

  const handleAlignNodes = (
    action: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom' | 'dist-x' | 'dist-y'
  ) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path' || selectedAnchorRefs.length < 2) return;
    const mappedAction =
      action === 'center-x'
        ? 'center-h'
        : action === 'center-y'
        ? 'center-v'
        : action === 'dist-x'
        ? 'dist-h'
        : action === 'dist-y'
        ? 'dist-v'
        : action;
    const updated = alignOrDistributeAnchors(
      parsePathToSubpaths(obj as Path),
      selectedAnchorRefs,
      mappedAction
    );
    replaceActiveSubpaths(updated, true, 'Align Anchor Nodes');
  };

  const handleOffsetPath = (offsetPx: number, join: 'miter' | 'round' | 'bevel') => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    const offsetObj = createOffsetPathObject(obj, offsetPx, join);
    if (!offsetObj) return;
    ensureMetadata(offsetObj, `Offset Path (${offsetPx}px)`, (obj as NamedFabricObject).creovaArtboardId);
    applyIllustratorSelectionStyle(offsetObj);
    c.add(offsetObj);
    c.setActiveObject(offsetObj);
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Offset Path');
    addToast({type: 'success', title: `Offset path (${offsetPx}px) created`});
  };

  const handleSimplifyPath = (tolerance: number) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const nextPath = simplifyPathObject(obj as Path, tolerance);
    replaceActivePath(obj as Path, nextPath);
    pushHistorySnapshot('Simplify Path');
    addToast({type: 'success', title: 'Path simplified'});
  };

  const handleSmoothPath = (tension: number) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const nextPath = smoothPathObject(obj as Path, tension);
    replaceActivePath(obj as Path, nextPath);
    pushHistorySnapshot('Smooth Path');
    addToast({type: 'success', title: 'Path smoothed'});
  };

  const handleExpandStroke = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    const expanded = expandStrokeToEditablePath(obj);
    if (!expanded) {
      addToast({type: 'info', title: 'Increase stroke width above 0 to expand stroke'});
      return;
    }
    ensureMetadata(expanded, `${(obj as NamedFabricObject).creovaName || 'Stroke'} Outline`, (obj as NamedFabricObject).creovaArtboardId);
    applyIllustratorSelectionStyle(expanded);
    c.remove(obj);
    c.add(expanded);
    c.setActiveObject(expanded);
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Expand Stroke');
    addToast({type: 'success', title: 'Expanded stroke to editable paths'});
  };

  const handleExpandAppearance = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject() as NamedFabricObject | undefined;
    if (!c || !obj) return;
    const app = obj.creovaAppearance;
    const eff = obj.creovaEffects;
    const created: FabricObject[] = [];
    const abId = obj.creovaArtboardId;
    const d = objectToSvgPathData(obj);
    if (d && eff?.transformEffect?.enabled) {
      const te = eff.transformEffect;
      const center = obj.getCenterPoint();
      for (let i = 1; i <= te.copies; i += 1) {
        const echo = new Path(d, {
          originX: 'center',
          originY: 'center',
          left: center.x + te.offsetX * i,
          top: center.y + te.offsetY * i,
          scaleX: Math.pow(te.scale, i),
          scaleY: Math.pow(te.scale, i),
          angle: te.rotate * i,
          fill: obj.fill,
          stroke: obj.stroke,
          strokeWidth: obj.strokeWidth,
          opacity: Math.max(0.15, (obj.opacity ?? 1) * Math.pow(0.75, i)),
        });
        ensureMetadata(echo, `Echo ${i}`, abId);
        applyIllustratorSelectionStyle(echo);
        created.push(echo);
      }
    }
    if (d && app && app.fills.length > 0) {
      app.fills.forEach((fl, idx) => {
        if (!fl.visible) return;
        const p = new Path(d, {
          originX: 'left',
          originY: 'top',
          fill: resolveFillLayerValue(obj, fl),
          opacity: fl.opacity,
          stroke: '',
          strokeWidth: 0,
        });
        ensureMetadata(p, `Expanded Fill ${idx + 1}`, abId);
        applyIllustratorSelectionStyle(p);
        created.push(p);
      });
    }
    if (created.length === 0) {
      addToast({type: 'info', title: 'Add multi-fill layers or Transform Echo to expand'});
      return;
    }
    obj.creovaAppearance = undefined;
    if (obj.creovaEffects?.transformEffect) {
      obj.creovaEffects = {...obj.creovaEffects, transformEffect: undefined};
    }
    created.forEach((item) => c.add(item));
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Expand Appearance');
    addToast({type: 'success', title: `Expanded ${created.length} appearance layers`});
  };

  const handleUpdatePrimitive = (nextPrimitive: CreovaShapePrimitive) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    const rebuilt = rebuildPrimitiveObject(obj, nextPrimitive);
    ensureMetadata(rebuilt);
    applyIllustratorSelectionStyle(rebuilt);
    const idx = c.getObjects().indexOf(obj);
    isRestoringHistoryRef.current = true;
    suppressSelectionClearRef.current = true;
    c.remove(obj);
    if (idx >= 0) c.insertAt(idx, rebuilt);
    else c.add(rebuilt);
    c.setActiveObject(rebuilt);
    suppressSelectionClearRef.current = false;
    isRestoringHistoryRef.current = false;
    setSelectedObject(rebuilt);
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Edit Shape Primitive');
  };

  const handleUpdateNode = (node: VectorNode) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const nextPath = rebuildPathFromNodes(obj as Path, node);
    replaceActivePath(obj as Path, nextPath);
  };

  const handleToggleNodeCurve = (nodeIndex: number) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const nextPath = toggleNodeCurve(obj as Path, nodeIndex);
    replaceActivePath(obj as Path, nextPath);
  };

  const handleAddNode = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const nextPath = addPathNode(obj as Path);
    replaceActivePath(obj as Path, nextPath);
  };

  const handleSplitPath = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const parts = splitPathIntoSubpaths(obj as Path);
    if (parts.length <= 1) {
      addToast({type: 'info', title: 'Add at least 4 nodes before splitting path'});
      return;
    }
    const abId = (obj as NamedFabricObject).creovaArtboardId;
    c.remove(obj);
    parts.forEach((d, idx) => {
      const partPath = new Path(d, {
        originX: 'left',
        originY: 'top',
        fill: obj.fill,
        stroke: obj.stroke,
        strokeWidth: obj.strokeWidth,
        opacity: obj.opacity,
      });
      ensureMetadata(partPath, `Split Path ${idx + 1}`, abId);
      c.add(partPath);
    });
    c.requestRenderAll();
    setEditNodesOnCanvas(false);
    addToast({type: 'success', title: `Split into ${parts.length} subpaths`});
  };

  const handleExtendedBooleanOp = (op: BooleanOpExtended) => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (active.length < 2) {
      addToast({type: 'info', title: 'Select 2 or more shapes for Pathfinder operation'});
      return;
    }
    const abId = (active[0] as NamedFabricObject).creovaArtboardId;
    const results = computeAdvancedBoolean(active, op);
    if (results.length === 0) {
      addToast({type: 'info', title: `Boolean ${op} produced empty region`});
      return;
    }
    c.discardActiveObject();
    active.forEach((o) => c.remove(o));
    results.forEach((resObj, idx) => {
      ensureMetadata(
        resObj,
        results.length > 1 ? `${op} Piece ${idx + 1}` : `Pathfinder ${op}`,
        abId
      );
      applyIllustratorSelectionStyle(resObj);
      c.add(resObj);
    });
    if (results.length === 1) {
      c.setActiveObject(results[0]);
    } else {
      c.setActiveObject(new ActiveSelection(results, {canvas: c}));
    }
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot(`Boolean ${op}`);
    addToast({
      type: 'success',
      title: `Pathfinder ${op} applied${results.length > 1 ? ` (${results.length} pieces)` : ''}`,
    });
  };

  const handleBooleanOp = (op: BooleanOp) => {
    handleExtendedBooleanOp(op);
  };

  const handleCombineCompound = () => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (active.length < 2) {
      addToast({type: 'info', title: 'Select 2 or more shapes to combine into a Compound Path'});
      return;
    }
    const compound = combineIntoCompoundPath(active);
    if (!compound) return;
    ensureMetadata(compound, 'Compound Path', (active[0] as NamedFabricObject).creovaArtboardId);
    applyIllustratorSelectionStyle(compound);
    c.discardActiveObject();
    active.forEach((o) => c.remove(o));
    c.add(compound);
    c.setActiveObject(compound);
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Combine Compound Path');
    addToast({type: 'success', title: 'Combined into Compound Path'});
  };

  const handleSeparateCompound = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'path') return;
    const parts = separateCompoundPath(obj as Path);
    if (parts.length <= 1) {
      addToast({type: 'info', title: 'Compound path contains only 1 subpath'});
      return;
    }
    const abId = (obj as NamedFabricObject).creovaArtboardId;
    c.discardActiveObject();
    c.remove(obj);
    parts.forEach((part, idx) => {
      ensureMetadata(part, `Subpath ${idx + 1}`, abId);
      applyIllustratorSelectionStyle(part);
      c.add(part);
    });
    c.setActiveObject(new ActiveSelection(parts, {canvas: c}));
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Separate Compound Path');
    addToast({type: 'success', title: `Separated into ${parts.length} paths`});
  };

  const handleCreateBlend = async (steps = 5) => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (active.length < 2) {
      addToast({type: 'info', title: 'Select 2 objects to create a Blend'});
      return;
    }
    const blended = await createBlendSteps(active[0], active[1], steps);
    c.discardActiveObject();
    blended.forEach((b, i) => {
      ensureMetadata(b, `Blend Step ${i + 1}`, (active[0] as NamedFabricObject).creovaArtboardId);
      c.add(b);
    });
    c.requestRenderAll();
    pushHistorySnapshot('Blend Objects');
    addToast({type: 'success', title: `Created ${blended.length}-step blend`});
  };

  const handleMakeClippingMask = async () => {
    const c = fabricRef.current;
    if (!c) return;
    const active = c.getActiveObjects();
    if (active.length < 2) {
      addToast({type: 'info', title: 'Select bottom artwork + top mask shape (2+ objects)'});
      return;
    }
    const [target, mask] = active;
    const maskClone = await mask.clone(FABRIC_CANVAS_CUSTOM_PROPS);
    maskClone.set({absolutePositioned: true});
    target.set({clipPath: maskClone, dirty: true});
    c.discardActiveObject();
    c.remove(mask);
    c.setActiveObject(target);
    c.requestRenderAll();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Clipping Mask');
    addToast({type: 'success', title: 'Clipping Mask applied (Ctrl+7)'});
  };

  const handleReleaseClippingMask = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || !obj.clipPath) return;
    obj.set({clipPath: undefined, dirty: true});
    c.requestRenderAll();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Release Clipping Mask');
    addToast({type: 'info', title: 'Clipping Mask released'});
  };

  const handleToggleTextOnPath = () => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || (obj.type !== 'i-text' && obj.type !== 'text')) return;
    const textInst = obj as IText;
    if (textInst.path) {
      textInst.set({path: undefined});
      addToast({type: 'info', title: 'Restored straight text baseline'});
    } else {
      const w = Math.max(280, textInst.width ?? 320);
      const arc = new Path(`M 0 60 Q ${Math.round(w / 2)} -40 ${Math.round(w)} 60`, {
        visible: false,
        fill: '',
        stroke: '',
      });
      textInst.set({path: arc, pathAlign: 'center'});
      addToast({type: 'success', title: 'Text placed on curved arc path'});
    }
    textInst.setCoords();
    c.requestRenderAll();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Type on Path');
  };

  const handleTouchTypeStyle = (patch: {deltaSize?: number; deltaY?: number; fill?: string}) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj || obj.type !== 'i-text') return;
    const t = obj as IText;
    const start = t.selectionStart ?? 0;
    const end =
      t.selectionEnd !== undefined && t.selectionEnd > start
        ? t.selectionEnd
        : Math.min((t.text ?? '').length, start + 1);
    if (end <= start) return;
    const existing = t.getSelectionStyles(start, start + 1)[0] ?? {};
    const nextStyles: Record<string, unknown> = {};
    if (patch.deltaSize !== undefined) {
      nextStyles.fontSize = Math.max(10, Number(existing.fontSize ?? t.fontSize ?? 40) + patch.deltaSize);
    }
    if (patch.deltaY !== undefined) {
      nextStyles.deltaY = Number(existing.deltaY ?? 0) + patch.deltaY;
    }
    if (patch.fill !== undefined) {
      nextStyles.fill = patch.fill;
    }
    t.setSelectionStyles(nextStyles, start, end);
    t.dirty = true;
    t.setCoords();
    c.requestRenderAll();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Touch Type');
  };

  // Click-to-Select -> Place-on-Canvas Shape & Vector Creation
  const selectShapeTool = (kind: DrawShapeKind) => {
    const toolId: CanvasTool = `draw-${kind}`;
    setPendingPreset(null);
    if (kind !== 'text') setLastShapeKind(kind);
    setShapesMenuOpen(false);
    setActiveTool((cur) => (cur === toolId ? 'select' : toolId));
  };

  const selectVectorPresetTool = (preset: VectorGraphicPreset) => {
    setPendingPreset(preset);
    setActiveTool('place-preset');
  };

  const createShapeAtBounds = (
    kind: DrawShapeKind,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ) => {
    const c = fabricRef.current;
    if (!c) return;
    const isClick = Math.hypot(x2 - x1, y2 - y1) < 8;
    const bx = isClick ? x1 - 75 : Math.min(x1, x2);
    const by = isClick ? y1 - 55 : Math.min(y1, y2);
    const bw = isClick ? 150 : Math.max(16, Math.abs(x2 - x1));
    const bh = isClick ? 110 : Math.max(16, Math.abs(y2 - y1));
    const targetOwner = findContainingOrNearestArtboard(pagesRef.current, (x1 + x2) / 2, (y1 + y2) / 2);
    const abId = targetOwner?.id ?? activePageIdRef.current;
    if (targetOwner && targetOwner.id !== activePageIdRef.current) {
      setActivePageId(targetOwner.id);
    }

    let obj: FabricObject;
    switch (kind) {
      case 'rect':
        obj = new Rect({
          originX: 'left',
          originY: 'top',
          left: bx,
          top: by,
          width: bw,
          height: bh,
          rx: 16,
          ry: 16,
          fill: '#8174D9',
        });
        ensureMetadata(obj, 'Rectangle', abId);
        break;
      case 'circle': {
        const r = isClick ? 60 : Math.max(12, Math.min(bw, bh) / 2);
        const cx = isClick ? x1 : bx + bw / 2;
        const cy = isClick ? y1 : by + bh / 2;
        obj = new Circle({
          originX: 'left',
          originY: 'top',
          left: cx - r,
          top: cy - r,
          radius: r,
          fill: '#C6F1DF',
          stroke: '#343746',
          strokeWidth: 2,
        });
        ensureMetadata(obj, 'Circle', abId);
        break;
      }
      case 'ellipse':
        obj = new Ellipse({
          originX: 'left',
          originY: 'top',
          left: bx,
          top: by,
          rx: bw / 2,
          ry: bh / 2,
          fill: '#FFD7C2',
        });
        ensureMetadata(obj, 'Ellipse', abId);
        break;
      case 'triangle': {
        const pts = isClick
          ? createRegularPolygonPoints(3, 68)
          : fitPolygonPointsToBounds(createRegularPolygonPoints(3, 100), bw, bh);
        const pw = Math.max(...pts.map((p) => p.x));
        const ph = Math.max(...pts.map((p) => p.y));
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - pw / 2 : bx,
          top: isClick ? y1 - ph / 2 : by,
          fill: '#FFF0B8',
        });
        ensureMetadata(obj, 'Triangle', abId);
        break;
      }
      case 'pentagon': {
        const rad = isClick ? 65 : Math.max(12, Math.min(bw, bh) / 2);
        const pts = createRegularPolygonPoints(5, rad);
        const pw = Math.max(...pts.map((p) => p.x));
        const ph = Math.max(...pts.map((p) => p.y));
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - pw / 2 : bx + (bw - pw) / 2,
          top: isClick ? y1 - ph / 2 : by + (bh - ph) / 2,
          fill: '#D8C8FF',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {kind: 'polygon', sides: 5, radius: rad};
        ensureMetadata(obj, 'Pentagon', abId);
        break;
      }
      case 'polygon': {
        const rad = isClick ? 65 : Math.max(12, Math.min(bw, bh) / 2);
        const pts = createRegularPolygonPoints(6, rad);
        const pw = Math.max(...pts.map((p) => p.x));
        const ph = Math.max(...pts.map((p) => p.y));
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - pw / 2 : bx + (bw - pw) / 2,
          top: isClick ? y1 - ph / 2 : by + (bh - ph) / 2,
          fill: '#C9E5FF',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {kind: 'polygon', sides: 6, radius: rad};
        ensureMetadata(obj, 'Hexagon', abId);
        break;
      }
      case 'octagon': {
        const rad = isClick ? 65 : Math.max(12, Math.min(bw, bh) / 2);
        const pts = createRegularPolygonPoints(8, rad);
        const pw = Math.max(...pts.map((p) => p.x));
        const ph = Math.max(...pts.map((p) => p.y));
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - pw / 2 : bx + (bw - pw) / 2,
          top: isClick ? y1 - ph / 2 : by + (bh - ph) / 2,
          fill: '#C6F1DF',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {kind: 'polygon', sides: 8, radius: rad};
        ensureMetadata(obj, 'Octagon', abId);
        break;
      }
      case 'diamond': {
        const pts = [
          {x: bw / 2, y: 0},
          {x: bw, y: bh / 2},
          {x: bw / 2, y: bh},
          {x: 0, y: bh / 2},
        ];
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: bx,
          top: by,
          fill: '#FFD7C2',
        });
        ensureMetadata(obj, 'Diamond', abId);
        break;
      }
      case 'star': {
        const outer = isClick ? 70 : Math.max(14, Math.min(bw, bh) / 2);
        const pts = createStarPoints(5, outer, outer * 0.45);
        const pw = Math.max(...pts.map((p) => p.x));
        const ph = Math.max(...pts.map((p) => p.y));
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - pw / 2 : bx + (bw - pw) / 2,
          top: isClick ? y1 - ph / 2 : by + (bh - ph) / 2,
          fill: '#FFD0E4',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {
          kind: 'star',
          points: 5,
          outerRadius: outer,
          innerRatio: 0.45,
        };
        ensureMetadata(obj, '5-Point Star', abId);
        break;
      }
      case 'star8': {
        const outer = isClick ? 70 : Math.max(14, Math.min(bw, bh) / 2);
        const pts = createStarPoints(8, outer, outer * 0.58);
        const pw = Math.max(...pts.map((p) => p.x));
        const ph = Math.max(...pts.map((p) => p.y));
        obj = new Polygon(pts, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - pw / 2 : bx + (bw - pw) / 2,
          top: isClick ? y1 - ph / 2 : by + (bh - ph) / 2,
          fill: '#D8C8FF',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {
          kind: 'star',
          points: 8,
          outerRadius: outer,
          innerRatio: 0.58,
        };
        ensureMetadata(obj, 'Burst Badge', abId);
        break;
      }
      case 'arc': {
        const rx = isClick ? 75 : Math.max(16, bw / 2);
        const ry = isClick ? 75 : Math.max(16, bh / 2);
        const d = buildArcPathData(rx, ry, -90, 180, 0.48);
        obj = new Path(d, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - rx : bx,
          top: isClick ? y1 - ry : by,
          fill: '#8174D9',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {
          kind: 'arc',
          rx,
          ry,
          startAngle: -90,
          endAngle: 180,
          innerRadiusRatio: 0.48,
        };
        ensureMetadata(obj, 'Arc / Donut', abId);
        break;
      }
      case 'spiral': {
        const rad = isClick ? 72 : Math.max(18, Math.min(bw, bh) / 2);
        const d = buildSpiralPathData(rad, 3.25, 0.08);
        obj = new Path(d, {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - rad : bx + (bw - rad * 2) / 2,
          top: isClick ? y1 - rad : by + (bh - rad * 2) / 2,
          fill: '',
          stroke: '#8174D9',
          strokeWidth: 4,
          strokeLineCap: 'round',
        });
        (obj as NamedFabricObject).creovaShapePrimitive = {
          kind: 'spiral',
          radius: rad,
          turns: 3.25,
          innerRatio: 0.08,
        };
        ensureMetadata(obj, 'Spiral', abId);
        break;
      }
      case 'polyline': {
        const pts = isClick
          ? [
              {x: 0, y: 70},
              {x: 45, y: 10},
              {x: 95, y: 65},
              {x: 150, y: 5},
            ]
          : [
              {x: 0, y: bh * 0.85},
              {x: bw * 0.32, y: bh * 0.15},
              {x: bw * 0.66, y: bh * 0.78},
              {x: bw, y: bh * 0.1},
            ];
        const d = buildPolylinePathData(pts, false);
        obj = new Path(d, {
          originX: 'left',
          originY: 'top',
          left: bx,
          top: by,
          fill: '',
          stroke: '#343746',
          strokeWidth: 4,
          strokeLineCap: 'round',
          strokeLineJoin: 'round',
        });
        ensureMetadata(obj, 'Polyline', abId);
        break;
      }
      case 'line': {
        const lx1 = isClick ? x1 - 90 : x1;
        const ly1 = y1;
        const lx2 = isClick ? x1 + 90 : x2;
        const ly2 = isClick ? y1 : y2;
        obj = new Line([lx1, ly1, lx2, ly2], {
          originX: 'left',
          originY: 'top',
          stroke: '#343746',
          strokeWidth: 4,
        });
        ensureMetadata(obj, 'Line', abId);
        break;
      }
      case 'arrow': {
        const dx = isClick ? 140 : x2 - x1;
        const dy = isClick ? 0 : y2 - y1;
        const len = Math.max(32, Math.hypot(dx, dy));
        const angleRad = isClick ? 0 : Math.atan2(dy, dx);
        const headLen = Math.min(24, Math.max(14, len * 0.22));
        const shaftLen = Math.max(8, len - headLen * 0.7);
        const line = new Line([-len / 2, 0, -len / 2 + shaftLen, 0], {
          stroke: '#343746',
          strokeWidth: 4,
          strokeLineCap: 'round',
        });
        const head = new Polygon(
          [
            {x: len / 2 - headLen, y: -headLen * 0.52},
            {x: len / 2, y: 0},
            {x: len / 2 - headLen, y: headLen * 0.52},
          ],
          {fill: '#343746'}
        );
        const midX = isClick ? x1 : (x1 + x2) / 2;
        const midY = isClick ? y1 : (y1 + y2) / 2;
        obj = new Group([line, head], {
          left: midX,
          top: midY,
          originX: 'center',
          originY: 'center',
          angle: Math.round((angleRad * 180) / Math.PI),
        });
        ensureMetadata(obj, 'Arrow', abId);
        break;
      }
      case 'text': {
        const txt = new IText('CREOVA Studio', {
          originX: 'left',
          originY: 'top',
          left: isClick ? x1 - 60 : bx,
          top: isClick ? y1 - 20 : by,
          fontFamily: 'Outfit',
          fontSize: isClick ? 40 : Math.max(18, Math.round(bh * 0.55)),
          fontWeight: '700',
          fill: '#343746',
        });
        ensureMetadata(txt, 'Headline', abId);
        c.add(txt);
        c.setActiveObject(txt);
        c.requestRenderAll();
        return;
      }
    }

    c.add(obj);
    c.setActiveObject(obj);
    c.requestRenderAll();
  };

  const placePresetAtBounds = (
    preset: VectorGraphicPreset,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ) => {
    const c = fabricRef.current;
    if (!c) return;
    const isClick = Math.hypot(x2 - x1, y2 - y1) < 8;
    const targetSize = isClick ? 140 : Math.max(32, Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)));
    const scale = targetSize / 140;
    const bx = isClick ? x1 - targetSize / 2 : Math.min(x1, x2);
    const by = isClick ? y1 - targetSize / 2 : Math.min(y1, y2);
    const pathObj = new Path(preset.pathData, {
      originX: 'left',
      originY: 'top',
      left: bx,
      top: by,
      fill: preset.defaultFill,
      scaleX: scale,
      scaleY: scale,
    });
    ensureMetadata(pathObj, preset.name, activePageIdRef.current);
    c.add(pathObj);
    c.setActiveObject(pathObj);
    c.requestRenderAll();
  };

  const findTopShapeAtPoint = (x: number, y: number): FabricObject | null => {
    const c = fabricRef.current;
    if (!c) return null;
    const hits = spatialGridRef.current.queryPoint(x, y, 4);
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      const obj = hits[i].item;
      if (obj.selectable === false || obj.visible === false) continue;
      if (isPointInsideShape(obj, x, y)) {
        return obj;
      }
    }
    const objs = c.getObjects();
    for (let i = objs.length - 1; i >= 0; i -= 1) {
      const obj = objs[i];
      if (obj.selectable === false || obj.visible === false) continue;
      if (isPointInsideShape(obj, x, y)) {
        return obj;
      }
    }
    return null;
  };

  const collectShapesAlongSegment = (
    p1: {x: number; y: number},
    p2: {x: number; y: number},
    existingIds: string[]
  ): string[] => {
    const c = fabricRef.current;
    if (!c) return existingIds;
    const nextIds = [...existingIds];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = Math.max(1, Math.ceil(dist / 5));
    const objs =
      shapeBuilderShapes.length > 0
        ? shapeBuilderShapes.map((s) => s.obj)
        : c.getObjects();
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const sx = p1.x + (p2.x - p1.x) * t;
      const sy = p1.y + (p2.y - p1.y) * t;
      for (let i = objs.length - 1; i >= 0; i -= 1) {
        const obj = objs[i];
        if (obj.selectable === false || obj.visible === false) continue;
        if (isPointInsideShape(obj, sx, sy)) {
          const id = ensureMetadata(obj).creovaId!;
          if (!nextIds.includes(id)) {
            nextIds.push(id);
          }
        }
      }
    }
    return nextIds;
  };

  const applyShapeBuilderPath = (
    touchedIds: string[],
    subtract: boolean,
    dragDist: number,
    touchedRegionIds: string[] = []
  ) => {
    const c = fabricRef.current;
    if (!c) return;
    const objs = c.getObjects();

    // Exact minimal-region Shape Builder mode when overlapping planar regions are found
    if (shapeBuilderArrangement.regions.length > 0 && touchedRegionIds.length > 0) {
      const regionResults = shapeBuilderArrangement.mergeRegionIds(touchedRegionIds, subtract);
      if (regionResults.length > 0) {
        const affectedSourceIds = new Set<string>();
        touchedRegionIds.forEach((rid) => {
          const reg = shapeBuilderArrangement.regions.find((r) => r.id === rid);
          reg?.sourceIds.forEach((sid) => affectedSourceIds.add(sid));
        });
        regionResults.forEach((res) => res.sourceIds.forEach((sid) => affectedSourceIds.add(sid)));
        const affectedObjs = objs.filter((o) =>
          affectedSourceIds.has(ensureMetadata(o).creovaId!)
        );
        const abId = (affectedObjs[0] as NamedFabricObject | undefined)?.creovaArtboardId;
        c.discardActiveObject();
        affectedObjs.forEach((o) => c.remove(o));

        const createdPaths: Path[] = [];
        const mergedPaths: Path[] = [];
        regionResults.forEach((res, idx) => {
          const resolvedFill =
            !subtract && shapeBuilderFillMode === 'custom'
              ? shapeBuilderCustomFill
              : res.fill;
          const p = new Path(res.d, {
            originX: 'left',
            originY: 'top',
            fill: resolvedFill,
            strokeWidth: 0,
            fillRule: 'evenodd',
          });
          ensureMetadata(
            p,
            subtract ? `Shape Punch ${idx + 1}` : res.isMerged ? `Shape Merge ${idx + 1}` : `Shape Piece ${idx + 1}`,
            abId
          );
          applyIllustratorSelectionStyle(p);
          c.add(p);
          createdPaths.push(p);
          if (res.isMerged) {
            mergedPaths.push(p);
          }
        });

        if (shapeBuilderScopeIds) {
          const createdIds = createdPaths.map((cp) => ensureMetadata(cp).creovaId!);
          setShapeBuilderScopeIds((prev) => {
            if (!prev) return null;
            const remaining = prev
              .filter((id) => !affectedSourceIds.has(id))
              .concat(createdIds);
            return remaining.length >= 2 ? remaining : null;
          });
        }

        if (mergedPaths.length === 1) {
          c.setActiveObject(mergedPaths[0]);
        } else if (mergedPaths.length > 1) {
          c.setActiveObject(new ActiveSelection(mergedPaths, {canvas: c}));
        } else if (createdPaths.length === 1) {
          c.setActiveObject(createdPaths[0]);
        } else if (createdPaths.length > 1) {
          const sel = new ActiveSelection(createdPaths, {canvas: c});
          c.setActiveObject(sel);
        }
        c.requestRenderAll();
        scheduleSpatialAndLayersSync();
        setInspectorRevision((r) => r + 1);
        pushHistorySnapshot(subtract ? 'Shape Builder Subtract' : 'Shape Builder Unite');
        const srcCount = Math.max(2, affectedObjs.length);
        addToast({
          type: 'success',
          title: subtract
            ? 'Punched shape region'
            : affectedSourceIds.size >= 2
            ? `Merged ${srcCount} shapes`
            : 'Extracted shape region',
        });
        return;
      }
    }

    const hits = touchedIds
      .map((id) => objs.find((o) => ensureMetadata(o).creovaId === id))
      .filter((o): o is FabricObject => Boolean(o));

    if (subtract && hits.length === 1 && dragDist < 14) {
      const removedId = ensureMetadata(hits[0]).creovaId!;
      c.discardActiveObject();
      c.remove(hits[0]);
      if (shapeBuilderScopeIds) {
        setShapeBuilderScopeIds((prev) => {
          if (!prev) return null;
          const remaining = prev.filter((id) => id !== removedId);
          return remaining.length >= 2 ? remaining : null;
        });
      }
      c.requestRenderAll();
      scheduleSpatialAndLayersSync();
      setInspectorRevision((r) => r + 1);
      pushHistorySnapshot('Shape Builder Remove');
      addToast({type: 'info', title: 'Shape region removed'});
      return;
    }

    if (hits.length < 2) {
      addToast({
        type: 'info',
        title: 'Drag across 2 or more shapes',
        description: 'Drag or Shift+Drag box over regions to unite · Hold Alt or Erase to punch.',
      });
      return;
    }

    const mergedPath =
      computeAdvancedBoolean(hits, subtract ? 'subtract' : 'union')[0] ?? hits[0];
    if (!subtract && shapeBuilderFillMode === 'custom') {
      mergedPath.set({fill: shapeBuilderCustomFill});
    }
    ensureMetadata(
      mergedPath,
      subtract ? 'Shape Subtract' : 'Shape Merge',
      (hits[0] as NamedFabricObject).creovaArtboardId
    );
    applyIllustratorSelectionStyle(mergedPath);
    c.discardActiveObject();
    hits.forEach((h) => c.remove(h));
    c.add(mergedPath);
    c.setActiveObject(mergedPath);
    if (shapeBuilderScopeIds) {
      const hitSet = new Set(hits.map((h) => ensureMetadata(h).creovaId!));
      const newId = ensureMetadata(mergedPath).creovaId!;
      setShapeBuilderScopeIds((prev) => {
        if (!prev) return null;
        const remaining = prev.filter((id) => !hitSet.has(id)).concat(newId);
        return remaining.length >= 2 ? remaining : null;
      });
    }
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot(subtract ? 'Shape Builder Subtract' : 'Shape Builder Unite');
    addToast({
      type: 'success',
      title: subtract ? `Subtracted ${hits.length} shapes` : `Merged ${hits.length} shapes`,
    });
  };

  const handleShapeBuilderDivideAll = () => {
    const c = fabricRef.current;
    if (!c || shapeBuilderShapes.length < 2) return;
    const targets = shapeBuilderShapes.map((s) => s.obj);
    const abId = (targets[0] as NamedFabricObject).creovaArtboardId;
    const pieces = computeAdvancedBoolean(targets, 'divide');
    if (pieces.length === 0) return;

    c.discardActiveObject();
    targets.forEach((t) => c.remove(t));
    const created: FabricObject[] = [];
    pieces.forEach((piece, idx) => {
      if (shapeBuilderFillMode === 'custom') {
        piece.set({fill: shapeBuilderCustomFill});
      }
      ensureMetadata(piece, `Region ${idx + 1}`, abId);
      applyIllustratorSelectionStyle(piece);
      c.add(piece);
      created.push(piece);
    });
    if (shapeBuilderScopeIds) {
      setShapeBuilderScopeIds(created.map((p) => ensureMetadata(p).creovaId!));
    }
    if (created.length === 1) {
      c.setActiveObject(created[0]);
    } else if (created.length > 1) {
      c.setActiveObject(new ActiveSelection(created, {canvas: c}));
    }
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Shape Builder Divide All');
    addToast({type: 'success', title: `Divided into ${created.length} clean regions`});
  };

  const addTextPreset = (
    preset: 'display' | 'subhead' | 'body' | 'poster-pair' | 'cv-block' | 'badge'
  ) => {
    const c = fabricRef.current;
    if (!c) return;
    setActiveTool('select');
    const ax = activeArtboard?.x ?? 0;
    const ay = activeArtboard?.y ?? 0;
    const cx = Math.max(ax + 40, Math.round(ax + canvasWidth / 2 - 180));
    const cy = Math.max(ay + 40, Math.round(ay + canvasHeight / 2 - 40));
    const abId = activeArtboard?.id;

    if (preset === 'display') {
      const t = new IText('BOLD DISPLAY', {
        originX: 'left',
        originY: 'top',
        left: cx,
        top: cy,
        fontFamily: 'Outfit',
        fontSize: 64,
        fontWeight: '800',
        fill: '#343746',
      });
      ensureMetadata(t, 'Display Heading', abId);
      c.add(t);
      c.setActiveObject(t);
    } else if (preset === 'subhead') {
      const t = new IText('Creative Visual Direction', {
        originX: 'left',
        originY: 'top',
        left: cx,
        top: cy,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 30,
        fontWeight: '600',
        fill: '#5B6275',
      });
      ensureMetadata(t, 'Subheading', abId);
      c.add(t);
      c.setActiveObject(t);
    } else if (preset === 'body') {
      const t = new Textbox(
        'Craft sharp editorial layouts, brand posters, and scalable vector marks in your private studio.',
        {
          originX: 'left',
          originY: 'top',
          left: cx,
          top: cy,
          width: 380,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 20,
          lineHeight: 1.4,
          fill: '#343746',
        }
      );
      ensureMetadata(t, 'Body Paragraph', abId);
      c.add(t);
      c.setActiveObject(t);
    } else if (preset === 'poster-pair') {
      const tag = new IText('LIMITED EDITION · 2026', {
        originX: 'left',
        originY: 'top',
        left: cx,
        top: cy - 36,
        fontFamily: 'JetBrains Mono',
        fontSize: 16,
        charSpacing: 160,
        fill: '#8174D9',
      });
      const title = new IText('DESIGN ATELIER', {
        originX: 'left',
        originY: 'top',
        left: cx,
        top: cy,
        fontFamily: 'Fraunces',
        fontSize: 56,
        fontWeight: '700',
        fill: '#343746',
      });
      ensureMetadata(tag, 'Poster Tagline', abId);
      ensureMetadata(title, 'Poster Headline', abId);
      c.add(tag, title);
      c.setActiveObject(title);
    } else if (preset === 'cv-block') {
      const role = new IText('Senior Graphic Designer', {
        originX: 'left',
        originY: 'top',
        left: cx,
        top: cy,
        fontFamily: 'Outfit',
        fontSize: 22,
        fontWeight: '700',
        fill: '#343746',
      });
      const org = new Textbox(
        'Studio North · 2023 – Present\nLed brand identity systems, print posters, and vector kits.',
        {
          originX: 'left',
          originY: 'top',
          left: cx,
          top: cy + 32,
          width: 420,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 15,
          lineHeight: 1.45,
          fill: '#5B6275',
        }
      );
      ensureMetadata(role, 'CV Role Title', abId);
      ensureMetadata(org, 'CV Experience Details', abId);
      c.add(role, org);
      c.setActiveObject(org);
    } else if (preset === 'badge') {
      const pill = new Rect({
        originX: 'left',
        originY: 'top',
        left: cx,
        top: cy,
        width: 210,
        height: 48,
        rx: 24,
        ry: 24,
        fill: '#8174D9',
      });
      const lbl = new IText('NEW COLLECTION', {
        originX: 'left',
        originY: 'top',
        left: cx + 28,
        top: cy + 14,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 15,
        fontWeight: '700',
        charSpacing: 80,
        fill: '#FFFFFF',
      });
      const grp = new Group([pill, lbl], {originX: 'left', originY: 'top', left: cx, top: cy, subTargetCheck: true});
      ensureMetadata(grp, 'Badge Callout', abId);
      c.add(grp);
      c.setActiveObject(grp);
    }
    c.requestRenderAll();
  };

  const applyBrandColor = (hex: string) => {
    const c = fabricRef.current;
    if (!c) return;
    const obj = c.getActiveObject();
    if (obj) {
      updateSelectedObjectProps({fill: hex});
    } else {
      updateCanvasDocumentProps({background: hex});
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !fabricRef.current) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const img = await FabricImage.fromURL(dataUrl);
      const ax = activeArtboard?.x ?? 0;
      const ay = activeArtboard?.y ?? 0;
      const maxDim = Math.min(canvasWidth, canvasHeight) * 0.6;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      img.set({
        originX: 'left',
        originY: 'top',
        left: ax + canvasWidth / 2 - ((img.width || 200) * scale) / 2,
        top: ay + canvasHeight / 2 - ((img.height || 200) * scale) / 2,
        scaleX: scale,
        scaleY: scale,
      });
      ensureMetadata(img, file.name, activeArtboard?.id);
      fabricRef.current?.add(img);
      fabricRef.current?.setActiveObject(img);
      fabricRef.current?.requestRenderAll();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleInsertSvg = async (raw: string) => {
    const c = fabricRef.current;
    if (!c) return;
    const {objects, warnings} = await importSvgToFabricObjects(raw);
    if (objects.length === 0) {
      addToast({
        type: 'error',
        title: 'Unable to import SVG',
        description: warnings[0] || 'No valid SVG paths or shapes found.',
      });
      return;
    }
    const ax = activeArtboard?.x ?? 0;
    const ay = activeArtboard?.y ?? 0;
    const added: FabricObject[] = [];
    objects.forEach((item, idx) => {
      item.set({
        originX: 'left',
        originY: 'top',
        left: ax + canvasWidth / 2 - (item.width || 100) / 2 + idx * 12,
        top: ay + canvasHeight / 2 - (item.height || 100) / 2 + idx * 12,
      });
      ensureMetadata(item, objects.length > 1 ? `SVG Layer ${idx + 1}` : 'SVG Vector', activeArtboard?.id);
      applyIllustratorSelectionStyle(item);
      c.add(item);
      added.push(item);
    });
    if (added.length === 1) {
      c.setActiveObject(added[0]);
    } else {
      c.setActiveObject(new ActiveSelection(added, {canvas: c}));
    }
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    pushHistorySnapshot('Import SVG');
    if (warnings.length > 0) {
      addToast({type: 'info', title: 'SVG imported with notes', description: warnings[0]});
    } else {
      addToast({type: 'success', title: `Imported ${added.length} editable SVG element${added.length > 1 ? 's' : ''}`});
    }
    setSvgDialogOpen(false);
  };

  const updateSelectedObjectProps = (patch: Record<string, unknown>) => {
    const c = fabricRef.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    obj.set(patch);
    obj.setCoords();
    c.requestRenderAll();
    scheduleSpatialAndLayersSync();
    setInspectorRevision((r) => r + 1);
    pushHistorySnapshot('Property Edit');
  };

  const handleApplyCornerConfig = useCallback(
    (config: CornerConfig, commitHistory = true) => {
      const c = fabricRef.current;
      const target = c?.getActiveObject();
      if (!c || !target) return;
      isRestoringHistoryRef.current = true;
      suppressSelectionClearRef.current = true;
      const updated = applyCornerConfigOnCanvas(c, target, config, (o) => {
        ensureMetadata(o);
        applyIllustratorSelectionStyle(o);
      });
      suppressSelectionClearRef.current = false;
      isRestoringHistoryRef.current = false;
      setSelectedObject(updated);
      setInspectorRevision((r) => r + 1);
      scheduleSpatialAndLayersSync();
      if (commitHistory) {
        pushHistorySnapshot('Corner Radius');
      }
    },
    [pushHistorySnapshot, scheduleSpatialAndLayersSync]
  );

  // Artboard Property Update + Responsive Constraints when Artboard Resizes
  const updateCanvasDocumentProps = (patch: {
    name?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    background?: string;
  }) => {
    const c = fabricRef.current;
    if (!c || !activeArtboard) return;

    const oldW = activeArtboard.width;
    const oldH = activeArtboard.height;
    const oldX = activeArtboard.x ?? 0;
    const oldY = activeArtboard.y ?? 0;

    const nextW = patch.width ?? oldW;
    const nextH = patch.height ?? oldH;
    const nextX = patch.x ?? oldX;
    const nextY = patch.y ?? oldY;
    const dx = nextX - oldX;
    const dy = nextY - oldY;

    if (dx !== 0 || dy !== 0 || nextW !== oldW || nextH !== oldH) {
      c.getObjects().forEach((obj) => {
        const meta = obj as NamedFabricObject;
        if (meta.creovaArtboardId !== activeArtboard.id) return;

        if (dx !== 0 || dy !== 0) {
          obj.set({left: (obj.left ?? 0) + dx, top: (obj.top ?? 0) + dy});
        }
        if (nextW !== oldW || nextH !== oldH) {
          const cons = meta.creovaConstraints ?? {horizontal: 'left', vertical: 'top'};
          const tl = obj.getPointByOrigin('left', 'top');
          const curW = Math.max(4, obj.getScaledWidth());
          const curH = Math.max(4, obj.getScaledHeight());
          const nextRect = applyResponsiveConstraints(
            {left: tl.x - nextX, top: tl.y - nextY, width: curW, height: curH},
            {width: oldW, height: oldH},
            {width: nextW, height: nextH},
            cons
          );
          obj.set({
            left: nextX + nextRect.left,
            top: nextY + nextRect.top,
            scaleX: nextRect.width / Math.max(1, obj.width || 1),
            scaleY: nextRect.height / Math.max(1, obj.height || 1),
          });
        }
        obj.setCoords();
      });
      scheduleSpatialAndLayersSync();
    }

    const nextPages = pagesRef.current.map((p) =>
      p.id === activeArtboard.id
        ? {
            ...p,
            name: patch.name ?? p.name,
            x: nextX,
            y: nextY,
            width: nextW,
            height: nextH,
            background: patch.background ?? p.background,
          }
        : p
    );
    setPages(nextPages);
    c.requestRenderAll();
    pushHistorySnapshot('Artboard Edit');
  };

  const openVersionHistory = async () => {
    if (documentId) {
      const entries = await db.history.where('documentId').equals(documentId).sortBy('timestamp');
      setDbHistory([...entries].reverse());
    }
    setHistoryOpen(true);
  };

  const toWorldCoords = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return {x: 0, y: 0};
    return screenToWorld(clientX - rect.left, clientY - rect.top, cameraRef.current);
  };

  // Live On-Canvas Corner Handles (all shapes: Rect, Triangle, Pentagon, Hexagon, Star, Path)
  const liveCornerHandles = useMemo(() => {
    if (
      !selectedObject ||
      (activeTool !== 'select' && activeTool !== 'node-select') ||
      spacePressed ||
      (isObjectTransforming && !isCornerDragging) ||
      selectedIds.length > 1
    ) {
      return [];
    }
    const r = getFabricObjectWorldRect(selectedObject);
    if ((r.right - r.left) * camera.zoom < 34 || (r.bottom - r.top) * camera.zoom < 34) {
      return [];
    }
    return computeLiveCornerHandles(selectedObject, camera.zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedObject,
    selectedIds.length,
    activeTool,
    spacePressed,
    editNodesOnCanvas,
    isCornerDragging,
    isObjectTransforming,
    camera.zoom,
    inspectorRevision,
  ]);

  const activePlacementHint = useMemo(() => {
    if (spacePressed) {
      return 'Hand Pan Active (Space + Drag viewport)';
    }
    if (activeTool === 'node-select' || (editNodesOnCanvas && selectedObject?.type === 'path')) {
      return selectedObject?.type === 'path'
        ? `Direct Node Tool (${selectedAnchorRefs.length} selected): Drag nodes/handles · Click edge to insert · Alt+Drag to break · Arrows nudge`
        : 'Direct Node Tool (A): Select a Vector Path or click "Convert to Path" in Inspector';
    }
    if (activeTool === 'bezier') {
      return `Pen Tool (${bezierAnchors.length} anchors): Click for corner · Drag for Bezier · Alt+Drag break handle · Click endpoint to continue · Enter finish`;
    }
    if (activeTool === 'curvature') {
      return `Curvature Tool (${curvaturePoints.length} pts): Click to plot smooth curve · Enter to finish`;
    }
    if (activeTool === 'shape-builder') {
      return 'Shape Builder (Shift+M): Drag or Shift+Drag marquee to merge · Alt+Click/Drag to erase';
    }
    if (activeTool === 'zoom') {
      return 'Zoom Tool: Click canvas to zoom in · Alt+Click to zoom out · Esc for Select';
    }
    if (activeTool === 'pen') {
      return 'Brush Tool: Paint freehand strokes on the canvas';
    }
    if (activeTool === 'place-preset' && pendingPreset) {
      return `Click or drag on canvas to place "${pendingPreset.name}" (Shift locks 1:1) · Esc to cancel`;
    }
    if (activeTool.startsWith('draw-')) {
      const label = activeTool.replace('draw-', '').toUpperCase();
      const shiftHint =
        activeTool === 'draw-line' || activeTool === 'draw-arrow'
          ? 'Shift snaps 45°'
          : 'Shift locks 1:1';
      return `Click or drag to draw ${label} (${shiftHint}) · Esc to cancel`;
    }
    return null;
  }, [
    activeTool,
    bezierAnchors.length,
    curvaturePoints.length,
    editNodesOnCanvas,
    pendingPreset,
    selectedAnchorRefs.length,
    selectedObject?.type,
    spacePressed,
  ]);

  const shapeBuilderShapes = useMemo(() => {
    if (activeTool !== 'shape-builder') return [];
    const c = fabricRef.current;
    if (!c) return [];
    const scopeSet =
      shapeBuilderScopeIds && shapeBuilderScopeIds.length >= 2
        ? new Set(shapeBuilderScopeIds)
        : null;
    return c
      .getObjects()
      .filter((obj) => {
        if (obj.selectable === false || obj.visible === false) return false;
        const meta = ensureMetadata(obj);
        if (scopeSet) return scopeSet.has(meta.creovaId!);
        if (pagesRef.current.length > 1 && meta.creovaArtboardId && activePageIdRef.current) {
          return meta.creovaArtboardId === activePageIdRef.current;
        }
        return true;
      })
      .map((obj) => {
        const id = ensureMetadata(obj).creovaId!;
        const d = objectToSvgPathData(obj);
        return d ? {id, d, obj} : null;
      })
      .filter((item): item is {id: string; d: string; obj: FabricObject} => Boolean(item));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool, layers, inspectorRevision, shapeBuilderScopeIds]);

  const shapeBuilderArrangement = useMemo(() => {
    if (activeTool !== 'shape-builder' || shapeBuilderShapes.length < 2) {
      return {
        regions: [] as ReturnType<typeof extractShapeBuilderRegions>['regions'],
        mergeRegionIds: () =>
          [] as Array<{d: string; sourceIds: string[]; fill: string; isMerged?: boolean}>,
      };
    }
    return extractShapeBuilderRegions(shapeBuilderShapes.map((s) => s.obj));
  }, [activeTool, shapeBuilderShapes]);

  const isPointInRegionFast = useCallback(
    (reg: (typeof shapeBuilderArrangement.regions)[number], x: number, y: number): boolean => {
      if (reg.bounds) {
        if (x < reg.bounds.minX || x > reg.bounds.maxX || y < reg.bounds.minY || y > reg.bounds.maxY) {
          return false;
        }
      }
      if (reg.contours) {
        return pointInContours({x, y}, reg.contours);
      }
      return isPointInsideShape(new Path(reg.d), x, y);
    },
    []
  );

  const findRegionsInMarquee = useCallback(
    (x1: number, y1: number, x2: number, y2: number): string[] => {
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      if (maxX - minX < 3 && maxY - minY < 3) {
        return shapeBuilderArrangement.regions
          .filter((reg) => isPointInRegionFast(reg, x1, y1))
          .map((reg) => reg.id);
      }
      const hits: string[] = [];
      for (const reg of shapeBuilderArrangement.regions) {
        const b = reg.bounds;
        if (b && (b.maxX < minX || b.minX > maxX || b.maxY < minY || b.minY > maxY)) {
          continue;
        }
        const ip = reg.interiorPoint;
        if (ip.x >= minX && ip.x <= maxX && ip.y >= minY && ip.y <= maxY) {
          hits.push(reg.id);
          continue;
        }
        if (reg.contours) {
          let matched = false;
          for (const ring of reg.contours) {
            for (const p of ring) {
              if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
                matched = true;
                break;
              }
            }
            if (matched) break;
          }
          if (!matched && b) {
            const ix1 = Math.max(minX, b.minX);
            const ix2 = Math.min(maxX, b.maxX);
            const iy1 = Math.max(minY, b.minY);
            const iy2 = Math.min(maxY, b.maxY);
            if (ix2 > ix1 && iy2 > iy1) {
              for (let gx = 1; gx <= 3 && !matched; gx += 1) {
                for (let gy = 1; gy <= 3 && !matched; gy += 1) {
                  const sx = ix1 + ((ix2 - ix1) * gx) / 4;
                  const sy = iy1 + ((iy2 - iy1) * gy) / 4;
                  if (pointInContours({x: sx, y: sy}, reg.contours)) {
                    matched = true;
                  }
                }
              }
            }
          }
          if (matched) hits.push(reg.id);
        }
      }
      return hits;
    },
    [isPointInRegionFast, shapeBuilderArrangement.regions]
  );

  const shapeBuilderHoveredId = useMemo(() => {
    if (activeTool !== 'shape-builder' || !shapeBuilderHoverPt) return null;
    for (let i = shapeBuilderShapes.length - 1; i >= 0; i -= 1) {
      if (isPointInsideShape(shapeBuilderShapes[i].obj, shapeBuilderHoverPt.x, shapeBuilderHoverPt.y)) {
        return shapeBuilderShapes[i].id;
      }
    }
    return null;
  }, [activeTool, shapeBuilderHoverPt, shapeBuilderShapes]);

  const filteredPresets = useMemo(
    () =>
      elementCat === 'All'
        ? VECTOR_GRAPHIC_PRESETS
        : VECTOR_GRAPHIC_PRESETS.filter((p) => p.category === elementCat),
    [elementCat]
  );

  return (
    <div className="flex flex-col h-[calc(100dvh-4.35rem)] md:h-[calc(100dvh-5.35rem)] xl:h-[calc(100dvh-6.5rem)] gap-1.5 sm:gap-2">
      {/* Multi-Artboard Header Strip */}
      <div className="neu-surface-sm rounded-2xl px-2 sm:px-3 py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto no-scrollbar">
          {pages.map((p, idx) => {
            const isActive = p.id === activePageId;
            return (
              <div
                key={p.id}
                className={`group flex items-center gap-1 rounded-xl px-2 sm:px-2.5 py-1 text-xs transition shrink-0 ${
                  isActive ? 'neu-inset text-[var(--accent)] font-semibold' : 'neu-btn'
                }`}
              >
                {renamingPageId === p.id ? (
                  <input
                    type="text"
                    autoFocus
                    value={pageNameDraft}
                    onChange={(e) => setPageNameDraft(e.target.value)}
                    onBlur={async () => {
                      const clean = pageNameDraft.trim() || p.name;
                      const next = pages.map((pg) => (pg.id === p.id ? {...pg, name: clean} : pg));
                      setPages(next);
                      setRenamingPageId(null);
                      await persistCurrentDocument('Rename Artboard', next, activePageId);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className="neu-inset-sm w-24 rounded px-1.5 py-0.5 text-xs outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => selectAndFocusArtboard(p.id)}
                    onDoubleClick={() => {
                      setRenamingPageId(p.id);
                      setPageNameDraft(p.name);
                    }}
                    className="cursor-pointer whitespace-nowrap flex items-center gap-1"
                    title="Click to focus artboard · Double-click to rename"
                  >
                    <span>{p.name}</span>
                  </button>
                )}

                {isActive && pages.length > 1 && (
                  <div className="flex items-center gap-0.5 ml-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleReorderArtboard(idx, -1)}
                      className="p-0.5 opacity-70 hover:opacity-100 disabled:opacity-30 cursor-pointer"
                      title="Move artboard left"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={() => void handleReorderArtboard(idx, 1)}
                      className="p-0.5 opacity-70 hover:opacity-100 disabled:opacity-30 cursor-pointer"
                      title="Move artboard right"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteArtboard(p.id)}
                      className="p-0.5 text-[var(--status-danger)] opacity-80 hover:opacity-100 cursor-pointer"
                      title="Delete artboard"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => void handleAddArtboard()}
            className="neu-btn rounded-xl px-2 sm:px-2.5 py-1 text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Page</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDuplicateArtboard()}
            className="neu-btn rounded-xl px-2 sm:px-2.5 py-1 text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            title="Duplicate active artboard"
          >
            <Copy className="h-3 w-3" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {activeTool === 'bezier' && (
            <div className="flex items-center gap-1 mr-1">
              <span className="hidden sm:inline text-[11px] font-semibold text-[var(--accent)]">
                Pen ({bezierAnchors.length} pts)
              </span>
              <button
                type="button"
                onClick={() => commitBezierPath(false)}
                disabled={bezierAnchors.length < 2}
                className="neu-btn rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
              >
                <Check className="h-3 w-3 inline mr-1" />
                Finish
              </button>
              <button
                type="button"
                onClick={() => commitBezierPath(true)}
                disabled={bezierAnchors.length < 3}
                className="neu-btn-accent rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
              >
                Close Shape
              </button>
            </div>
          )}

          {activeTool === 'curvature' && (
            <div className="flex items-center gap-1 mr-1">
              <span className="hidden sm:inline text-[11px] font-semibold text-[var(--accent)]">
                Curvature ({curvaturePoints.length} pts)
              </span>
              <button
                type="button"
                onClick={() => commitCurvaturePath(false)}
                disabled={curvaturePoints.length < 2}
                className="neu-btn rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
              >
                <Check className="h-3 w-3 inline mr-1" />
                Finish
              </button>
              <button
                type="button"
                onClick={() => commitCurvaturePath(true)}
                disabled={curvaturePoints.length < 3}
                className="neu-btn-accent rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
              >
                Close Curve
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={fitAllArtboardsToViewport}
            className="neu-btn rounded-xl p-1.5 sm:px-2.5 sm:py-1.5 text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Fit All Artboards (Ctrl+1)"
            aria-label="Fit All Artboards"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Fit All</span>
          </button>

          {/* Tablet/Mobile quick drawer triggers for Props, Layers, and Selection Actions */}
          <div className="flex xl:hidden items-center gap-1 sm:gap-1.5 pl-1 border-l border-[var(--border-hairline)]">
            {selectedObject && (
              <button
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setContextMenu({
                    x: Math.max(12, Math.min(rect.left - 180, window.innerWidth - 268)),
                    y: rect.bottom + 8,
                  });
                }}
                data-testid="tablet-selection-actions-btn"
                className="neu-btn-accent rounded-xl px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                title="Quick selection actions (Duplicate, Edit Nodes, Lock, Delete)"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Actions</span>
              </button>
            )}
            <button
              type="button"
              data-testid="tablet-props-toggle"
              onClick={() => {
                if (rightPanelOpen && rightTab === 'inspector') {
                  setRightPanelOpen(false);
                } else {
                  setRightTab('inspector');
                  setRightPanelOpen(true);
                }
              }}
              className={`rounded-xl px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                rightPanelOpen && rightTab === 'inspector'
                  ? 'neu-inset text-[var(--accent)]'
                  : 'neu-btn'
              }`}
              title="Toggle Properties Panel"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Props</span>
            </button>
            <button
              type="button"
              data-testid="tablet-layers-toggle"
              onClick={() => {
                if (rightPanelOpen && rightTab === 'layers') {
                  setRightPanelOpen(false);
                } else {
                  setRightTab('layers');
                  setRightPanelOpen(true);
                }
              }}
              className={`rounded-xl px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                rightPanelOpen && rightTab === 'layers'
                  ? 'neu-inset text-[var(--accent)]'
                  : 'neu-btn'
              }`}
              title="Toggle Layers Panel"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Layers</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Editor 4-Zone Area (Rail + Canva Studio Drawer + Infinite Viewport + Right Inspector) */}
      <div className="flex flex-1 min-h-0 gap-1.5 sm:gap-2.5 relative">
        {/* Left Illustrator/Canva Tool Rail */}
        {leftPanelOpen && (
          <aside className="relative z-40 xl:z-auto neu-surface rounded-2xl sm:rounded-3xl p-1 sm:p-2 flex flex-col gap-1 sm:gap-1.5 w-12 sm:w-[64px] items-center overflow-y-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setDrawerTab(drawerTab === 'elements' ? null : 'elements')}
              className={`rounded-xl p-2 cursor-pointer ${
                drawerTab === 'elements' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Vector Elements & Logo Marks"
            >
              <Shapes className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab(drawerTab === 'text' ? null : 'text')}
              className={`rounded-xl p-2 cursor-pointer ${
                drawerTab === 'text' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Text & Typography Presets"
            >
              <Type className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab(drawerTab === 'brand' ? null : 'brand')}
              className={`rounded-xl p-2 cursor-pointer ${
                drawerTab === 'brand' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Brand Kit Colors & Fonts"
            >
              <Palette className="h-4 w-4" />
            </button>

            <div className="w-8 border-t border-[var(--border-hairline)] my-0.5" />

            <button
              type="button"
              onClick={() => {
                setEditNodesOnCanvas(false);
                setPendingPreset(null);
                setActiveTool('select');
              }}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'select' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Select Tool (V)"
            >
              <MousePointer2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool(activeTool === 'node-select' ? 'select' : 'node-select')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'node-select' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Direct Node Selection Tool (A)"
              aria-label="Direct Node Selection Tool"
            >
              <MousePointerClick className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('pan')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'pan' || spacePressed ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Hand / Pan (H or Space+Drag)"
            >
              <Hand className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool(activeTool === 'zoom' ? 'select' : 'zoom')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'zoom' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Zoom Tool (Z): Click to zoom in, Alt+Click to zoom out"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool(activeTool === 'bezier' ? 'select' : 'bezier')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'bezier' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Illustrator Bezier Pen Tool (P)"
            >
              <PenTool className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool(activeTool === 'curvature' ? 'select' : 'curvature')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'curvature' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Curvature Tool (Shift+~): Smooth spline curves"
            >
              <Spline className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTool(activeTool === 'shape-builder' ? 'select' : 'shape-builder')
              }
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'shape-builder' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Shape Builder Tool (Shift+M): Drag across overlapping shapes"
            >
              <Wand2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool(activeTool === 'pen' ? 'select' : 'pen')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'pen' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Freehand / Glow Brush (B)"
            >
              <Brush className="h-4 w-4" />
            </button>

            <div className="w-8 border-t border-[var(--border-hairline)] my-0.5" />

            <button
              type="button"
              onClick={() => selectShapeTool('text')}
              className={`rounded-xl p-2 cursor-pointer ${
                activeTool === 'draw-text' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
              title="Add Text"
            >
              <Type className="h-4 w-4" />
            </button>

            <div className="relative">
              <button
                ref={shapesBtnRef}
                type="button"
                onClick={() => {
                  if (!shapesMenuOpen && shapesBtnRef.current) {
                    const rect = shapesBtnRef.current.getBoundingClientRect();
                    setShapesMenuPos({
                      left: Math.max(12, Math.min(rect.right + 8, window.innerWidth - 236)),
                      top: Math.max(12, Math.min(rect.top - 40, window.innerHeight - 360)),
                    });
                  }
                  setShapesMenuOpen((v) => !v);
                }}
                className={`rounded-xl p-2 min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer relative ${
                  activeTool.startsWith('draw-') && activeTool !== 'draw-text'
                    ? 'neu-inset text-[var(--accent)]'
                    : 'neu-btn'
                }`}
                title="Shapes, Lines & Arrows"
                aria-label="Shapes, Lines & Arrows"
                aria-expanded={shapesMenuOpen}
              >
                {lastShapeKind === 'circle' ? (
                  <CircleIcon className="h-4 w-4" />
                ) : lastShapeKind === 'star' || lastShapeKind === 'star8' ? (
                  <Star className="h-4 w-4" />
                ) : lastShapeKind === 'polygon' ? (
                  <Hexagon className="h-4 w-4" />
                ) : lastShapeKind === 'triangle' ? (
                  <Triangle className="h-4 w-4" />
                ) : lastShapeKind === 'arc' ? (
                  <PieChart className="h-4 w-4" />
                ) : lastShapeKind === 'line' ? (
                  <Minus className="h-4 w-4" />
                ) : lastShapeKind === 'arrow' ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : (
                  <Square className="h-4 w-4" />
                )}
                <span className="absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              </button>

              {shapesMenuOpen && (
                <div
                  style={{top: shapesMenuPos.top, left: shapesMenuPos.left}}
                  className="fixed z-50 neu-surface rounded-2xl p-2.5 w-56 max-w-[calc(100vw-24px)] space-y-2 shadow-xl"
                  role="menu"
                  aria-label="Shapes, Lines and Arrows"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                      Shapes, Lines &amp; Arrows
                    </span>
                    <button
                      type="button"
                      onClick={() => setShapesMenuOpen(false)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {kind: 'rect', label: 'Rectangle', title: 'Add Rectangle', icon: Square},
                        {kind: 'circle', label: 'Circle', title: 'Add Circle', icon: CircleIcon},
                        {kind: 'ellipse', label: 'Ellipse', title: 'Add Ellipse', icon: CircleIcon},
                        {kind: 'triangle', label: 'Triangle', title: 'Add Triangle', icon: Triangle},
                        {kind: 'pentagon', label: 'Pentagon', title: 'Add Pentagon', icon: Pentagon},
                        {kind: 'polygon', label: 'Hexagon', title: 'Add Hexagon', icon: Hexagon},
                        {kind: 'octagon', label: 'Octagon', title: 'Add Octagon', icon: Octagon},
                        {kind: 'diamond', label: 'Diamond', title: 'Add Diamond', icon: Diamond},
                        {kind: 'star', label: 'Star', title: 'Add Star', icon: Star},
                        {kind: 'star8', label: 'Burst', title: 'Add Burst', icon: Sparkles},
                        {kind: 'arc', label: 'Arc', title: 'Add Arc', icon: PieChart},
                        {kind: 'spiral', label: 'Spiral', title: 'Add Spiral', icon: Spline},
                        {kind: 'polyline', label: 'Polyline', title: 'Add Polyline', icon: Spline},
                        {kind: 'line', label: 'Line', title: 'Add Line', icon: Minus},
                        {kind: 'arrow', label: 'Arrow', title: 'Add Arrow', icon: ArrowUpRight},
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTool === `draw-${item.kind}`;
                      return (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => selectShapeTool(item.kind)}
                          title={item.title}
                          className={`rounded-xl py-2 px-1 flex flex-col items-center gap-1 text-[10px] font-medium cursor-pointer ${
                            isActive ? 'neu-inset text-[var(--accent)] font-semibold' : 'neu-btn'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="neu-btn rounded-xl p-2 cursor-pointer"
              title="Upload Image"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSvgDialogOpen(true)}
              className="neu-btn rounded-xl p-2 cursor-pointer"
              title="Insert SVG Markup"
            >
              <FileCode2 className="h-4 w-4" />
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleImageUpload(e)}
              className="hidden"
            />
            <input
              ref={svgInputRef}
              type="file"
              accept=".svg"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void f.text().then(handleInsertSvg);
              }}
              className="hidden"
            />
          </aside>
        )}

        {/* Studio Drawer (inline on >=1280px, overlay beside tool rail on tablet/mobile) */}
        {leftPanelOpen && drawerTab && (
          <>
            <div
              className="xl:hidden absolute inset-0 z-20 rounded-3xl bg-black/15"
              onClick={() => setDrawerTab(null)}
            />
            <aside className="absolute left-[3.35rem] sm:left-[4.625rem] top-0 bottom-0 z-30 w-[calc(100%-3.5rem)] sm:w-72 xl:static xl:w-64 xl:shadow-none xl:z-auto shadow-2xl flex neu-surface rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex-col gap-3 overflow-y-auto no-scrollbar shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold capitalize text-[var(--text-primary)]">
                {drawerTab === 'elements'
                  ? 'Vector Elements'
                  : drawerTab === 'text'
                  ? 'Typography Presets'
                  : 'Brand Kit'}
              </span>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                className="neu-btn rounded-lg p-1 cursor-pointer"
                aria-label="Close studio drawer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {drawerTab === 'elements' && (
              <div className="space-y-3">
                <div>
                  <div className="text-[10px] font-semibold text-[var(--text-muted)] mb-1.5">
                    Geometric Tools (Click then place)
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      {label: 'Rect', kind: 'rect' as DrawShapeKind},
                      {label: 'Circle', kind: 'circle' as DrawShapeKind},
                      {label: 'Star', kind: 'star' as DrawShapeKind},
                      {label: 'Burst', kind: 'star8' as DrawShapeKind},
                      {label: 'Hex', kind: 'polygon' as DrawShapeKind},
                      {label: 'Tri', kind: 'triangle' as DrawShapeKind},
                      {label: 'Oval', kind: 'ellipse' as DrawShapeKind},
                      {label: 'Arrow', kind: 'arrow' as DrawShapeKind},
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => selectShapeTool(s.kind)}
                        className={`rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer ${
                          activeTool === `draw-${s.kind}`
                            ? 'neu-inset text-[var(--accent)]'
                            : 'neu-btn'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-semibold text-[var(--text-muted)] mb-1.5">
                    Illustrator Vector Marks
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {(['All', 'Logo Marks', 'Badges', 'Shapes', 'Frames', 'Dividers'] as const).map(
                      (c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setElementCat(c)}
                          className={`rounded-lg px-2 py-0.5 text-[10px] cursor-pointer ${
                            elementCat === c
                              ? 'neu-inset-sm text-[var(--accent)] font-semibold'
                              : 'neu-btn'
                          }`}
                        >
                          {c}
                        </button>
                      )
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {filteredPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectVectorPresetTool(preset)}
                        className={`rounded-2xl p-2.5 flex flex-col items-center gap-1.5 hover:translate-y-[-1px] transition-transform cursor-pointer ${
                          activeTool === 'place-preset' && pendingPreset?.id === preset.id
                            ? 'neu-inset ring-1 ring-[var(--accent)]'
                            : 'neu-surface-sm'
                        }`}
                      >
                        <svg viewBox="0 0 180 150" className="h-11 w-11">
                          <path d={preset.pathData} fill={preset.defaultFill} />
                        </svg>
                        <span className="text-[10px] font-semibold truncate w-full text-center">
                          {preset.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {drawerTab === 'text' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => selectShapeTool('text')}
                  className="neu-btn-accent w-full rounded-xl py-2 text-xs font-semibold cursor-pointer"
                >
                  + Click Canvas to Add Text
                </button>
                {[
                  {id: 'display' as const, title: 'BOLD DISPLAY', sub: 'Outfit · 64px Bold'},
                  {id: 'subhead' as const, title: 'Subheading Style', sub: 'Plus Jakarta Sans · 30px'},
                  {id: 'body' as const, title: 'Wrapped Paragraph', sub: 'Textbox · Multi-line'},
                  {id: 'poster-pair' as const, title: 'Poster Title Pair', sub: 'Mono Eyebrow + Serif Display'},
                  {id: 'cv-block' as const, title: 'CV Experience Block', sub: 'Role + Bulleted Summary'},
                  {id: 'badge' as const, title: 'Pill CTA Badge', sub: 'Grouped Vector + Label'},
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addTextPreset(item.id)}
                    className="neu-surface-sm w-full rounded-2xl p-3 text-left hover:translate-y-[-1px] transition-transform cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">{item.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{item.sub}</div>
                  </button>
                ))}
              </div>
            )}

            {drawerTab === 'brand' && (
              <div className="space-y-3">
                {brandKits.map((kit) => (
                  <div key={kit.id} className="neu-inset-sm rounded-2xl p-3 space-y-2">
                    <div className="text-xs font-bold">{kit.name}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {kit.colors.map((hex, idx) => (
                        <button
                          key={`${kit.id}-${idx}`}
                          type="button"
                          onClick={() => applyBrandColor(hex)}
                          className="h-7 w-7 rounded-lg border border-white/80 cursor-pointer"
                          style={{backgroundColor: hex}}
                          title={`${hex} — Click to apply fill/background`}
                        />
                      ))}
                    </div>
                    <div className="space-y-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const active = fabricRef.current?.getActiveObject();
                          if (active) updateSelectedObjectProps({fontFamily: kit.headingFont});
                          else selectShapeTool('text');
                        }}
                        className="neu-btn w-full rounded-lg px-2 py-1 text-[10px] font-semibold text-left cursor-pointer"
                      >
                        Heading Font: {kit.headingFont}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const active = fabricRef.current?.getActiveObject();
                          if (active) updateSelectedObjectProps({fontFamily: kit.bodyFont});
                        }}
                        className="neu-btn w-full rounded-lg px-2 py-1 text-[10px] font-medium text-left cursor-pointer"
                      >
                        Body Font: {kit.bodyFont}
                      </button>
                    </div>
                  </div>
                ))}
                {tokens.filter((t) => t.type === 'color').length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                      Color Design Tokens
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {tokens
                        .filter((t) => t.type === 'color')
                        .map((tok) => (
                          <button
                            key={tok.id}
                            type="button"
                            onClick={() => applyBrandColor(tok.value)}
                            className="h-6 w-6 rounded-md border border-white/70 cursor-pointer"
                            style={{backgroundColor: tok.value}}
                            title={`${tok.name}: ${tok.value}`}
                          />
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
          </>
        )}

        {/* Infinite Canvas Viewport */}
        <div
          ref={viewportRef}
          data-testid="infinite-canvas-viewport"
          className={`neu-inset relative flex-1 min-w-0 rounded-3xl overflow-hidden touch-none ${
            activeTool === 'pan' || spacePressed
              ? 'cursor-grab active:cursor-grabbing'
              : activeTool === 'zoom'
              ? 'cursor-zoom-in'
              : ''
          }`}
          onWheel={(e) => {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey || activeTool === 'zoom') {
              const factor = e.deltaY < 0 ? 1.09 : 0.92;
              zoomAtClientPoint(cameraRef.current.zoom * factor, e.clientX, e.clientY);
            } else {
              applyCameraImmediate({
                zoom: cameraRef.current.zoom,
                panX: cameraRef.current.panX - e.deltaX,
                panY: cameraRef.current.panY - e.deltaY,
              });
            }
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary || isMultiTouchActive()) return;
            const isMiddle = e.button === 1;
            const isPanMode = activeTool === 'pan' || spaceDownRef.current || isMiddle;
            if (!isPanMode) return;
            e.preventDefault();
            isPanDraggingRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              panX: cameraRef.current.panX,
              panY: cameraRef.current.panY,
            };
          }}
          onPointerMove={(e) => {
            if (isMultiTouchActive()) return;
            if (artboardDragRef.current) {
              const drag = artboardDragRef.current;
              const dxWorld = (e.clientX - drag.startClientX) / cameraRef.current.zoom;
              const dyWorld = (e.clientY - drag.startClientY) / cameraRef.current.zoom;
              const nextX = Math.round(drag.origX + dxWorld);
              const nextY = Math.round(drag.origY + dyWorld);
              setPages((prev) =>
                prev.map((ab) => (ab.id === drag.artboardId ? {...ab, x: nextX, y: nextY} : ab))
              );
              drag.childOrig.forEach(({obj, left, top}) => {
                obj.set({left: left + (nextX - drag.origX), top: top + (nextY - drag.origY)});
                obj.setCoords();
              });
              fabricRef.current?.requestRenderAll();
              return;
            }
            if (!isPanDraggingRef.current.active) return;
            applyCameraImmediate({
              zoom: cameraRef.current.zoom,
              panX: isPanDraggingRef.current.panX + (e.clientX - isPanDraggingRef.current.startX),
              panY: isPanDraggingRef.current.panY + (e.clientY - isPanDraggingRef.current.startY),
            });
          }}
          onPointerUp={() => {
            if (artboardDragRef.current) {
              artboardDragRef.current = null;
              scheduleSpatialAndLayersSync();
              pushHistorySnapshot('Move Artboard');
            }
            isPanDraggingRef.current.active = false;
          }}
          onPointerLeave={() => {
            if (artboardDragRef.current) {
              artboardDragRef.current = null;
              scheduleSpatialAndLayersSync();
              pushHistorySnapshot('Move Artboard');
            }
            isPanDraggingRef.current.active = false;
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            const c = fabricRef.current;
            if (c) {
              const pt = toWorldCoords(e.clientX, e.clientY);
              const activeObj = c.getActiveObject();
              const activeObjs = c.getActiveObjects();
              const targetRes = c.findTarget(e.nativeEvent);
              const fabricHit = targetRes.target;
              const hit =
                (fabricHit && fabricHit.selectable !== false ? fabricHit : null) ??
                findTopShapeAtPoint(pt.x, pt.y);
              if (hit) {
                const alreadyActive =
                  hit === activeObj || activeObjs.includes(hit);
                if (!alreadyActive) {
                  c.setActiveObject(hit);
                  c.requestRenderAll();
                }
              } else if (activeObjs.length > 0 && !editNodesOnCanvasRef.current) {
                const stillInsideActive = activeObjs.some((o) =>
                  isPointInsideShape(o, pt.x, pt.y)
                );
                if (!stillInsideActive) {
                  c.discardActiveObject();
                  c.requestRenderAll();
                }
              }
            }
            setContextMenu({x: e.clientX, y: e.clientY});
          }}
          onClick={() => {
            if (isMultiTouchActive()) return;
            setContextMenu(null);
            setZoomMenuOpen(false);
          }}
        >
          {/* Full-Viewport Fabric Canvas */}
          <canvas ref={canvasElRef} className="block" />

          {/* Synchronized Pixel Rulers + Clickable Custom Guides */}
          <CanvasRulers
            visible={showRulers}
            camera={camera}
            viewportSize={viewportSize}
            guides={guides}
            onAddGuide={(axis, position) => {
              const next = [...guides, {id: `g-${Date.now()}`, axis, position}];
              setGuides(next);
              void persistCurrentDocument('Add Guide', pagesRef.current, activePageId, next);
            }}
            onRemoveGuide={(id) => {
              const next = guides.filter((g) => g.id !== id);
              setGuides(next);
              void persistCurrentDocument('Remove Guide', pagesRef.current, activePageId, next);
            }}
          />

          {/* Active Tool HUD */}
          {activePlacementHint && (
            <div className="absolute top-7 right-2.5 sm:top-8 sm:right-4 z-30 flex justify-end pointer-events-none max-w-[calc(100vw-4.5rem)] sm:max-w-none">
              <div className="pointer-events-none neu-surface-sm rounded-xl px-2.5 sm:px-3 py-1 flex flex-wrap items-center justify-end gap-1.5 sm:gap-2.5 text-[11px] font-semibold text-[var(--accent)] shadow-sm">
                <span>{activePlacementHint}</span>
                {activeTool === 'shape-builder' && (
                  <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 pl-2 border-l border-[var(--border-hairline)]">
                    <button
                      type="button"
                      data-testid="sb-mode-unite"
                      onClick={() => setShapeBuilderMode('unite')}
                      className={`rounded-lg px-2 py-0.5 text-[10px] cursor-pointer ${
                        shapeBuilderMode === 'unite'
                          ? 'neu-inset-sm text-blue-600 font-bold'
                          : 'neu-btn text-[var(--text-secondary)]'
                      }`}
                    >
                      + Merge
                    </button>
                    <button
                      type="button"
                      data-testid="sb-mode-subtract"
                      onClick={() => setShapeBuilderMode('subtract')}
                      className={`rounded-lg px-2 py-0.5 text-[10px] cursor-pointer ${
                        shapeBuilderMode === 'subtract'
                          ? 'neu-inset-sm text-rose-600 font-bold'
                          : 'neu-btn text-[var(--text-secondary)]'
                      }`}
                    >
                      − Erase
                    </button>

                    <div className="flex items-center gap-1 pl-1.5 border-l border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() =>
                          setShapeBuilderFillMode((m) => (m === 'source' ? 'custom' : 'source'))
                        }
                        className={`rounded-lg px-2 py-0.5 text-[10px] cursor-pointer ${
                          shapeBuilderFillMode === 'custom'
                            ? 'neu-inset-sm text-[var(--accent)] font-bold'
                            : 'neu-btn text-[var(--text-secondary)]'
                        }`}
                        title="Toggle between original shape fill or custom swatch fill"
                      >
                        {shapeBuilderFillMode === 'custom' ? 'Swatch Fill' : 'Source Fill'}
                      </button>
                      {shapeBuilderFillMode === 'custom' && (
                        <input
                          type="color"
                          value={shapeBuilderCustomFill}
                          onChange={(e) => setShapeBuilderCustomFill(e.target.value)}
                          className="h-5 w-5 rounded border-0 bg-transparent cursor-pointer"
                          title="Custom Shape Builder fill color"
                        />
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="sb-scope-toggle"
                      onClick={() => {
                        if (shapeBuilderScopeIds) {
                          setShapeBuilderScopeIds(null);
                        } else if (selectedIds.length >= 2) {
                          setShapeBuilderScopeIds(selectedIds);
                        }
                      }}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                        shapeBuilderScopeIds
                          ? 'neu-inset-sm text-[var(--accent)] font-semibold'
                          : 'neu-btn text-[var(--text-secondary)]'
                      }`}
                      title={
                        shapeBuilderScopeIds
                          ? 'Currently focused on selected shapes · Click to include all artboard shapes'
                          : 'Include only selected shapes when 2+ are selected'
                      }
                    >
                      {shapeBuilderScopeIds
                        ? `Focused (${shapeBuilderShapes.length})`
                        : `All (${shapeBuilderShapes.length})`}
                    </button>

                    <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] px-1">
                      {shapeBuilderArrangement.regions.length} regions
                    </span>

                    <button
                      type="button"
                      data-testid="sb-divide-all"
                      disabled={shapeBuilderShapes.length < 2}
                      onClick={handleShapeBuilderDivideAll}
                      className="neu-btn rounded-lg px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                      title="Split all focused shapes into individual selectable pieces"
                    >
                      Divide All
                    </button>
                  </div>
                )}
                {activeTool === 'pen' && (
                  <div className="pointer-events-auto flex items-center gap-1.5 pl-2 border-l border-[var(--border-hairline)] text-[var(--text-primary)]">
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
                      title="Brush Color"
                    />
                    <input
                      type="number"
                      min={1}
                      step="any"
                      aria-label="Brush size custom px"
                      value={brushSize}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n >= 1) setBrushSize(n);
                      }}
                      className="neu-inset-sm w-12 rounded-lg px-1.5 py-0.5 text-right font-mono-tabular text-[10px] font-semibold text-[var(--text-primary)] outline-none"
                    />
                    <input
                      type="range"
                      min={1}
                      max={36}
                      aria-label="Brush size"
                      value={Math.min(36, Math.max(1, brushSize))}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="neu-range w-16"
                      title={`Brush Size: ${brushSize}px`}
                    />
                    <button
                      type="button"
                      onClick={() => setBrushGlow((g) => !g)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] cursor-pointer ${
                        brushGlow ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
                      }`}
                    >
                      Glow
                    </button>
                  </div>
                )}
                {!spacePressed && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditNodesOnCanvas(false);
                      setPendingPreset(null);
                      setActiveTool('select');
                    }}
                    className="pointer-events-auto neu-btn rounded-lg px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Interactive World-Space Artboard Header Labels (Click to focus, Drag to move artboard+contents) */}
          {pages.map((ab) => {
            const sx = (ab.x ?? 0) * camera.zoom + camera.panX;
            const sy = (ab.y ?? 0) * camera.zoom + camera.panY - 24;
            if (sx < -220 || sx > viewportSize.width + 80 || sy < -30 || sy > viewportSize.height + 30) {
              return null;
            }
            const isActive = ab.id === activePageId;
            return (
              <div
                key={`hdr-${ab.id}`}
                style={{left: sx, top: sy}}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setActivePageId(ab.id);
                  const c = fabricRef.current;
                  if (!c) return;
                  const children = c
                    .getObjects()
                    .filter((o) => (o as NamedFabricObject).creovaArtboardId === ab.id)
                    .map((obj) => ({obj, left: obj.left ?? 0, top: obj.top ?? 0}));
                  artboardDragRef.current = {
                    artboardId: ab.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: ab.x ?? 0,
                    origY: ab.y ?? 0,
                    childOrig: children,
                  };
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setRenamingPageId(ab.id);
                  setPageNameDraft(ab.name);
                }}
                className={`absolute z-10 px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-grab active:cursor-grabbing select-none flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'bg-[var(--surface-base)]/85 text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                }`}
                title="Drag to move Artboard & contents"
              >
                <span>{ab.name}</span>
                <span className="font-mono-tabular opacity-75">
                  {ab.width}×{ab.height}
                </span>
              </div>
            );
          })}

          {/* Click-to-Place Shape / Vector Preset Overlay */}
          {(activeTool.startsWith('draw-') || activeTool === 'place-preset') && !spacePressed && (
            <svg
              viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
              className="absolute inset-0 h-full w-full cursor-crosshair z-20 touch-none"
              onPointerDown={(e) => {
                if (!e.isPrimary || isMultiTouchActive() || e.button === 2) return;
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore synthetic pointer events
                }
                const pt = toWorldCoords(e.clientX, e.clientY);
                const isShift = Boolean(e.shiftKey || shiftDownRef.current);
                setDrawBox({
                  startX: pt.x,
                  startY: pt.y,
                  rawX: pt.x,
                  rawY: pt.y,
                  curX: pt.x,
                  curY: pt.y,
                  shiftKey: isShift,
                });
              }}
              onPointerMove={(e) => {
                if (!drawBox || !e.isPrimary || isMultiTouchActive()) return;
                const pt = toWorldCoords(e.clientX, e.clientY);
                const isShift = Boolean(e.shiftKey || shiftDownRef.current);
                const isLinear = activeTool === 'draw-line' || activeTool === 'draw-arrow';
                setDrawBox((prev) => {
                  if (!prev) return null;
                  const cPt = constrainDrawEndpoint(
                    prev.startX,
                    prev.startY,
                    pt.x,
                    pt.y,
                    isShift,
                    isLinear
                  );
                  return {
                    ...prev,
                    rawX: pt.x,
                    rawY: pt.y,
                    curX: cPt.x,
                    curY: cPt.y,
                    shiftKey: isShift,
                  };
                });
              }}
              onPointerUp={(e) => {
                if (!drawBox) return;
                e.stopPropagation();
                try {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
                const pt = toWorldCoords(e.clientX, e.clientY);
                const isShift = Boolean(e.shiftKey || shiftDownRef.current);
                const isLinear = activeTool === 'draw-line' || activeTool === 'draw-arrow';
                const cPt = constrainDrawEndpoint(
                  drawBox.startX,
                  drawBox.startY,
                  pt.x,
                  pt.y,
                  isShift,
                  isLinear
                );
                if (activeTool === 'place-preset' && pendingPreset) {
                  placePresetAtBounds(pendingPreset, drawBox.startX, drawBox.startY, cPt.x, cPt.y);
                } else if (activeTool.startsWith('draw-')) {
                  const kind = activeTool.replace('draw-', '') as DrawShapeKind;
                  createShapeAtBounds(kind, drawBox.startX, drawBox.startY, cPt.x, cPt.y);
                }
                setDrawBox(null);
              }}
            >
              <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
                {drawBox && (() => {
                  const bx = Math.min(drawBox.startX, drawBox.curX);
                  const by = Math.min(drawBox.startY, drawBox.curY);
                  const bw = Math.max(2, Math.abs(drawBox.curX - drawBox.startX));
                  const bh = Math.max(2, Math.abs(drawBox.curY - drawBox.startY));
                  const rad = Math.max(6, Math.min(bw, bh) / 2);
                  const polyStr = (pts: Array<{x: number; y: number}>, ox: number, oy: number) =>
                    pts.map((p) => `${(ox + p.x).toFixed(1)},${(oy + p.y).toFixed(1)}`).join(' ');
                  const dx = drawBox.curX - drawBox.startX;
                  const dy = drawBox.curY - drawBox.startY;
                  const dragLen = Math.hypot(dx, dy);
                  const angleRad = Math.atan2(dy, dx);
                  const headLen = Math.min(24, Math.max(14, dragLen * 0.22));
                  const triPts = fitPolygonPointsToBounds(
                    createRegularPolygonPoints(3, 100),
                    bw,
                    bh
                  );
                  const pentPts = createRegularPolygonPoints(5, rad);
                  const pentW = Math.max(...pentPts.map((p) => p.x));
                  const pentH = Math.max(...pentPts.map((p) => p.y));
                  const hexPts = createRegularPolygonPoints(6, rad);
                  const hexW = Math.max(...hexPts.map((p) => p.x));
                  const hexH = Math.max(...hexPts.map((p) => p.y));
                  const octPts = createRegularPolygonPoints(8, rad);
                  const octW = Math.max(...octPts.map((p) => p.x));
                  const octH = Math.max(...octPts.map((p) => p.y));
                  const diaPts = [
                    {x: bw / 2, y: 0},
                    {x: bw, y: bh / 2},
                    {x: bw / 2, y: bh},
                    {x: 0, y: bh / 2},
                  ];
                  const star5Pts = createStarPoints(5, rad, rad * 0.45);
                  const star5W = Math.max(...star5Pts.map((p) => p.x));
                  const star5H = Math.max(...star5Pts.map((p) => p.y));
                  const star8Pts = createStarPoints(8, rad, rad * 0.58);
                  const star8W = Math.max(...star8Pts.map((p) => p.x));
                  const star8H = Math.max(...star8Pts.map((p) => p.y));
                  const presetScale = Math.max(0.22, Math.max(bw, bh) / 140);
                  const presetOffset = pendingPreset
                    ? getSvgPathOffset(pendingPreset.pathData)
                    : {minX: 0, minY: 0};

                  return (
                    <g>
                      {activeTool !== 'draw-line' && activeTool !== 'draw-arrow' && (
                        <rect
                          x={bx}
                          y={by}
                          width={bw}
                          height={bh}
                          fill="none"
                          stroke="#7EA8FF"
                          strokeDasharray="5 4"
                          strokeWidth={1.5 / camera.zoom}
                          opacity={0.75}
                        />
                      )}

                      {activeTool === 'draw-rect' && (
                        <rect
                          x={bx}
                          y={by}
                          width={bw}
                          height={bh}
                          rx={16}
                          ry={16}
                          fill="rgba(129,116,217,0.34)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-circle' && (
                        <circle
                          cx={bx + bw / 2}
                          cy={by + bh / 2}
                          r={rad}
                          fill="rgba(198,241,223,0.55)"
                          stroke="#343746"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-ellipse' && (
                        <ellipse
                          cx={bx + bw / 2}
                          cy={by + bh / 2}
                          rx={bw / 2}
                          ry={bh / 2}
                          fill="rgba(255,215,194,0.55)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-triangle' && (
                        <polygon
                          points={polyStr(triPts, bx, by)}
                          fill="rgba(255,240,184,0.65)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-pentagon' && (
                        <polygon
                          points={polyStr(pentPts, bx + (bw - pentW) / 2, by + (bh - pentH) / 2)}
                          fill="rgba(216,200,255,0.6)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-polygon' && (
                        <polygon
                          points={polyStr(hexPts, bx + (bw - hexW) / 2, by + (bh - hexH) / 2)}
                          fill="rgba(201,229,255,0.6)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-octagon' && (
                        <polygon
                          points={polyStr(octPts, bx + (bw - octW) / 2, by + (bh - octH) / 2)}
                          fill="rgba(198,241,223,0.6)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-diamond' && (
                        <polygon
                          points={polyStr(diaPts, bx, by)}
                          fill="rgba(255,215,194,0.65)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-star' && (
                        <polygon
                          points={polyStr(star5Pts, bx + (bw - star5W) / 2, by + (bh - star5H) / 2)}
                          fill="rgba(255,208,228,0.65)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-star8' && (
                        <polygon
                          points={polyStr(star8Pts, bx + (bw - star8W) / 2, by + (bh - star8H) / 2)}
                          fill="rgba(216,200,255,0.65)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-arc' && (
                        <path
                          d={buildArcPathData(bw / 2, bh / 2, -90, 180, 0.48)}
                          transform={`translate(${bx}, ${by})`}
                          fill="rgba(129,116,217,0.34)"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-spiral' && (
                        <path
                          d={buildSpiralPathData(rad, 3.25, 0.08)}
                          transform={`translate(${bx + (bw - rad * 2) / 2}, ${by + (bh - rad * 2) / 2})`}
                          fill="none"
                          stroke="#8174D9"
                          strokeWidth={2.5 / camera.zoom}
                        />
                      )}

                      {activeTool === 'draw-polyline' && (
                        <polyline
                          points={`${bx},${by + bh * 0.85} ${bx + bw * 0.32},${by + bh * 0.15} ${bx + bw * 0.66},${by + bh * 0.78} ${bx + bw},${by + bh * 0.1}`}
                          fill="none"
                          stroke="#343746"
                          strokeWidth={3 / camera.zoom}
                          strokeLinecap="round"
                        />
                      )}

                      {activeTool === 'draw-line' && (
                        <g>
                          <line
                            x1={drawBox.startX}
                            y1={drawBox.startY}
                            x2={drawBox.curX}
                            y2={drawBox.curY}
                            stroke="#343746"
                            strokeWidth={4}
                            strokeLinecap="round"
                          />
                          <circle cx={drawBox.startX} cy={drawBox.startY} r={4 / camera.zoom} fill="#8174D9" />
                          <circle cx={drawBox.curX} cy={drawBox.curY} r={4 / camera.zoom} fill="#8174D9" />
                        </g>
                      )}

                      {activeTool === 'draw-arrow' && (
                        <g>
                          <line
                            x1={drawBox.startX}
                            y1={drawBox.startY}
                            x2={drawBox.curX}
                            y2={drawBox.curY}
                            stroke="#343746"
                            strokeWidth={4}
                            strokeLinecap="round"
                          />
                          {dragLen > 6 && (
                            <polygon
                              points={`${drawBox.curX},${drawBox.curY} ${drawBox.curX - headLen * Math.cos(angleRad - 0.45)},${drawBox.curY - headLen * Math.sin(angleRad - 0.45)} ${drawBox.curX - headLen * Math.cos(angleRad + 0.45)},${drawBox.curY - headLen * Math.sin(angleRad + 0.45)}`}
                              fill="#343746"
                            />
                          )}
                        </g>
                      )}

                      {activeTool === 'draw-text' && (
                        <text
                          x={bx + 6}
                          y={by + Math.max(22, Math.round(bh * 0.6))}
                          fontSize={Math.max(18, Math.round(bh * 0.55))}
                          fontFamily="Outfit, sans-serif"
                          fontWeight="700"
                          fill="#343746"
                          opacity={0.75}
                        >
                          CREOVA Studio
                        </text>
                      )}

                      {activeTool === 'place-preset' && pendingPreset && (
                        <g
                          transform={`translate(${bx - presetOffset.minX * presetScale}, ${by - presetOffset.minY * presetScale}) scale(${presetScale})`}
                          opacity={0.78}
                        >
                          <path
                            d={pendingPreset.pathData}
                            fill={pendingPreset.defaultFill}
                            stroke="#8174D9"
                            strokeWidth={2}
                          />
                        </g>
                      )}

                      <g
                        transform={`translate(${drawBox.curX + 12 / camera.zoom}, ${drawBox.curY - 12 / camera.zoom}) scale(${1 / camera.zoom})`}
                      >
                        <rect
                          x={0}
                          y={-14}
                          width={drawBox.shiftKey ? 128 : 96}
                          height={20}
                          rx={6}
                          fill={drawBox.shiftKey ? '#4F46E5' : '#1E293B'}
                          opacity={0.94}
                        />
                        <text
                          x={drawBox.shiftKey ? 64 : 48}
                          y={0}
                          textAnchor="middle"
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                          fill="#FFFFFF"
                        >
                          {activeTool === 'draw-line' || activeTool === 'draw-arrow'
                            ? `${Math.round(dragLen)}px · ${Math.round((angleRad * 180) / Math.PI)}°${drawBox.shiftKey ? ' · 45°' : ''}`
                            : `${Math.round(bw)} × ${Math.round(bh)}${drawBox.shiftKey ? ' · 1:1' : ''}`}
                        </text>
                      </g>
                    </g>
                  );
                })()}
              </g>
            </svg>
          )}

          {/* Zoom Tool Interactive Overlay */}
          {activeTool === 'zoom' && !spacePressed && (
            <div
              className="absolute inset-0 z-20 cursor-zoom-in"
              onClick={(e) => {
                e.stopPropagation();
                const factor = e.altKey ? 0.8 : 1.25;
                zoomAtClientPoint(cameraRef.current.zoom * factor, e.clientX, e.clientY);
              }}
            />
          )}

          {/* Focused Minimal-Region Shape Builder Interactive Overlay */}
          {activeTool === 'shape-builder' && !spacePressed && (
            <svg
              viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
              data-testid="shape-builder-overlay"
              className="absolute inset-0 h-full w-full cursor-crosshair z-20 touch-none"
              onPointerDown={(e) => {
                if (!e.isPrimary || isMultiTouchActive() || e.button === 2) return;
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore synthetic pointer events
                }
                const pt = toWorldCoords(e.clientX, e.clientY);
                setShapeBuilderHoverPt({x: pt.x, y: pt.y, alt: e.altKey});

                if (e.shiftKey && shapeBuilderArrangement.regions.length > 0) {
                  setShapeBuilderMarquee({startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y});
                  setShapeBuilderTouchedRegionIds(findRegionsInMarquee(pt.x, pt.y, pt.x, pt.y));
                  setShapeBuilderPath([]);
                  setShapeBuilderTouchedIds([]);
                  return;
                }

                const hitShape = shapeBuilderShapes.findLast((s) =>
                  isPointInsideShape(s.obj, pt.x, pt.y)
                );
                const initIds = hitShape ? [hitShape.id] : [];
                const hitRegionIds = shapeBuilderArrangement.regions
                  .filter((reg) => isPointInRegionFast(reg, pt.x, pt.y))
                  .map((reg) => reg.id);
                setShapeBuilderPath([pt]);
                setShapeBuilderTouchedIds(initIds);
                setShapeBuilderTouchedRegionIds(hitRegionIds);
              }}
              onPointerMove={(e) => {
                const pt = toWorldCoords(e.clientX, e.clientY);
                setShapeBuilderHoverPt({x: pt.x, y: pt.y, alt: e.altKey});

                if (shapeBuilderMarquee) {
                  setShapeBuilderMarquee((prev) => (prev ? {...prev, curX: pt.x, curY: pt.y} : null));
                  setShapeBuilderTouchedRegionIds(
                    findRegionsInMarquee(
                      shapeBuilderMarquee.startX,
                      shapeBuilderMarquee.startY,
                      pt.x,
                      pt.y
                    )
                  );
                  return;
                }

                if (shapeBuilderPath.length === 0) return;
                const last = shapeBuilderPath[shapeBuilderPath.length - 1];
                const segDist = Math.hypot(pt.x - last.x, pt.y - last.y);
                if (segDist < 3) return;
                setShapeBuilderPath((prev) => [...prev, pt]);
                setShapeBuilderTouchedIds((prev) => collectShapesAlongSegment(last, pt, prev));

                if (shapeBuilderArrangement.regions.length > 0) {
                  const steps = Math.max(1, Math.ceil(segDist / 5));
                  const crossed: string[] = [];
                  for (let s = 0; s <= steps; s += 1) {
                    const sx = last.x + ((pt.x - last.x) * s) / steps;
                    const sy = last.y + ((pt.y - last.y) * s) / steps;
                    for (const reg of shapeBuilderArrangement.regions) {
                      if (!crossed.includes(reg.id) && isPointInRegionFast(reg, sx, sy)) {
                        crossed.push(reg.id);
                      }
                    }
                  }
                  if (crossed.length > 0) {
                    setShapeBuilderTouchedRegionIds((prev) => {
                      const merged = new Set(prev);
                      let changed = false;
                      crossed.forEach((id) => {
                        if (!merged.has(id)) {
                          merged.add(id);
                          changed = true;
                        }
                      });
                      return changed ? Array.from(merged) : prev;
                    });
                  }
                }
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                try {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
                const pt = toWorldCoords(e.clientX, e.clientY);
                const isSubtract = e.altKey || shapeBuilderMode === 'subtract';

                if (shapeBuilderMarquee) {
                  const matchedIds = findRegionsInMarquee(
                    shapeBuilderMarquee.startX,
                    shapeBuilderMarquee.startY,
                    pt.x,
                    pt.y
                  );
                  if (matchedIds.length > 0) {
                    applyShapeBuilderPath([], isSubtract, 20, matchedIds);
                  }
                  setShapeBuilderMarquee(null);
                  setShapeBuilderTouchedRegionIds([]);
                  return;
                }

                if (shapeBuilderPath.length === 0) return;
                const last = shapeBuilderPath[shapeBuilderPath.length - 1];
                const fullPath = [...shapeBuilderPath, pt];
                const finalIds = collectShapesAlongSegment(last, pt, shapeBuilderTouchedIds);
                const totalDist = fullPath.reduce(
                  (acc, p, idx) =>
                    idx === 0
                      ? 0
                      : acc + Math.hypot(p.x - fullPath[idx - 1].x, p.y - fullPath[idx - 1].y),
                  0
                );

                const regionIdsSet = new Set<string>(shapeBuilderTouchedRegionIds);
                if (shapeBuilderArrangement.regions.length > 0) {
                  for (let i = 0; i < fullPath.length; i += 1) {
                    const p1 = fullPath[Math.max(0, i - 1)];
                    const p2 = fullPath[i];
                    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                    const steps = Math.max(1, Math.ceil(dist / 5));
                    for (let s = 0; s <= steps; s += 1) {
                      const sx = p1.x + ((p2.x - p1.x) * s) / steps;
                      const sy = p1.y + ((p2.y - p1.y) * s) / steps;
                      for (const reg of shapeBuilderArrangement.regions) {
                        if (!regionIdsSet.has(reg.id) && isPointInRegionFast(reg, sx, sy)) {
                          regionIdsSet.add(reg.id);
                        }
                      }
                    }
                  }
                }
                applyShapeBuilderPath(
                  finalIds,
                  isSubtract,
                  totalDist,
                  Array.from(regionIdsSet)
                );
                setShapeBuilderPath([]);
                setShapeBuilderTouchedIds([]);
                setShapeBuilderTouchedRegionIds([]);
              }}
              onPointerLeave={() => {
                setShapeBuilderHoverPt(null);
              }}
            >
              <defs>
                <pattern
                  id="creova-sb-mesh"
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(59,130,246,0.28)" strokeWidth="1.1" />
                </pattern>
                <pattern
                  id="creova-sb-mesh-unite"
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="8" height="8" fill="rgba(59,130,246,0.24)" />
                  <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(37,99,235,0.62)" strokeWidth="1.4" />
                  <circle cx="4" cy="4" r="1.1" fill="rgba(37,99,235,0.72)" />
                </pattern>
                <pattern
                  id="creova-sb-mesh-subtract"
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="8" height="8" fill="rgba(239,68,68,0.24)" />
                  <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(220,38,38,0.62)" strokeWidth="1.4" />
                  <circle cx="4" cy="4" r="1.1" fill="rgba(220,38,38,0.72)" />
                </pattern>
                {shapeBuilderScopeIds && shapeBuilderShapes.length >= 2 && (
                  <mask id="creova-sb-focus-mask">
                    <rect
                      x={0}
                      y={0}
                      width={Math.max(1, viewportSize.width)}
                      height={Math.max(1, viewportSize.height)}
                      fill="white"
                    />
                    <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
                      {shapeBuilderShapes.map((shape) => (
                        <path key={`mask-${shape.id}`} d={shape.d} fill="black" />
                      ))}
                    </g>
                  </mask>
                )}
              </defs>

              {shapeBuilderScopeIds && shapeBuilderShapes.length >= 2 && (
                <rect
                  x={0}
                  y={0}
                  width={Math.max(1, viewportSize.width)}
                  height={Math.max(1, viewportSize.height)}
                  fill="rgba(226, 232, 240, 0.56)"
                  mask="url(#creova-sb-focus-mask)"
                />
              )}

              <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
                {/* Hairline outlines (or fallback fill only if < 2 intersecting regions) */}
                {shapeBuilderShapes.map((shape) => {
                  const hasRegions = shapeBuilderArrangement.regions.length > 0;
                  const isTouched = shapeBuilderTouchedIds.includes(shape.id);
                  const isHovered = shapeBuilderHoveredId === shape.id;
                  const active = !hasRegions && (isTouched || isHovered);
                  const isSubtract = Boolean(shapeBuilderHoverPt?.alt) || shapeBuilderMode === 'subtract';
                  return (
                    <path
                      key={shape.id}
                      d={shape.d}
                      data-sb-shape={shape.id}
                      fill={
                        hasRegions
                          ? 'none'
                          : active
                          ? isSubtract
                            ? 'url(#creova-sb-mesh-subtract)'
                            : 'url(#creova-sb-mesh-unite)'
                          : 'url(#creova-sb-mesh)'
                      }
                      stroke={
                        hasRegions
                          ? 'rgba(100,116,139,0.28)'
                          : active
                          ? isSubtract
                            ? '#EF4444'
                            : '#2563EB'
                          : 'rgba(59,130,246,0.5)'
                      }
                      strokeWidth={(hasRegions ? 0.9 : active ? 2 : 1.1) / camera.zoom}
                    />
                  );
                })}

                {/* Focused Minimal Planar Region Mesh */}
                {shapeBuilderArrangement.regions.map((reg) => {
                  const isRegTouched = shapeBuilderTouchedRegionIds.includes(reg.id);
                  const isRegHovered = Boolean(
                    shapeBuilderHoverPt &&
                      isPointInRegionFast(reg, shapeBuilderHoverPt.x, shapeBuilderHoverPt.y)
                  );
                  const isHighlighted = isRegTouched || isRegHovered;
                  const isSubtract =
                    Boolean(shapeBuilderHoverPt?.alt) || shapeBuilderMode === 'subtract';
                  return (
                    <path
                      key={reg.id}
                      d={reg.d}
                      data-sb-region={reg.id}
                      data-sb-active={isHighlighted ? 'true' : undefined}
                      fill={
                        isHighlighted
                          ? isSubtract
                            ? 'url(#creova-sb-mesh-subtract)'
                            : 'url(#creova-sb-mesh-unite)'
                          : 'rgba(255,255,255,0.06)'
                      }
                      stroke={
                        isHighlighted
                          ? isSubtract
                            ? '#EF4444'
                            : '#2563EB'
                          : 'rgba(129,116,217,0.42)'
                      }
                      strokeWidth={(isHighlighted ? 2.4 : 1.0) / camera.zoom}
                    />
                  );
                })}

                {shapeBuilderMarquee && (
                  <rect
                    x={Math.min(shapeBuilderMarquee.startX, shapeBuilderMarquee.curX)}
                    y={Math.min(shapeBuilderMarquee.startY, shapeBuilderMarquee.curY)}
                    width={Math.abs(shapeBuilderMarquee.curX - shapeBuilderMarquee.startX)}
                    height={Math.abs(shapeBuilderMarquee.curY - shapeBuilderMarquee.startY)}
                    fill={
                      shapeBuilderHoverPt?.alt || shapeBuilderMode === 'subtract'
                        ? 'rgba(239,68,68,0.12)'
                        : 'rgba(37,99,235,0.12)'
                    }
                    stroke={
                      shapeBuilderHoverPt?.alt || shapeBuilderMode === 'subtract'
                        ? '#EF4444'
                        : '#2563EB'
                    }
                    strokeWidth={1.6 / camera.zoom}
                    strokeDasharray="5 4"
                  />
                )}

                {shapeBuilderPath.length > 1 && (
                  <polyline
                    points={shapeBuilderPath.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                    fill="none"
                    stroke={
                      shapeBuilderHoverPt?.alt || shapeBuilderMode === 'subtract'
                        ? '#EF4444'
                        : '#2563EB'
                    }
                    strokeWidth={3.5 / camera.zoom}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="6 4"
                  />
                )}

                {shapeBuilderHoverPt && (
                  <g
                    transform={`translate(${shapeBuilderHoverPt.x + 14 / camera.zoom}, ${shapeBuilderHoverPt.y - 14 / camera.zoom}) scale(${1 / camera.zoom})`}
                    className="pointer-events-none"
                  >
                    <circle
                      cx={0}
                      cy={0}
                      r={8}
                      fill={
                        shapeBuilderHoverPt.alt || shapeBuilderMode === 'subtract'
                          ? '#EF4444'
                          : '#2563EB'
                      }
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {shapeBuilderHoverPt.alt || shapeBuilderMode === 'subtract' ? '−' : '+'}
                    </text>
                  </g>
                )}
              </g>
            </svg>
          )}

          {/* True Illustrator Cubic Bezier Pen Tool Overlay (with Alt+Drag Break Handle & Open Path Continue) */}
          {activeTool === 'bezier' && !spacePressed && (
            <svg
              viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
              className="absolute inset-0 h-full w-full cursor-crosshair z-20 touch-none"
              onPointerDown={(e) => {
                if (!e.isPrimary || isMultiTouchActive() || e.button === 2) return;
                e.stopPropagation();
                const pt = toWorldCoords(e.clientX, e.clientY);

                // Continue an open selected Path when clicking near its last endpoint
                if (bezierAnchors.length === 0 && selectedObject?.type === 'path') {
                  const openPath = selectedObject as Path;
                  const subs = parsePathToSubpaths(openPath);
                  const sp = subs[0];
                  if (sp && !sp.closed && sp.anchors.length >= 2) {
                    const lastA = sp.anchors[sp.anchors.length - 1];
                    const mat = openPath.calcTransformMatrix();
                    const off = openPath.pathOffset ?? {x: 0, y: 0};
                    const wEnd = util.transformPoint(new Point(lastA.x - off.x, lastA.y - off.y), mat);
                    if (Math.hypot(pt.x - wEnd.x, pt.y - wEnd.y) < 18 / camera.zoom) {
                      const existingWorldAnchors: BezierAnchor[] = sp.anchors.map((a) => {
                        const wa = util.transformPoint(new Point(a.x - off.x, a.y - off.y), mat);
                        const wi =
                          a.inX !== undefined && a.inY !== undefined
                            ? util.transformPoint(new Point(a.inX - off.x, a.inY - off.y), mat)
                            : undefined;
                        const wo =
                          a.outX !== undefined && a.outY !== undefined
                            ? util.transformPoint(new Point(a.outX - off.x, a.outY - off.y), mat)
                            : undefined;
                        return {x: wa.x, y: wa.y, inX: wi?.x, inY: wi?.y, outX: wo?.x, outY: wo?.y};
                      });
                      fabricRef.current?.remove(openPath);
                      fabricRef.current?.discardActiveObject();
                      setBezierAnchors(existingWorldAnchors);
                      setBezierDragIdx(existingWorldAnchors.length - 1);
                      return;
                    }
                  }
                }

                if (bezierAnchors.length >= 3) {
                  const first = bezierAnchors[0];
                  if (Math.hypot(pt.x - first.x, pt.y - first.y) < 16 / camera.zoom) {
                    commitBezierPath(true);
                    return;
                  }
                }
                const nextIdx = bezierAnchors.length;
                setBezierAnchors((prev) => [...prev, {x: pt.x, y: pt.y}]);
                setBezierDragIdx(nextIdx);
              }}
              onPointerMove={(e) => {
                const pt = toWorldCoords(e.clientX, e.clientY);
                setBezierHover(pt);
                if (bezierDragIdx !== null) {
                  setBezierAnchors((prev) =>
                    prev.map((a, idx) => {
                      if (idx !== bezierDragIdx) return a;
                      if (e.altKey) {
                        // Break outgoing handle independently without mirroring incoming handle
                        return {
                          ...a,
                          outX: pt.x,
                          outY: pt.y,
                        };
                      }
                      return {
                        ...a,
                        outX: pt.x,
                        outY: pt.y,
                        inX: 2 * a.x - pt.x,
                        inY: 2 * a.y - pt.y,
                      };
                    })
                  );
                }
              }}
              onPointerUp={() => setBezierDragIdx(null)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                commitBezierPath(false);
              }}
            >
              <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
                {bezierAnchors.length > 0 && (
                  <path
                    d={buildCubicSvgPath(bezierAnchors, false)}
                    fill="none"
                    stroke="#8174D9"
                    strokeWidth={3 / camera.zoom}
                  />
                )}
                {bezierAnchors.length > 0 && bezierHover && bezierDragIdx === null && (
                  <line
                    x1={bezierAnchors[bezierAnchors.length - 1].outX ?? bezierAnchors[bezierAnchors.length - 1].x}
                    y1={bezierAnchors[bezierAnchors.length - 1].outY ?? bezierAnchors[bezierAnchors.length - 1].y}
                    x2={bezierHover.x}
                    y2={bezierHover.y}
                    stroke="#8174D9"
                    strokeDasharray="6 6"
                    strokeWidth={2 / camera.zoom}
                  />
                )}
                {bezierAnchors.map((a, idx) => (
                  <g key={idx}>
                    {a.outX !== undefined && a.outY !== undefined && (
                      <>
                        <line
                          x1={a.inX ?? a.x}
                          y1={a.inY ?? a.y}
                          x2={a.outX}
                          y2={a.outY}
                          stroke="#EC4899"
                          strokeWidth={1.5 / camera.zoom}
                        />
                        <circle cx={a.outX} cy={a.outY} r={4.5 / camera.zoom} fill="#EC4899" stroke="#FFFFFF" strokeWidth={1.5 / camera.zoom} />
                        {a.inX !== undefined && a.inY !== undefined && (
                          <circle cx={a.inX} cy={a.inY} r={4.5 / camera.zoom} fill="#06B6D4" stroke="#FFFFFF" strokeWidth={1.5 / camera.zoom} />
                        )}
                      </>
                    )}
                    <rect
                      x={a.x - (idx === 0 ? 6 : 4.5) / camera.zoom}
                      y={a.y - (idx === 0 ? 6 : 4.5) / camera.zoom}
                      width={(idx === 0 ? 12 : 9) / camera.zoom}
                      height={(idx === 0 ? 12 : 9) / camera.zoom}
                      rx={idx === 0 ? 6 / camera.zoom : 2 / camera.zoom}
                      fill={idx === 0 ? '#10B981' : '#FFFFFF'}
                      stroke="#8174D9"
                      strokeWidth={2.5 / camera.zoom}
                    />
                  </g>
                ))}
              </g>
            </svg>
          )}

          {/* Curvature Tool Interactive Overlay */}
          {activeTool === 'curvature' && !spacePressed && (
            <svg
              viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
              className="absolute inset-0 h-full w-full cursor-crosshair z-20 touch-none"
              onPointerMove={(e) => setBezierHover(toWorldCoords(e.clientX, e.clientY))}
              onClick={(e) => {
                if (isMultiTouchActive()) return;
                e.stopPropagation();
                const pt = toWorldCoords(e.clientX, e.clientY);
                if (curvaturePoints.length >= 3) {
                  const first = curvaturePoints[0];
                  if (Math.hypot(pt.x - first.x, pt.y - first.y) < 16 / camera.zoom) {
                    commitCurvaturePath(true);
                    return;
                  }
                }
                setCurvaturePoints((prev) => [...prev, pt]);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                commitCurvaturePath(false);
              }}
            >
              <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
                {curvaturePoints.length > 0 && (
                  <path
                    d={buildSmoothCurvaturePath(
                      bezierHover ? [...curvaturePoints, bezierHover] : curvaturePoints,
                      false
                    )}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth={3 / camera.zoom}
                  />
                )}
                {curvaturePoints.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r={(idx === 0 ? 7 : 5) / camera.zoom}
                    fill={idx === 0 ? '#10B981' : '#FFFFFF'}
                    stroke="#8174D9"
                    strokeWidth={2.5 / camera.zoom}
                  />
                ))}
              </g>
            </svg>
          )}

          {/* Direct Node Selection & Handle Manipulation Overlay (Tool 'A' or 'Edit Nodes') */}
          {(editNodesOnCanvas || activeTool === 'node-select') &&
            selectedObject?.type === 'path' &&
            !spacePressed && (
              <DirectNodeOverlay
                pathObj={selectedObject as Path}
                camera={camera}
                viewportSize={viewportSize}
                toWorldCoords={toWorldCoords}
                selectedAnchorRefs={selectedAnchorRefs}
                onSelectAnchorRefs={setSelectedAnchorRefs}
                onReplaceSubpaths={replaceActiveSubpaths}
                stayInNodeMode={editNodesOnCanvas}
                onSelectObjectAtWorldPt={(wx, wy) => {
                  const hit = findTopShapeAtPoint(wx, wy);
                  const c = fabricRef.current;
                  if (!c) return;
                  if (hit && hit.type === 'path') {
                    c.setActiveObject(hit);
                    c.requestRenderAll();
                  } else {
                    setSelectedAnchorRefs([]);
                  }
                }}
              />
            )}

          {/* Interactive On-Canvas Gradient Handle Overlay */}
          {showGradientHandles && selectedObject && !spacePressed && !editNodesOnCanvas && (
            <GradientCanvasHandleOverlay
              selectedObject={selectedObject}
              camera={camera}
              viewportSize={viewportSize}
              toWorldCoords={toWorldCoords}
              onUpdateGradientCoords={(coords, commit) => {
                const grad = selectedObject.fill;
                if (!grad || typeof grad === 'string' || !('coords' in grad)) return;
                grad.coords = {...grad.coords, ...coords};
                selectedObject.set('dirty', true);
                fabricRef.current?.requestRenderAll();
                if (commit) {
                  setInspectorRevision((r) => r + 1);
                  pushHistorySnapshot('Adjust Gradient');
                }
              }}
            />
          )}

          {/* Live On-Canvas Corner Radius Handles (Click/Shift+Click to Multi-Select, Drag to Curve) */}
          {liveCornerHandles.length > 0 && (
            <svg
              viewBox={`0 0 ${Math.max(1, viewportSize.width)} ${Math.max(1, viewportSize.height)}`}
              data-testid="live-corner-handles-overlay"
              className="absolute inset-0 h-full w-full pointer-events-none z-[25]"
            >
              <g transform={`translate(${camera.panX}, ${camera.panY}) scale(${camera.zoom})`}>
                {liveCornerHandles.map((h) => {
                  const isCornerSelected = selectedCornerIndices.includes(h.index);
                  const isFocused =
                    isCornerSelected ||
                    hoveredCornerIndex === h.index ||
                    cornerDragHud?.handleIndex === h.index;
                  const dotR = (isFocused ? 5.5 : 4.5) / camera.zoom;
                  return (
                    <g key={h.index}>
                      {isFocused && (
                        <>
                          <line
                            x1={h.worldVertex.x}
                            y1={h.worldVertex.y}
                            x2={h.worldHandlePos.x}
                            y2={h.worldHandlePos.y}
                            stroke="#EC4899"
                            strokeWidth={1.5 / camera.zoom}
                            strokeDasharray="3 3"
                          />
                          <circle
                            cx={h.worldVertex.x}
                            cy={h.worldVertex.y}
                            r={(isCornerSelected ? 8 : 6.5) / camera.zoom}
                            fill={isCornerSelected ? 'rgba(236,72,153,0.28)' : 'rgba(236,72,153,0.18)'}
                            stroke="#EC4899"
                            strokeWidth={(isCornerSelected ? 2 : 1.5) / camera.zoom}
                          />
                        </>
                      )}
                      {isCornerSelected && (
                        <circle
                          cx={h.worldHandlePos.x}
                          cy={h.worldHandlePos.y}
                          r={8.5 / camera.zoom}
                          fill="none"
                          stroke="#EC4899"
                          strokeWidth={1.6 / camera.zoom}
                        />
                      )}
                      <g
                        className="pointer-events-auto cursor-pointer touch-none"
                        onMouseDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onMouseEnter={() => setHoveredCornerIndex(h.index)}
                        onMouseLeave={() => {
                          if (!cornerDragHud) setHoveredCornerIndex(null);
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          try {
                            e.currentTarget.setPointerCapture?.(e.pointerId);
                          } catch {
                            // Ignore synthetic event environments without pointer capture
                          }
                          const active = fabricRef.current?.getActiveObject();
                          if (!active) return;
                          const info = getShapeCornerInfo(active);
                          if (!info.supported) return;

                          const startClient = {x: e.clientX, y: e.clientY};
                          const startWorld = toWorldCoords(e.clientX, e.clientY);
                          let hasDragged = false;

                          const altIndividual =
                            e.altKey || info.config.mode === 'individual';
                          const startRadii = [...info.config.radii];
                          const startR = startRadii[h.index] ?? info.config.uniformRadius;
                          let latestConfig: CornerConfig = {...info.config, radii: startRadii};

                          const isAdditive = e.shiftKey || cornerMultiSelectMode;
                          const activeMultiSet = isAdditive
                            ? selectedCornerIndices.includes(h.index)
                              ? selectedCornerIndices
                              : [...selectedCornerIndices, h.index].sort((a, b) => a - b)
                            : selectedCornerIndices.length > 0
                            ? selectedCornerIndices.includes(h.index)
                              ? selectedCornerIndices
                              : [h.index]
                            : [];

                          setHoveredCornerIndex(h.index);
                          setCornerDragHud({
                            handleIndex: h.index,
                            label:
                              activeMultiSet.length > 0
                                ? `${activeMultiSet.length} Corner${activeMultiSet.length > 1 ? 's' : ''}`
                                : altIndividual
                                ? h.label
                                : 'All Corners',
                            radius: startR,
                            screenX: e.clientX,
                            screenY: e.clientY,
                          });

                          const onMove = (me: PointerEvent) => {
                            if (
                              !hasDragged &&
                              Math.hypot(me.clientX - startClient.x, me.clientY - startClient.y) >= 3
                            ) {
                              hasDragged = true;
                              isCornerDraggingRef.current = true;
                              setIsCornerDragging(true);
                            }
                            if (!hasDragged) return;

                            const curWorld = toWorldCoords(me.clientX, me.clientY);
                            const dxW = curWorld.x - startWorld.x;
                            const dyW = curWorld.y - startWorld.y;
                            const projLocal =
                              (dxW * h.worldBisector.x + dyW * h.worldBisector.y) /
                              Math.max(0.1, h.worldScale);
                            const maxSafe = Math.max(h.maxRadius * 1.5, startR + 12);
                            const nextR = Math.max(0, Math.min(maxSafe, Math.round(startR + projLocal)));
                            const delta = nextR - startR;

                            if (activeMultiSet.length > 0) {
                              latestConfig = applyDeltaToSelectedCorners(
                                {...info, config: {...info.config, radii: startRadii}},
                                activeMultiSet,
                                delta
                              );
                            } else {
                              const useIndividual =
                                me.altKey || info.config.mode === 'individual';
                              if (useIndividual) {
                                const nextRadii = [...startRadii];
                                nextRadii[h.index] = nextR;
                                latestConfig = {
                                  ...info.config,
                                  mode: 'individual',
                                  radii: nextRadii,
                                };
                              } else {
                                latestConfig = {
                                  ...info.config,
                                  mode: 'uniform',
                                  uniformRadius: nextR,
                                  radii: startRadii.map(() => nextR),
                                };
                              }
                            }
                            handleApplyCornerConfig(latestConfig, false);
                            setCornerDragHud({
                              handleIndex: h.index,
                              label:
                                activeMultiSet.length > 0
                                  ? `${activeMultiSet.length} Selected`
                                  : me.altKey || info.config.mode === 'individual'
                                  ? h.label
                                  : 'All Corners',
                              radius: nextR,
                              screenX: me.clientX,
                              screenY: me.clientY,
                            });
                          };

                          const onUp = (upEvt: PointerEvent) => {
                            window.removeEventListener('pointermove', onMove);
                            window.removeEventListener('pointerup', onUp);
                            window.removeEventListener('pointercancel', onUp);
                            isCornerDraggingRef.current = false;
                            setIsCornerDragging(false);
                            setCornerDragHud(null);
                            setHoveredCornerIndex(null);
                            if (!hasDragged) {
                              setSelectedCornerIndices((cur) =>
                                toggleCornerSelection(
                                  cur,
                                  h.index,
                                  upEvt.shiftKey || cornerMultiSelectMode,
                                  info.cornerCount
                                )
                              );
                            } else {
                              if (activeMultiSet.length > 0) {
                                setSelectedCornerIndices(activeMultiSet);
                              }
                              handleApplyCornerConfig(latestConfig, true);
                            }
                          };

                          window.addEventListener('pointermove', onMove);
                          window.addEventListener('pointerup', onUp);
                          window.addEventListener('pointercancel', onUp);
                        }}
                      >
                        <circle
                          cx={h.worldHandlePos.x}
                          cy={h.worldHandlePos.y}
                          r={
                            (editNodesOnCanvas || activeTool === 'node-select' ? 10 : 15) /
                            camera.zoom
                          }
                          fill="transparent"
                        />
                        <circle
                          cx={h.worldHandlePos.x}
                          cy={h.worldHandlePos.y}
                          r={dotR}
                          data-testid={`live-corner-handle-${h.index}`}
                          data-corner-selected={isCornerSelected ? 'true' : 'false'}
                          fill={isCornerSelected ? '#EC4899' : isFocused ? '#EC4899' : '#FFFFFF'}
                          stroke={isFocused ? '#FFFFFF' : '#8174D9'}
                          strokeWidth={2 / camera.zoom}
                        />
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {liveCornerHandles.length > 0 &&
            (selectedCornerIndices.length > 0 ||
              cornerMultiSelectMode ||
              activeTool === 'node-select') && (
              <div
                data-testid="canvas-corner-hud"
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[28] flex flex-wrap items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-1.5 text-[11px] text-[#343746] shadow-[0_10px_28px_rgba(30,41,59,0.16)] border border-[#E2E6EF] backdrop-blur-md"
              >
                <span className="font-semibold text-[#EC4899] px-1">
                  {selectedCornerIndices.length > 0
                    ? `${selectedCornerIndices.length} Corner${selectedCornerIndices.length > 1 ? 's' : ''} Selected`
                    : 'Click corners to target'}
                </span>
                <button
                  type="button"
                  data-testid="corner-multiselect-toggle"
                  onClick={() => setCornerMultiSelectMode((v) => !v)}
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold transition ${
                    cornerMultiSelectMode
                      ? 'bg-[#EC4899] text-white shadow-sm'
                      : 'bg-[#EEF0F5] text-[#475569] hover:bg-[#FCE7F3] hover:text-[#BE185D]'
                  }`}
                >
                  Multi-Select {cornerMultiSelectMode ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  data-testid="corner-select-all-btn"
                  onClick={() =>
                    setSelectedCornerIndices(liveCornerHandles.map((lh) => lh.index))
                  }
                  className="rounded-lg bg-[#EEF0F5] px-2 py-0.5 text-[10px] font-semibold text-[#475569] hover:bg-[#E0E7FF] hover:text-[#4F46E5]"
                >
                  All
                </button>
                {liveCornerHandles.length === 4 && (
                  <button
                    type="button"
                    data-testid="corner-select-diag-btn"
                    onClick={() => setSelectedCornerIndices([0, 2])}
                    className="rounded-lg bg-[#EEF0F5] px-2 py-0.5 text-[10px] font-semibold text-[#475569] hover:bg-[#E0E7FF] hover:text-[#4F46E5]"
                  >
                    Diag
                  </button>
                )}
                {(selectedCornerIndices.length > 0 || cornerMultiSelectMode) && (
                  <button
                    type="button"
                    data-testid="corner-select-clear-btn"
                    onClick={() => {
                      setSelectedCornerIndices([]);
                      setCornerMultiSelectMode(false);
                    }}
                    className="rounded-lg bg-[#EEF0F5] px-2 py-0.5 text-[10px] font-semibold text-[#64748B] hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                  >
                    Clear
                  </button>
                )}
                <span className="hidden sm:inline text-[10px] text-[#8E95A9] pl-1">
                  Drag any selected handle to curve
                </span>
              </div>
            )}

          {cornerDragHud && (
            <div
              style={{
                left: cornerDragHud.screenX + 14,
                top: cornerDragHud.screenY - 32,
              }}
              className="fixed z-50 pointer-events-none rounded-lg bg-[#1E293B] px-2.5 py-1 text-[10px] font-mono-tabular font-semibold text-white shadow-lg"
            >
              {cornerDragHud.label} · {cornerDragHud.radius}px
            </div>
          )}

          {/* Interactive Minimap (Bottom-Right Corner) */}
          <div className="absolute bottom-3 right-3 z-20">
            <CanvasMinimap
              artboards={pages}
              activeArtboardId={activePageId}
              objectBounds={objectBoundsList}
              camera={camera}
              viewportSize={viewportSize}
              onPanToWorldPoint={(wx, wy) => {
                applyCameraImmediate({
                  zoom: cameraRef.current.zoom,
                  panX: viewportSize.width / 2 - wx * cameraRef.current.zoom,
                  panY: viewportSize.height / 2 - wy * cameraRef.current.zoom,
                });
              }}
            />
          </div>
        </div>

        {/* Right Inspector & Layers Panel (inline on >=1280px, slide-over drawer on tablet/mobile) */}
        {rightPanelOpen && (
          <>
            <div
              className="xl:hidden absolute inset-0 z-20 rounded-3xl bg-black/15"
              onClick={() => setRightPanelOpen(false)}
            />
            <aside
              data-testid="canvas-inspector-drawer"
              className="absolute inset-x-0 bottom-0 top-auto h-[62dvh] max-h-[82dvh] rounded-t-3xl rounded-b-none sm:inset-y-0 sm:left-auto sm:right-0 sm:h-auto sm:max-h-none sm:w-[330px] sm:max-w-[92%] sm:rounded-3xl z-40 shadow-2xl xl:static xl:w-80 xl:shadow-none xl:z-auto flex neu-surface p-3.5 xl:p-4 flex-col gap-3.5 overflow-y-auto no-scrollbar shrink-0"
            >
              <div className="flex items-center gap-2">
                <div className="neu-inset-sm grid grid-cols-2 gap-1 rounded-2xl p-1 flex-1">
                  <button
                    type="button"
                    onClick={() => setRightTab('inspector')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-semibold cursor-pointer ${
                      rightTab === 'inspector' ? 'neu-surface-sm text-[var(--accent)]' : ''
                    }`}
                    title="Properties"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Props</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('layers')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-semibold cursor-pointer ${
                      rightTab === 'layers' ? 'neu-surface-sm text-[var(--accent)]' : ''
                    }`}
                    title="Layers"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Layers</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setRightPanelOpen(false)}
                  className="xl:hidden neu-btn rounded-xl p-2 cursor-pointer"
                  aria-label="Close inspector drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

            {rightTab === 'inspector' && (
              <CanvasInspectorPanel
                selectedObject={selectedObject}
                multiCount={selectedIds.length}
                activeArtboard={activeArtboard}
                artboardsCount={pages.length}
                canvasWidth={canvasWidth}
                canvasHeight={canvasHeight}
                canvasBackground={canvasBackground}
                showGrid={settings.showGrid}
                snapConfig={snapConfig}
                showMargins={showMargins}
                workspaceBg={workspaceBg}
                guidesCount={guides.length}
                editNodesOnCanvas={editNodesOnCanvas}
                tokens={tokens}
                onUpdateObject={updateSelectedObjectProps}
                onUpdateCanvasDoc={updateCanvasDocumentProps}
                onAddArtboard={(preset) => void handleAddArtboard(preset)}
                onDuplicateArtboard={() => void handleDuplicateArtboard()}
                onDeleteArtboard={() => {
                  if (activeArtboard) void handleDeleteArtboard(activeArtboard.id);
                }}
                onToggleGrid={() => updateSettings({showGrid: !settings.showGrid})}
                onUpdateSnapConfig={(patch) => setSnapConfig((prev) => ({...prev, ...patch}))}
                onUpdateWorkspaceBg={setWorkspaceBg}
                onClearGuides={() => {
                  setGuides([]);
                  void persistCurrentDocument('Clear Guides', pagesRef.current, activePageId, []);
                }}
                onToggleMargins={() => setShowMargins((m) => !m)}
                onToggleEditNodesOnCanvas={() => setEditNodesOnCanvas((v) => !v)}
                onAlign={handleAlign}
                onFlip={handleFlip}
                onZOrder={handleZOrder}
                onApplyAutoLayout={handleApplyAutoLayout}
                onConvertToPath={handleConvertToPath}
                onUpdateNode={handleUpdateNode}
                onToggleNodeCurve={handleToggleNodeCurve}
                onAddNode={handleAddNode}
                onSplitPath={handleSplitPath}
                onBooleanOp={handleBooleanOp}
                onExtendedBooleanOp={handleExtendedBooleanOp}
                onCombineCompound={handleCombineCompound}
                onSeparateCompound={handleSeparateCompound}
                selectedAnchorRefs={selectedAnchorRefs}
                onSetNodesMode={handleSetNodesMode}
                onDeleteSelectedNodes={handleDeleteSelectedNodes}
                onBreakAtNode={handleBreakAtNode}
                onJoinEndpoints={handleJoinEndpoints}
                onReversePath={handleReversePath}
                onAlignNodes={handleAlignNodes}
                onOffsetPath={handleOffsetPath}
                onSimplifyPath={handleSimplifyPath}
                onSmoothPath={handleSmoothPath}
                onExpandStroke={handleExpandStroke}
                onExpandAppearance={handleExpandAppearance}
                onUpdatePrimitive={handleUpdatePrimitive}
                showGradientHandles={showGradientHandles}
                onToggleGradientHandles={() => setShowGradientHandles((v) => !v)}
                onApplyImageAdjustments={handleApplyImageAdjustments}
                onCreateBlend={(steps) => void handleCreateBlend(steps)}
                onMakeClippingMask={() => void handleMakeClippingMask()}
                onReleaseClippingMask={handleReleaseClippingMask}
                onToggleTextOnPath={handleToggleTextOnPath}
                onTouchTypeStyle={handleTouchTypeStyle}
                onApplyCornerConfig={handleApplyCornerConfig}
                selectedCornerIndices={selectedCornerIndices}
                onSelectCornerIndices={setSelectedCornerIndices}
                hoveredCornerIndex={hoveredCornerIndex}
                onHoverCornerIndex={setHoveredCornerIndex}
                revision={inspectorRevision}
              />
            )}

            {rightTab === 'layers' && (
              <CanvasLayersPanel
                layers={layers}
                artboards={pages}
                activeArtboardId={activePageId}
                selectedIds={selectedIds}
                onSelectArtboard={selectAndFocusArtboard}
                onSelectLayer={(obj) => {
                  releaseDeepSelectionGroup();
                  fabricRef.current?.setActiveObject(obj);
                  fabricRef.current?.requestRenderAll();
                }}
                onSelectNestedChild={selectDeepChild}
                onToggleVisibility={(obj) => {
                  obj.set('visible', obj.visible === false);
                  fabricRef.current?.requestRenderAll();
                  scheduleSpatialAndLayersSync();
                  pushHistorySnapshot('Toggle Layer Visibility');
                }}
                onToggleLock={(obj) => {
                  const willLock = obj.selectable !== false;
                  obj.set({
                    selectable: !willLock,
                    evented: !willLock,
                    lockMovementX: willLock,
                    lockMovementY: willLock,
                  });
                  if (willLock && fabricRef.current?.getActiveObject() === obj) {
                    fabricRef.current?.discardActiveObject();
                  }
                  fabricRef.current?.requestRenderAll();
                  scheduleSpatialAndLayersSync();
                }}
                onRenameLayer={(obj, newName) => {
                  (obj as NamedFabricObject).creovaName = newName;
                  scheduleSpatialAndLayersSync();
                }}
                onMoveLayer={(obj, dir) => {
                  if (dir === 'up') fabricRef.current?.bringObjectForward(obj);
                  else fabricRef.current?.sendObjectBackwards(obj);
                  fabricRef.current?.requestRenderAll();
                  scheduleSpatialAndLayersSync();
                  pushHistorySnapshot('Reorder Layer');
                }}
                onReorderLayer={(fromIdx, toIdx) => {
                  const c = fabricRef.current;
                  if (!c) return;
                  const objs = c.getObjects();
                  const target = objs[fromIdx];
                  if (target) {
                    c.moveObjectTo(target, toIdx);
                    c.requestRenderAll();
                    scheduleSpatialAndLayersSync();
                    pushHistorySnapshot('Drag Reorder Layer');
                  }
                }}
                onDuplicateLayer={async (obj) => {
                  const cloned = await obj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
                  assignFreshObjectIds(cloned);
                  cloned.set({left: (obj.left ?? 0) + 20, top: (obj.top ?? 0) + 20});
                  ensureMetadata(cloned, `${obj.type} copy`);
                  fabricRef.current?.add(cloned);
                  fabricRef.current?.setActiveObject(cloned);
                  fabricRef.current?.requestRenderAll();
                }}
                onDeleteLayer={(obj) => {
                  fabricRef.current?.remove(obj);
                  fabricRef.current?.requestRenderAll();
                }}
                onGroupSelected={handleGroupSelected}
                onUngroupSelected={handleUngroupSelected}
              />
            )}
          </aside>
          </>
        )}
      </div>

      {/* Bottom Bar */}
      <footer className="neu-surface-sm rounded-2xl px-2 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between gap-1.5 sm:gap-3 shrink-0">
        <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setLeftPanelOpen((v) => !v)}
            className="neu-btn rounded-xl p-1.5 shrink-0 cursor-pointer"
            title="Toggle tools panel"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => updateSettings({showGrid: !settings.showGrid})}
            className={`rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
              settings.showGrid ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRulers((r) => !r)}
            className={`rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
              showRulers ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            <span>Rulers</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMargins((m) => !m)}
            className={`rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
              showMargins ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
            }`}
            title="Toggle 36px print bleed / safe margins"
          >
            <Frame className="h-3.5 w-3.5" />
            <span>Margins</span>
          </button>
          <button
            type="button"
            onClick={() => setSnapConfig((s) => ({...s, enabled: !s.enabled}))}
            className={`rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
              snapConfig.enabled ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
            }`}
            title="Toggle Smart Snapping"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Snap</span>
          </button>
          <button
            type="button"
            onClick={() => void openVersionHistory()}
            className="neu-btn rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
            title="Document version history"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">History</span>
          </button>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="neu-btn rounded-xl p-1.5 shrink-0 cursor-pointer"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
          >
            <Keyboard className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightPanelOpen((v) => !v)}
            className="inline-flex neu-btn rounded-xl p-1.5 shrink-0 cursor-pointer"
            title="Toggle inspector panel"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>

          {/* Zoom + Preset Switcher (inside scrollable left-mid group on mobile) */}
          <div className="flex items-center gap-1 sm:gap-2 relative shrink-0 pl-1 sm:ml-auto">
            <button
              type="button"
              onClick={() => zoomAtClientPoint(cameraRef.current.zoom / 1.2)}
              className="neu-btn rounded-xl p-1.5 cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomMenuOpen((v) => !v);
              }}
              data-testid="canvas-zoom-indicator"
              className="neu-inset-sm rounded-xl px-2 sm:px-2.5 py-1 font-mono-tabular text-xs font-semibold w-14 sm:w-16 text-center cursor-pointer hover:text-[var(--accent)]"
              title="Zoom presets & Fit options"
            >
              {Math.round(camera.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => zoomAtClientPoint(cameraRef.current.zoom * 1.2)}
              className="neu-btn rounded-xl p-1.5 cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>

            {zoomMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 neu-surface rounded-2xl p-2 w-48 space-y-1 shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    fitArtboardToViewport();
                    setZoomMenuOpen(false);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer flex justify-between"
                >
                  <span>Fit Artboard</span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Shift+1</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fitAllArtboardsToViewport();
                    setZoomMenuOpen(false);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer flex justify-between"
                >
                  <span>Fit All</span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Ctrl+1</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fitSelectionToViewport();
                    setZoomMenuOpen(false);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer flex justify-between"
                >
                  <span>Fit Selection</span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Ctrl+2</span>
                </button>
                <div className="border-t border-[var(--border-hairline)] my-1" />
                {[0.5, 1, 2].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => {
                      zoomAtClientPoint(z);
                      setZoomMenuOpen(false);
                    }}
                    className="w-full text-left rounded-xl px-3 py-1 text-xs hover:bg-[var(--accent-soft)] cursor-pointer flex justify-between"
                  >
                    <span>{Math.round(z * 100)}%</span>
                    {z === 1 && (
                      <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Ctrl+0</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              void persistCurrentDocument('Manual Save').then(() =>
                addToast({type: 'success', title: 'Saved locally'})
              )
            }
            className="neu-btn flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
        </div>
      </footer>

      {/* Right-Click Context Menu (with Quick Selection Actions) */}
      {contextMenu && (
        <div
          style={{
            top: Math.max(12, Math.min(contextMenu.y, window.innerHeight - 320)),
            left: Math.max(12, Math.min(contextMenu.x, window.innerWidth - 268)),
          }}
          className="fixed z-50 neu-surface rounded-2xl p-2 w-64 max-w-[calc(100vw-24px)] max-h-[72dvh] overflow-y-auto space-y-0.5 shadow-xl"
          data-testid="canvas-context-menu"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {selectedObject && (
            <CanvasFloatingToolbar
              mode="inline"
              onActionDone={() => setContextMenu(null)}
              selectedObject={selectedObject}
              multiCount={selectedIds.length}
              deepParentName={deepParentName}
              isLocked={selectedObject?.selectable === false}
              isGroup={selectedObject instanceof Group}
              canEditNodes={
                Boolean(selectedObject) &&
                ['rect', 'circle', 'ellipse', 'triangle', 'polygon', 'path'].includes(
                  selectedObject?.type || ''
                )
              }
              editNodesOnCanvas={editNodesOnCanvas}
              onSelectDeepParent={() => {
                const parent = deepGroupParentRef.current;
                const c = fabricRef.current;
                releaseDeepSelectionGroup();
                if (parent && c) {
                  c.setActiveObject(parent);
                  c.requestRenderAll();
                }
              }}
              onDuplicate={async () => {
                const c = fabricRef.current;
                const obj = c?.getActiveObject();
                if (!c || !obj) return;
                const cloned = await obj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
                assignFreshObjectIds(cloned);
                cloned.set({left: (obj.left ?? 0) + 24, top: (obj.top ?? 0) + 24});
                ensureMetadata(cloned, `${obj.type} copy`);
                c.add(cloned);
                c.setActiveObject(cloned);
                c.requestRenderAll();
              }}
              onGroup={handleGroupSelected}
              onUngroup={handleUngroupSelected}
              onAlignCenter={() => handleAlign('center-h')}
              onBringForward={() => handleZOrder('forward')}
              onToggleLock={() => {
                if (!selectedObject) return;
                const willLock = selectedObject.selectable !== false;
                selectedObject.set({
                  selectable: !willLock,
                  evented: !willLock,
                  lockMovementX: willLock,
                  lockMovementY: willLock,
                });
                if (willLock) fabricRef.current?.discardActiveObject();
                fabricRef.current?.requestRenderAll();
                scheduleSpatialAndLayersSync();
                pushHistorySnapshot(willLock ? 'Lock Layer' : 'Unlock Layer');
              }}
              onToggleEditNodes={() => {
                if (selectedObject?.type === 'path') {
                  setEditNodesOnCanvas((v) => !v);
                } else {
                  handleConvertToPath();
                }
              }}
              onDelete={() => {
                const c = fabricRef.current;
                if (!c) return;
                c.getActiveObjects().forEach((o) => c.remove(o));
                c.discardActiveObject();
                c.requestRenderAll();
              }}
            />
          )}

          {selectedObject ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  const obj = fabricRef.current?.getActiveObject();
                  setContextMenu(null);
                  if (!obj) return;
                  const cloned = await obj.clone(FABRIC_CANVAS_CUSTOM_PROPS);
                  assignFreshObjectIds(cloned);
                  cloned.set({left: (obj.left ?? 0) + 20, top: (obj.top ?? 0) + 20});
                  ensureMetadata(cloned);
                  fabricRef.current?.add(cloned);
                  fabricRef.current?.setActiveObject(cloned);
                  fabricRef.current?.requestRenderAll();
                }}
                className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Duplicate (Ctrl+D)
              </button>
              {selectedIds.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    handleGroupSelected();
                    setContextMenu(null);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  Group (Ctrl+G)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  handleZOrder('front');
                  setContextMenu(null);
                }}
                className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Bring to Front
              </button>
              <button
                type="button"
                onClick={() => {
                  handleZOrder('back');
                  setContextMenu(null);
                }}
                className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Send to Back
              </button>
              {['rect', 'circle', 'ellipse', 'triangle', 'polygon', 'path'].includes(
                selectedObject.type || ''
              ) && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedObject.type === 'path') {
                      setEditNodesOnCanvas((v) => !v);
                    } else {
                      handleConvertToPath();
                    }
                    setContextMenu(null);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  {editNodesOnCanvas ? 'Done Editing Nodes' : 'Edit Vector Nodes'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const objs = fabricRef.current?.getActiveObjects() ?? [];
                  objs.forEach((o) => fabricRef.current?.remove(o));
                  fabricRef.current?.discardActiveObject();
                  fabricRef.current?.requestRenderAll();
                  setContextMenu(null);
                }}
                className="w-full text-left rounded-xl px-3 py-1.5 text-xs text-[var(--status-danger)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Delete
              </button>
            </>
          ) : (
            <>
              {clipboardRef.current && (
                <button
                  type="button"
                  onClick={async () => {
                    const c = fabricRef.current;
                    if (!c || !clipboardRef.current) return;
                    const pasted = await clipboardRef.current.clone(FABRIC_CANVAS_CUSTOM_PROPS);
                    assignFreshObjectIds(pasted);
                    pasted.set({left: (pasted.left ?? 0) + 20, top: (pasted.top ?? 0) + 20});
                    ensureMetadata(pasted);
                    c.add(pasted);
                    c.setActiveObject(pasted);
                    c.requestRenderAll();
                    setContextMenu(null);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  Paste (Ctrl+V)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  fitArtboardToViewport();
                  setContextMenu(null);
                }}
                className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Fit Artboard to Viewport
              </button>
              <button
                type="button"
                onClick={() => {
                  const vp = viewportRef.current;
                  if (vp) {
                    const rect = vp.getBoundingClientRect();
                    zoomAtClientPoint(1, rect.left + rect.width / 2, rect.top + rect.height / 2);
                  }
                  setContextMenu(null);
                }}
                className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Zoom to 100%
              </button>
            </>
          )}
        </div>
      )}

      {/* Version History Drawer Modal */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
          onClick={() => setHistoryOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-md rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Version History</h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="neu-btn rounded-xl p-1.5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {dbHistory.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No saved snapshots recorded yet.
                </p>
              ) : (
                dbHistory.map((h) => (
                  <div
                    key={h.id}
                    className="neu-inset-sm rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold">{h.action}</div>
                      <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {new Date(h.timestamp).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const c = fabricRef.current;
                        if (!c) return;
                        isRestoringHistoryRef.current = true;
                        await c.loadFromJSON(JSON.parse(h.snapshot));
                        c.getObjects().forEach((o) => ensureMetadata(o));
                        c.requestRenderAll();
                        isRestoringHistoryRef.current = false;
                        rebuildSpatialAndLayers();
                        setHistoryOpen(false);
                        await persistCurrentDocument('Restored Snapshot');
                        addToast({type: 'success', title: `Restored "${h.action}"`});
                      }}
                      className="neu-btn rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer"
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SVG Insert Dialog */}
      {svgDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
          onClick={() => setSvgDialogOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-md rounded-3xl p-5 space-y-4"
          >
            <h3 className="font-display text-base font-bold">Insert Vector SVG</h3>
            <textarea
              rows={6}
              value={svgRawInput}
              onChange={(e) => setSvgRawInput(e.target.value)}
              className="neu-inset font-mono-tabular w-full rounded-2xl p-3 text-xs outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => svgInputRef.current?.click()}
                className="neu-btn rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
              >
                Load .svg File
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSvgDialogOpen(false)}
                  className="neu-btn rounded-xl px-3 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleInsertSvg(svgRawInput)}
                  className="neu-btn-accent flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Insert SVG</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <CanvasShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        canvas={fabricRef.current}
        projectId={project?.id}
        projectName={project?.name ?? 'creova-design'}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        canvasBackground={canvasBackground}
        activeArtboard={activeArtboard}
        artboards={pages}
      />
    </div>
  );
};

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  BarChart3,
  Bold,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  Group,
  History,
  ImagePlus,
  Italic,
  Keyboard,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
  Monitor,
  Palette,
  PanelLeftClose,
  PanelRightClose,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Ruler,
  Scissors,
  Search,
  Shapes,
  Sparkles,
  Strikethrough,
  Table2,
  Trash2,
  Type,
  Underline,
  Undo2,
  Ungroup,
  Unlock,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {db, logExportActivity} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {
  AssetRecord,
  BrandKitRecord,
  PresentationRecord,
  PresentationSlide,
  PresentationVersion,
  SlideAnimationEffect,
  SlideChartType,
  SlideElement,
  SlideTransitionType,
} from '../types/creova';
import {NumberStepper} from '../components/common/NumberStepper';
import {SliderNumberInput} from '../components/common/SliderNumberInput';
import {FontPickerControl} from '../components/ui/FontPickerControl';
import {loadGoogleFont} from '../utils/fontManager';
import {
  BACKGROUND_GRADIENT_PRESETS,
  buildSlideLayoutElements,
  buildThemeTemplateDeck,
  createDefaultChartConfig,
  createDefaultTableConfig,
  createSlideFromLayout,
  getDeckDimensions,
  type PresentationThemePreset,
  SLIDE_STICKER_SVGS,
} from '../presentation/presentationCatalog';
import {
  SlideCanvasStage,
  type SlideCamera,
  type SlideCanvasTool,
  type SlideGuide,
} from '../presentation/SlideCanvasStage';
import {SlideObjectRenderer} from '../presentation/SlideObjectRenderer';
import {PresentationPlayerModal} from '../presentation/PresentationPlayerModal';
import {
  ChartDataEditorModal,
  FindReplaceModal,
  PresentationExportModal,
  PresentationShortcutsModal,
  PresentationThemesModal,
  VersionsAndImportModal,
} from '../presentation/PresentationModals';

type LeftTab = 'slides' | 'outline' | 'comments';
type RightTab = 'format' | 'animate' | 'slide' | 'layers';

export const PresentationStudioWorkspace: React.FC = () => {
  const addToast = useAppStore((s) => s.addToast);

  const [decks, setDecks] = useState<PresentationRecord[]>([]);
  const [activeDeckId, setActiveDeckId] = useState('');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [selectedSlideIndices, setSelectedSlideIndices] = useState<number[]>([0]);
  const [selectedElIds, setSelectedElIds] = useState<string[]>([]);
  const [brandKits, setBrandKits] = useState<BrandKitRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);

  // Workspace UI states (drawers open inline on xl+ desktop, collapsed on tablet/mobile)
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [leftTab, setLeftTab] = useState<LeftTab>('slides');
  const [rightTab, setRightTab] = useState<RightTab>('format');
  const [leftWidth, setLeftWidth] = useState(256);
  const [rightWidth, setRightWidth] = useState(300);
  const [editorFullscreen, setEditorFullscreen] = useState(false);

  // Canvas helpers
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const autoFitStageRef = useRef(true);
  const [stageCamera, setStageCamera] = useState<SlideCamera>({zoom: 0.68, panX: 48, panY: 28});
  const [stageTool, setStageTool] = useState<SlideCanvasTool>('select');
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [slideGuides, setSlideGuides] = useState<SlideGuide[]>([]);
  const [showGrid, setShowGrid] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showRulers, setShowRulers] = useState(false);
  const [showSmartGuides, setShowSmartGuides] = useState(true);

  // Menus & Modals
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [chartModalElId, setChartModalElId] = useState<string | null>(null);
  const [presentingState, setPresentingState] = useState<{
    open: boolean;
    startIndex: number;
    presenterView: boolean;
  }>({open: false, startIndex: 0, presenterView: false});

  // Clipboard & Drag-and-drop slides
  const [copiedElements, setCopiedElements] = useState<SlideElement[]>([]);
  const [copiedSlides, setCopiedSlides] = useState<PresentationSlide[]>([]);
  const [dragSlideIdx, setDragSlideIdx] = useState<number | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [autosaveStatus, setAutosaveStatus] = useState<'Saved locally' | 'Saving...'>('Saved locally');

  // Undo/Redo stack storing serialized slides arrays
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const [historyCounters, setHistoryCounters] = useState({undo: 0, redo: 0});

  // File Inputs
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const load = async () => {
      const [list, kits, localAssets] = await Promise.all([
        db.presentations.orderBy('updatedAt').reverse().toArray(),
        db.brandKits.toArray(),
        db.assets.orderBy('createdAt').reverse().toArray(),
      ]);
      setBrandKits(kits);
      setAssets(localAssets);

      if (list.length > 0) {
        const migrated = list.map((d) => {
          const {width, height} = getDeckDimensions(d);
          return {
            ...d,
            slides: d.slides.map((s) =>
              s.elements && s.elements.length > 0
                ? s
                : {...s, elements: buildSlideLayoutElements(s, width, height)}
            ),
          };
        });
        setDecks(migrated);
        setActiveDeckId(migrated[0].id);
      } else {
        const s1 = createSlideFromLayout(1, 'title');
        const s2 = createSlideFromLayout(2, 'split');
        const s3 = createSlideFromLayout(3, 'chart');
        const starter: PresentationRecord = {
          id: `deck-${Date.now()}`,
          name: 'Product Launch Keynote',
          aspect: '16:9',
          sections: ['Main Deck'],
          slides: [s1, s2, s3],
          versions: [],
          updatedAt: Date.now(),
        };
        await db.presentations.put(starter);
        setDecks([starter]);
        setActiveDeckId(starter.id);
      }
    };
    void load();
  }, []);

  const activeDeck = decks.find((d) => d.id === activeDeckId) ?? decks[0];
  const activeSlide = activeDeck?.slides[activeSlideIndex] ?? activeDeck?.slides[0];
  const {width: slideWidth, height: slideHeight} = getDeckDimensions(activeDeck);

  const fitSlideToViewport = useCallback(() => {
    const el = stageWrapperRef.current;
    if (!el) return;
    autoFitStageRef.current = true;
    const vw = Math.max(260, el.clientWidth);
    const vh = Math.max(220, el.clientHeight);
    const fitZoom = Math.min(1, (vw - 64) / slideWidth, (vh - 88) / slideHeight);
    setStageCamera({
      zoom: fitZoom,
      panX: Math.round((vw - slideWidth * fitZoom) / 2),
      panY: Math.max(24, Math.round((vh - slideHeight * fitZoom) / 2 - 12)),
    });
  }, [slideWidth, slideHeight]);

  // Auto fit stage camera on resize / panel toggle
  useEffect(() => {
    const el = stageWrapperRef.current;
    if (!el) return;
    const update = () => {
      if (autoFitStageRef.current) fitSlideToViewport();
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, [fitSlideToViewport, leftOpen, rightOpen, editorFullscreen]);

  // Warn before unload if save pending
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (autosaveStatus === 'Saving...') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [autosaveStatus]);

  const persistDeck = useCallback((nextDeck: PresentationRecord, immediate = false) => {
    const updated: PresentationRecord = {...nextDeck, updatedAt: Date.now()};
    setDecks((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setAutosaveStatus('Saving...');

    const write = async () => {
      try {
        await db.presentations.put(updated);
        setAutosaveStatus('Saved locally');
      } catch {
        setAutosaveStatus('Saved locally');
      }
    };

    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    if (immediate) {
      void write();
    } else {
      saveTimeoutRef.current = window.setTimeout(() => void write(), 250);
    }
  }, []);

  const pushUndoSnapshot = useCallback((slides: PresentationSlide[]) => {
    undoStackRef.current.push(JSON.stringify(slides));
    if (undoStackRef.current.length > 40) undoStackRef.current.shift();
    redoStackRef.current = [];
    setHistoryCounters({undo: undoStackRef.current.length, redo: 0});
  }, []);

  const handleUndo = useCallback(() => {
    if (!activeDeck || undoStackRef.current.length === 0) return;
    const prev = undoStackRef.current.pop()!;
    redoStackRef.current.push(JSON.stringify(activeDeck.slides));
    setHistoryCounters({undo: undoStackRef.current.length, redo: redoStackRef.current.length});
    const parsed = JSON.parse(prev) as PresentationSlide[];
    persistDeck({...activeDeck, slides: parsed}, true);
    setSelectedElIds([]);
  }, [activeDeck, persistDeck]);

  const handleRedo = useCallback(() => {
    if (!activeDeck || redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(JSON.stringify(activeDeck.slides));
    setHistoryCounters({undo: undoStackRef.current.length, redo: redoStackRef.current.length});
    const parsed = JSON.parse(next) as PresentationSlide[];
    persistDeck({...activeDeck, slides: parsed}, true);
    setSelectedElIds([]);
  }, [activeDeck, persistDeck]);

  const updateSlideElements = useCallback(
    (updater: (els: SlideElement[]) => SlideElement[], commitHistory = true) => {
      if (!activeDeck || !activeSlide) return;
      if (commitHistory) pushUndoSnapshot(activeDeck.slides);
      const nextEls = updater(activeSlide.elements ?? []);
      const nextSlides = activeDeck.slides.map((s, idx) =>
        idx === activeSlideIndex ? {...s, elements: nextEls} : s
      );
      persistDeck({...activeDeck, slides: nextSlides});
    },
    [activeDeck, activeSlide, activeSlideIndex, persistDeck, pushUndoSnapshot]
  );

  const updateActiveSlide = (patch: Partial<PresentationSlide>, rebuildLayout = false) => {
    if (!activeDeck || !activeSlide) return;
    pushUndoSnapshot(activeDeck.slides);
    const merged: PresentationSlide = {...activeSlide, ...patch};
    if (rebuildLayout) {
      merged.elements = buildSlideLayoutElements(merged, slideWidth, slideHeight);
    } else {
      merged.elements = (merged.elements ?? []).map((el) => {
        if (patch.heading !== undefined && el.role === 'heading') return {...el, text: patch.heading};
        if (patch.subheading !== undefined && el.role === 'subheading') return {...el, text: patch.subheading};
        if (patch.body !== undefined && el.role === 'body') return {...el, text: patch.body};
        if (patch.accentColor !== undefined && (el.role === 'accent-bar' || el.role === 'subheading')) {
          return el.kind === 'text' ? {...el, color: patch.accentColor} : {...el, fill: patch.accentColor};
        }
        if (patch.fontFamily !== undefined && el.kind === 'text') {
          return {...el, fontFamily: patch.fontFamily};
        }
        return el;
      });
    }
    const nextSlides = activeDeck.slides.map((s, idx) => (idx === activeSlideIndex ? merged : s));
    persistDeck({...activeDeck, slides: nextSlides});
  };

  // Insert Element Helpers
  const addElement = (partial: Omit<SlideElement, 'id' | 'zIndex'>) => {
    const curEls = activeSlide?.elements ?? [];
    const maxZ = curEls.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const el: SlideElement = {
      ...partial,
      id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      zIndex: maxZ + 1,
    };
    updateSlideElements((els) => [...els, el], true);
    setSelectedElIds([el.id]);
    setShapesMenuOpen(false);
    setRightTab('format');
  };

  const addTextElement = () => {
    addElement({
      kind: 'text',
      name: 'Text Box',
      x: 160,
      y: 160,
      w: 380,
      h: 96,
      rotation: 0,
      opacity: 1,
      text: 'Double-click to edit text',
      fontFamily: activeSlide?.fontFamily || 'Outfit',
      fontSize: 30,
      fontWeight: '700',
      color: '#0F172A',
      textAlign: 'left',
      lineHeight: 1.3,
    });
  };

  const addShapeElement = (shapeType: NonNullable<SlideElement['shapeType']>, label: string) => {
    const isLine = shapeType === 'line' || shapeType === 'connector';
    addElement({
      kind: 'shape',
      shapeType,
      name: label,
      x: 240,
      y: 160,
      w: isLine ? 240 : 180,
      h: shapeType === 'line' ? 24 : shapeType === 'connector' ? 90 : 130,
      rotation: 0,
      opacity: 1,
      fill: activeSlide?.accentColor || '#8174D9',
      stroke: isLine ? activeSlide?.accentColor || '#343746' : 'transparent',
      strokeWidth: isLine ? 4 : 0,
      borderRadius: shapeType === 'rounded-rect' ? 18 : 0,
      text: shapeType === 'callout' || shapeType === 'badge' ? label : '',
      color: '#FFFFFF',
    });
  };

  const handleCreateDrawnElement = (
    tool: Exclude<SlideCanvasTool, 'select' | 'pan' | 'zoom'>,
    bounds: {x: number; y: number; w: number; h: number}
  ) => {
    if (tool === 'draw-text') {
      addElement({
        kind: 'text',
        name: 'Text Box',
        x: bounds.x,
        y: bounds.y,
        w: bounds.w,
        h: bounds.h,
        rotation: 0,
        opacity: 1,
        text: 'Double-click to edit text',
        fontFamily: activeSlide?.fontFamily || 'Outfit',
        fontSize: 28,
        fontWeight: '700',
        color: '#0F172A',
        textAlign: 'left',
        lineHeight: 1.3,
      });
    } else {
      const shapeMap: Record<Exclude<SlideCanvasTool, 'select' | 'pan' | 'zoom' | 'draw-text'>, NonNullable<SlideElement['shapeType']>> = {
        'draw-rect': 'rounded-rect',
        'draw-circle': 'circle',
        'draw-triangle': 'triangle',
        'draw-star': 'star',
        'draw-line': 'line',
        'draw-arrow': 'arrow-right',
      };
      const labelMap: Record<Exclude<SlideCanvasTool, 'select' | 'pan' | 'zoom' | 'draw-text'>, string> = {
        'draw-rect': 'Rectangle',
        'draw-circle': 'Circle',
        'draw-triangle': 'Triangle',
        'draw-star': 'Star',
        'draw-line': 'Line',
        'draw-arrow': 'Arrow',
      };
      const shapeType = shapeMap[tool];
      const isLine = shapeType === 'line';
      addElement({
        kind: 'shape',
        shapeType,
        name: labelMap[tool],
        x: bounds.x,
        y: bounds.y,
        w: bounds.w,
        h: bounds.h,
        rotation: 0,
        opacity: 1,
        fill: activeSlide?.accentColor || '#8174D9',
        stroke: isLine ? activeSlide?.accentColor || '#343746' : 'transparent',
        strokeWidth: isLine ? 4 : 0,
        borderRadius: shapeType === 'rounded-rect' ? 14 : 0,
        text: '',
        color: '#FFFFFF',
      });
    }
  };

  const addDiagramElement = (
    diagramType: NonNullable<SlideElement['diagramType']>,
    label: string,
    nodes: string[]
  ) => {
    addElement({
      kind: 'diagram',
      diagramType,
      diagramNodes: nodes,
      name: label,
      x: 140,
      y: 130,
      w: 620,
      h: 240,
      rotation: 0,
      opacity: 1,
      fill: activeSlide?.accentColor || '#8174D9',
      color: '#1E293B',
    });
  };

  const addChartElement = (chartType: SlideChartType = 'column') => {
    const cfg = createDefaultChartConfig(activeSlide?.accentColor || '#8174D9');
    cfg.chartType = chartType;
    addElement({
      kind: 'chart',
      name: `${chartType.toUpperCase()} Chart`,
      x: 110,
      y: 110,
      w: 560,
      h: 320,
      rotation: 0,
      opacity: 1,
      chart: cfg,
    });
  };

  const addTableElement = () => {
    addElement({
      kind: 'table',
      name: 'Data Table',
      x: 120,
      y: 130,
      w: 600,
      h: 230,
      rotation: 0,
      opacity: 1,
      table: createDefaultTableConfig(activeSlide?.accentColor || '#8174D9'),
    });
  };

  const insertImageSrc = (src: string, name: string) => {
    addElement({
      kind: 'image',
      name,
      x: 180,
      y: 110,
      w: 360,
      h: 240,
      rotation: 0,
      opacity: 1,
      src,
      fitMode: 'cover',
      borderRadius: 14,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      blur: 0,
    });
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>, replaceTargetId?: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (replaceTargetId) {
        updateSlideElements((els) =>
          els.map((el) => (el.id === replaceTargetId ? {...el, src: dataUrl, name: file.name} : el))
        );
      } else {
        insertImageSrc(dataUrl, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDropImageFiles = (files: FileList) => {
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => insertImageSrc(String(reader.result || ''), file.name);
      reader.readAsDataURL(file);
    });
  };

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isAudio = file.type.startsWith('audio/');
    const reader = new FileReader();
    reader.onload = () => {
      addElement({
        kind: 'media',
        mediaType: isAudio ? 'audio' : 'video',
        name: file.name,
        x: 180,
        y: isAudio ? 190 : 110,
        w: isAudio ? 380 : 480,
        h: isAudio ? 110 : 280,
        rotation: 0,
        opacity: 1,
        src: String(reader.result || ''),
        autoplay: false,
        loop: false,
        volume: 0.8,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Object Manipulation Actions
  const selectedElements = useMemo(
    () => (activeSlide?.elements ?? []).filter((el) => selectedElIds.includes(el.id)),
    [activeSlide, selectedElIds]
  );
  const primaryEl = selectedElements[0] ?? null;

  const updateSelectedElements = (patch: Partial<SlideElement>, commit = true) => {
    updateSlideElements(
      (els) => els.map((el) => (selectedElIds.includes(el.id) ? {...el, ...patch} : el)),
      commit
    );
  };

  const runObjectAction = useCallback(
    (action: 'duplicate' | 'copy' | 'paste' | 'front' | 'back' | 'lock' | 'group' | 'ungroup' | 'delete') => {
      if (!activeSlide) return;
      const curEls = activeSlide.elements ?? [];

      if (action === 'copy') {
        if (selectedElements.length > 0) {
          setCopiedElements(selectedElements.map((e) => ({...e})));
          addToast({type: 'info', title: `Copied ${selectedElements.length} object(s)`});
        }
        return;
      }

      if (action === 'paste') {
        if (copiedElements.length === 0) return;
        const maxZ = curEls.reduce((m, e) => Math.max(m, e.zIndex), 0);
        const pasted = copiedElements.map((e, i) => ({
          ...e,
          id: `el-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          x: e.x + 24,
          y: e.y + 24,
          zIndex: maxZ + i + 1,
        }));
        updateSlideElements((els) => [...els, ...pasted], true);
        setSelectedElIds(pasted.map((p) => p.id));
        return;
      }

      if (selectedElIds.length === 0) return;

      if (action === 'duplicate') {
        const maxZ = curEls.reduce((m, e) => Math.max(m, e.zIndex), 0);
        const clones = selectedElements.map((e, i) => ({
          ...e,
          id: `el-${Date.now()}-${i}`,
          x: e.x + 24,
          y: e.y + 24,
          zIndex: maxZ + i + 1,
        }));
        updateSlideElements((els) => [...els, ...clones], true);
        setSelectedElIds(clones.map((c) => c.id));
      } else if (action === 'delete') {
        updateSlideElements((els) => els.filter((e) => !selectedElIds.includes(e.id)), true);
        setSelectedElIds([]);
      } else if (action === 'lock') {
        const allLocked = selectedElements.every((e) => e.locked);
        updateSelectedElements({locked: !allLocked});
      } else if (action === 'group') {
        if (selectedElements.length < 2) return;
        const gid = `grp-${Date.now()}`;
        updateSelectedElements({groupId: gid});
        addToast({type: 'success', title: 'Objects grouped'});
      } else if (action === 'ungroup') {
        updateSelectedElements({groupId: undefined});
        addToast({type: 'info', title: 'Objects ungrouped'});
      } else if (action === 'front') {
        const maxZ = curEls.reduce((m, e) => Math.max(m, e.zIndex), 0);
        updateSlideElements(
          (els) => els.map((e, i) => (selectedElIds.includes(e.id) ? {...e, zIndex: maxZ + i + 1} : e)),
          true
        );
      } else if (action === 'back') {
        const minZ = curEls.reduce((m, e) => Math.min(m, e.zIndex), 0);
        updateSlideElements(
          (els) => els.map((e) => (selectedElIds.includes(e.id) ? {...e, zIndex: minZ - 1} : e)),
          true
        );
      }
    },
    [activeSlide, addToast, copiedElements, selectedElIds, selectedElements, updateSlideElements]
  );

  const alignSelected = (dir: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom' | 'dist-h' | 'dist-v') => {
    if (selectedElements.length === 0) return;
    if (dir === 'dist-h' && selectedElements.length >= 3) {
      const sorted = [...selectedElements].sort((a, b) => a.x - b.x);
      const minX = sorted[0].x;
      const maxX = sorted[sorted.length - 1].x;
      const step = (maxX - minX) / (sorted.length - 1);
      const map = new Map(sorted.map((s, i) => [s.id, Math.round(minX + step * i)]));
      updateSlideElements((els) => els.map((e) => (map.has(e.id) ? {...e, x: map.get(e.id)!} : e)));
      return;
    }
    if (dir === 'dist-v' && selectedElements.length >= 3) {
      const sorted = [...selectedElements].sort((a, b) => a.y - b.y);
      const minY = sorted[0].y;
      const maxY = sorted[sorted.length - 1].y;
      const step = (maxY - minY) / (sorted.length - 1);
      const map = new Map(sorted.map((s, i) => [s.id, Math.round(minY + step * i)]));
      updateSlideElements((els) => els.map((e) => (map.has(e.id) ? {...e, y: map.get(e.id)!} : e)));
      return;
    }

    updateSlideElements((els) =>
      els.map((e) => {
        if (!selectedElIds.includes(e.id)) return e;
        if (dir === 'left') return {...e, x: 40};
        if (dir === 'center-h') return {...e, x: Math.round((slideWidth - e.w) / 2)};
        if (dir === 'right') return {...e, x: slideWidth - e.w - 40};
        if (dir === 'top') return {...e, y: 40};
        if (dir === 'center-v') return {...e, y: Math.round((slideHeight - e.h) / 2)};
        if (dir === 'bottom') return {...e, y: slideHeight - e.h - 40};
        return e;
      })
    );
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (presentingState.open || findOpen || exportOpen || themesOpen || versionsOpen || chartModalElId) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const mod = e.metaKey || e.ctrlKey;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (mod && e.key === '0') {
        e.preventDefault();
        fitSlideToViewport();
        return;
      }

      if (!mod && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'v' || e.key === 'Escape') {
          setStageTool('select');
          return;
        }
        if (lower === 'h') {
          setStageTool('pan');
          return;
        }
        if (lower === 'z') {
          setStageTool('zoom');
          return;
        }
        if (lower === 't') {
          setStageTool('draw-text');
          return;
        }
        if (lower === 'r') {
          setStageTool('draw-rect');
          return;
        }
        if (lower === 'o') {
          setStageTool('draw-circle');
          return;
        }
        if (lower === 'l') {
          setStageTool('draw-line');
          return;
        }
      }

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        runObjectAction('copy');
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        runObjectAction('paste');
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        runObjectAction('duplicate');
      } else if (mod && e.key.toLowerCase() === 'g' && !e.shiftKey) {
        e.preventDefault();
        runObjectAction('group');
      } else if (mod && e.key.toLowerCase() === 'g' && e.shiftKey) {
        e.preventDefault();
        runObjectAction('ungroup');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedElIds.length > 0) {
          e.preventDefault();
          runObjectAction('delete');
        }
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && selectedElIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateSlideElements(
          (els) => els.map((item) => (selectedElIds.includes(item.id) && !item.locked ? {...item, x: item.x + dx, y: item.y + dy} : item)),
          true
        );
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    chartModalElId,
    exportOpen,
    findOpen,
    fitSlideToViewport,
    handleRedo,
    handleUndo,
    presentingState.open,
    runObjectAction,
    selectedElIds,
    themesOpen,
    updateSlideElements,
    versionsOpen,
  ]);

  // Slide Management Operations
  const handleAddSlide = (layout: PresentationSlide['layout'] = 'split') => {
    if (!activeDeck) return;
    pushUndoSnapshot(activeDeck.slides);
    const next = createSlideFromLayout(activeDeck.slides.length + 1, layout, slideWidth, slideHeight);
    const nextSlides = [...activeDeck.slides];
    nextSlides.splice(activeSlideIndex + 1, 0, next);
    persistDeck({...activeDeck, slides: nextSlides}, true);
    setActiveSlideIndex(activeSlideIndex + 1);
    setSelectedSlideIndices([activeSlideIndex + 1]);
  };

  const handleDuplicateSelectedSlides = () => {
    if (!activeDeck || !activeSlide) return;
    pushUndoSnapshot(activeDeck.slides);
    const clone: PresentationSlide = {
      ...activeSlide,
      id: `slide-${Date.now()}`,
      title: `${activeSlide.title} (Copy)`,
      elements: (activeSlide.elements ?? []).map((e, i) => ({...e, id: `el-${Date.now()}-${i}`})),
    };
    const nextSlides = [...activeDeck.slides];
    nextSlides.splice(activeSlideIndex + 1, 0, clone);
    persistDeck({...activeDeck, slides: nextSlides}, true);
    setActiveSlideIndex(activeSlideIndex + 1);
    setSelectedSlideIndices([activeSlideIndex + 1]);
  };

  const handleDeleteSelectedSlides = () => {
    if (!activeDeck) return;
    const toRemove = new Set(selectedSlideIndices.length ? selectedSlideIndices : [activeSlideIndex]);
    if (activeDeck.slides.length - toRemove.size < 1) {
      addToast({type: 'info', title: 'A presentation requires at least 1 slide'});
      return;
    }
    pushUndoSnapshot(activeDeck.slides);
    const nextSlides = activeDeck.slides.filter((_, idx) => !toRemove.has(idx));
    persistDeck({...activeDeck, slides: nextSlides}, true);
    const nextIdx = Math.max(0, Math.min(activeSlideIndex, nextSlides.length - 1));
    setActiveSlideIndex(nextIdx);
    setSelectedSlideIndices([nextIdx]);
  };

  const handleToggleHideSelectedSlides = () => {
    if (!activeDeck) return;
    pushUndoSnapshot(activeDeck.slides);
    const targets = new Set(selectedSlideIndices.length ? selectedSlideIndices : [activeSlideIndex]);
    const nextSlides = activeDeck.slides.map((s, idx) =>
      targets.has(idx) ? {...s, hidden: !s.hidden} : s
    );
    persistDeck({...activeDeck, slides: nextSlides}, true);
  };

  const handleReorderSlideDrop = (targetIdx: number) => {
    if (!activeDeck || dragSlideIdx === null || dragSlideIdx === targetIdx) return;
    pushUndoSnapshot(activeDeck.slides);
    const nextSlides = [...activeDeck.slides];
    const [moved] = nextSlides.splice(dragSlideIdx, 1);
    nextSlides.splice(targetIdx, 0, moved);
    persistDeck({...activeDeck, slides: nextSlides}, true);
    setActiveSlideIndex(targetIdx);
    setSelectedSlideIndices([targetIdx]);
    setDragSlideIdx(null);
  };

  const handleCopySlides = (cut = false) => {
    if (!activeDeck) return;
    const indices = selectedSlideIndices.length ? selectedSlideIndices : [activeSlideIndex];
    const picked = indices.map((i) => activeDeck.slides[i]).filter(Boolean);
    setCopiedSlides(picked);
    if (cut && activeDeck.slides.length - picked.length >= 1) {
      handleDeleteSelectedSlides();
      addToast({type: 'info', title: `Cut ${picked.length} slide(s)`});
    } else {
      addToast({type: 'info', title: `Copied ${picked.length} slide(s)`});
    }
  };

  const handlePasteSlides = () => {
    if (!activeDeck || copiedSlides.length === 0) return;
    pushUndoSnapshot(activeDeck.slides);
    const clones = copiedSlides.map((s, sIdx) => ({
      ...s,
      id: `slide-${Date.now()}-${sIdx}`,
      title: `${s.title} (Pasted)`,
      elements: (s.elements ?? []).map((e, i) => ({...e, id: `el-${Date.now()}-${sIdx}-${i}`})),
    }));
    const nextSlides = [...activeDeck.slides];
    nextSlides.splice(activeSlideIndex + 1, 0, ...clones);
    persistDeck({...activeDeck, slides: nextSlides}, true);
    setActiveSlideIndex(activeSlideIndex + 1);
    addToast({type: 'success', title: `Pasted ${clones.length} slide(s)`});
  };

  const handleApplyTheme = (theme: PresentationThemePreset, scope: 'selected' | 'all') => {
    if (!activeDeck) return;
    void loadGoogleFont(theme.headingFont);
    void loadGoogleFont(theme.bodyFont);
    pushUndoSnapshot(activeDeck.slides);
    const targets = new Set(
      scope === 'all'
        ? activeDeck.slides.map((_, i) => i)
        : selectedSlideIndices.length
          ? selectedSlideIndices
          : [activeSlideIndex]
    );
    const nextSlides = activeDeck.slides.map((s, idx) => {
      if (!targets.has(idx)) return s;
      const updatedSlide: PresentationSlide = {
        ...s,
        background: theme.background,
        backgroundGradient: theme.backgroundGradient,
        accentColor: theme.accentColor,
        fontFamily: theme.headingFont,
        elements: (s.elements ?? []).map((el) => {
          if (el.role === 'accent-bar') return {...el, fill: theme.accentColor};
          if (el.role === 'subheading') return {...el, color: theme.accentColor};
          if (el.role === 'heading') return {...el, fontFamily: theme.headingFont, color: theme.textColor};
          if (el.kind === 'text') return {...el, fontFamily: theme.bodyFont, color: theme.textColor};
          return el;
        }),
      };
      return updatedSlide;
    });
    persistDeck({...activeDeck, themeId: theme.id, slides: nextSlides}, true);
    addToast({type: 'success', title: `Applied "${theme.name}" theme`});
  };

  const handleApplyBrandKit = (kit: BrandKitRecord) => {
    if (!activeDeck) return;
    void loadGoogleFont(kit.headingFont);
    pushUndoSnapshot(activeDeck.slides);
    const nextSlides = activeDeck.slides.map((s) => ({
      ...s,
      accentColor: kit.colors[0] || s.accentColor,
      background: kit.colors[2] || s.background,
      fontFamily: kit.headingFont,
      elements: (s.elements ?? []).map((el) => {
        if (el.role === 'accent-bar') return {...el, fill: kit.colors[0] || s.accentColor};
        if (el.kind === 'text') return {...el, fontFamily: kit.headingFont};
        return el;
      }),
    }));
    persistDeck({...activeDeck, slides: nextSlides}, true);
    addToast({type: 'success', title: `Applied Brand Kit "${kit.name}"`});
  };

  const handleFindReplaceAll = (findStr: string, replaceStr: string) => {
    if (!activeDeck || !findStr) return 0;
    let matches = 0;
    const re = new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const nextSlides = activeDeck.slides.map((s) => ({
      ...s,
      heading: s.heading.replace(re, () => {
        matches += 1;
        return replaceStr;
      }),
      elements: (s.elements ?? []).map((el) => {
        if (el.kind !== 'text' || !el.text) return el;
        const updatedText = el.text.replace(re, () => {
          matches += 1;
          return replaceStr;
        });
        return {...el, text: updatedText};
      }),
    }));
    if (matches > 0) {
      pushUndoSnapshot(activeDeck.slides);
      persistDeck({...activeDeck, slides: nextSlides}, true);
    }
    return matches;
  };

  if (!activeDeck || !activeSlide) {
    return <div className="p-6 text-sm text-[var(--text-secondary)]">Loading presentation workspace...</div>;
  }

  const chartModalElement = chartModalElId
    ? (activeSlide.elements ?? []).find((e) => e.id === chartModalElId)
    : undefined;

  return (
    <div
      className={`flex flex-col ${
        editorFullscreen
          ? 'fixed inset-0 z-40 bg-[var(--bg-canvas)] p-2.5 sm:p-3'
          : 'h-[calc(100dvh-4.35rem)] md:h-[calc(100dvh-5.35rem)] xl:h-[calc(100dvh-6.2rem)]'
      } gap-1.5 sm:gap-2 overflow-hidden`}
    >
      {/* 1. TOP NAVIGATION & DOCUMENT TOOLBAR */}
      <header className="neu-surface rounded-2xl px-2.5 sm:px-3.5 py-1.5 xl:py-2 flex flex-col xl:flex-row xl:flex-wrap xl:items-center justify-between gap-1.5 xl:gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2 w-full xl:w-auto min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0">
            <select
              value={activeDeck.id}
              onChange={(e) => {
                setActiveDeckId(e.target.value);
                setActiveSlideIndex(0);
                setSelectedSlideIndices([0]);
                setSelectedElIds([]);
              }}
              className="neu-inset-sm rounded-xl px-2.5 py-1.5 text-xs font-semibold outline-none max-w-36 sm:max-w-44 shrink-0"
              aria-label="Select presentation deck"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={activeDeck.name}
              onChange={(e) => persistDeck({...activeDeck, name: e.target.value})}
              className="neu-inset-sm font-display text-sm font-bold rounded-xl px-3 py-1.5 outline-none w-32 sm:w-44 shrink-0"
              aria-label="Presentation title"
            />

          <select
            value={activeDeck.aspect}
            onChange={(e) =>
              persistDeck({
                ...activeDeck,
                aspect: e.target.value as PresentationRecord['aspect'],
              })
            }
            className="neu-inset-sm rounded-xl px-2 py-1.5 text-[11px] font-medium outline-none"
            aria-label="Slide aspect ratio"
          >
            <option value="16:9">16:9 Widescreen</option>
            <option value="4:3">4:3 Standard</option>
            <option value="16:10">16:10</option>
            <option value="custom">Custom</option>
          </select>

          {activeDeck.aspect === 'custom' && (
            <div className="flex items-center gap-2 text-[11px]">
              <NumberStepper
                size="xs"
                ariaLabel="Custom Slide Width"
                min={200}
                max={4096}
                value={activeDeck.customWidth ?? 960}
                onChange={(val) => persistDeck({...activeDeck, customWidth: val})}
                className="w-28"
              />
              <span className="text-[var(--text-muted)]">×</span>
              <NumberStepper
                size="xs"
                ariaLabel="Custom Slide Height"
                min={200}
                max={4096}
                value={activeDeck.customHeight ?? 540}
                onChange={(val) => persistDeck({...activeDeck, customHeight: val})}
                className="w-28"
              />
            </div>
          )}

          <div className="flex items-center gap-1 border-l border-[var(--border-hairline)] pl-2 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyCounters.undo === 0}
              className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyCounters.redo === 0}
              className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
          </div>

          <div className="flex xl:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="tablet-slides-toggle"
              onClick={() => {
                setLeftOpen((v) => !v);
                setRightOpen(false);
              }}
              className={`rounded-xl px-2.5 py-1.5 min-h-[34px] text-xs font-semibold whitespace-nowrap cursor-pointer ${
                leftOpen ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
              }`}
            >
              Slides
            </button>
            <button
              type="button"
              data-testid="tablet-format-toggle"
              onClick={() => {
                setRightOpen((v) => !v);
                setLeftOpen(false);
              }}
              className={`rounded-xl px-2.5 py-1.5 min-h-[34px] text-xs font-semibold whitespace-nowrap cursor-pointer ${
                rightOpen ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
              }`}
            >
              Format
            </button>
          </div>
        </div>

        {/* Insert Elements & Deck Actions Strip */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar xl:overflow-visible xl:flex-wrap xl:flex-1">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={addTextElement}
            className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Insert Text Box"
          >
            <Type className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Text</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShapesMenuOpen((v) => !v)}
              className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
              title="Insert Shapes, Connectors, Flowcharts, Stickers & SmartArt"
            >
              <Shapes className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Shapes &amp; Diagrams</span>
            </button>

            {shapesMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/20"
                  onClick={() => setShapesMenuOpen(false)}
                />
                <div className="fixed left-1/2 -translate-x-1/2 top-24 sm:top-28 z-50 neu-surface rounded-2xl p-4 w-[460px] max-w-[94vw] max-h-[75dvh] overflow-y-auto shadow-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Shapes, Arrows, Flowcharts &amp; SmartArt</span>
                    <button type="button" onClick={() => setShapesMenuOpen(false)} className="p-1 cursor-pointer">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-[var(--text-muted)]">Shapes, Arrows &amp; Flowcharts</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        ['rect', 'Rectangle'],
                        ['rounded-rect', 'Rounded'],
                        ['circle', 'Circle'],
                        ['triangle', 'Triangle'],
                        ['diamond', 'Diamond'],
                        ['hexagon', 'Hexagon'],
                        ['star', 'Star'],
                        ['arrow-right', 'Right Arrow'],
                        ['arrow-double', 'Double Arrow'],
                        ['callout', 'Callout'],
                        ['line', 'Line'],
                        ['connector', 'Connector'],
                        ['flowchart-process', 'Process'],
                        ['flowchart-decision', 'Decision'],
                        ['flowchart-terminator', 'Terminator'],
                        ['badge', 'Badge Pill'],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => addShapeElement(id, lbl)}
                        className="neu-btn rounded-xl py-1.5 px-2 text-[10px] font-semibold cursor-pointer truncate"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-[var(--text-muted)]">SmartArt Diagrams</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(
                      [
                        ['process', 'Process Steps', ['Discover', 'Design', 'Launch']],
                        ['org', 'Org Chart', ['Director', 'Design', 'Product', 'Growth']],
                        ['timeline', 'Timeline', ['Q1 Kickoff', 'Q2 Beta', 'Q3 Scale']],
                        ['cycle', 'Cycle Loop', ['Plan', 'Build', 'Measure', 'Refine']],
                        ['comparison', 'Comparison', ['Baseline', 'Upgrade', 'Static', 'Live']],
                        ['mindmap', 'Mind Map', ['Strategy', 'Brand', 'Deck', 'Export', 'QA']],
                      ] as const
                    ).map(([dtype, lbl, nodes]) => (
                      <button
                        key={dtype}
                        type="button"
                        onClick={() => addDiagramElement(dtype, lbl, [...nodes])}
                        className="neu-btn rounded-xl py-1.5 px-2 text-[10px] font-semibold cursor-pointer"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-[var(--text-muted)]">Stickers &amp; Vector Icons</div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {SLIDE_STICKER_SVGS.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() =>
                          addElement({
                            kind: 'svg',
                            name: stk.name,
                            x: 320,
                            y: 180,
                            w: 110,
                            h: 110,
                            rotation: 0,
                            opacity: 1,
                            svgMarkup: stk.markup,
                          })
                        }
                        className="neu-btn rounded-xl p-1.5 h-12 flex items-center justify-center cursor-pointer"
                        title={stk.name}
                      >
                        <div className="h-7 w-7 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{__html: stk.markup}} />
                      </button>
                    ))}
                  </div>
                </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => addChartElement('column')}
            className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Insert Editable Data Chart"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Chart</span>
          </button>

          <button
            type="button"
            onClick={addTableElement}
            className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Insert Editable Table"
          >
            <Table2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Table</span>
          </button>

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Upload Image into Slide"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Image</span>
          </button>

          <button
            type="button"
            onClick={() => mediaInputRef.current?.click()}
            className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
            title="Insert Video or Audio"
          >
            <Film className="h-3.5 w-3.5" />
          </button>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleImageFileChange(e)}
            className="hidden"
          />
          <input
            ref={replaceImageInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleImageFileChange(e, primaryEl?.id)}
            className="hidden"
          />
          <input
            ref={bgImageInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => updateActiveSlide({backgroundImage: String(reader.result || '')});
              reader.readAsDataURL(f);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={mediaInputRef}
            type="file"
            accept="video/*,audio/*"
            onChange={handleMediaUpload}
            className="hidden"
          />
        </div>

        {/* Deck Actions, Export & Present */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setThemesOpen(true)}
            className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Themes & Presentation Templates"
          >
            <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Themes</span>
          </button>

          {brandKits[0] && (
            <button
              type="button"
              onClick={() => handleApplyBrandKit(brandKits[0])}
              className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
              title={`Apply Brand Kit (${brandKits[0].name})`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setFindOpen(true)}
            className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
            title="Find & Replace (Ctrl+F)"
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setVersionsOpen(true)}
            className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
            title="Version History & Import Slides"
          >
            <History className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
            title="Keyboard Shortcuts"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => updateActiveSlide({}, true)}
            className="neu-btn rounded-xl px-2.5 py-1.5 min-h-[34px] xl:min-h-0 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Rebuild slide from master layout"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Layout</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const fresh: PresentationRecord = {
                id: `deck-${Date.now()}`,
                name: `${activeDeck.name} (Copy)`,
                aspect: activeDeck.aspect,
                customWidth: activeDeck.customWidth,
                customHeight: activeDeck.customHeight,
                slides: activeDeck.slides.map((s, idx) => ({...s, id: `slide-${Date.now()}-${idx}`})),
                updatedAt: Date.now(),
              };
              void db.presentations.put(fresh);
              setDecks((prev) => [fresh, ...prev]);
              setActiveDeckId(fresh.id);
              addToast({type: 'success', title: 'Presentation duplicated'});
            }}
            className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
            title="Save As / Duplicate Presentation"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="neu-btn rounded-xl px-3 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPresentingState({open: true, startIndex: activeSlideIndex, presenterView: true})
            }
            className="neu-btn rounded-xl p-1.5 min-h-[34px] min-w-[34px] xl:min-h-0 xl:min-w-0 flex items-center justify-center cursor-pointer"
            title="Presenter View (Notes + Next Slide + Timer)"
          >
            <Monitor className="h-3.5 w-3.5 text-[var(--accent)]" />
          </button>

          <button
            type="button"
            onClick={() => setPresentingState({open: true, startIndex: 0, presenterView: false})}
            className="neu-btn-accent rounded-xl px-3.5 py-1.5 min-h-[34px] xl:min-h-0 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Present</span>
          </button>
        </div>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE: LEFT RAIL + CENTRAL STAGE + RIGHT INSPECTOR */}
      <div className="flex-1 flex min-h-0 gap-2.5 overflow-hidden relative">
        {/* Left Sidebar (inline on xl+, slide-over drawer on tablet/mobile) */}
        {leftOpen && (
          <>
            <div
              className="xl:hidden absolute inset-0 z-20 rounded-3xl bg-black/15"
              onClick={() => setLeftOpen(false)}
            />
            <aside
              data-testid="slide-left-drawer"
              style={{'--ps-left-w': `${leftWidth}px`} as React.CSSProperties}
              className="neu-surface rounded-2xl p-3 flex flex-col gap-2.5 shrink-0 min-h-0 absolute left-0 top-0 bottom-0 z-40 w-[276px] max-w-[85%] shadow-2xl xl:static xl:z-auto xl:shadow-none xl:w-[var(--ps-left-w)]"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {(['slides', 'outline', 'comments'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setLeftTab(t)}
                      className={`rounded-lg px-2 py-1 min-h-[30px] xl:min-h-0 text-[11px] font-semibold capitalize cursor-pointer ${
                        leftTab === t ? 'neu-inset-sm text-[var(--accent)]' : 'hover:bg-white/30'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setLeftOpen(false)}
                  className="neu-btn rounded-lg p-1.5 xl:p-1 cursor-pointer"
                  title="Collapse Slides Sidebar"
                  aria-label="Close slides panel"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              </div>

            {leftTab === 'slides' && (
              <>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleAddSlide('split')}
                    className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    title="New Slide"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSelectedSlides}
                    className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    title="Duplicate Slide"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopySlides(false)}
                    className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    title="Copy Slide(s)"
                  >
                    <Clipboard className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopySlides(true)}
                    className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    title="Cut Slide(s)"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>
                  {copiedSlides.length > 0 && (
                    <button
                      type="button"
                      onClick={handlePasteSlides}
                      className="neu-btn-accent rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer"
                    >
                      Paste
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleHideSelectedSlides}
                    className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    title="Hide / Unhide Slide(s)"
                  >
                    {activeSlide.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelectedSlides}
                    className="neu-btn rounded-lg p-1.5 text-[var(--status-danger)] cursor-pointer ml-auto"
                    title="Delete Selected Slide(s)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {selectedSlideIndices.length > 1 && (
                  <div className="neu-inset-sm rounded-xl px-2.5 py-1.5 text-[10px] font-semibold text-[var(--accent)] flex items-center justify-between">
                    <span>{selectedSlideIndices.length} slides selected</span>
                    <button
                      type="button"
                      onClick={() => setThemesOpen(true)}
                      className="underline cursor-pointer"
                    >
                      Bulk Theme
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-0.5">
                  {activeDeck.slides.map((s, idx) => {
                    const isSelected = selectedSlideIndices.includes(idx);
                    const isActive = idx === activeSlideIndex;
                    return (
                      <div
                        key={s.id}
                        draggable
                        onDragStart={() => setDragSlideIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleReorderSlideDrop(idx)}
                        onClick={(e) => {
                          setActiveSlideIndex(idx);
                          setSelectedElIds([]);
                          if (e.ctrlKey || e.metaKey) {
                            setSelectedSlideIndices((prev) =>
                              prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                            );
                          } else if (e.shiftKey) {
                            const start = Math.min(activeSlideIndex, idx);
                            const end = Math.max(activeSlideIndex, idx);
                            setSelectedSlideIndices(Array.from({length: end - start + 1}, (_, k) => start + k));
                          } else {
                            setSelectedSlideIndices([idx]);
                          }
                        }}
                        className={`rounded-2xl p-2 cursor-pointer space-y-1.5 transition ${
                          isActive
                            ? 'neu-inset ring-2 ring-[var(--accent)]/60'
                            : isSelected
                              ? 'neu-inset-sm'
                              : 'neu-surface-sm'
                        } ${s.hidden ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[var(--text-muted)]">
                          <span>
                            {idx + 1} · {s.section || 'Deck'}
                          </span>
                          <span>{s.hidden ? 'Hidden' : s.layout}</span>
                        </div>
                        <div
                          className="relative aspect-video w-full rounded-lg overflow-hidden border border-white/50 pointer-events-none"
                          style={{
                            backgroundColor: s.background,
                            backgroundImage: s.backgroundGradient,
                          }}
                        >
                          <div
                            style={{
                              width: slideWidth,
                              height: slideHeight,
                              transform: `scale(${Math.max(0.16, (leftWidth - 46) / slideWidth)})`,
                              transformOrigin: 'top left',
                            }}
                            className="relative"
                          >
                            {(s.elements ?? []).map((el) => (
                              <div
                                key={el.id}
                                style={{
                                  position: 'absolute',
                                  left: el.x,
                                  top: el.y,
                                  width: el.w,
                                  height: el.h,
                                  transform: `rotate(${el.rotation || 0}deg)`,
                                  opacity: el.opacity ?? 1,
                                  zIndex: el.zIndex,
                                }}
                              >
                                <SlideObjectRenderer element={el} isPreview />
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="text-[11px] font-semibold truncate">{s.title}</div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {leftTab === 'outline' && (
              <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 text-xs">
                {activeDeck.slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setActiveSlideIndex(idx);
                      setSelectedSlideIndices([idx]);
                    }}
                    className={`w-full text-left rounded-xl p-2.5 cursor-pointer ${
                      idx === activeSlideIndex ? 'neu-inset-sm text-[var(--accent)]' : 'neu-surface-sm'
                    }`}
                  >
                    <div className="font-bold text-[11px]">
                      {idx + 1}. {s.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                      {(s.elements ?? []).find((e) => e.kind === 'text' && e.role === 'heading')?.text || s.heading}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {leftTab === 'comments' && (
              <div className="flex-1 flex flex-col gap-2 min-h-0">
                <div className="flex-1 overflow-y-auto space-y-2">
                  {(activeSlide.comments ?? []).length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] text-center py-6">
                      No annotations on this slide yet.
                    </p>
                  ) : (
                    (activeSlide.comments ?? []).map((c) => (
                      <div key={c.id} className="neu-inset-sm rounded-xl p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                          <span>{c.author}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveSlide({
                                comments: (activeSlide.comments ?? []).filter((item) => item.id !== c.id),
                              })
                            }
                            className="text-[var(--status-danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <p>{c.text}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Add slide comment..."
                    className="neu-inset-sm flex-1 rounded-xl px-2.5 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!commentInput.trim()) return;
                      updateActiveSlide({
                        comments: [
                          ...(activeSlide.comments ?? []),
                          {
                            id: `cmt-${Date.now()}`,
                            author: activeDeck.author || 'Creator',
                            text: commentInput.trim(),
                            createdAt: Date.now(),
                          },
                        ],
                      });
                      setCommentInput('');
                    }}
                    className="neu-btn-accent rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Post
                  </button>
                </div>
              </div>
            )}

            {/* Drag resize handle */}
            <div
              title="Drag to resize left panel"
              onPointerDown={(e) => {
                const startX = e.clientX;
                const orig = leftWidth;
                const onMove = (ev: PointerEvent) =>
                  setLeftWidth(Math.max(210, Math.min(360, orig + ev.clientX - startX)));
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              className="hidden xl:block absolute top-4 bottom-4 -right-1 w-1.5 cursor-col-resize rounded-full hover:bg-[var(--accent)]/40"
            />
          </aside>
          </>
        )}

        {/* Central Infinite Slide Stage + Notes */}
        <section className="flex-1 flex flex-col gap-2 min-w-0 min-h-0">
          <div
            ref={stageWrapperRef}
            className="flex-1 neu-inset rounded-3xl overflow-hidden min-h-0 relative"
          >
            {!leftOpen && (
              <button
                type="button"
                data-testid="slide-toggle-left"
                onClick={() => {
                  setLeftOpen(true);
                  setRightOpen(false);
                }}
                className={`absolute ${
                  showRulers ? 'left-7 top-7' : 'left-3 top-3'
                } neu-btn rounded-xl px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 z-30 cursor-pointer`}
                title="Show Slides Panel"
              >
                <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
                <span>Slides</span>
              </button>
            )}
            {!rightOpen && (
              <button
                type="button"
                data-testid="slide-toggle-right"
                onClick={() => {
                  setRightOpen(true);
                  setLeftOpen(false);
                }}
                className={`absolute ${
                  showRulers ? 'right-3 top-7' : 'right-3 top-3'
                } neu-btn rounded-xl px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 z-30 cursor-pointer`}
                title="Show Format & Properties Panel"
              >
                <span>Format</span>
                <ChevronUp className="h-3.5 w-3.5 -rotate-90" />
              </button>
            )}

            <SlideCanvasStage
              slide={activeSlide}
              width={slideWidth}
              height={slideHeight}
              camera={stageCamera}
              viewportRef={stageWrapperRef}
              activeTool={stageTool}
              spacePressed={spacePressed}
              selectedIds={selectedElIds}
              showGrid={showGrid}
              snapToGrid={snapToGrid}
              showRulers={showRulers}
              showSmartGuides={showSmartGuides}
              guides={slideGuides}
              onChangeCamera={(next) => {
                autoFitStageRef.current = false;
                setStageCamera(next);
              }}
              onFitSlide={fitSlideToViewport}
              onChangeTool={setStageTool}
              onChangeGuides={setSlideGuides}
              onSelectIds={setSelectedElIds}
              onUpdateElements={updateSlideElements}
              onCreateDrawnElement={handleCreateDrawnElement}
              onContextAction={runObjectAction}
              onAlignCenterH={() => alignSelected('center-h')}
              onDropImageFiles={handleDropImageFiles}
            />
          </div>

          <div className="neu-surface-sm rounded-2xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] shrink-0">
              <span className="sm:hidden">Notes</span>
              <span className="hidden sm:inline">Speaker Notes</span>
            </span>
            <input
              type="text"
              value={activeSlide.notes}
              onChange={(e) => updateActiveSlide({notes: e.target.value})}
              placeholder="Write presenter talking points..."
              className="neu-inset-sm flex-1 min-w-0 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs outline-none"
            />
          </div>
        </section>

        {/* Right Contextual Inspector (inline on xl+, slide-over drawer on tablet, bottom sheet on mobile) */}
        {rightOpen && (
          <>
            <div
              className="xl:hidden absolute inset-0 z-20 rounded-3xl bg-black/15"
              onClick={() => setRightOpen(false)}
            />
            <aside
              data-testid="slide-inspector-drawer"
              style={{'--ps-right-w': `${rightWidth}px`} as React.CSSProperties}
              className="neu-surface p-3 flex flex-col gap-3 shrink-0 min-h-0 absolute inset-x-0 bottom-0 top-auto h-[58dvh] max-h-[82dvh] rounded-t-3xl rounded-b-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:h-auto sm:max-h-none sm:w-[308px] sm:max-w-[88%] sm:rounded-2xl z-40 shadow-2xl xl:static xl:z-auto xl:shadow-none xl:w-[var(--ps-right-w)]"
            >
              <div
                title="Drag to resize right inspector"
                onPointerDown={(e) => {
                  const startX = e.clientX;
                  const orig = rightWidth;
                  const onMove = (ev: PointerEvent) =>
                    setRightWidth(Math.max(250, Math.min(400, orig - (ev.clientX - startX))));
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                className="hidden xl:block absolute top-4 bottom-4 -left-1 w-1.5 cursor-col-resize rounded-full hover:bg-[var(--accent)]/40"
              />

              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {(['format', 'animate', 'slide', 'layers'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setRightTab(t)}
                      className={`rounded-lg px-2 py-1 min-h-[30px] xl:min-h-0 text-[11px] font-semibold capitalize cursor-pointer ${
                        rightTab === t ? 'neu-inset-sm text-[var(--accent)]' : 'hover:bg-white/30'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setRightOpen(false)}
                  className="neu-btn rounded-lg p-1.5 xl:p-1 cursor-pointer"
                  title="Collapse Inspector"
                  aria-label="Close inspector panel"
                >
                  <PanelRightClose className="h-3.5 w-3.5" />
                </button>
              </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 pr-0.5 text-xs">
              {rightTab === 'format' && (
                <>
                  {!primaryEl ? (
                    <div className="neu-inset-sm rounded-2xl p-4 text-center space-y-2">
                      <p className="font-semibold">No Object Selected</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Click any element on the slide to format text, shapes, images, tables, or charts.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold truncate">{primaryEl.name}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => runObjectAction('duplicate')}
                            className="neu-btn rounded-lg p-1 cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => runObjectAction('lock')}
                            className="neu-btn rounded-lg p-1 cursor-pointer"
                            title={primaryEl.locked ? 'Unlock' : 'Lock'}
                          >
                            {primaryEl.locked ? <Lock className="h-3 w-3 text-amber-500" /> : <Unlock className="h-3 w-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => runObjectAction('delete')}
                            className="neu-btn rounded-lg p-1 text-[var(--status-danger)] cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {/* Align & Z-Order */}
                      <div className="grid grid-cols-6 gap-1">
                        <button type="button" onClick={() => alignSelected('left')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Left">
                          <AlignStartVertical className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => alignSelected('center-h')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Center">
                          <AlignCenterVertical className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => alignSelected('right')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Right">
                          <AlignEndVertical className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => alignSelected('top')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Top">
                          <AlignStartHorizontal className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => alignSelected('center-v')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Middle">
                          <AlignCenterHorizontal className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => alignSelected('bottom')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Bottom">
                          <AlignEndHorizontal className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1">
                        <button type="button" onClick={() => runObjectAction('front')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Bring Front">
                          <ArrowUpToLine className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => runObjectAction('back')} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Send Back">
                          <ArrowDownToLine className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => runObjectAction('group')} disabled={selectedElements.length < 2} className="neu-btn rounded-lg p-1 flex justify-center disabled:opacity-40 cursor-pointer" title="Group (Ctrl+G)">
                          <Group className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => runObjectAction('ungroup')} disabled={!primaryEl.groupId} className="neu-btn rounded-lg p-1 flex justify-center disabled:opacity-40 cursor-pointer" title="Ungroup">
                          <Ungroup className="h-3 w-3" />
                        </button>
                      </div>

                      {selectedElements.length >= 3 && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" onClick={() => alignSelected('dist-h')} className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer">
                            Distribute H
                          </button>
                          <button type="button" onClick={() => alignSelected('dist-v')} className="neu-btn rounded-lg py-1 text-[10px] font-semibold cursor-pointer">
                            Distribute V
                          </button>
                        </div>
                      )}

                      {/* Geometry */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">X</label>
                          <NumberStepper
                            size="xs"
                            ariaLabel="Slide element X"
                            value={primaryEl.x}
                            onChange={(val) => updateSelectedElements({x: val})}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">Y</label>
                          <NumberStepper
                            size="xs"
                            ariaLabel="Slide element Y"
                            value={primaryEl.y}
                            onChange={(val) => updateSelectedElements({y: val})}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">W</label>
                          <NumberStepper
                            size="xs"
                            min={20}
                            ariaLabel="Slide element width"
                            value={primaryEl.w}
                            onChange={(val) => updateSelectedElements({w: val})}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">H</label>
                          <NumberStepper
                            size="xs"
                            min={16}
                            ariaLabel="Slide element height"
                            value={primaryEl.h}
                            onChange={(val) => updateSelectedElements({h: val})}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 items-center">
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">Rotate (°)</label>
                          <NumberStepper
                            size="xs"
                            unit="°"
                            ariaLabel="Slide element rotation"
                            value={primaryEl.rotation}
                            onChange={(val) => updateSelectedElements({rotation: val})}
                          />
                        </div>
                        <div>
                          <SliderNumberInput
                            compact
                            label="Opacity"
                            unit="%"
                            min={10}
                            max={100}
                            step={5}
                            hardMin={0}
                            hardMax={100}
                            ariaLabel="Slide element opacity"
                            value={Math.round(primaryEl.opacity * 100)}
                            onChange={(val) => updateSelectedElements({opacity: Math.max(0, Math.min(1, val / 100))})}
                          />
                        </div>
                      </div>

                      {/* Text Formatting Toolkit */}
                      {primaryEl.kind === 'text' && (
                        <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
                          <div className="font-semibold text-[var(--text-secondary)]">Typography Toolkit</div>
                          <FontPickerControl
                            compact
                            value={primaryEl.fontFamily || 'Outfit'}
                            onChange={async (name) => {
                              await loadGoogleFont(name);
                              updateSelectedElements({fontFamily: name});
                            }}
                          />
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] text-[var(--text-muted)] shrink-0">Font Size</span>
                              <NumberStepper
                                size="xs"
                                unit="px"
                                min={8}
                                max={180}
                                ariaLabel="Slide text font size"
                                title="Font Size"
                                value={primaryEl.fontSize ?? 24}
                                onChange={(val) => updateSelectedElements({fontSize: val})}
                                className="w-36"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="neu-inset-sm flex items-center gap-1.5 rounded-xl px-2 py-1" title="Text Color">
                                <input type="color" value={primaryEl.color || '#0F172A'} onChange={(e) => updateSelectedElements({color: e.target.value})} className="h-5 w-5 border-0 bg-transparent cursor-pointer" />
                                <span className="text-[10px] truncate">Ink</span>
                              </div>
                              <div className="neu-inset-sm flex items-center gap-1.5 rounded-xl px-2 py-1" title="Highlight Color">
                                <input type="color" value={primaryEl.highlightColor || '#FEF08A'} onChange={(e) => updateSelectedElements({highlightColor: e.target.value})} className="h-5 w-5 border-0 bg-transparent cursor-pointer" />
                                <span className="text-[10px] truncate">Mark</span>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-8 gap-1">
                            <button type="button" onClick={() => updateSelectedElements({fontWeight: primaryEl.fontWeight === '700' || primaryEl.fontWeight === '800' ? '400' : '700'})} className={`rounded-lg p-1 flex justify-center cursor-pointer ${primaryEl.fontWeight === '700' || primaryEl.fontWeight === '800' ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`} title="Bold">
                              <Bold className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({fontStyle: primaryEl.fontStyle === 'italic' ? 'normal' : 'italic'})} className={`rounded-lg p-1 flex justify-center cursor-pointer ${primaryEl.fontStyle === 'italic' ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`} title="Italic">
                              <Italic className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({underline: !primaryEl.underline})} className={`rounded-lg p-1 flex justify-center cursor-pointer ${primaryEl.underline ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`} title="Underline">
                              <Underline className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({strikethrough: !primaryEl.strikethrough})} className={`rounded-lg p-1 flex justify-center cursor-pointer ${primaryEl.strikethrough ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`} title="Strikethrough">
                              <Strikethrough className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({textAlign: 'left'})} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Left">
                              <AlignLeft className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({textAlign: 'center'})} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Center">
                              <AlignCenter className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({textAlign: 'right'})} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Align Right">
                              <AlignRight className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({textAlign: 'justify'})} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Justify">
                              <AlignJustify className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={primaryEl.verticalAlign ?? 'top'}
                              onChange={(e) => updateSelectedElements({verticalAlign: e.target.value as 'top' | 'middle' | 'bottom'})}
                              className="neu-inset-sm rounded-lg px-2 py-1 text-[11px] outline-none"
                              title="Vertical Alignment"
                            >
                              <option value="top">Top Align</option>
                              <option value="middle">Middle Align</option>
                              <option value="bottom">Bottom Align</option>
                            </select>
                            <select
                              value={primaryEl.listType ?? 'none'}
                              onChange={(e) => updateSelectedElements({listType: e.target.value as 'none' | 'bullet' | 'numbered'})}
                              className="neu-inset-sm rounded-lg px-2 py-1 text-[11px] outline-none"
                              title="List Type"
                            >
                              <option value="none">No List</option>
                              <option value="bullet">• Bulleted</option>
                              <option value="numbered">1. Numbered</option>
                            </select>
                          </div>

                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[9px] text-[var(--text-muted)] mb-1">Line H</label>
                                <NumberStepper
                                  size="xs"
                                  step={0.1}
                                  min={0.9}
                                  max={2.5}
                                  ariaLabel="Slide text line height"
                                  value={primaryEl.lineHeight ?? 1.35}
                                  onChange={(val) => updateSelectedElements({lineHeight: val})}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] text-[var(--text-muted)] mb-1">Tracking</label>
                                <NumberStepper
                                  size="xs"
                                  step={0.5}
                                  min={-4}
                                  max={20}
                                  ariaLabel="Slide text tracking"
                                  value={primaryEl.letterSpacing ?? 0}
                                  onChange={(val) => updateSelectedElements({letterSpacing: val})}
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[9px] text-[var(--text-muted)]">Box Padding</label>
                              <NumberStepper
                                size="xs"
                                unit="px"
                                min={0}
                                max={48}
                                ariaLabel="Slide text padding"
                                value={primaryEl.paddingPx ?? 8}
                                onChange={(val) => updateSelectedElements({paddingPx: val})}
                                className="w-36"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <div className="neu-inset-sm flex items-center gap-1 rounded-lg px-1.5 py-1">
                              <input type="color" value={primaryEl.fill && primaryEl.fill !== 'transparent' ? primaryEl.fill : '#FFFFFF'} onChange={(e) => updateSelectedElements({fill: e.target.value})} className="h-4 w-5 border-0 bg-transparent cursor-pointer" />
                              <button type="button" onClick={() => updateSelectedElements({fill: 'transparent'})} className="text-[10px] text-[var(--text-muted)] cursor-pointer">
                                Clear Box Bg
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedElements({
                                  textShadow: primaryEl.textShadow ? '' : '0 3px 10px rgba(15,23,42,0.22)',
                                })
                              }
                              className={`rounded-lg py-1 text-[10px] font-semibold cursor-pointer ${primaryEl.textShadow ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
                            >
                              Text Shadow
                            </button>
                          </div>

                          <input
                            type="url"
                            value={primaryEl.hyperlink ?? ''}
                            onChange={(e) => updateSelectedElements({hyperlink: e.target.value})}
                            placeholder="Hyperlink https://..."
                            className="neu-inset-sm w-full rounded-lg px-2 py-1 text-[11px] outline-none"
                          />
                        </div>
                      )}

                      {/* Shape / Diagram Styling */}
                      {(primaryEl.kind === 'shape' || primaryEl.kind === 'diagram') && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-[var(--text-muted)]">Fill</label>
                              <input type="color" value={primaryEl.fill || '#8174D9'} onChange={(e) => updateSelectedElements({fill: e.target.value})} className="neu-inset-sm h-7 w-full rounded-lg p-0.5 cursor-pointer" />
                            </div>
                            <div>
                              <label className="text-[10px] text-[var(--text-muted)]">Stroke</label>
                              <input type="color" value={primaryEl.stroke && primaryEl.stroke !== 'transparent' ? primaryEl.stroke : '#343746'} onChange={(e) => updateSelectedElements({stroke: e.target.value, strokeWidth: Math.max(2, primaryEl.strokeWidth ?? 2)})} className="neu-inset-sm h-7 w-full rounded-lg p-0.5 cursor-pointer" />
                            </div>
                          </div>
                          {primaryEl.kind === 'diagram' && (
                            <div>
                              <label className="text-[10px] text-[var(--text-muted)]">SmartArt Nodes (comma separated)</label>
                              <input
                                type="text"
                                value={(primaryEl.diagramNodes ?? []).join(', ')}
                                onChange={(e) =>
                                  updateSelectedElements({
                                    diagramNodes: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                                  })
                                }
                                className="neu-inset-sm w-full rounded-lg px-2 py-1 text-[11px] outline-none mt-1"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Image Controls */}
                      {primaryEl.kind === 'image' && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => replaceImageInputRef.current?.click()} className="neu-btn flex-1 rounded-lg py-1 text-[11px] font-semibold cursor-pointer">
                              Replace Image
                            </button>
                            <button type="button" onClick={() => setAssetPickerOpen((v) => !v)} className="neu-btn rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer">
                              Library
                            </button>
                          </div>
                          {assetPickerOpen && assets.length > 0 && (
                            <div className="grid grid-cols-4 gap-1 neu-inset-sm p-1.5 rounded-xl max-h-28 overflow-y-auto">
                              {assets.map((a) => (
                                <button
                                  key={a.id}
                                  type="button"
                                  onClick={() => {
                                    updateSelectedElements({src: a.thumbnail, name: a.name});
                                    setAssetPickerOpen(false);
                                  }}
                                  className="h-10 rounded overflow-hidden cursor-pointer"
                                >
                                  <img src={a.thumbnail} alt={a.name} className="h-full w-full object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="grid grid-cols-3 gap-1.5">
                            <select value={primaryEl.fitMode ?? 'cover'} onChange={(e) => updateSelectedElements({fitMode: e.target.value as 'cover' | 'contain' | 'fill'})} className="neu-inset-sm rounded-lg px-1.5 py-1 text-[10px] outline-none">
                              <option value="cover">Cover</option>
                              <option value="contain">Contain</option>
                              <option value="fill">Fill</option>
                            </select>
                            <button type="button" onClick={() => updateSelectedElements({flipX: !primaryEl.flipX})} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Flip H">
                              <FlipHorizontal2 className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => updateSelectedElements({flipY: !primaryEl.flipY})} className="neu-btn rounded-lg p-1 flex justify-center cursor-pointer" title="Flip V">
                              <FlipVertical2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="space-y-2">
                            <SliderNumberInput
                              compact
                              label="Crop Zoom"
                              unit="×"
                              min={1}
                              max={2.5}
                              step={0.05}
                              hardMin={0.1}
                              ariaLabel="Slide image crop zoom"
                              value={primaryEl.cropZoom ?? 1}
                              onChange={(val) => updateSelectedElements({cropZoom: Math.max(0.1, val)})}
                            />
                            <SliderNumberInput
                              compact
                              label="Rounded Corners"
                              unit="px"
                              min={0}
                              max={120}
                              step={1}
                              hardMin={0}
                              ariaLabel="Slide image rounded corners"
                              value={primaryEl.borderRadius ?? 12}
                              onChange={(val) => updateSelectedElements({borderRadius: Math.max(0, val)})}
                            />
                            <SliderNumberInput
                              compact
                              label="Brightness"
                              unit="%"
                              min={-50}
                              max={50}
                              step={1}
                              ariaLabel="Slide image brightness"
                              value={primaryEl.brightness ?? 0}
                              onChange={(val) => updateSelectedElements({brightness: val})}
                            />
                            <SliderNumberInput
                              compact
                              label="Contrast"
                              unit="%"
                              min={-50}
                              max={50}
                              step={1}
                              ariaLabel="Slide image contrast"
                              value={primaryEl.contrast ?? 0}
                              onChange={(val) => updateSelectedElements({contrast: val})}
                            />
                            <SliderNumberInput
                              compact
                              label="Saturation"
                              unit="%"
                              min={-100}
                              max={100}
                              step={1}
                              ariaLabel="Slide image saturation"
                              value={primaryEl.saturation ?? 0}
                              onChange={(val) => updateSelectedElements({saturation: val})}
                            />
                            <SliderNumberInput
                              compact
                              label="Blur"
                              unit="px"
                              min={0}
                              max={12}
                              step={1}
                              hardMin={0}
                              ariaLabel="Slide image blur"
                              value={primaryEl.blur ?? 0}
                              onChange={(val) => updateSelectedElements({blur: Math.max(0, val)})}
                            />
                          </div>
                          <label className="flex items-center justify-between text-[11px] cursor-pointer">
                            <span>Grayscale</span>
                            <input type="checkbox" checked={Boolean(primaryEl.grayscale)} onChange={(e) => updateSelectedElements({grayscale: e.target.checked})} />
                          </label>
                        </div>
                      )}

                      {/* Media Playback Config */}
                      {primaryEl.kind === 'media' && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                            <span>Playback Settings</span>
                          </div>
                          <label className="flex items-center justify-between cursor-pointer">
                            <span>Autoplay in Present</span>
                            <input type="checkbox" checked={Boolean(primaryEl.autoplay)} onChange={(e) => updateSelectedElements({autoplay: e.target.checked})} />
                          </label>
                          <label className="flex items-center justify-between cursor-pointer">
                            <span>Loop Media</span>
                            <input type="checkbox" checked={Boolean(primaryEl.loop)} onChange={(e) => updateSelectedElements({loop: e.target.checked})} />
                          </label>
                        </div>
                      )}

                      {/* Chart Controls */}
                      {primaryEl.kind === 'chart' && primaryEl.chart && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                          <button
                            type="button"
                            onClick={() => setChartModalElId(primaryEl.id)}
                            className="neu-btn-accent w-full rounded-xl py-2 text-xs font-semibold cursor-pointer"
                          >
                            Edit Chart Spreadsheet Data
                          </button>
                          <select
                            value={primaryEl.chart.chartType}
                            onChange={(e) =>
                              updateSelectedElements({
                                chart: {...primaryEl.chart!, chartType: e.target.value as SlideChartType},
                              })
                            }
                            className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 text-xs outline-none"
                          >
                            <option value="column">Column Chart</option>
                            <option value="bar">Bar Chart</option>
                            <option value="line">Line Chart</option>
                            <option value="area">Area Chart</option>
                            <option value="pie">Pie Chart</option>
                            <option value="doughnut">Doughnut Chart</option>
                            <option value="scatter">Scatter Plot</option>
                            <option value="radar">Radar Chart</option>
                            <option value="combo">Combo Chart</option>
                          </select>
                        </div>
                      )}

                      {/* Table Controls */}
                      {primaryEl.kind === 'table' && primaryEl.table && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedElements({
                                  table: {
                                    ...primaryEl.table!,
                                    rows: [...primaryEl.table!.rows, primaryEl.table!.rows[0].map(() => 'New')],
                                  },
                                })
                              }
                              className="neu-btn rounded-lg py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              + Row
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedElements({
                                  table: {
                                    ...primaryEl.table!,
                                    rows: primaryEl.table!.rows.map((r, ri) => [...r, ri === 0 ? 'Col' : '-']),
                                  },
                                })
                              }
                              className="neu-btn rounded-lg py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              + Column
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-[var(--text-muted)]">Header Bg</label>
                              <input type="color" value={primaryEl.table.headerBg} onChange={(e) => updateSelectedElements({table: {...primaryEl.table!, headerBg: e.target.value}})} className="neu-inset-sm h-7 w-full rounded-lg cursor-pointer" />
                            </div>
                            <div>
                              <label className="text-[10px] text-[var(--text-muted)]">Cell Bg</label>
                              <input type="color" value={primaryEl.table.cellBg} onChange={(e) => updateSelectedElements({table: {...primaryEl.table!, cellBg: e.target.value}})} className="neu-inset-sm h-7 w-full rounded-lg cursor-pointer" />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {rightTab === 'animate' && (
                <div className="space-y-3">
                  <div className="font-semibold text-[var(--text-secondary)]">Slide Transition</div>
                  <select
                    value={activeSlide.transition}
                    onChange={(e) =>
                      updateActiveSlide({transition: e.target.value as SlideTransitionType})
                    }
                    className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value="none">None (Instant)</option>
                    <option value="fade">Fade</option>
                    <option value="push">Push</option>
                    <option value="slide">Slide</option>
                    <option value="wipe">Wipe</option>
                    <option value="split">Split</option>
                    <option value="reveal">Reveal</option>
                    <option value="zoom">Zoom</option>
                    <option value="morph">Morph</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot(activeDeck.slides);
                      persistDeck({
                        ...activeDeck,
                        slides: activeDeck.slides.map((s) => ({...s, transition: activeSlide.transition})),
                      });
                      addToast({type: 'success', title: 'Transition applied to all slides'});
                    }}
                    className="neu-btn w-full rounded-xl py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    Apply Transition to All Slides
                  </button>

                  {primaryEl ? (
                    <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                      <div className="font-semibold text-[var(--text-secondary)]">
                        Object Animation ({primaryEl.name})
                      </div>
                      <select
                        value={primaryEl.animation?.effect ?? 'none'}
                        onChange={(e) =>
                          updateSelectedElements({
                            animation: {
                              effect: e.target.value as SlideAnimationEffect,
                              durationMs: primaryEl.animation?.durationMs ?? 450,
                              delayMs: primaryEl.animation?.delayMs ?? 0,
                              direction: primaryEl.animation?.direction ?? 'left',
                              trigger: primaryEl.animation?.trigger ?? 'on-click',
                              order: primaryEl.animation?.order ?? 1,
                            },
                          })
                        }
                        className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 text-xs outline-none"
                      >
                        <option value="none">No Animation</option>
                        <option value="fade-in">Fade In</option>
                        <option value="fade-out">Fade Out</option>
                        <option value="fly-in">Fly In</option>
                        <option value="fly-out">Fly Out</option>
                        <option value="zoom">Zoom</option>
                        <option value="grow-shrink">Grow &amp; Shrink</option>
                        <option value="rotate">Rotate</option>
                        <option value="float">Float</option>
                        <option value="motion-path">Motion Path</option>
                      </select>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">Duration (ms)</label>
                          <NumberStepper
                            size="xs"
                            step={50}
                            min={100}
                            max={3000}
                            ariaLabel="Animation duration ms"
                            value={primaryEl.animation?.durationMs ?? 450}
                            onChange={(val) =>
                              updateSelectedElements({
                                animation: {
                                  ...(primaryEl.animation ?? {
                                    effect: 'fade-in',
                                    delayMs: 0,
                                    direction: 'left',
                                    trigger: 'on-click',
                                    order: 1,
                                  }),
                                  durationMs: val,
                                },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">Delay (ms)</label>
                          <NumberStepper
                            size="xs"
                            step={50}
                            min={0}
                            max={5000}
                            ariaLabel="Animation delay ms"
                            value={primaryEl.animation?.delayMs ?? 0}
                            onChange={(val) =>
                              updateSelectedElements({
                                animation: {
                                  ...(primaryEl.animation ?? {
                                    effect: 'fade-in',
                                    durationMs: 450,
                                    direction: 'left',
                                    trigger: 'on-click',
                                    order: 1,
                                  }),
                                  delayMs: val,
                                },
                              })
                            }
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPresentingState({open: true, startIndex: activeSlideIndex, presenterView: false})}
                        className="neu-btn-accent w-full rounded-xl py-1.5 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Preview Animation</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--text-muted)] pt-2">
                      Select an object on the slide to add entrance/motion animations.
                    </p>
                  )}

                  {/* Animation Timeline */}
                  <div className="space-y-1 pt-2 border-t border-[var(--border-hairline)]">
                    <div className="text-[10px] font-semibold text-[var(--text-muted)]">Animation Sequence</div>
                    {(activeSlide.elements ?? [])
                      .filter((e) => e.animation && e.animation.effect !== 'none')
                      .map((e, i) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setSelectedElIds([e.id])}
                          className="w-full text-left neu-inset-sm rounded-xl px-2.5 py-1.5 flex items-center justify-between text-[11px] cursor-pointer"
                        >
                          <span className="truncate font-semibold">
                            {i + 1}. {e.name}
                          </span>
                          <span className="text-[10px] text-[var(--accent)]">{e.animation?.effect}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {rightTab === 'slide' && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)]">Slide Title</label>
                    <input type="text" value={activeSlide.title} onChange={(e) => updateActiveSlide({title: e.target.value})} className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 text-xs outline-none mt-0.5" />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)]">Section Name</label>
                    <input type="text" value={activeSlide.section ?? 'Main Deck'} onChange={(e) => updateActiveSlide({section: e.target.value})} className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 text-xs outline-none mt-0.5" />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)]">Master Layout</label>
                    <select
                      value={activeSlide.layout}
                      onChange={(e) =>
                        updateActiveSlide({layout: e.target.value as PresentationSlide['layout']}, true)
                      }
                      className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 text-xs outline-none mt-0.5"
                    >
                      <option value="title">Title Hero</option>
                      <option value="split">Two-Column Split</option>
                      <option value="statement">Key Statement</option>
                      <option value="metrics">Metrics Grid</option>
                      <option value="comparison">Comparison</option>
                      <option value="chart">Data Chart</option>
                      <option value="blank">Minimal Blank</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)]">Background</label>
                      <input type="color" value={activeSlide.background} onChange={(e) => updateActiveSlide({background: e.target.value, backgroundGradient: undefined, backgroundImage: undefined})} className="neu-inset-sm h-8 w-full rounded-xl p-0.5 cursor-pointer" />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)]">Accent</label>
                      <input type="color" value={activeSlide.accentColor} onChange={(e) => updateActiveSlide({accentColor: e.target.value})} className="neu-inset-sm h-8 w-full rounded-xl p-0.5 cursor-pointer" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)] mb-1">Gradient Backgrounds</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BACKGROUND_GRADIENT_PRESETS.map((g) => (
                        <button
                          key={g.name}
                          type="button"
                          onClick={() => updateActiveSlide({background: g.bg, backgroundGradient: g.gradient, backgroundImage: undefined})}
                          className="h-7 rounded-lg border border-white/60 cursor-pointer"
                          style={{background: g.gradient}}
                          title={g.name}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => bgImageInputRef.current?.click()}
                    className="neu-btn w-full rounded-xl py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    Upload Background Image
                  </button>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] mb-1 block">Deck Typography</label>
                    <FontPickerControl
                      compact
                      value={activeSlide.fontFamily}
                      onChange={async (name) => {
                        await loadGoogleFont(name);
                        updateActiveSlide({fontFamily: name});
                      }}
                    />
                  </div>
                </div>
              )}

              {rightTab === 'layers' && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    <Layers className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Slide Objects ({(activeSlide.elements ?? []).length})</span>
                  </div>
                  {[...(activeSlide.elements ?? [])]
                    .sort((a, b) => b.zIndex - a.zIndex)
                    .map((el) => {
                      const sel = selectedElIds.includes(el.id);
                      return (
                        <div
                          key={el.id}
                          onClick={() => setSelectedElIds([el.id])}
                          className={`rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer ${
                            sel ? 'neu-inset-sm text-[var(--accent)]' : 'neu-surface-sm'
                          }`}
                        >
                          <span className="truncate font-medium">{el.name}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateSlideElements((els) =>
                                  els.map((item) => (item.id === el.id ? {...item, hidden: !item.hidden} : item))
                                );
                              }}
                              className="p-0.5 cursor-pointer"
                            >
                              {el.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateSlideElements((els) =>
                                  els.map((item) => (item.id === el.id ? {...item, locked: !item.locked} : item))
                                );
                              }}
                              className="p-0.5 cursor-pointer"
                            >
                              {el.locked ? <Lock className="h-3 w-3 text-amber-500" /> : <Unlock className="h-3 w-3" />}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </aside>
          </>
        )}
      </div>

      {/* 3. BOTTOM STATUS BAR */}
      <footer className="neu-surface rounded-2xl px-3 xl:px-4 py-1.5 flex items-center justify-between gap-3 text-[11px] shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 sm:gap-3 text-[var(--text-secondary)] whitespace-nowrap shrink-0">
          <span className="font-mono-tabular font-semibold">
            Slide {activeSlideIndex + 1} / {activeDeck.slides.length}
          </span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">{activeSlide.section || 'Main Deck'}</span>
          <span>·</span>
          <span className="font-mono-tabular">
            {slideWidth} × {slideHeight}px
          </span>
          <span className="hidden md:inline">·</span>
          <span className="hidden md:flex items-center gap-1 text-[var(--status-success)]">
            <CheckSquare className="h-3 w-3" />
            {autosaveStatus}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`rounded-lg px-2 py-1 flex items-center gap-1 cursor-pointer ${showGrid ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
          >
            <Grid className="h-3 w-3" />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setSnapToGrid((v) => !v)}
            className={`rounded-lg px-2 py-1 flex items-center gap-1 cursor-pointer ${snapToGrid ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
          >
            <Magnet className="h-3 w-3" />
            <span>Snap</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRulers((v) => !v)}
            className={`rounded-lg px-2 py-1 flex items-center gap-1 cursor-pointer ${showRulers ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
          >
            <Ruler className="h-3 w-3" />
            <span>Rulers</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSmartGuides((v) => !v)}
            className={`rounded-lg px-2 py-1 cursor-pointer ${showSmartGuides ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
          >
            Guides
          </button>

          <div className="flex items-center gap-1 border-l border-[var(--border-hairline)] pl-2 relative">
            <button
              type="button"
              onClick={() => {
                const vw = stageWrapperRef.current?.clientWidth ?? 800;
                const vh = stageWrapperRef.current?.clientHeight ?? 480;
                const nextZoom = Math.max(0.3, stageCamera.zoom / 1.2);
                const cx = vw / 2;
                const cy = vh / 2;
                const wx = (cx - stageCamera.panX) / stageCamera.zoom;
                const wy = (cy - stageCamera.panY) / stageCamera.zoom;
                autoFitStageRef.current = false;
                setStageCamera({
                  zoom: nextZoom,
                  panX: cx - wx * nextZoom,
                  panY: cy - wy * nextZoom,
                });
              }}
              className="neu-btn rounded-lg p-1 cursor-pointer"
              title="Zoom Out"
              aria-label="Zoom out slide"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setZoomMenuOpen((v) => !v)}
              className="neu-inset-sm rounded-lg px-2 py-0.5 font-mono-tabular w-14 text-center cursor-pointer hover:text-[var(--accent)]"
              title="Zoom Presets & Fit Slide (Ctrl+0)"
              data-testid="slide-zoom-indicator"
            >
              {Math.round(stageCamera.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => {
                const vw = stageWrapperRef.current?.clientWidth ?? 800;
                const vh = stageWrapperRef.current?.clientHeight ?? 480;
                const nextZoom = Math.min(2.6, stageCamera.zoom * 1.2);
                const cx = vw / 2;
                const cy = vh / 2;
                const wx = (cx - stageCamera.panX) / stageCamera.zoom;
                const wy = (cy - stageCamera.panY) / stageCamera.zoom;
                autoFitStageRef.current = false;
                setStageCamera({
                  zoom: nextZoom,
                  panX: cx - wx * nextZoom,
                  panY: cy - wy * nextZoom,
                });
              }}
              className="neu-btn rounded-lg p-1 cursor-pointer"
              title="Zoom In"
              aria-label="Zoom in slide"
            >
              <ZoomIn className="h-3 w-3" />
            </button>

            {zoomMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="fixed bottom-12 right-12 z-50 neu-surface rounded-2xl p-2 w-44 space-y-1 shadow-xl"
                data-testid="slide-zoom-menu"
              >
                <button
                  type="button"
                  onClick={() => {
                    fitSlideToViewport();
                    setZoomMenuOpen(false);
                  }}
                  className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer flex justify-between"
                >
                  <span>Fit Slide</span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Ctrl+0</span>
                </button>
                {[0.5, 0.75, 1, 1.5, 2].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => {
                      const vw = stageWrapperRef.current?.clientWidth ?? 800;
                      const vh = stageWrapperRef.current?.clientHeight ?? 480;
                      const cx = vw / 2;
                      const cy = vh / 2;
                      const wx = (cx - stageCamera.panX) / stageCamera.zoom;
                      const wy = (cy - stageCamera.panY) / stageCamera.zoom;
                      autoFitStageRef.current = false;
                      setStageCamera({
                        zoom: z,
                        panX: cx - wx * z,
                        panY: cy - wy * z,
                      });
                      setZoomMenuOpen(false);
                    }}
                    className="w-full text-left rounded-xl px-3 py-1.5 text-xs hover:bg-[var(--accent-soft)] cursor-pointer flex justify-between"
                  >
                    <span>Zoom to {Math.round(z * 100)}%</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setEditorFullscreen((v) => !v)}
            className="neu-btn rounded-lg p-1 cursor-pointer"
            title={editorFullscreen ? 'Exit Editor Fullscreen' : 'Fullscreen Editor'}
          >
            {editorFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </footer>

      {/* MODALS */}
      {themesOpen && (
        <PresentationThemesModal
          onClose={() => setThemesOpen(false)}
          onApplyThemeToSlides={handleApplyTheme}
          onCreateDeckFromTheme={(theme) => {
            void loadGoogleFont(theme.headingFont);
            void loadGoogleFont(theme.bodyFont);
            const deck = buildThemeTemplateDeck(theme);
            void db.presentations.put(deck);
            setDecks((prev) => [deck, ...prev]);
            setActiveDeckId(deck.id);
            setActiveSlideIndex(0);
            setSelectedSlideIndices([0]);
            addToast({type: 'success', title: `Created "${deck.name}"`});
          }}
        />
      )}

      {chartModalElement?.chart && (
        <ChartDataEditorModal
          chart={chartModalElement.chart}
          onChange={(nextChart) =>
            updateSlideElements((els) =>
              els.map((e) => (e.id === chartModalElement.id ? {...e, chart: nextChart} : e))
            )
          }
          onClose={() => setChartModalElId(null)}
        />
      )}

      {exportOpen && (
        <PresentationExportModal
          deck={activeDeck}
          selectedSlideIndices={selectedSlideIndices}
          onExportComplete={(fmt, details) => {
            void logExportActivity({targetName: activeDeck.name, format: fmt, details});
          }}
          onClose={() => setExportOpen(false)}
        />
      )}

      {findOpen && (
        <FindReplaceModal
          onFindReplaceAll={handleFindReplaceAll}
          onClose={() => setFindOpen(false)}
        />
      )}

      {versionsOpen && (
        <VersionsAndImportModal
          versions={activeDeck.versions ?? []}
          onSaveVersion={(label) => {
            const ver: PresentationVersion = {
              id: `ver-${Date.now()}`,
              label,
              createdAt: Date.now(),
              slidesSnapshot: JSON.stringify(activeDeck.slides),
            };
            persistDeck({...activeDeck, versions: [ver, ...(activeDeck.versions ?? [])]}, true);
            addToast({type: 'success', title: `Checkpoint "${label}" saved`});
          }}
          onRestoreVersion={(v) => {
            pushUndoSnapshot(activeDeck.slides);
            const restored = JSON.parse(v.slidesSnapshot) as PresentationSlide[];
            persistDeck({...activeDeck, slides: restored}, true);
            setActiveSlideIndex(0);
            addToast({type: 'success', title: `Restored "${v.label}"`});
          }}
          onImportJsonSlides={async (file) => {
            try {
              const txt = await file.text();
              const parsed = JSON.parse(txt) as {slides?: PresentationSlide[]};
              if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
                throw new Error('No slides array found in JSON file');
              }
              pushUndoSnapshot(activeDeck.slides);
              const imported = parsed.slides.map((s, i) => ({
                ...s,
                id: `imp-${Date.now()}-${i}`,
                elements:
                  s.elements && s.elements.length > 0
                    ? s.elements
                    : buildSlideLayoutElements(s, slideWidth, slideHeight),
              }));
              persistDeck({...activeDeck, slides: [...activeDeck.slides, ...imported]}, true);
              addToast({type: 'success', title: `Imported ${imported.length} slides`});
              setVersionsOpen(false);
            } catch {
              addToast({type: 'error', title: 'Invalid presentation JSON file'});
            }
          }}
          onClose={() => setVersionsOpen(false)}
        />
      )}

      {shortcutsOpen && <PresentationShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {presentingState.open && (
        <PresentationPlayerModal
          deck={activeDeck}
          initialSlideIndex={presentingState.startIndex}
          presenterMode={presentingState.presenterView}
          onClose={() => setPresentingState({open: false, startIndex: 0, presenterView: false})}
        />
      )}
    </div>
  );
};

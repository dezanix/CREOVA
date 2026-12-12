import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  BookOpen,
  Droplets,
  FolderOpen,
  HelpCircle,
  Keyboard,
  LayoutDashboard,
  LayoutTemplate,
  MonitorSmartphone,
  Palette,
  PenTool,
  Presentation,
  Search,
  Settings,
  Stamp,
  Type,
  X,
} from 'lucide-react';
import type {WorkspaceId} from '../../types/creova';

interface StudioHelpModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateWorkspace: (id: WorkspaceId) => void;
}

interface WorkspaceGuideItem {
  id: WorkspaceId;
  title: string;
  icon: React.ComponentType<{className?: string}>;
  why: string;
  whatItDoes: string;
  howToUse: string[];
}

interface ShortcutEntry {
  keys: string;
  action: string;
}

interface ShortcutCategory {
  category: string;
  items: ShortcutEntry[];
}

const WORKSPACE_GUIDES: WorkspaceGuideItem[] = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    icon: LayoutDashboard,
    why: 'Central launchpad to jump straight into a new canvas, presentation, or recent project without digging through menus.',
    whatItDoes: 'Displays recent documents, quick workspace launchers, and studio storage status.',
    howToUse: [
      'Pick a Quick Action card to create a new Design Canvas, Template batch, or Presentation.',
      'Click any recent project tile to reopen it right where you left off.',
    ],
  },
  {
    id: 'canvas',
    title: 'Design Canvas',
    icon: PenTool,
    why: 'Your full vector & layout studio for logos, social graphics, icons, UI mockups, illustrations, and print artboards.',
    whatItDoes: 'Infinite multi-artboard workspace with Pen & Curvature tools, Direct Node Editing, Shape Builder, Pathfinder Booleans, per-corner radius control, gradients, effects, SVG import/export, and layers.',
    howToUse: [
      'Choose Select (V), Node Edit (A), Pen (P), or Shape tools from the bottom dock or left rail.',
      'Click-and-drag directly on the artboard to draw shapes at exact dimensions; hold Shift to constrain.',
      'Select any shape and click Edit Nodes (or press A) to convert/drag anchor points and Bézier handles.',
      'Use Corner Radius controls in the right Props panel or drag individual corner handles directly on canvas.',
      'Export selected frames or all artboards to PNG, SVG, or PDF via Export.',
    ],
  },
  {
    id: 'templates',
    title: 'Templates & Bulk',
    icon: LayoutTemplate,
    why: 'Produce consistent branded posts, banners, business cards, and bulk campaign sets in minutes instead of building from scratch.',
    whatItDoes: 'Provides customizable multi-format templates with inline text/color editing and CSV/batch bulk generation.',
    howToUse: [
      'Browse a template category and click Customize to edit headlines, brand colors, and images.',
      'Switch to Bulk Create to apply multiple rows of copy/data across variations automatically.',
      'Send any customized template directly to Design Canvas or export as PNG/SVG.',
    ],
  },
  {
    id: 'brand-kit',
    title: 'Brand Kit & Tokens',
    icon: Stamp,
    why: 'Keeps logos, brand palettes, font pairings, and reusable design tokens consistent across every canvas and slide deck.',
    whatItDoes: 'Stores brand kits (primary/secondary swatches, display/body fonts) and CSS/JSON design tokens accessible inside Design Canvas and Presentation Studio.',
    howToUse: [
      'Create or select a Brand Kit and add your brand colors, typography roles, and logo assets.',
      'Create Design Tokens for spacing, colors, or radii and export them as CSS variables or JSON.',
      'In Design Canvas, open the left Brand drawer to apply kit colors and fonts in one click.',
    ],
  },
  {
    id: 'presentation-studio',
    title: 'Presentation Studio',
    icon: Presentation,
    why: 'Build client pitch decks, brand guidelines, and keynote slides with precision canvas layout tools plus live presenter mode.',
    whatItDoes: 'Multi-slide workspace with infinite pan/zoom canvas, drag-to-draw shapes/text, charts, editable tables, smart snapping, ruler guides, speaker notes, fullscreen Present mode, and PDF/HTML/JSON export.',
    howToUse: [
      'Use the stage dock (Select V, Hand H, Text T, Rect R, Circle O, Triangle, Star, Line L, Arrow) to draw right on slides.',
      'Hold Space + Drag to pan and Ctrl/Cmd + Scroll to zoom smoothly; click Fit Slide (Ctrl+0) to center.',
      'Drag from top/left rulers to create custom alignment guides, or edit properties in the right inspector.',
      'Click Present when ready to launch the fullscreen slide deck view.',
    ],
  },
  {
    id: 'color-lab',
    title: 'Color Lab',
    icon: Palette,
    why: 'Explore harmonious color schemes and verify WCAG text contrast before committing colors to your brand or layout.',
    whatItDoes: 'Generates complementary, analogous, triadic, split-complementary, and monochromatic palettes, extracts palettes from images, and runs live WCAG AA/AAA contrast checks.',
    howToUse: [
      'Pick a base color or adjust hue/saturation to generate balanced 5-color harmonies.',
      'Test foreground/background pairs in the Contrast Checker for AA and AAA compliance.',
      'Save finished palettes directly into your Brand Kit or copy hex/RGB/HSL values.',
    ],
  },
  {
    id: 'gradient-studio',
    title: 'Gradient Studio',
    icon: Droplets,
    why: 'Craft multi-stop linear, radial, and conic gradients and mesh backdrops with live CSS output.',
    whatItDoes: 'Interactive gradient stop editor with angle/position sliders, curated presets, and copyable CSS/PNG exports.',
    howToUse: [
      'Add, reorder, or recolor gradient stops and choose Linear, Radial, or Conic type.',
      'Adjust angle and spread live on the preview stage.',
      'Copy the generated CSS gradient or save/apply it across your design projects.',
    ],
  },
  {
    id: 'typography-lab',
    title: 'Typography Lab',
    icon: Type,
    why: 'Preview font pairings, modular type scales, line-height, and letter-spacing in real headlines and body copy.',
    whatItDoes: 'Interactive type specimen tester pairing display and body fonts with modular scale ratios and CSS token export.',
    howToUse: [
      'Select Display and Body font families and pick a Modular Scale ratio (e.g. Major Third 1.25).',
      'Edit sample headline and paragraph text live to judge readability and hierarchy.',
      'Copy the generated CSS typography rules for web or Brand Kit.',
    ],
  },
  {
    id: 'mockup-studio',
    title: 'Mockup Studio',
    icon: MonitorSmartphone,
    why: 'Present your finished UI screens, posters, or brand assets inside polished device frames for client showcases.',
    whatItDoes: 'Places uploaded artwork or saved canvas designs into phone, laptop, tablet, and browser frames with custom studio backgrounds.',
    howToUse: [
      'Select a device frame (Phone, Laptop, Tablet, Browser) and studio backdrop.',
      'Upload an image or load one of your Design Canvas / Project Library designs.',
      'Adjust padding, corner rounding, and drop shadow, then download a crisp PNG showcase.',
    ],
  },
  {
    id: 'project-library',
    title: 'Project Library',
    icon: FolderOpen,
    why: 'Organize, search, duplicate, or clean up all locally saved CREOVA projects in one dedicated workspace.',
    whatItDoes: 'Lists every saved canvas and presentation project stored in local IndexedDB with search, filtering, duplication, and delete.',
    howToUse: [
      'Use the top search bar or workspace filter to locate any design.',
      'Click Open to resume editing, Duplicate to branch a variation, or Delete to remove old drafts.',
    ],
  },
  {
    id: 'settings',
    title: 'Settings',
    icon: Settings,
    why: 'Tune canvas grid/snapping behavior, UI theme, custom accent color, and local workspace preferences.',
    whatItDoes: 'Controls Neumorphic Light vs. Colorful theme, accent color, default grid/snap toggles, undo history depth, and local storage management.',
    howToUse: [
      'Switch between Light and Colorful Neumorphic themes or pick a custom studio accent color.',
      'Configure default Show Grid, Snap to Grid, and undo history depth.',
    ],
  },
];

const SHORTCUT_CATEGORIES: ShortcutCategory[] = [
  {
    category: 'Global Studio',
    items: [
      {keys: 'Ctrl / Cmd + K', action: 'Open Command Palette & Quick Search'},
      {keys: 'Ctrl / Cmd + S', action: 'Save active project locally'},
      {keys: 'Ctrl / Cmd + Z', action: 'Undo last edit'},
      {keys: 'Ctrl / Cmd + Shift + Z', action: 'Redo edit'},
    ],
  },
  {
    category: 'Design Canvas & Viewport',
    items: [
      {keys: 'V', action: 'Select Tool (Move, Resize, Rotate)'},
      {keys: 'H', action: 'Hand Pan Tool'},
      {keys: 'Space + Drag', action: 'Pan smoothly anywhere on canvas'},
      {keys: 'Ctrl / Cmd + Wheel', action: 'Zoom smoothly toward cursor position'},
      {keys: 'Ctrl / Cmd + 0', action: 'Zoom to fit active artboard'},
      {keys: 'Ctrl / Cmd + 1', action: 'Fit all artboards in viewport'},
      {keys: 'Ctrl / Cmd + =', action: 'Zoom In'},
      {keys: 'Ctrl / Cmd + -', action: 'Zoom Out'},
      {keys: 'Shift + Drag', action: 'Constrain proportions or 15° rotation'},
      {keys: 'Alt + Drag', action: 'Duplicate selection while dragging'},
    ],
  },
  {
    category: 'Pen & Direct Node Editing',
    items: [
      {keys: 'A', action: 'Direct Node Selection Tool (Edit Anchor Points)'},
      {keys: 'P', action: 'Bézier Pen Tool (Click straight, Drag curve)'},
      {keys: 'Shift + C', action: 'Curvature Path Tool'},
      {keys: 'B', action: 'Freehand Brush Tool'},
      {keys: 'Shift + M', action: 'Shape Builder Tool (Drag across shapes to unite; Alt+Drag to subtract)'},
      {keys: 'Double-Click Anchor', action: 'Cycle node mode: Corner -> Smooth -> Symmetric'},
      {keys: 'Click Path Segment', action: 'Insert new anchor node along edge'},
      {keys: 'Alt + Drag Handle', action: 'Break handle symmetry (independent cusp)'},
      {keys: 'Enter / Escape', action: 'Finish or cancel active Pen / Curvature path'},
    ],
  },
  {
    category: 'Shapes, Corners & Layers',
    items: [
      {keys: 'R / O / T / L', action: 'Rectangle / Circle / Text / Line drawing tools'},
      {keys: 'Click Corner Handle', action: 'Select a specific corner for individual radius control'},
      {keys: 'Shift + Click Corner', action: 'Multi-select specific corners together'},
      {keys: 'Ctrl / Cmd + D', action: 'Duplicate selected object(s)'},
      {keys: 'Ctrl / Cmd + G', action: 'Group selected objects'},
      {keys: 'Ctrl / Cmd + Shift + G', action: 'Ungroup selected group'},
      {keys: 'Arrow Keys', action: 'Nudge 1px (Shift + Arrow for 10px)'},
      {keys: 'Delete / Backspace', action: 'Delete selected objects or anchor nodes'},
    ],
  },
  {
    category: 'Presentation Studio',
    items: [
      {keys: 'V / H / Z', action: 'Select, Hand Pan, or Zoom Tool (Click In, Alt+Click Out, Drag Region)'},
      {keys: 'T / R / O / L', action: 'Drag-to-draw Text, Rectangle, Circle, or Line on slide'},
      {keys: 'Space + Drag', action: 'Pan the slide viewport'},
      {keys: 'Ctrl / Cmd + Wheel', action: 'Zoom slide stage toward cursor'},
      {keys: 'Ctrl / Cmd + 0', action: 'Fit slide cleanly in viewport'},
      {keys: 'Shift + Drag Corner', action: 'Resize slide element keeping aspect ratio'},
      {keys: 'Double-Click Text', action: 'Edit slide text inline'},
      {keys: 'PageDown / PageUp / Arrows (Present)', action: 'Navigate slides in fullscreen Present mode'},
    ],
  },
];

export const StudioHelpModal: React.FC<StudioHelpModalProps> = ({
  open,
  onClose,
  onNavigateWorkspace,
}) => {
  const [tab, setTab] = useState<'guide' | 'shortcuts'>('guide');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const filteredGuides = useMemo(() => {
    if (!q) return WORKSPACE_GUIDES;
    return WORKSPACE_GUIDES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.why.toLowerCase().includes(q) ||
        g.whatItDoes.toLowerCase().includes(q) ||
        g.howToUse.some((step) => step.toLowerCase().includes(q))
    );
  }, [q]);

  const filteredShortcuts = useMemo(() => {
    if (!q) return SHORTCUT_CATEGORIES;
    return SHORTCUT_CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (item) =>
          item.keys.toLowerCase().includes(q) ||
          item.action.toLowerCase().includes(q) ||
          cat.category.toLowerCase().includes(q)
      ),
    })).filter((cat) => cat.items.length > 0);
  }, [q]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
      onClick={onClose}
      data-testid="studio-help-modal"
    >
      <div
        className="neu-surface w-full max-w-4xl max-h-[86vh] rounded-3xl p-5 sm:p-6 flex flex-col gap-4 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="neu-inset-sm h-10 w-10 rounded-2xl flex items-center justify-center text-[var(--accent)] shrink-0">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">CREOVA Studio Guide & Shortcuts</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Learn why each studio tool exists, how to use it, and master every design shortcut.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="neu-btn rounded-xl p-2 cursor-pointer"
            aria-label="Close help modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls Row: Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="neu-inset-sm flex items-center gap-1 rounded-2xl p-1">
            <button
              type="button"
              onClick={() => setTab('guide')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'guide' ? 'neu-surface-sm text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Workspace Guide</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('shortcuts')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'shortcuts' ? 'neu-surface-sm text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Keyboard Shortcuts</span>
            </button>
          </div>

          <div className="neu-inset-sm flex items-center gap-2 rounded-xl px-3 py-1.5 w-full sm:w-72">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools, workspaces, shortcuts..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
          {tab === 'guide' ? (
            filteredGuides.length === 0 ? (
              <div className="neu-inset-sm rounded-2xl p-8 text-center text-xs text-[var(--text-muted)]">
                No studio guide entries match "{query}".
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredGuides.map((guide) => {
                  const Icon = guide.icon;
                  return (
                    <div
                      key={guide.id}
                      className="neu-surface-sm rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="neu-inset-sm h-8 w-8 rounded-xl flex items-center justify-center text-[var(--accent)] shrink-0">
                              <Icon className="h-4 w-4" />
                            </div>
                            <h3 className="font-display text-sm font-bold">{guide.title}</h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateWorkspace(guide.id);
                              onClose();
                            }}
                            className="neu-btn rounded-xl px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <span>Open</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)]">Why use it: </span>
                          {guide.why}
                        </div>

                        <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)]">What it does: </span>
                          {guide.whatItDoes}
                        </div>

                        <div className="space-y-1 pt-1 border-t border-[var(--border-hairline)]">
                          <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                            How to use
                          </div>
                          <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                            {guide.howToUse.map((step, idx) => (
                              <li key={idx}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredShortcuts.length === 0 ? (
            <div className="neu-inset-sm rounded-2xl p-8 text-center text-xs text-[var(--text-muted)]">
              No shortcuts match "{query}".
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredShortcuts.map((group) => (
                <div key={group.category} className="neu-surface-sm rounded-2xl p-4 space-y-2.5">
                  <h3 className="font-display text-xs font-bold text-[var(--accent)]">
                    {group.category}
                  </h3>
                  <div className="space-y-1.5">
                    {group.items.map((item) => (
                      <div
                        key={`${group.category}-${item.keys}`}
                        className="flex items-center justify-between gap-3 py-1 border-b border-[var(--border-hairline)] last:border-b-0"
                      >
                        <span className="text-xs text-[var(--text-secondary)]">{item.action}</span>
                        <kbd className="neu-inset-sm rounded-lg px-2 py-0.5 font-mono-tabular text-[11px] font-semibold whitespace-nowrap shrink-0">
                          {item.keys}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

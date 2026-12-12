import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Clock,
  Download,
  Droplets,
  FileBadge2,
  FolderOpen,
  HardDrive,
  LayoutTemplate,
  MonitorSmartphone,
  Palette,
  PenTool,
  Plus,
  Presentation,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Type,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  createProjectWithDocument,
  db,
  deleteProjectCascade,
  restoreProject,
  softDeleteProject,
} from '../db/database';
import {getStorageQuotaInfo} from '../storage/opfs';
import {useAppStore} from '../store/useAppStore';
import type {
  BrandKitRecord,
  EditableTemplateRecord,
  ExportHistoryRecord,
  ProjectRecord,
  ProjectTemplate,
  SavedGradient,
  SavedPalette,
  WorkspaceId,
} from '../types/creova';
import {
  applyPlaceholdersToFabricJson,
  BUILT_IN_TEMPLATES,
  getTemplateDefaults,
} from '../utils/editableTemplates';
import {buildGradientCSS} from '../utils/gradient';
import {PROJECT_TEMPLATES} from '../utils/projectTemplates';
import {formatBytes} from '../utils/sanitize';
import {useOnlineStatus} from '../components/pwa/useOnlineStatus';

const TOOL_CARDS: Array<{
  id: WorkspaceId;
  title: string;
  desc: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'canvas', title: 'Design Canvas', desc: 'Vector, Bezier Pen & Canva studio', icon: PenTool},
  {id: 'templates', title: 'Templates & Bulk', desc: 'CVs, Logos, Posters & CSV batching', icon: LayoutTemplate},
  {id: 'brand-kit', title: 'Brand Kit & Tokens', desc: 'Logos, fonts & design variables', icon: Sparkles},
  {id: 'presentation-studio', title: 'Slides Studio', desc: 'Decks, speaker notes & presenter', icon: Presentation},
  {id: 'color-lab', title: 'Color Lab', desc: 'OKLCH harmonies & WCAG contrast', icon: Palette},
  {id: 'gradient-studio', title: 'Gradient Studio', desc: 'Multi-stop linear, radial & conic', icon: Droplets},
  {id: 'typography-lab', title: 'Typography Lab', desc: 'Bundled, Google & custom fonts', icon: Type},
  {id: 'mockup-studio', title: 'Mockup Studio', desc: 'Device frames & showcase exports', icon: MonitorSmartphone},
  {id: 'project-library', title: 'Project Library', desc: 'Local backup, restore & archive', icon: FolderOpen},
];

type DesignFilterTab = 'All' | 'CV / Resume' | 'Logos' | 'Posters' | 'Print' | 'Social';

export const DashboardWorkspace: React.FC = () => {
  const setWorkspace = useAppStore((s) => s.setWorkspace);
  const openProjectInCanvas = useAppStore((s) => s.openProjectInCanvas);
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const settings = useAppStore((s) => s.settings);
  const toggleFavoriteTool = useAppStore((s) => s.toggleFavoriteTool);
  const addToast = useAppStore((s) => s.addToast);
  const isOnline = useOnlineStatus();

  const [allProjects, setAllProjects] = useState<ProjectRecord[]>([]);
  const [recentTab, setRecentTab] = useState<'active' | 'trash'>('active');
  const [decksCount, setDecksCount] = useState(0);
  const [exportsList, setExportsList] = useState<ExportHistoryRecord[]>([]);
  const [brandKits, setBrandKits] = useState<BrandKitRecord[]>([]);
  const [tokensCount, setTokensCount] = useState(0);
  const [palettes, setPalettes] = useState<SavedPalette[]>([]);
  const [gradients, setGradients] = useState<SavedGradient[]>([]);
  const [formatTab, setFormatTab] = useState<DesignFilterTab>('All');
  const [quota, setQuota] = useState({
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
    opfsAvailable: false,
  });

  useEffect(() => {
    const loadDashboard = async () => {
      const [
        projList,
        presCount,
        exportLogs,
        kits,
        tokCount,
        palList,
        gradList,
        quotaInfo,
      ] = await Promise.all([
        db.projects.orderBy('updatedAt').reverse().toArray(),
        db.presentations.count(),
        db.exportLogs.orderBy('timestamp').reverse().limit(5).toArray(),
        db.brandKits.orderBy('updatedAt').reverse().toArray(),
        db.tokens.count(),
        db.palettes.orderBy('createdAt').reverse().limit(4).toArray(),
        db.gradients.orderBy('createdAt').reverse().limit(4).toArray(),
        getStorageQuotaInfo(),
      ]);
      setAllProjects(projList);
      setDecksCount(presCount);
      setExportsList(exportLogs);
      setBrandKits(kits);
      setTokensCount(tokCount);
      setPalettes(palList);
      setGradients(gradList);
      setQuota(quotaInfo);
    };
    void loadDashboard();
  }, []);

  const handleQuickFormat = async (tpl: ProjectTemplate) => {
    const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await createProjectWithDocument({
      id,
      name: tpl.name,
      templateName: tpl.name,
      width: tpl.width,
      height: tpl.height,
      background: tpl.background,
      category: tpl.category,
    });
    openProjectInCanvas(id);
    addToast({
      type: 'success',
      title: `Created ${tpl.name}`,
      description: `${tpl.width} × ${tpl.height} px`,
    });
  };

  const handleLaunchEditableTemplate = async (tpl: EditableTemplateRecord) => {
    const filledJson = applyPlaceholdersToFabricJson(tpl.fabricJson, getTemplateDefaults(tpl));
    const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await createProjectWithDocument({
      id,
      name: tpl.name,
      templateName: tpl.category,
      width: tpl.width,
      height: tpl.height,
      background: tpl.background,
      fabricJson: filledJson,
      category: tpl.category,
    });
    openProjectInCanvas(id);
    addToast({type: 'success', title: `Opened "${tpl.name}" in Design Canvas`});
  };

  const handleMoveToTrash = async (proj: ProjectRecord) => {
    const deletedAt = await softDeleteProject(proj.id);
    setAllProjects((prev) =>
      prev.map((p) => (p.id === proj.id ? {...p, deletedAt, updatedAt: deletedAt} : p))
    );
    addToast({type: 'info', title: 'Moved to Trash', description: proj.name});
  };

  const handleRestoreProject = async (proj: ProjectRecord) => {
    await restoreProject(proj.id);
    setAllProjects((prev) =>
      prev.map((p) => (p.id === proj.id ? {...p, deletedAt: undefined, updatedAt: Date.now()} : p))
    );
    addToast({type: 'success', title: 'Design restored', description: proj.name});
  };

  const handleDeleteForever = async (proj: ProjectRecord) => {
    await deleteProjectCascade(proj.id);
    setAllProjects((prev) => prev.filter((p) => p.id !== proj.id));
    addToast({type: 'info', title: 'Deleted permanently', description: proj.name});
  };

  const activeProjects = useMemo(() => allProjects.filter((p) => !p.deletedAt), [allProjects]);
  const trashedProjects = useMemo(() => allProjects.filter((p) => Boolean(p.deletedAt)), [allProjects]);
  const projects = useMemo(
    () => (recentTab === 'active' ? activeProjects.slice(0, 6) : trashedProjects),
    [activeProjects, recentTab, trashedProjects]
  );
  const totalProjectsCount = activeProjects.length;

  const filteredFormats = useMemo(() => {
    if (formatTab === 'All') return PROJECT_TEMPLATES;
    if (formatTab === 'CV / Resume')
      return PROJECT_TEMPLATES.filter((t) => t.category === 'CV / Resume');
    if (formatTab === 'Logos')
      return PROJECT_TEMPLATES.filter((t) => t.category === 'Branding');
    if (formatTab === 'Posters')
      return PROJECT_TEMPLATES.filter((t) => t.category === 'Posters');
    if (formatTab === 'Print')
      return PROJECT_TEMPLATES.filter((t) =>
        ['CV / Resume', 'Posters', 'Print'].includes(t.category)
      );
    return PROJECT_TEMPLATES.filter((t) =>
      ['Social', 'Video', 'Presentation'].includes(t.category)
    );
  }, [formatTab]);

  const featuredTemplates = useMemo(() => {
    if (formatTab === 'All') {
      return BUILT_IN_TEMPLATES.filter((t) =>
        ['CV / Resume', 'Logos', 'Posters', 'Business Cards', 'Flyers'].includes(t.category)
      ).slice(0, 6);
    }
    if (formatTab === 'CV / Resume')
      return BUILT_IN_TEMPLATES.filter((t) => t.category === 'CV / Resume');
    if (formatTab === 'Logos') return BUILT_IN_TEMPLATES.filter((t) => t.category === 'Logos');
    if (formatTab === 'Posters') return BUILT_IN_TEMPLATES.filter((t) => t.category === 'Posters');
    if (formatTab === 'Print')
      return BUILT_IN_TEMPLATES.filter((t) =>
        ['CV / Resume', 'Posters', 'Business Cards', 'Flyers', 'Certificates'].includes(t.category)
      );
    return BUILT_IN_TEMPLATES.filter((t) =>
      ['Social media', 'Marketing', 'Presentations'].includes(t.category)
    );
  }, [formatTab]);

  const favoriteTools = TOOL_CARDS.filter((t) => settings.favoriteTools.includes(t.id));

  return (
    <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6 py-1 sm:py-2">
      {/* Studio Command Banner */}
      <section className="neu-surface neu-pastel-accent rounded-3xl p-4 sm:p-6 md:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent)]">
            <span>CREOVA Graphic & Vector Studio</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-[var(--status-success)]" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[var(--status-warning)]" />
              )}
              {isOnline ? 'Local Workspace Ready' : 'Offline Mode Active'}
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5 text-balance">
            Create beyond imagination.
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
            Design posters, brand logos, A4 CVs, business cards, vector illustrations, and
            print-ready assets with precision Bezier paths, Pathfinder booleans, and offline storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            className="neu-btn-accent flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Project</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspace('templates')}
            className="neu-btn flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium whitespace-nowrap cursor-pointer"
          >
            <LayoutTemplate className="h-4 w-4 text-[var(--accent)]" />
            <span>Templates</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspace('canvas')}
            className="neu-btn flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium whitespace-nowrap cursor-pointer"
          >
            <PenTool className="h-4 w-4 text-[var(--accent)]" />
            <span>Open Canvas</span>
          </button>
        </div>
      </section>

      {/* 4 Live Studio Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="neu-surface-sm rounded-3xl p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">Studio Projects</p>
            <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-1">{totalProjectsCount}</p>
            <button
              type="button"
              onClick={() => setWorkspace('project-library')}
              className="mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <span>Manage library</span>
              <ArrowRight className="h-3 w-3 shrink-0" />
            </button>
          </div>
          <div className="hidden sm:flex neu-inset rounded-2xl p-2.5 sm:p-3 text-[var(--accent)] shrink-0">
            <FolderOpen className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>

        <div className="neu-surface-sm rounded-3xl p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">Presentation Decks</p>
            <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-1">
              {decksCount}
            </p>
            <button
              type="button"
              onClick={() => setWorkspace('presentation-studio')}
              className="mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <span>Open Slides Studio</span>
              <ArrowRight className="h-3 w-3 shrink-0" />
            </button>
          </div>
          <div className="hidden sm:flex neu-inset rounded-2xl p-2.5 sm:p-3 text-[var(--accent)] shrink-0">
            <Presentation className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>

        <div className="neu-surface-sm rounded-3xl p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">Brand Kits & Tokens</p>
            <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-1">
              {brandKits.length} · {tokensCount}
            </p>
            <button
              type="button"
              onClick={() => setWorkspace('brand-kit')}
              className="mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <span>Edit brand tokens</span>
              <ArrowRight className="h-3 w-3 shrink-0" />
            </button>
          </div>
          <div className="hidden sm:flex neu-inset rounded-2xl p-2.5 sm:p-3 text-[var(--accent)] shrink-0">
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>

        <div className="neu-surface-sm rounded-3xl p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">Device Storage</p>
            <p className="font-mono-tabular text-base sm:text-lg font-bold mt-1 truncate">
              {formatBytes(quota.usageBytes)}
            </p>
            <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-1 truncate">
              {exportsList.length} recent exports · {quota.opfsAvailable ? 'OPFS' : 'IndexedDB'}
            </p>
          </div>
          <div className="hidden sm:flex neu-inset rounded-2xl p-2.5 sm:p-3 text-[var(--accent)] shrink-0">
            <HardDrive className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>
      </section>

      {/* Canva-Style Design Launcher: Formats + Featured Multi-Layer Templates */}
      <section className="neu-surface rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold">What will you design today?</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Start with a blank artboard preset or launch a multi-layer editable template.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'CV / Resume', 'Logos', 'Posters', 'Print', 'Social'] as DesignFilterTab[]).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFormatTab(tab)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    formatTab === tab ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
                  }`}
                >
                  {tab}
                </button>
              )
            )}
          </div>
        </div>

        {/* Blank Format Sizes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
          {filteredFormats.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => void handleQuickFormat(tpl)}
              className="neu-surface-sm rounded-2xl p-4 text-left hover:translate-y-[-2px] transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  {tpl.category}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--accent)]">
                  {tpl.width}×{tpl.height}
                </span>
              </div>
              <p className="font-semibold text-sm mt-2 truncate">{tpl.name}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                {tpl.description}
              </p>
            </button>
          ))}
        </div>

        {/* Ready-to-Edit Multi-Layer Templates */}
        {featuredTemplates.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <FileBadge2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                Editable Multi-Layer Templates ({featuredTemplates.length})
              </span>
              <button
                type="button"
                onClick={() => setWorkspace('templates')}
                className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Explore all {BUILT_IN_TEMPLATES.length} templates
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {featuredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleLaunchEditableTemplate(tpl)}
                  className="neu-inset-sm rounded-2xl p-3.5 text-left hover:translate-y-[-2px] transition-transform cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--accent)]">
                      {tpl.category}
                    </div>
                    <div className="text-sm font-semibold truncate mt-0.5">{tpl.name}</div>
                    <div className="font-mono-tabular text-[11px] text-[var(--text-muted)] mt-0.5">
                      {tpl.width} × {tpl.height} px
                    </div>
                  </div>
                  <div
                    className="h-12 w-12 rounded-xl border border-white/70 shrink-0 shadow-xs"
                    style={{backgroundColor: tpl.background}}
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recent Projects & Trash */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-3">
            <h3 className="font-display text-lg font-bold">
              {recentTab === 'active' ? 'Recent Designs' : 'Deleted Designs (Trash)'}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRecentTab('active')}
                className={`rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer ${
                  recentTab === 'active' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
                }`}
              >
                Active ({activeProjects.length})
              </button>
              <button
                type="button"
                onClick={() => setRecentTab('trash')}
                className={`rounded-xl px-3 py-1 text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  recentTab === 'trash' ? 'neu-inset text-[var(--status-danger)]' : 'neu-btn'
                }`}
              >
                <Trash2 className="h-3 w-3" />
                <span>Trash ({trashedProjects.length})</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWorkspace('project-library')}
            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            View all
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="neu-inset rounded-3xl p-8 text-center">
            <p className="text-sm font-semibold">
              {recentTab === 'active' ? 'No saved projects yet' : 'Trash is empty'}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {recentTab === 'active'
                ? 'Launch a CV, Logo, or Poster template above or start a blank canvas.'
                : 'Deleted designs stay here so you can restore them anytime.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((proj) => (
              <div
                key={proj.id}
                className="neu-surface rounded-3xl p-4 flex flex-col gap-3 hover:translate-y-[-2px] transition-transform"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!proj.deletedAt) openProjectInCanvas(proj.id);
                  }}
                  className={`neu-inset aspect-video w-full rounded-2xl overflow-hidden flex items-center justify-center ${
                    proj.deletedAt ? 'opacity-70 cursor-default' : 'cursor-pointer'
                  }`}
                >
                  {proj.thumbnail ? (
                    <img
                      src={proj.thumbnail}
                      alt={proj.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <PenTool className="h-7 w-7 text-[var(--text-muted)] opacity-50" />
                  )}
                </button>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{proj.name}</span>
                    {proj.favorite && !proj.deletedAt && (
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>{proj.templateName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">
                      {proj.deletedAt ? 'In Trash' : proj.status || 'active'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {new Date(proj.deletedAt ?? proj.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {recentTab === 'active' ? (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openProjectInCanvas(proj.id)}
                      className="neu-btn-accent flex-1 rounded-xl py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Open Canvas
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveToTrash(proj)}
                      className="neu-btn rounded-xl p-1.5 text-[var(--status-danger)] cursor-pointer"
                      title={`Delete ${proj.name}`}
                      aria-label={`Delete ${proj.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleRestoreProject(proj)}
                      className="neu-btn-accent flex-1 rounded-xl py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteForever(proj)}
                      className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--status-danger)] flex items-center gap-1 cursor-pointer"
                      title={`Delete ${proj.name} forever`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Forever</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Studio Activity Feed: Recent Exports & Brand Kit */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* Recent Exports Feed */}
        <div className="neu-surface rounded-3xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold">Recent Exports</h3>
            <button
              type="button"
              onClick={() => setWorkspace('canvas')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Export Center
            </button>
          </div>
          {exportsList.length === 0 ? (
            <div className="neu-inset-sm rounded-2xl p-4 text-xs text-[var(--text-muted)] text-center">
              PNG, SVG, PDF & ZIP exports appear here automatically.
            </div>
          ) : (
            <div className="space-y-2">
              {exportsList.map((exp) => (
                <div
                  key={exp.id}
                  className="neu-inset-sm rounded-2xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Download className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{exp.targetName}</div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {exp.format} · {exp.details}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] shrink-0">
                    {new Date(exp.timestamp).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Brand Kit Quick Access */}
        <div className="neu-surface rounded-3xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold">Brand Identity</h3>
            <button
              type="button"
              onClick={() => setWorkspace('brand-kit')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Brand Kit
            </button>
          </div>
          {brandKits.length === 0 ? (
            <div className="neu-inset-sm rounded-2xl p-4 text-xs text-[var(--text-muted)] text-center">
              Create your brand colors and typography pairings in Brand Kit.
            </div>
          ) : (
            <div className="space-y-2.5">
              {brandKits.slice(0, 2).map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => setWorkspace('brand-kit')}
                  className="neu-inset-sm w-full rounded-2xl p-3 text-left cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">{kit.name}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {kit.headingFont}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {kit.colors.slice(0, 6).map((hex, i) => (
                      <span
                        key={`${kit.id}-${i}`}
                        className="h-5 w-5 rounded-md border border-white/70"
                        style={{backgroundColor: hex}}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Creative Workspaces Grid */}
      <section>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="font-display text-lg font-bold">Creative Workspaces</h3>
          <span className="text-xs text-[var(--text-muted)]">
            {favoriteTools.length} pinned
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TOOL_CARDS.map((tool) => {
            const Icon = tool.icon;
            const isFav = settings.favoriteTools.includes(tool.id);
            return (
              <div
                key={tool.id}
                className="neu-surface-sm rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspace(tool.id)}
                    className="neu-inset rounded-xl p-2.5 text-[var(--accent)] cursor-pointer"
                    aria-label={`Open ${tool.title}`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavoriteTool(tool.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-amber-500 cursor-pointer"
                    aria-label={isFav ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
                    title={isFav ? 'Pinned to favorites' : 'Pin tool'}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`}
                    />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspace(tool.id)}
                  className="text-left cursor-pointer group"
                >
                  <div className="text-sm font-semibold group-hover:text-[var(--accent)]">
                    {tool.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">{tool.desc}</div>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Palettes & Gradients */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="neu-surface rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold">Recent Palettes</h3>
            <button
              type="button"
              onClick={() => setWorkspace('color-lab')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Open Color Lab
            </button>
          </div>
          <div className="space-y-3">
            {palettes.map((pal) => (
              <button
                key={pal.id}
                type="button"
                onClick={() => setWorkspace('color-lab')}
                className="w-full neu-inset-sm rounded-2xl p-3 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="text-left min-w-0">
                  <div className="text-xs font-semibold truncate">{pal.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)] capitalize">
                    {pal.harmonyType}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {pal.colors.slice(0, 5).map((hex, i) => (
                    <span
                      key={`${pal.id}-${i}`}
                      className="h-6 w-6 rounded-lg border border-white/60"
                      style={{backgroundColor: hex}}
                    />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="neu-surface rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold">Recent Gradients</h3>
            <button
              type="button"
              onClick={() => setWorkspace('gradient-studio')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Open Gradient Studio
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {gradients.map((grad) => (
              <button
                key={grad.id}
                type="button"
                onClick={() => setWorkspace('gradient-studio')}
                className="neu-surface-sm rounded-2xl p-2.5 text-left cursor-pointer"
              >
                <div
                  className="h-16 w-full rounded-xl border border-white/60"
                  style={{
                    background: buildGradientCSS({
                      type: grad.type,
                      angle: grad.angle,
                      stops: grad.stops,
                    }),
                  }}
                />
                <div className="mt-2 text-xs font-semibold truncate">{grad.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] capitalize">
                  {grad.type} · {grad.angle}°
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

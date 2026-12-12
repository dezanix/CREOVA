import React, {useState} from 'react';
import {motion, AnimatePresence} from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Command,
  Droplets,
  FolderOpen,
  HelpCircle,
  Info,
  LayoutDashboard,
  LayoutTemplate,
  Menu,
  MonitorSmartphone,
  Palette,
  PenTool,
  Presentation,
  Redo2,
  Search,
  Settings,
  Sparkles,
  Stamp,
  Sun,
  Type,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import {useAppStore} from '../../store/useAppStore';
import type {WorkspaceId} from '../../types/creova';
import {CreovaLogo} from '../common/CreovaLogo';
import {PWAInstallButton} from '../pwa/PWAInstallButton';
import {useOnlineStatus} from '../pwa/useOnlineStatus';
import {AppInfoModal} from '../common/AppInfoModal';
import {StudioHelpModal} from '../common/StudioHelpModal';

export interface NavItem {
  id: WorkspaceId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{className?: string}>;
}

export const WORKSPACE_NAV: NavItem[] = [
  {id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard},
  {id: 'canvas', label: 'Design Canvas', shortLabel: 'Canvas', icon: PenTool},
  {id: 'templates', label: 'Templates & Bulk', shortLabel: 'Templates', icon: LayoutTemplate},
  {id: 'brand-kit', label: 'Brand Kit & Tokens', shortLabel: 'Brand', icon: Stamp},
  {id: 'presentation-studio', label: 'Presentation Studio', shortLabel: 'Slides', icon: Presentation},
  {id: 'color-lab', label: 'Color Lab', shortLabel: 'Colors', icon: Palette},
  {id: 'gradient-studio', label: 'Gradient Studio', shortLabel: 'Gradient', icon: Droplets},
  {id: 'typography-lab', label: 'Typography Lab', shortLabel: 'Type', icon: Type},
  {id: 'mockup-studio', label: 'Mockup Studio', shortLabel: 'Mockups', icon: MonitorSmartphone},
  {id: 'project-library', label: 'Project Library', shortLabel: 'Library', icon: FolderOpen},
  {id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings},
];

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({children}) => {
  const activeWorkspace = useAppStore((s) => s.activeWorkspace);
  const setWorkspace = useAppStore((s) => s.setWorkspace);
  const settings = useAppStore((s) => s.settings);
  const setTheme = useAppStore((s) => s.setTheme);
  const toggleSidebarCollapsed = useAppStore((s) => s.toggleSidebarCollapsed);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const saveStatus = useAppStore((s) => s.saveStatus);
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const triggerCanvasUndo = useAppStore((s) => s.triggerCanvasUndo);
  const triggerCanvasRedo = useAppStore((s) => s.triggerCanvasRedo);

  const isOnline = useOnlineStatus();
  const [infoOpen, setInfoOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const currentNav = WORKSPACE_NAV.find((n) => n.id === activeWorkspace) ?? WORKSPACE_NAV[0];
  const collapsed = settings.sidebarCollapsed;

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'unsaved'
        ? 'Unsaved changes'
        : saveStatus === 'error'
          ? 'Save error'
          : 'Saved locally';

  const renderNavLinks = (isMobileDrawer = false) => (
    <nav className="flex flex-col gap-1.5" aria-label="Primary workspaces">
      {WORKSPACE_NAV.map((item) => {
        const Icon = item.icon;
        const active = activeWorkspace === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setWorkspace(item.id)}
            title={collapsed && !isMobileDrawer ? item.label : undefined}
            className={`relative flex items-center gap-3 rounded-2xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              active
                ? 'neu-nav-pillow text-[var(--accent)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
            } ${
              collapsed && !isMobileDrawer
                ? 'mx-auto h-11 w-11 justify-center px-0 py-0'
                : isMobileDrawer
                  ? 'px-3.5 py-2.5 min-h-[44px]'
                  : 'px-3.5 py-2.5'
            }`}
          >
            {active && (
              <motion.span
                layoutId={isMobileDrawer ? 'active-nav-mobile' : 'active-nav-desktop'}
                className="absolute inset-0 rounded-2xl pointer-events-none"
                transition={{type: 'spring', stiffness: 360, damping: 32}}
              />
            )}
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobileDrawer) && <span className="truncate">{item.label}</span>}
          </button>
        );
      })}

      {/* Help & Studio Guide directly below Settings */}
      <button
        type="button"
        onClick={() => {
          setHelpOpen(true);
          if (isMobileDrawer) setMobileMenuOpen(false);
        }}
        title={collapsed && !isMobileDrawer ? 'Help & Shortcuts' : undefined}
        aria-label="Help and Shortcuts"
        data-testid={isMobileDrawer ? 'sidebar-help-btn-mobile' : 'sidebar-help-btn'}
        className={`relative flex items-center gap-3 rounded-2xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          helpOpen
            ? 'neu-nav-pillow text-[var(--accent)] font-semibold'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
        } ${
          collapsed && !isMobileDrawer
            ? 'mx-auto h-11 w-11 justify-center px-0 py-0'
            : isMobileDrawer
              ? 'px-3.5 py-2.5 min-h-[44px]'
              : 'px-3.5 py-2.5'
        }`}
      >
        <HelpCircle className="h-4 w-4 shrink-0" />
        {(!collapsed || isMobileDrawer) && <span className="truncate">Help & Guide</span>}
      </button>
    </nav>
  );

  const isFullViewportEditor =
    activeWorkspace === 'canvas' || activeWorkspace === 'presentation-studio';

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden">
      {/* Desktop Sidebar (inline on >=1280px; slide-over drawer on tablet & mobile) */}
      <aside
        className={`hidden xl:flex flex-col justify-between transition-all duration-200 shrink-0 ${
          collapsed ? 'w-24 py-4 pl-3 pr-2' : 'w-[264px] py-4 pl-4 pr-2'
        }`}
      >
        <div
          className={`neu-surface flex h-full flex-col rounded-3xl overflow-hidden ${
            collapsed ? 'p-1.5' : 'p-2'
          }`}
        >
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} mb-2 pt-1.5 px-2`}>
            <button
              type="button"
              onClick={() => setWorkspace('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer text-left"
            >
              <CreovaLogo size={34} className="shrink-0" />
              {!collapsed && (
                <div>
                  <div className="font-display text-base font-bold tracking-tight leading-none">
                    CREOVA
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">Creative Studio</div>
                </div>
              )}
            </button>
            {!collapsed && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className="neu-btn rounded-xl p-1.5 cursor-pointer"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="neu-btn mx-auto mb-3 rounded-xl p-1.5 cursor-pointer"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          <div className={`flex-1 overflow-y-auto no-scrollbar py-2 ${collapsed ? 'px-1.5' : 'px-2.5'}`}>
            {renderNavLinks(false)}
          </div>

          <div className="pt-3 mt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer ${
                collapsed ? 'justify-center px-0' : ''
              }`}
              title="About CREOVA"
            >
              <Info className="h-4 w-4 shrink-0" />
              {!collapsed && <span>CREOVA · Local-First</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet Drawer (<1280px) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex xl:hidden bg-black/25 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div
              initial={{x: -280}}
              animate={{x: 0}}
              exit={{x: -280}}
              transition={{duration: 0.2}}
              onClick={(e) => e.stopPropagation()}
              className="neu-surface h-full w-72 max-w-[84vw] p-4 flex flex-col"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <CreovaLogo size={32} />
                  <span className="font-display text-lg font-bold">CREOVA</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="neu-btn rounded-xl p-2 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                  aria-label="Close navigation menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-1 py-1">{renderNavLinks(true)}</div>
              <div className="pt-3 mt-2 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => {
                    setInfoOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  title="About CREOVA"
                >
                  <Info className="h-4 w-4 shrink-0" />
                  <span>CREOVA · Local-First</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Bar */}
        <header className="px-2 sm:px-3.5 pt-2 sm:pt-3 pb-1 sm:pb-1.5 xl:pl-4 xl:pr-5 shrink-0">
          <div className="neu-surface-sm flex items-center justify-between gap-2 sm:gap-3 rounded-2xl px-2.5 sm:px-4 py-1.5 sm:py-2">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="neu-btn xl:hidden rounded-xl min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="hidden sm:flex items-center gap-2 xl:hidden shrink-0">
                <CreovaLogo size={24} />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-sm sm:text-lg font-bold truncate">
                  {currentNav.label}
                </h1>
              </div>
              <span className="hidden lg:inline text-xs text-[var(--text-muted)] whitespace-nowrap">
                · {saveLabel}
              </span>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--status-warning)] whitespace-nowrap shrink-0">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Offline</span>
                </span>
              )}
            </div>

            {/* Search & Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden lg:flex neu-inset-sm items-center gap-2 rounded-xl px-3 py-1.5 w-56">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (
                      activeWorkspace !== 'project-library' &&
                      e.target.value.trim().length > 1
                    ) {
                      setWorkspace('project-library');
                    }
                  }}
                  placeholder="Search projects..."
                  className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
                />
              </div>

              {activeWorkspace === 'canvas' && (
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={triggerCanvasUndo}
                    className="neu-btn rounded-xl min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 p-2 flex items-center justify-center cursor-pointer"
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={triggerCanvasRedo}
                    className="neu-btn rounded-xl min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 p-2 flex items-center justify-center cursor-pointer"
                    title="Redo (Ctrl+Shift+Z)"
                    aria-label="Redo"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="neu-btn flex items-center justify-center gap-1.5 rounded-xl min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 sm:px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                title="Command Palette (Ctrl+K)"
                aria-label="Search commands"
              >
                <Command className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Search</span>
                <span className="hidden xl:inline font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  Ctrl+K
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTheme(settings.theme === 'light' ? 'colorful' : 'light')}
                className="neu-btn flex items-center justify-center gap-1.5 rounded-xl min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 sm:px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                title="Switch Neumorphic theme"
                aria-label={settings.theme === 'light' ? 'Colorful theme' : 'Light theme'}
              >
                {settings.theme === 'light' ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span className="hidden sm:inline">Colorful</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                )}
              </button>

              <PWAInstallButton />

              <button
                type="button"
                onClick={() => setWorkspace('settings')}
                className="neu-btn hidden sm:flex rounded-xl p-2 cursor-pointer"
                title="Settings"
                aria-label="Open settings"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Active Workspace Viewport */}
        <main
          className={`flex-1 overflow-y-auto px-2 sm:px-3.5 pt-1 md:pb-3.5 xl:pl-4 xl:pr-5 ${
            isFullViewportEditor ? 'pb-1.5' : 'pb-[4.5rem]'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation (hidden in Canvas & Presentation Studio so toolbars have full height) */}
      {!isFullViewportEditor && (
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 flex md:hidden items-center justify-around px-1.5 pt-1.5 pb-[max(0.35rem,env(safe-area-inset-bottom))] neu-surface rounded-t-2xl"
          aria-label="Mobile quick navigation"
        >
          {WORKSPACE_NAV.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = activeWorkspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 min-h-[44px] min-w-[56px] text-[11px] font-medium cursor-pointer ${
                  active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      <AppInfoModal open={infoOpen} onClose={() => setInfoOpen(false)} />
      <StudioHelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onNavigateWorkspace={(id) => setWorkspace(id)}
      />
    </div>
  );
};

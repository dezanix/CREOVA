import {create} from 'zustand';
import {
  DEFAULT_SETTINGS,
  initializeDatabaseDefaults,
  saveAppSettings,
} from '../db/database';
import type {
  AppSettings,
  SaveStatus,
  ThemeMode,
  ToastMessage,
  UiDensity,
  WorkspaceId,
} from '../types/creova';

interface AppState {
  initialized: boolean;
  activeWorkspace: WorkspaceId;
  activeProjectId: string | null;
  saveStatus: SaveStatus;
  searchQuery: string;
  commandPaletteOpen: boolean;
  shortcutsOpen: boolean;
  mobileMenuOpen: boolean;
  newProjectModalOpen: boolean;
  settings: AppSettings;
  toasts: ToastMessage[];
  canvasUndoTrigger: number;
  canvasRedoTrigger: number;
  canvasSaveTrigger: number;

  bootstrap: () => Promise<void>;
  setWorkspace: (ws: WorkspaceId) => void;
  openProjectInCanvas: (projectId: string) => void;
  setActiveProjectId: (projectId: string | null) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setSearchQuery: (q: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setNewProjectModalOpen: (open: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  setAccentOverride: (accent: string) => void;
  setDensity: (density: UiDensity) => void;
  toggleSidebarCollapsed: () => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  toggleFavoriteTool: (ws: WorkspaceId) => void;
  triggerCanvasUndo: () => void;
  triggerCanvasRedo: () => void;
  triggerCanvasSave: () => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

function applyThemeToDOM(settings: AppSettings, workspace: WorkspaceId) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme);
  root.setAttribute('data-workspace', workspace);
  root.setAttribute('data-density', settings.density);
  if (settings.reducedMotion) {
    root.setAttribute('data-reduced-motion', 'true');
  } else {
    root.removeAttribute('data-reduced-motion');
  }

  if (settings.accentOverride) {
    root.style.setProperty('--creova-accent-override', settings.accentOverride);
  } else {
    root.style.removeProperty('--creova-accent-override');
  }

  try {
    localStorage.setItem('creova-theme', settings.theme);
    localStorage.setItem('creova-accent', settings.accentOverride);
    localStorage.setItem('creova-density', settings.density);
    localStorage.setItem('creova-reduced-motion', String(settings.reducedMotion));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', settings.theme === 'colorful' ? '#ECE7FA' : '#E9ECF2');
    }
  } catch {
    // Ignore storage quota errors
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  activeWorkspace: 'dashboard',
  activeProjectId: null,
  saveStatus: 'saved',
  searchQuery: '',
  commandPaletteOpen: false,
  shortcutsOpen: false,
  mobileMenuOpen: false,
  newProjectModalOpen: false,
  settings: DEFAULT_SETTINGS,
  toasts: [],
  canvasUndoTrigger: 0,
  canvasRedoTrigger: 0,
  canvasSaveTrigger: 0,

  bootstrap: async () => {
    const loaded = await initializeDatabaseDefaults();
    applyThemeToDOM(loaded, get().activeWorkspace);
    set({settings: loaded, initialized: true});
    const {loadAllSavedFonts} = await import('../utils/fontManager');
    void loadAllSavedFonts();
  },

  setWorkspace: (ws) => {
    applyThemeToDOM(get().settings, ws);
    set({activeWorkspace: ws, mobileMenuOpen: false});
  },

  openProjectInCanvas: (projectId) => {
    applyThemeToDOM(get().settings, 'canvas');
    set({activeProjectId: projectId, activeWorkspace: 'canvas', mobileMenuOpen: false});
  },

  setActiveProjectId: (projectId) => set({activeProjectId: projectId}),
  setSaveStatus: (status) => set({saveStatus: status}),
  setSearchQuery: (q) => set({searchQuery: q}),
  setCommandPaletteOpen: (open) => set({commandPaletteOpen: open}),
  setShortcutsOpen: (open) => set({shortcutsOpen: open}),
  setMobileMenuOpen: (open) => set({mobileMenuOpen: open}),
  setNewProjectModalOpen: (open) => set({newProjectModalOpen: open}),

  setTheme: (theme) => {
    const next = {...get().settings, theme};
    applyThemeToDOM(next, get().activeWorkspace);
    set({settings: next});
    void saveAppSettings(next);
  },

  setAccentOverride: (accentOverride) => {
    const next = {...get().settings, accentOverride};
    applyThemeToDOM(next, get().activeWorkspace);
    set({settings: next});
    void saveAppSettings(next);
  },

  setDensity: (density) => {
    const next = {...get().settings, density};
    applyThemeToDOM(next, get().activeWorkspace);
    set({settings: next});
    void saveAppSettings(next);
  },

  toggleSidebarCollapsed: () => {
    const next = {...get().settings, sidebarCollapsed: !get().settings.sidebarCollapsed};
    set({settings: next});
    void saveAppSettings(next);
  },

  updateSettings: (partial) => {
    const next = {...get().settings, ...partial};
    applyThemeToDOM(next, get().activeWorkspace);
    set({settings: next});
    void saveAppSettings(next);
  },

  toggleFavoriteTool: (ws) => {
    const current = get().settings.favoriteTools;
    const exists = current.includes(ws);
    const favoriteTools = exists ? current.filter((item) => item !== ws) : [...current, ws];
    const next = {...get().settings, favoriteTools};
    set({settings: next});
    void saveAppSettings(next);
  },

  triggerCanvasUndo: () => set((s) => ({canvasUndoTrigger: s.canvasUndoTrigger + 1})),
  triggerCanvasRedo: () => set((s) => ({canvasRedoTrigger: s.canvasRedoTrigger + 1})),
  triggerCanvasSave: () => set((s) => ({canvasSaveTrigger: s.canvasSaveTrigger + 1})),

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({toasts: [...s.toasts.slice(-3), {id, ...toast}]}));
    setTimeout(() => {
      set((s) => ({toasts: s.toasts.filter((t) => t.id !== id)}));
    }, 3600);
  },

  removeToast: (id) => set((s) => ({toasts: s.toasts.filter((t) => t.id !== id)})),
}));

import React, {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  Droplets,
  FolderOpen,
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  MonitorSmartphone,
  Palette,
  PenTool,
  Plus,
  Presentation,
  Save,
  Search,
  Settings,
  Stamp,
  SunMoon,
  Type,
  X,
} from 'lucide-react';
import {db} from '../../db/database';
import {useAppStore} from '../../store/useAppStore';
import type {ProjectRecord, WorkspaceId} from '../../types/creova';

interface CommandItem {
  id: string;
  label: string;
  category: string;
  icon: React.ComponentType<{className?: string}>;
  action: () => void;
}

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setWorkspace = useAppStore((s) => s.setWorkspace);
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const setTheme = useAppStore((s) => s.setTheme);
  const theme = useAppStore((s) => s.settings.theme);
  const openProjectInCanvas = useAppStore((s) => s.openProjectInCanvas);
  const triggerCanvasSave = useAppStore((s) => s.triggerCanvasSave);
  const setShortcutsOpen = useAppStore((s) => s.setShortcutsOpen);

  const [query, setQuery] = useState('');
  const [recentProjects, setRecentProjects] = useState<ProjectRecord[]>([]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    void db.projects
      .orderBy('updatedAt')
      .reverse()
      .limit(6)
      .toArray()
      .then(setRecentProjects);
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const go = (ws: WorkspaceId) => () => {
      setWorkspace(ws);
      setOpen(false);
    };

    const items: CommandItem[] = [
      {
        id: 'act-new',
        label: 'Create New Project',
        category: 'Action',
        icon: Plus,
        action: () => {
          setOpen(false);
          setNewProjectModalOpen(true);
        },
      },
      {
        id: 'act-save',
        label: 'Save Active Canvas Project',
        category: 'Action',
        icon: Save,
        action: () => {
          triggerCanvasSave();
          setOpen(false);
        },
      },
      {
        id: 'act-theme',
        label: `Switch to ${theme === 'light' ? 'Colorful' : 'Light'} Neumorphism`,
        category: 'Theme',
        icon: SunMoon,
        action: () => {
          setTheme(theme === 'light' ? 'colorful' : 'light');
          setOpen(false);
        },
      },
      {
        id: 'act-shortcuts',
        label: 'View Keyboard Shortcuts',
        category: 'Help',
        icon: Layers,
        action: () => {
          setOpen(false);
          setShortcutsOpen(true);
        },
      },
      {id: 'ws-dash', label: 'Open Dashboard', category: 'Workspace', icon: LayoutDashboard, action: go('dashboard')},
      {id: 'ws-canvas', label: 'Open Design Canvas', category: 'Workspace', icon: PenTool, action: go('canvas')},
      {id: 'ws-templates', label: 'Open Templates & Bulk Studio', category: 'Workspace', icon: LayoutTemplate, action: go('templates')},
      {id: 'ws-brand', label: 'Open Brand Kit & Design Tokens', category: 'Workspace', icon: Stamp, action: go('brand-kit')},
      {id: 'ws-slides', label: 'Open Presentation Studio', category: 'Workspace', icon: Presentation, action: go('presentation-studio')},
      {id: 'ws-color', label: 'Open Color Lab', category: 'Workspace', icon: Palette, action: go('color-lab')},
      {id: 'ws-grad', label: 'Open Gradient Studio', category: 'Workspace', icon: Droplets, action: go('gradient-studio')},
      {id: 'ws-typo', label: 'Open Typography Lab', category: 'Workspace', icon: Type, action: go('typography-lab')},
      {id: 'ws-mockup', label: 'Open Mockup Studio', category: 'Workspace', icon: MonitorSmartphone, action: go('mockup-studio')},
      {id: 'ws-lib', label: 'Open Project Library', category: 'Workspace', icon: FolderOpen, action: go('project-library')},
      {id: 'ws-set', label: 'Open Settings', category: 'Workspace', icon: Settings, action: go('settings')},
    ];

    for (const p of recentProjects) {
      items.push({
        id: `proj-${p.id}`,
        label: `Open Project: ${p.name}`,
        category: 'Recent Project',
        icon: FolderOpen,
        action: () => {
          openProjectInCanvas(p.id);
          setOpen(false);
        },
      });
    }

    return items;
  }, [openProjectInCanvas, recentProjects, setNewProjectModalOpen, setOpen, setShortcutsOpen, setTheme, setWorkspace, theme, triggerCanvasSave]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
  }, [commands, query]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 backdrop-blur-xs pt-[12vh] p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            initial={{opacity: 0, y: -12, scale: 0.97}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: -8, scale: 0.97}}
            transition={{duration: 0.16}}
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-xl rounded-3xl p-4"
          >
            <div className="neu-inset flex items-center gap-3 rounded-2xl px-4 py-3">
              <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search workspaces, actions, or recent projects..."
                className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filtered[0]) {
                    filtered[0].action();
                  }
                }}
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Close command palette"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 max-h-80 overflow-y-auto space-y-1.5 pr-1">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
                  No matching commands or projects found.
                </div>
              ) : (
                filtered.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.action}
                      className="w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 text-[var(--accent)] shrink-0" />
                        <span className="text-sm font-medium truncate">{item.label}</span>
                      </div>
                      <span className="text-xs text-[var(--text-muted)] whitespace-nowrap shrink-0">
                        {item.category}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

import React, {useEffect, useMemo, useState} from 'react';
import {
  Copy,
  Download,
  Edit3,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  createProjectWithDocument,
  db,
  deleteProjectCascade,
  duplicateProjectRecord,
  exportFullBackup,
  restoreFullBackup,
  restoreProject,
  softDeleteProject,
} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {ProjectFolder, ProjectRecord, ProjectStatus} from '../types/creova';
import {validateBackupBundle} from '../utils/sanitize';

const STATUS_OPTIONS: ProjectStatus[] = ['draft', 'active', 'review', 'completed', 'archived'];

export const ProjectLibraryWorkspace: React.FC = () => {
  const openProjectInCanvas = useAppStore((s) => s.openProjectInCanvas);
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const globalSearch = useAppStore((s) => s.searchQuery);
  const addToast = useAppStore((s) => s.addToast);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [folders, setFolders] = useState<ProjectFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [showTrash, setShowTrash] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [search, setSearch] = useState(globalSearch);
  const [sortBy, setSortBy] = useState<'updatedAt' | 'name'>('updatedAt');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const loadAll = async () => {
    const [list, fList] = await Promise.all([db.projects.toArray(), db.folders.toArray()]);
    setProjects(list);
    setFolders(fList);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    setSearch(globalSearch);
  }, [globalSearch]);

  const trashedCount = useMemo(() => projects.filter((p) => Boolean(p.deletedAt)).length, [projects]);

  const visibleProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = projects.filter((p) => {
      const inTrash = Boolean(p.deletedAt);
      if (showTrash !== inTrash) return false;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.templateName.toLowerCase().includes(q) ||
        (p.tags ?? []).some((t) => t.toLowerCase().includes(q));
      const matchFolder = showTrash || activeFolderId === 'all' || p.folderId === activeFolderId;
      const matchStatus = showTrash || statusFilter === 'all' || (p.status ?? 'active') === statusFilter;
      return matchQuery && matchFolder && matchStatus;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.updatedAt - a.updatedAt;
    });
  }, [activeFolderId, projects, search, showTrash, sortBy, statusFilter]);

  const handleCreateFolder = async () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    const folder: ProjectFolder = {
      id: `fld-${Date.now()}`,
      name: clean,
      color: '#8174D9',
      createdAt: Date.now(),
    };
    await db.folders.put(folder);
    setFolders((prev) => [...prev, folder]);
    setNewFolderName('');
    addToast({type: 'success', title: `Folder "${clean}" created`});
  };

  const handleRename = async (id: string) => {
    const clean = renameText.trim();
    if (clean) {
      await db.projects.update(id, {name: clean, updatedAt: Date.now()});
      setProjects((prev) => prev.map((p) => (p.id === id ? {...p, name: clean} : p)));
    }
    setRenamingId(null);
  };

  const handleToggleFav = async (proj: ProjectRecord) => {
    const next = !proj.favorite;
    await db.projects.update(proj.id, {favorite: next});
    setProjects((prev) => prev.map((p) => (p.id === proj.id ? {...p, favorite: next} : p)));
  };

  const handleUpdateProjectMeta = async (id: string, patch: Partial<ProjectRecord>) => {
    await db.projects.update(id, {...patch, updatedAt: Date.now()});
    setProjects((prev) => prev.map((p) => (p.id === id ? {...p, ...patch} : p)));
  };

  const handleDuplicate = async (id: string) => {
    const copy = await duplicateProjectRecord(id);
    if (copy) {
      setProjects((prev) => [copy, ...prev]);
      addToast({type: 'success', title: 'Project duplicated', description: copy.name});
    }
  };

  const handleDelete = async (proj: ProjectRecord) => {
    if (proj.deletedAt) {
      await deleteProjectCascade(proj.id);
      setProjects((prev) => prev.filter((p) => p.id !== proj.id));
      addToast({type: 'info', title: 'Project permanently deleted', description: proj.name});
      return;
    }
    const deletedAt = await softDeleteProject(proj.id);
    setProjects((prev) =>
      prev.map((p) => (p.id === proj.id ? {...p, deletedAt, updatedAt: deletedAt} : p))
    );
    addToast({type: 'info', title: 'Moved to Trash', description: proj.name});
  };

  const handleRestore = async (proj: ProjectRecord) => {
    await restoreProject(proj.id);
    setProjects((prev) =>
      prev.map((p) => (p.id === proj.id ? {...p, deletedAt: undefined, updatedAt: Date.now()} : p))
    );
    addToast({type: 'success', title: 'Project restored', description: proj.name});
  };

  const handleExportProject = async (proj: ProjectRecord) => {
    const doc = await db.documents.where('projectId').equals(proj.id).first();
    const payload = {
      app: 'CREOVA_PROJECT',
      project: proj,
      document: doc,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.toLowerCase().replace(/\s+/g, '-')}.creova-project.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({type: 'success', title: 'Project file exported'});
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;

      if (parsed.app === 'CREOVA') {
        const res = validateBackupBundle(parsed);
        if (!res.valid || !res.bundle) {
          addToast({type: 'error', title: res.error || 'Invalid backup file'});
          return;
        }
        await restoreFullBackup(res.bundle);
        await loadAll();
        addToast({type: 'success', title: 'Full backup restored'});
      } else if (parsed.app === 'CREOVA_PROJECT' && parsed.project) {
        const p = parsed.project as ProjectRecord;
        const d = parsed.document as
          | {width?: number; height?: number; background?: string; fabricJson?: string}
          | undefined;
        const newId = `proj-${Date.now()}`;
        await createProjectWithDocument({
          id: newId,
          name: `${p.name || 'Imported Project'}`,
          templateName: p.templateName || 'Custom Canvas',
          width: d?.width || 1280,
          height: d?.height || 720,
          background: d?.background || '#FFFFFF',
          fabricJson: d?.fabricJson || '',
          thumbnail: p.thumbnail || '',
        });
        await loadAll();
        addToast({type: 'success', title: 'Project imported'});
      } else {
        addToast({type: 'error', title: 'Unrecognized CREOVA project format'});
      }
    } catch {
      addToast({type: 'error', title: 'Corrupted or invalid JSON file'});
    }
    e.target.value = '';
  };

  const handleBackupAll = async () => {
    const bundle = await exportFullBackup();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `creova-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({type: 'success', title: 'Full workspace backup downloaded'});
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 py-2">
      {/* Folders & Filter Strip */}
      <div className="neu-surface-sm rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowTrash(false);
              setActiveFolderId('all');
            }}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              !showTrash && activeFolderId === 'all' ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
            }`}
          >
            <Folder className="h-3.5 w-3.5" />
            <span>All Folders</span>
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setShowTrash(false);
                setActiveFolderId(f.id);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                !showTrash && activeFolderId === f.id ? 'neu-inset text-[var(--accent)]' : 'neu-btn'
              }`}
            >
              <Folder className="h-3.5 w-3.5" />
              <span>{f.name}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowTrash((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              showTrash ? 'neu-inset text-[var(--status-danger)]' : 'neu-btn'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Trash ({trashedCount})</span>
          </button>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="New folder..."
            className="neu-inset-sm rounded-xl px-3 py-1.5 text-xs outline-none flex-1 min-w-0 sm:flex-none sm:w-36"
          />
          <button
            type="button"
            onClick={() => void handleCreateFolder()}
            className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Main Toolbar */}
      <div className="neu-surface-sm rounded-3xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0 sm:min-w-60">
          <div className="neu-inset-sm flex items-center gap-2 rounded-xl px-3.5 py-2 w-full sm:flex-1 sm:max-w-xs">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects or tags..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            className="neu-inset-sm rounded-xl px-3 py-2 text-xs font-medium outline-none"
          >
            <option value="all">Status: All</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                Status: {st}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'name')}
            className="neu-inset-sm rounded-xl px-3 py-2 text-xs font-medium outline-none"
          >
            <option value="updatedAt">Sort: Last Modified</option>
            <option value="name">Sort: Name</option>
          </select>

          <div className="neu-inset-sm flex items-center gap-1 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 cursor-pointer ${
                viewMode === 'grid' ? 'neu-surface-sm text-[var(--accent)]' : ''
              }`}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-1.5 cursor-pointer ${
                viewMode === 'list' ? 'neu-surface-sm text-[var(--accent)]' : ''
              }`}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="neu-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>Import / Restore</span>
            <input
              type="file"
              accept=".json"
              onChange={(e) => void handleImportFile(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => void handleBackupAll()}
            className="neu-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Backup All</span>
          </button>
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Project List / Grid */}
      {visibleProjects.length === 0 ? (
        <div className="neu-surface rounded-3xl p-12 text-center">
          <p className="font-display text-base font-bold">No matching projects</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Create a new project or restore a CREOVA backup JSON file.
          </p>
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            className="neu-btn-accent mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Project</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleProjects.map((proj) => (
            <div key={proj.id} className="neu-surface rounded-3xl p-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => openProjectInCanvas(proj.id)}
                className="neu-inset aspect-video w-full rounded-2xl overflow-hidden flex items-center justify-center cursor-pointer"
              >
                {proj.thumbnail ? (
                  <img
                    src={proj.thumbnail}
                    alt={proj.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <PenTool className="h-8 w-8 text-[var(--text-muted)] opacity-50" />
                )}
              </button>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {renamingId === proj.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => void handleRename(proj.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRename(proj.id);
                      }}
                      className="neu-inset-sm w-full rounded-lg px-2 py-1 text-xs outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => openProjectInCanvas(proj.id)}
                      className="text-sm font-semibold truncate block text-left hover:text-[var(--accent)] cursor-pointer"
                    >
                      {proj.name}
                    </button>
                  )}
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                    {proj.templateName} · {proj.status ?? 'active'} ·{' '}
                    {new Date(proj.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleFav(proj)}
                  className="p-1 text-[var(--text-muted)] hover:text-amber-500 cursor-pointer"
                  aria-label="Favorite project"
                >
                  <Star
                    className={`h-4 w-4 ${proj.favorite ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={proj.status ?? 'active'}
                  onChange={(e) =>
                    void handleUpdateProjectMeta(proj.id, {
                      status: e.target.value as ProjectStatus,
                    })
                  }
                  className="neu-inset-sm rounded-xl px-2 py-1 text-[11px] outline-none capitalize"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <select
                  value={proj.folderId ?? ''}
                  onChange={(e) =>
                    void handleUpdateProjectMeta(proj.id, {
                      folderId: e.target.value || undefined,
                    })
                  }
                  className="neu-inset-sm rounded-xl px-2 py-1 text-[11px] outline-none"
                >
                  <option value="">No Folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)]">
                {proj.deletedAt ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRestore(proj)}
                      className="neu-btn-accent rounded-lg px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(proj)}
                      className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[var(--status-danger)] flex items-center gap-1 cursor-pointer"
                      title="Delete permanently"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete Forever</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openProjectInCanvas(proj.id)}
                        className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="Open in Design Canvas"
                      >
                        <PenTool className="h-3 w-3 text-[var(--accent)]" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(proj.id);
                          setRenameText(proj.name);
                        }}
                        className="neu-btn rounded-lg p-1.5 cursor-pointer"
                        title="Rename"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(proj.id)}
                        className="neu-btn rounded-lg p-1.5 cursor-pointer"
                        title="Duplicate"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExportProject(proj)}
                        className="neu-btn rounded-lg p-1.5 cursor-pointer"
                        title="Export project JSON"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(proj)}
                      className="neu-btn rounded-lg p-1.5 text-[var(--status-danger)] cursor-pointer"
                      title="Move to Trash"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="neu-surface rounded-3xl p-4 space-y-2">
          {visibleProjects.map((proj) => (
            <div
              key={proj.id}
              className="neu-inset-sm rounded-2xl px-4 py-3 flex items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => openProjectInCanvas(proj.id)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <span className="font-semibold text-sm truncate">{proj.name}</span>
                <span className="text-xs text-[var(--text-muted)]">· {proj.templateName}</span>
                <span className="text-xs text-[var(--text-muted)] capitalize">
                  · {proj.status ?? 'active'}
                </span>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  · {new Date(proj.updatedAt).toLocaleDateString()}
                </span>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                {proj.deletedAt ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRestore(proj)}
                      className="neu-btn-accent rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(proj)}
                      className="neu-btn rounded-lg p-1.5 text-[var(--status-danger)] cursor-pointer"
                      title="Delete permanently"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openProjectInCanvas(proj.id)}
                      className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleFav(proj)}
                      className="p-1.5 cursor-pointer"
                      aria-label="Toggle favorite"
                    >
                      <Star
                        className={`h-4 w-4 ${proj.favorite ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-muted)]'}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(proj.id)}
                      className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(proj)}
                      className="neu-btn rounded-lg p-1.5 text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

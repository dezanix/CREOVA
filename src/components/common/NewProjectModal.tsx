import React, {useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {Plus, X} from 'lucide-react';
import {createProjectWithDocument} from '../../db/database';
import {useAppStore} from '../../store/useAppStore';
import {NumberStepper} from './NumberStepper';
import {PROJECT_TEMPLATES} from '../../utils/projectTemplates';

export const NewProjectModal: React.FC = () => {
  const open = useAppStore((s) => s.newProjectModalOpen);
  const setOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const openProjectInCanvas = useAppStore((s) => s.openProjectInCanvas);
  const settings = useAppStore((s) => s.settings);
  const addToast = useAppStore((s) => s.addToast);

  const [name, setName] = useState('Untitled Artwork');
  const [selectedTemplate, setSelectedTemplate] = useState<string>('custom');
  const [width, setWidth] = useState(settings.defaultCanvasWidth || 1280);
  const [height, setHeight] = useState(settings.defaultCanvasHeight || 720);
  const [background, setBackground] = useState('#FFFFFF');
  const [creating, setCreating] = useState(false);

  const handleTemplateSelect = (tplId: string) => {
    setSelectedTemplate(tplId);
    if (tplId === 'custom') return;
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === tplId);
    if (tpl) {
      setWidth(tpl.width);
      setHeight(tpl.height);
      setBackground(tpl.background);
      if (name === 'Untitled Artwork' || PROJECT_TEMPLATES.some((t) => t.name === name)) {
        setName(tpl.name);
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const safeW = Math.max(64, Math.min(8192, Number(width) || 1280));
      const safeH = Math.max(64, Math.min(8192, Number(height) || 720));
      const tplName =
        selectedTemplate === 'custom'
          ? 'Custom Canvas'
          : PROJECT_TEMPLATES.find((t) => t.id === selectedTemplate)?.name ?? 'Custom Canvas';

      const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await createProjectWithDocument({
        id,
        name: name.trim() || 'Untitled Artwork',
        templateName: tplName,
        width: safeW,
        height: safeH,
        background,
      });

      setOpen(false);
      openProjectInCanvas(id);
      addToast({
        type: 'success',
        title: 'Project created',
        description: `${name.trim() || 'Untitled Artwork'} (${safeW} × ${safeH})`,
      });
    } catch {
      addToast({type: 'error', title: 'Could not create project'});
    } finally {
      setCreating(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-title"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96, y: 10}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: 8}}
            transition={{duration: 0.18}}
            className="neu-surface w-full max-w-2xl rounded-3xl p-6 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 id="new-project-title" className="font-display text-xl font-bold">
                  New Canvas Project
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Choose a preset format or configure custom canvas dimensions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="neu-btn rounded-xl p-2 cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="mt-5 space-y-5">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Project Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="neu-inset w-full rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none"
                  placeholder="Enter project name"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
                  Canvas Presets
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleTemplateSelect('custom')}
                    className={`rounded-2xl p-3 text-left transition cursor-pointer ${
                      selectedTemplate === 'custom'
                        ? 'neu-inset text-[var(--accent)] font-semibold'
                        : 'neu-surface-sm hover:opacity-90'
                    }`}
                  >
                    <div className="text-xs font-semibold">Custom Canvas</div>
                    <div className="font-mono-tabular text-[11px] text-[var(--text-muted)] mt-0.5">
                      Flexible size
                    </div>
                  </button>
                  {PROJECT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleTemplateSelect(tpl.id)}
                      className={`rounded-2xl p-3 text-left transition cursor-pointer ${
                        selectedTemplate === tpl.id
                          ? 'neu-inset text-[var(--accent)] font-semibold'
                          : 'neu-surface-sm hover:opacity-90'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{tpl.name}</div>
                      <div className="font-mono-tabular text-[11px] text-[var(--text-muted)] mt-0.5">
                        {tpl.width} × {tpl.height}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Width (px)
                  </label>
                  <NumberStepper
                    size="md"
                    min={64}
                    max={8192}
                    step={10}
                    ariaLabel="New project width"
                    value={width}
                    onChange={(val) => {
                      setSelectedTemplate('custom');
                      setWidth(val);
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Height (px)
                  </label>
                  <NumberStepper
                    size="md"
                    min={64}
                    max={8192}
                    step={10}
                    ariaLabel="New project height"
                    value={height}
                    onChange={(val) => {
                      setSelectedTemplate('custom');
                      setHeight(val);
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Background
                  </label>
                  <div className="neu-inset flex items-center gap-2 rounded-xl px-3 py-2">
                    <input
                      type="color"
                      value={background === 'transparent' ? '#FFFFFF' : background}
                      onChange={(e) => setBackground(e.target.value)}
                      className="h-6 w-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <input
                      type="text"
                      value={background}
                      onChange={(e) => setBackground(e.target.value)}
                      className="font-mono-tabular w-full bg-transparent text-xs outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="neu-btn rounded-xl px-4 py-2.5 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="neu-btn-accent flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>{creating ? 'Creating...' : 'Create Canvas'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

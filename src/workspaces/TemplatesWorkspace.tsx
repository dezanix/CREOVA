import React, {useEffect, useMemo, useState} from 'react';
import {StaticCanvas} from 'fabric';
import JSZip from 'jszip';
import {
  Download,
  FileSpreadsheet,
  LayoutTemplate,
  PenTool,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {createProjectWithDocument, db, logExportActivity} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {EditableTemplateRecord, TemplateCategory} from '../types/creova';
import {
  applyPlaceholdersToFabricJson,
  BUILT_IN_TEMPLATES,
  extractTemplatePlaceholders,
  getTemplateDefaults,
  parseCsvRows,
  TEMPLATE_CATEGORIES,
} from '../utils/editableTemplates';

const SAMPLE_CSV = `headline,subheadline,cta
CREOVA 2.0 Launch,Offline-first visual studio for modern creators,Explore Now
Spring Design Sprint,Modular systems and pastel neumorphic cards,Join Sprint
Typography Atelier,Local bundled variable fonts with precision control,Read Guide`;

export const TemplatesWorkspace: React.FC = () => {
  const openProjectInCanvas = useAppStore((s) => s.openProjectInCanvas);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const addToast = useAppStore((s) => s.addToast);

  const [customTemplates, setCustomTemplates] = useState<EditableTemplateRecord[]>([]);
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');
  const [search, setSearch] = useState('');
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkTemplate, setBulkTemplate] = useState<EditableTemplateRecord>(BUILT_IN_TEMPLATES[0]);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({
    headline: 'headline',
    subheadline: 'subheadline',
    cta: 'cta',
  });
  const [generatingBulk, setGeneratingBulk] = useState(false);
  const [renderedThumbs, setRenderedThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    void db.templates.toArray().then(setCustomTemplates);
  }, []);

  // Render live miniature previews of built-in templates via StaticCanvas so cards match Design Canvas 1:1
  useEffect(() => {
    let cancelled = false;
    const renderPreviews = async () => {
      const next: Record<string, string> = {};
      for (const tpl of BUILT_IN_TEMPLATES) {
        if (cancelled) return;
        try {
          const filled = applyPlaceholdersToFabricJson(tpl.fabricJson, getTemplateDefaults(tpl));
          const canvasEl = document.createElement('canvas');
          canvasEl.width = tpl.width;
          canvasEl.height = tpl.height;
          const sc = new StaticCanvas(canvasEl, {
            width: tpl.width,
            height: tpl.height,
            backgroundColor: tpl.background,
          });
          await sc.loadFromJSON(JSON.parse(filled));
          sc.renderAll();
          const mult = Math.min(0.32, 320 / Math.max(tpl.width, tpl.height));
          next[tpl.id] = sc.toDataURL({format: 'png', multiplier: mult});
          void sc.dispose();
        } catch {
          // Ignore preview failure for individual template
        }
      }
      if (!cancelled) {
        setRenderedThumbs(next);
      }
    };
    void renderPreviews();
    return () => {
      cancelled = true;
    };
  }, []);

  const allTemplates = useMemo(() => {
    return [...customTemplates, ...BUILT_IN_TEMPLATES];
  }, [customTemplates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTemplates.filter((t) => {
      const catOk = category === 'All' || t.category === category;
      const queryOk =
        !q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [allTemplates, category, search]);

  const parsedCsv = useMemo(() => parseCsvRows(csvText), [csvText]);
  const placeholders = useMemo(
    () => extractTemplatePlaceholders(bulkTemplate.fabricJson),
    [bulkTemplate]
  );

  const handleUseTemplate = async (tpl: EditableTemplateRecord, overrides?: Record<string, string>) => {
    const defaults = {
      ...getTemplateDefaults(tpl),
      ...overrides,
    };
    const finalJson = applyPlaceholdersToFabricJson(tpl.fabricJson, defaults);
    const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    await createProjectWithDocument({
      id,
      name: overrides?.headline ? `${overrides.headline}` : tpl.name,
      templateName: tpl.category,
      width: tpl.width,
      height: tpl.height,
      background: tpl.background,
      fabricJson: finalJson,
      thumbnail: tpl.thumbnail || renderedThumbs[tpl.id] || '',
      category: tpl.category,
    });
    openProjectInCanvas(id);
    addToast({type: 'success', title: `Opened "${tpl.name}" in Design Canvas`});
  };

  const handleSaveActiveAsTemplate = async () => {
    let targetProjId = activeProjectId;
    if (!targetProjId) {
      const latest = await db.projects.orderBy('updatedAt').reverse().first();
      targetProjId = latest?.id ?? null;
    }
    if (!targetProjId) {
      addToast({type: 'info', title: 'Create or open a canvas project first'});
      return;
    }
    const [proj, doc] = await Promise.all([
      db.projects.get(targetProjId),
      db.documents.where('projectId').equals(targetProjId).first(),
    ]);
    if (!proj || !doc) return;

    const record: EditableTemplateRecord = {
      id: `tpl-custom-${Date.now()}`,
      name: `${proj.name} Template`,
      category: 'Branding',
      width: doc.width,
      height: doc.height,
      background: doc.background,
      fabricJson: doc.fabricJson ?? '',
      thumbnail: proj.thumbnail,
      favorite: false,
      isBuiltIn: false,
      createdAt: Date.now(),
    };
    await db.templates.put(record);
    setCustomTemplates((prev) => [record, ...prev]);
    addToast({type: 'success', title: 'Saved active project as reusable template'});
  };

  const handleBulkExportZip = async () => {
    if (parsedCsv.rows.length === 0 || generatingBulk) return;
    setGeneratingBulk(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < parsedCsv.rows.length; i += 1) {
        const row = parsedCsv.rows[i];
        const values: Record<string, string> = {};
        placeholders.forEach((ph) => {
          const colName = columnMap[ph] || ph;
          values[ph] = row[colName] ?? '';
        });

        const filledJson = applyPlaceholdersToFabricJson(bulkTemplate.fabricJson, values);
        const canvasEl = document.createElement('canvas');
        canvasEl.width = bulkTemplate.width;
        canvasEl.height = bulkTemplate.height;
        const sc = new StaticCanvas(canvasEl, {
          width: bulkTemplate.width,
          height: bulkTemplate.height,
          backgroundColor: bulkTemplate.background,
        });
        await sc.loadFromJSON(JSON.parse(filledJson));
        sc.renderAll();
        const dataUrl = sc.toDataURL({format: 'png', multiplier: 1});
        const base64 = dataUrl.split(',')[1] ?? '';
        const slug = (values.headline || `design-${i + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        zip.file(`${i + 1}-${slug || 'variation'}.png`, base64, {base64: true});
        void sc.dispose();
      }

      const blob = await zip.generateAsync({type: 'blob'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `creova-bulk-${bulkTemplate.id}.zip`;
      a.click();
      URL.revokeObjectURL(url);

      await logExportActivity({
        targetName: `${bulkTemplate.name} (Bulk)`,
        format: 'ZIP',
        details: `${parsedCsv.rows.length} PNG variations`,
      });
      addToast({
        type: 'success',
        title: `Exported ${parsedCsv.rows.length} variations`,
        description: 'Bundled as PNGs inside ZIP archive.',
      });
      setBulkModalOpen(false);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Bulk export failed',
        description: err instanceof Error ? err.message : 'Check CSV data',
      });
    } finally {
      setGeneratingBulk(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-2">
      {/* Header */}
      <section className="neu-surface rounded-3xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
            Editable Templates & Bulk Studio
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Launch editable designs across {TEMPLATE_CATEGORIES.length} categories or batch-generate CSV variations offline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleSaveActiveAsTemplate()}
            className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Save Active as Template</span>
          </button>
          <button
            type="button"
            onClick={() => setBulkModalOpen(true)}
            className="neu-btn-accent rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Bulk CSV Create</span>
          </button>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="neu-surface-sm rounded-3xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="neu-inset-sm flex items-center gap-2 rounded-xl px-3.5 py-2 w-full sm:flex-1 sm:max-w-sm">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            {filtered.length} editable templates
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['All', ...TEMPLATE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                category === cat ? 'neu-inset text-[var(--accent)] font-semibold' : 'neu-btn'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Template Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((tpl) => (
          <div key={tpl.id} className="neu-surface rounded-3xl p-4 flex flex-col gap-3">
            <div
              className="neu-inset aspect-video rounded-2xl p-3 flex flex-col justify-between overflow-hidden relative"
              style={{backgroundColor: tpl.background}}
            >
              {tpl.thumbnail || renderedThumbs[tpl.id] ? (
                <img
                  src={tpl.thumbnail || renderedThumbs[tpl.id]}
                  alt={tpl.name}
                  className="h-full w-full object-contain rounded-lg"
                />
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                    <span>{tpl.category}</span>
                    <span className="font-mono-tabular">
                      {tpl.width}×{tpl.height}
                    </span>
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold text-slate-800">{tpl.name}</div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Editable multi-layer template
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{tpl.name}</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {tpl.category} · {tpl.width}×{tpl.height}px
                </div>
              </div>
              {tpl.isBuiltIn ? (
                <Star
                  className={`h-4 w-4 shrink-0 ${
                    tpl.favorite ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-muted)]'
                  }`}
                />
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await db.templates.delete(tpl.id);
                    setCustomTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
                  }}
                  className="p-1.5 text-[var(--status-danger)] cursor-pointer"
                  title="Delete custom template"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleUseTemplate(tpl)}
                className="neu-btn-accent flex-1 rounded-xl py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>Customize</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkTemplate(tpl);
                  setBulkModalOpen(true);
                }}
                className="neu-btn rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                title="Bulk generate with CSV"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Bulk</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Bulk Design CSV Modal */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-xs p-4"
          onClick={() => setBulkModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Bulk CSV design generator"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-3xl rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="h-5 w-5 text-[var(--accent)]" />
                <div>
                  <h3 className="font-display text-lg font-bold">Bulk CSV Design Generator</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Template: {bulkTemplate.name} ({bulkTemplate.width}×{bulkTemplate.height})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="neu-btn rounded-xl p-2 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    CSV Data Input
                  </label>
                  <label className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer">
                    Load .csv
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void f.text().then(setCsvText);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
                <textarea
                  rows={7}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="neu-inset font-mono-tabular w-full rounded-2xl p-3 text-xs outline-none"
                />
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">
                  Field Mapping ({parsedCsv.rows.length} rows detected)
                </div>
                {placeholders.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    This template has no {'{{placeholder}}'} tokens. Pick a built-in template for bulk mapping.
                  </p>
                ) : (
                  placeholders.map((ph) => (
                    <div key={ph} className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-semibold">{`{{${ph}}}`}</span>
                      <select
                        value={columnMap[ph] ?? ''}
                        onChange={(e) =>
                          setColumnMap((prev) => ({...prev, [ph]: e.target.value}))
                        }
                        className="neu-inset-sm rounded-xl px-2.5 py-1.5 text-xs outline-none w-44"
                      >
                        {parsedCsv.headers.map((h) => (
                          <option key={h} value={h}>
                            Column: {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))
                )}

                <div className="neu-inset-sm rounded-2xl p-3 space-y-1.5 max-h-36 overflow-y-auto">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Preview Variations
                  </div>
                  {parsedCsv.rows.map((row, idx) => (
                    <div key={idx} className="text-xs flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {idx + 1}. {row[columnMap.headline || parsedCsv.headers[0]] || 'Untitled'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleUseTemplate(bulkTemplate, row)}
                        className="text-[11px] text-[var(--accent)] font-semibold cursor-pointer shrink-0"
                      >
                        Open Single
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={generatingBulk || parsedCsv.rows.length === 0}
                onClick={() => void handleBulkExportZip()}
                className="neu-btn-accent rounded-xl px-5 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {generatingBulk
                    ? 'Rendering PNG Batch...'
                    : `Export ${parsedCsv.rows.length} PNGs (.zip)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

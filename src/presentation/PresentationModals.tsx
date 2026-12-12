import React, {useState} from 'react';
import {
  AlertCircle,
  Check,
  Download,
  History,
  Keyboard,
  Palette,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  PresentationRecord,
  PresentationVersion,
  SlideChartConfig,
  SlideChartType,
} from '../types/creova';
import {
  PRESENTATION_THEMES,
  type PresentationThemePreset,
} from './presentationCatalog';
import {
  exportPresentationDeck,
  type PresentationExportFormat,
  type PresentationExportOptions,
} from './presentationExporter';
import {useAppStore} from '../store/useAppStore';
import {NumberStepper} from '../components/common/NumberStepper';

/* 1. Themes & 10-Category Templates Modal */
interface ThemesModalProps {
  onClose: () => void;
  onApplyThemeToSlides: (theme: PresentationThemePreset, scope: 'selected' | 'all') => void;
  onCreateDeckFromTheme: (theme: PresentationThemePreset) => void;
}

export const PresentationThemesModal: React.FC<ThemesModalProps> = ({
  onClose,
  onApplyThemeToSlides,
  onCreateDeckFromTheme,
}) => {
  const [cat, setCat] = useState<'All' | PresentationThemePreset['category']>('All');
  const categories = ['All', ...PRESENTATION_THEMES.map((t) => t.category)] as const;
  const visible =
    cat === 'All' ? PRESENTATION_THEMES : PRESENTATION_THEMES.filter((t) => t.category === cat);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="neu-surface rounded-3xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-label="Presentation Themes and Templates"
      >
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-[var(--accent)]" />
            <h3 className="font-display text-lg font-bold">Themes &amp; Presentation Templates</h3>
          </div>
          <button type="button" onClick={onClose} className="neu-btn rounded-xl p-1.5 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer ${
                cat === c ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
          {visible.map((theme) => (
            <div key={theme.id} className="neu-surface-sm rounded-2xl p-4 space-y-3">
              <div
                className="h-24 rounded-xl p-3.5 flex flex-col justify-between border border-white/40"
                style={{
                  backgroundColor: theme.background,
                  backgroundImage: theme.backgroundGradient,
                  color: theme.textColor,
                }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{color: theme.accentColor}}>
                  {theme.category}
                </span>
                <div>
                  <div className="font-bold text-sm" style={{fontFamily: theme.headingFont}}>
                    {theme.name}
                  </div>
                  <div className="text-[11px] opacity-80" style={{fontFamily: theme.bodyFont}}>
                    {theme.headingFont} + {theme.bodyFont}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onApplyThemeToSlides(theme, 'selected');
                    onClose();
                  }}
                  className="neu-btn rounded-xl px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  Apply to Selected
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyThemeToSlides(theme, 'all');
                    onClose();
                  }}
                  className="neu-btn rounded-xl px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  Apply to All Slides
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCreateDeckFromTheme(theme);
                    onClose();
                  }}
                  className="neu-btn-accent rounded-xl px-3 py-1.5 text-[11px] font-semibold cursor-pointer ml-auto"
                >
                  Use Template Deck
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 2. Chart Spreadsheet Data Editor Modal */
interface ChartEditorModalProps {
  chart: SlideChartConfig;
  onChange: (next: SlideChartConfig) => void;
  onClose: () => void;
}

const CHART_TYPES: Array<{id: SlideChartType; label: string}> = [
  {id: 'column', label: 'Column'},
  {id: 'bar', label: 'Bar'},
  {id: 'line', label: 'Line'},
  {id: 'area', label: 'Area'},
  {id: 'pie', label: 'Pie'},
  {id: 'doughnut', label: 'Doughnut'},
  {id: 'scatter', label: 'Scatter'},
  {id: 'radar', label: 'Radar'},
  {id: 'combo', label: 'Combo'},
];

export const ChartDataEditorModal: React.FC<ChartEditorModalProps> = ({chart, onChange, onClose}) => {
  const addCategory = () => {
    const idx = chart.categories.length + 1;
    onChange({
      ...chart,
      categories: [...chart.categories, `Item ${idx}`],
      series: chart.series.map((s) => ({...s, values: [...s.values, 50]})),
    });
  };

  const removeCategory = (ci: number) => {
    if (chart.categories.length <= 2) return;
    onChange({
      ...chart,
      categories: chart.categories.filter((_, i) => i !== ci),
      series: chart.series.map((s) => ({...s, values: s.values.filter((_, i) => i !== ci)})),
    });
  };

  const addSeries = () => {
    const colors = ['#8174D9', '#10B981', '#F59E0B', '#EC4899', '#38BDF8'];
    onChange({
      ...chart,
      series: [
        ...chart.series,
        {
          id: `ser-${Date.now()}`,
          name: `Series ${chart.series.length + 1}`,
          color: colors[chart.series.length % colors.length],
          values: chart.categories.map(() => 45),
        },
      ],
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="neu-surface rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-label="Chart Data Spreadsheet Editor"
      >
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-hairline)]">
          <h3 className="font-display text-lg font-bold">Chart Spreadsheet &amp; Style</h3>
          <button type="button" onClick={onClose} className="neu-btn rounded-xl p-1.5 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Chart Title</label>
              <input
                type="text"
                value={chart.title}
                onChange={(e) => onChange({...chart, title: e.target.value})}
                className="neu-inset-sm w-full rounded-xl px-3 py-1.5 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Chart Type</label>
              <select
                value={chart.chartType}
                onChange={(e) => onChange({...chart, chartType: e.target.value as SlideChartType})}
                className="neu-inset-sm w-full rounded-xl px-3 py-1.5 text-xs outline-none"
              >
                {CHART_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={chart.showLegend}
                onChange={(e) => onChange({...chart, showLegend: e.target.checked})}
              />
              <span>Show Legend</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={chart.showLabels}
                onChange={(e) => onChange({...chart, showLabels: e.target.checked})}
              />
              <span>Show Data Labels</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={chart.showGridlines}
                onChange={(e) => onChange({...chart, showGridlines: e.target.checked})}
              />
              <span>Show Gridlines</span>
            </label>
          </div>

          {/* Spreadsheet Grid */}
          <div className="neu-inset-sm rounded-2xl p-3 overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th className="text-left p-1.5 text-[var(--text-muted)]">Category</th>
                  {chart.series.map((s, si) => (
                    <th key={s.id} className="p-1.5 min-w-32">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={s.color}
                          onChange={(e) =>
                            onChange({
                              ...chart,
                              series: chart.series.map((item, idx) =>
                                idx === si ? {...item, color: e.target.value.toUpperCase()} : item
                              ),
                            })
                          }
                          className="h-5 w-6 rounded border-0 bg-transparent cursor-pointer"
                        />
                        <input
                          type="text"
                          value={s.name}
                          onChange={(e) =>
                            onChange({
                              ...chart,
                              series: chart.series.map((item, idx) =>
                                idx === si ? {...item, name: e.target.value} : item
                              ),
                            })
                          }
                          className="neu-surface-sm w-full rounded-lg px-2 py-1 text-xs font-semibold outline-none"
                        />
                        {chart.series.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onChange({...chart, series: chart.series.filter((_, idx) => idx !== si)})
                            }
                            className="text-[var(--status-danger)] cursor-pointer"
                            title="Remove series"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {chart.categories.map((cat, ci) => (
                  <tr key={ci}>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={cat}
                        onChange={(e) =>
                          onChange({
                            ...chart,
                            categories: chart.categories.map((c, idx) => (idx === ci ? e.target.value : c)),
                          })
                        }
                        className="neu-surface-sm w-full rounded-lg px-2 py-1 text-xs outline-none"
                      />
                    </td>
                    {chart.series.map((s, si) => (
                      <td key={s.id} className="p-1.5">
                        <input
                          type="number"
                          value={s.values[ci] ?? 0}
                          onChange={(e) =>
                            onChange({
                              ...chart,
                              series: chart.series.map((ser, sIdx) =>
                                sIdx === si
                                  ? {
                                      ...ser,
                                      values: ser.values.map((v, vIdx) =>
                                        vIdx === ci ? Number(e.target.value) || 0 : v
                                      ),
                                    }
                                  : ser
                              ),
                            })
                          }
                          className="neu-surface-sm font-mono-tabular w-full rounded-lg px-2 py-1 text-xs outline-none"
                        />
                      </td>
                    ))}
                    <td className="p-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeCategory(ci)}
                        className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={addCategory}
                className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
              <button
                type="button"
                onClick={addSeries}
                className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Series</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 3. Genuine Export Suite Modal */
interface ExportModalProps {
  deck: PresentationRecord;
  selectedSlideIndices: number[];
  onExportComplete: (format: string, details: string) => void;
  onClose: () => void;
}

export const PresentationExportModal: React.FC<ExportModalProps> = ({
  deck,
  selectedSlideIndices,
  onExportComplete,
  onClose,
}) => {
  const addToast = useAppStore((s) => s.addToast);
  const [format, setFormat] = useState<PresentationExportFormat>('pptx');
  const [scope, setScope] = useState<PresentationExportOptions['scope']>('all');
  const [rangeFrom, setRangeFrom] = useState(1);
  const [rangeTo, setRangeTo] = useState(deck.slides.length);
  const [resolutionScale, setResolutionScale] = useState<1 | 2 | 3>(2);
  const [pdfOrientation, setPdfOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [includeHidden, setIncludeHidden] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runExport = async () => {
    setBusy(true);
    setErrorMsg(null);
    setProgress(5);
    try {
      const res = await exportPresentationDeck(deck, {
        format,
        scope,
        selectedSlideIndices,
        rangeFrom,
        rangeTo,
        includeHidden,
        includeNotes,
        resolutionScale,
        pdfOrientation,
        onProgress: (pct, lbl) => {
          setProgress(pct);
          setStatusLabel(lbl);
        },
      });
      onExportComplete(format.toUpperCase(), `${res.slideCount} slides (${res.fileName})`);
      addToast({
        type: res.warning ? 'info' : 'success',
        title: `Exported ${res.fileName}`,
        description: res.warning || `${res.slideCount} slides generated successfully`,
      });
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export failed unexpectedly.';
      setErrorMsg(message);
      addToast({type: 'error', title: 'Export failed', description: message});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="neu-surface rounded-3xl max-w-lg w-full p-6 space-y-4"
        role="dialog"
        aria-label="Export Presentation"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-[var(--accent)]" />
            <h3 className="font-display text-lg font-bold">Export Presentation</h3>
          </div>
          <button type="button" onClick={onClose} className="neu-btn rounded-xl p-1.5 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {id: 'pptx', title: 'PPTX', desc: 'PowerPoint'},
              {id: 'pdf', title: 'PDF', desc: 'Print Document'},
              {id: 'png', title: 'PNG', desc: 'Slide Images'},
              {id: 'jpeg', title: 'JPEG', desc: 'Compressed'},
              {id: 'svg', title: 'SVG', desc: 'Vector Slides'},
              {id: 'video', title: 'Video', desc: 'MP4 / WebM'},
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              className={`rounded-2xl p-2.5 text-left cursor-pointer ${
                format === f.id ? 'neu-inset text-[var(--accent)]' : 'neu-surface-sm'
              }`}
            >
              <div className="text-xs font-bold">{f.title}</div>
              <div className="text-[10px] text-[var(--text-muted)]">{f.desc}</div>
            </button>
          ))}
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Slide Scope</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-xl py-1.5 font-semibold cursor-pointer ${scope === 'all' ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
              >
                All ({deck.slides.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('selected')}
                className={`rounded-xl py-1.5 font-semibold cursor-pointer ${scope === 'selected' ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
              >
                Selected ({selectedSlideIndices.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('range')}
                className={`rounded-xl py-1.5 font-semibold cursor-pointer ${scope === 'range' ? 'neu-inset-sm text-[var(--accent)]' : 'neu-btn'}`}
              >
                Custom Range
              </button>
            </div>
          </div>

          {scope === 'range' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">From Slide</label>
                <NumberStepper
                  size="sm"
                  min={1}
                  max={deck.slides.length}
                  ariaLabel="From slide"
                  value={rangeFrom}
                  onChange={(val) => setRangeFrom(val)}
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">To Slide</label>
                <NumberStepper
                  size="sm"
                  min={1}
                  max={deck.slides.length}
                  ariaLabel="To slide"
                  value={rangeTo}
                  onChange={(val) => setRangeTo(val)}
                />
              </div>
            </div>
          )}

          {(format === 'png' || format === 'jpeg' || format === 'pdf') && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Resolution</label>
                <select
                  value={resolutionScale}
                  onChange={(e) => setResolutionScale(Number(e.target.value) as 1 | 2 | 3)}
                  className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 outline-none"
                >
                  <option value={1}>1× Standard</option>
                  <option value={2}>2× Retina HD</option>
                  <option value={3}>3× Print Ultra</option>
                </select>
              </div>
              {format === 'pdf' && (
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">PDF Orientation</label>
                  <select
                    value={pdfOrientation}
                    onChange={(e) => setPdfOrientation(e.target.value as 'landscape' | 'portrait')}
                    className="neu-inset-sm w-full rounded-xl px-2.5 py-1.5 outline-none"
                  >
                    <option value="landscape">Landscape</option>
                    <option value="portrait">Portrait</option>
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeHidden}
                onChange={(e) => setIncludeHidden(e.target.checked)}
              />
              <span>Include hidden slides</span>
            </label>
            {(format === 'pptx' || format === 'pdf') && (
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                />
                <span>Include speaker notes</span>
              </label>
            )}
          </div>
        </div>

        {busy && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>{statusLabel || 'Processing...'}</span>
              <span className="font-mono-tabular">{progress}%</span>
            </div>
            <div className="h-2 rounded-full neu-inset-sm overflow-hidden">
              <div className="h-full bg-[var(--accent)] transition-all" style={{width: `${progress}%`}} />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-2.5 text-xs text-[var(--status-danger)] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runExport()}
            className="neu-btn-accent rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{busy ? 'Generating...' : `Download ${format.toUpperCase()}`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* 4. Find & Replace Modal */
interface FindReplaceModalProps {
  onFindReplaceAll: (findStr: string, replaceStr: string) => number;
  onClose: () => void;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({onFindReplaceAll, onClose}) => {
  const addToast = useAppStore((s) => s.addToast);
  const [findStr, setFindStr] = useState('');
  const [replaceStr, setReplaceStr] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="neu-surface rounded-3xl max-w-md w-full p-5 space-y-4" role="dialog" aria-label="Find and Replace">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="font-display text-base font-bold">Find &amp; Replace Across Deck</h3>
          </div>
          <button type="button" onClick={onClose} className="neu-btn rounded-xl p-1 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-2.5 text-xs">
          <input
            type="text"
            value={findStr}
            onChange={(e) => setFindStr(e.target.value)}
            placeholder="Find text..."
            className="neu-inset-sm w-full rounded-xl px-3 py-2 outline-none"
          />
          <input
            type="text"
            value={replaceStr}
            onChange={(e) => setReplaceStr(e.target.value)}
            placeholder="Replace with..."
            className="neu-inset-sm w-full rounded-xl px-3 py-2 outline-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="neu-btn rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer">
            Close
          </button>
          <button
            type="button"
            disabled={!findStr}
            onClick={() => {
              const count = onFindReplaceAll(findStr, replaceStr);
              addToast({
                type: count > 0 ? 'success' : 'info',
                title: count > 0 ? `Replaced ${count} matches` : 'No matches found',
              });
              if (count > 0) onClose();
            }}
            className="neu-btn-accent rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Replace All</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* 5. Version History & Import Slides Modal */
interface VersionsAndImportModalProps {
  versions: PresentationVersion[];
  onSaveVersion: (label: string) => void;
  onRestoreVersion: (v: PresentationVersion) => void;
  onImportJsonSlides: (file: File) => void;
  onClose: () => void;
}

export const VersionsAndImportModal: React.FC<VersionsAndImportModalProps> = ({
  versions,
  onSaveVersion,
  onRestoreVersion,
  onImportJsonSlides,
  onClose,
}) => {
  const [label, setLabel] = useState('');
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="neu-surface rounded-3xl max-w-lg w-full p-5 space-y-4" role="dialog" aria-label="Version History and Slide Import">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="font-display text-base font-bold">Version History &amp; Import Slides</h3>
          </div>
          <button type="button" onClick={onClose} className="neu-btn rounded-xl p-1 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Snapshot label (e.g. Pre-client review)"
            className="neu-inset-sm flex-1 rounded-xl px-3 py-1.5 text-xs outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onSaveVersion(label.trim() || `Checkpoint ${versions.length + 1}`);
              setLabel('');
            }}
            className="neu-btn-accent rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            Save Checkpoint
          </button>
        </div>

        <div className="max-h-56 overflow-y-auto space-y-2">
          {versions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] text-center py-6">No saved checkpoints yet.</p>
          ) : (
            versions.map((v) => (
              <div key={v.id} className="neu-inset-sm rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold">{v.label}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {new Date(v.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreVersion(v);
                    onClose();
                  }}
                  className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Restore
                </button>
              </div>
            ))
          )}
        </div>

        <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between">
          <span className="text-xs text-[var(--text-secondary)]">Import slides from `.creova-slides.json`</span>
          <label className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJsonSlides(f);
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
};

/* 6. Keyboard Shortcuts Modal */
export const PresentationShortcutsModal: React.FC<{onClose: () => void}> = ({onClose}) => (
  <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="neu-surface rounded-3xl max-w-md w-full p-5 space-y-3" role="dialog" aria-label="Keyboard Shortcuts">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[var(--accent)]" />
          <h3 className="font-display text-base font-bold">Presentation Shortcuts</h3>
        </div>
        <button type="button" onClick={onClose} className="neu-btn rounded-xl p-1 cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-1.5 text-xs">
        {[
          ['V / H / Z', 'Select / Hand Pan / Zoom Tool (Click In, Alt+Click Out)'],
          ['T / R / O / L', 'Drag-draw Text, Rect, Circle, Line'],
          ['Space + Drag', 'Pan slide viewport smoothly'],
          ['Ctrl/Cmd + Wheel', 'Zoom slide toward cursor'],
          ['Ctrl/Cmd + 0', 'Fit slide to viewport'],
          ['Shift + Drag Corner', 'Preserve aspect ratio when resizing'],
          ['Ctrl/Cmd + Z / Y', 'Undo / Redo edit'],
          ['Ctrl/Cmd + C / V / D', 'Copy / Paste / Duplicate objects'],
          ['Ctrl/Cmd + G / Shift+G', 'Group / Ungroup objects'],
          ['Ctrl/Cmd + F', 'Find & Replace across deck'],
          ['Arrow Keys (Shift)', 'Nudge object 1px (10px)'],
          ['Delete / Backspace', 'Delete selected object(s)'],
          ['Double-Click Text', 'Inline rich text editing'],
          ['Present: B / W / G', 'Black screen / White screen / Overview'],
        ].map(([k, d]) => (
          <div key={k} className="flex items-center justify-between py-1 border-b border-[var(--border-hairline)]">
            <span className="text-[var(--text-secondary)]">{d}</span>
            <kbd className="font-mono-tabular neu-inset-sm rounded-lg px-2 py-0.5 text-[10px]">{k}</kbd>
          </div>
        ))}
      </div>
    </div>
  </div>
);

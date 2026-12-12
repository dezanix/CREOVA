import React, {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {AlertTriangle, Download, X} from 'lucide-react';
import type {Canvas} from 'fabric';
import {jsPDF} from 'jspdf';
import JSZip from 'jszip';
import {logExportActivity} from '../../db/database';
import {useAppStore} from '../../store/useAppStore';
import type {CanvasPage} from '../../types/creova';
import {exportArtboardToCleanSvg} from '../../utils/svgInteroperability';
import {SliderNumberInput} from '../common/SliderNumberInput';

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'svg' | 'pdf' | 'json' | 'html';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  canvas: Canvas | null;
  projectId?: string;
  projectName: string;
  canvasWidth: number;
  canvasHeight: number;
  canvasBackground: string;
  activeArtboard?: CanvasPage;
  artboards?: CanvasPage[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  canvas,
  projectId,
  projectName,
  canvasWidth,
  canvasHeight,
  canvasBackground,
  activeArtboard,
  artboards = [],
}) => {
  const addToast = useAppStore((s) => s.addToast);

  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState(2);
  const [quality, setQuality] = useState(0.92);
  const [transparentBg, setTransparentBg] = useState(false);
  const [customBg, setCustomBg] = useState(canvasBackground || '#FFFFFF');
  const [scope, setScope] = useState<'canvas' | 'all-artboards' | 'selection'>('canvas');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setCustomBg(canvasBackground || '#FFFFFF');
  }, [canvasBackground, activeArtboard?.id]);

  const safeSlug =
    (projectName || 'creova-design')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'creova-design';

  const abX = activeArtboard?.x ?? 0;
  const abY = activeArtboard?.y ?? 0;
  const abW = activeArtboard?.width ?? canvasWidth;
  const abH = activeArtboard?.height ?? canvasHeight;

  const svgPreviewResult = useMemo(() => {
    if (!open || !canvas || (format !== 'svg' && format !== 'html')) {
      return {svg: '', warnings: [] as string[]};
    }
    try {
      return exportArtboardToCleanSvg(
        canvas,
        {
          x: abX,
          y: abY,
          width: abW,
          height: abH,
          background: transparentBg ? '' : customBg || canvasBackground,
        },
        !transparentBg
      );
    } catch {
      return {svg: '', warnings: [] as string[]};
    }
  }, [open, canvas, format, abX, abY, abW, abH, transparentBg, customBg, canvasBackground]);

  const triggerDownload = (blob: Blob, filename: string) => {
    if (blob.size === 0) {
      throw new Error('Generated file failed validation (empty payload).');
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderRegionToDataUrl = (
    c: Canvas,
    rect: {left: number; top: number; width: number; height: number},
    bgColor: string,
    fmt: 'png' | 'jpeg' | 'webp',
    mult: number,
    qual: number
  ): string => {
    const prevVpt = [...c.viewportTransform] as typeof c.viewportTransform;
    const prevBg = c.backgroundColor;
    const active = c.getActiveObject();
    if (active) c.discardActiveObject();

    c.setViewportTransform([1, 0, 0, 1, 0, 0]);
    c.backgroundColor = bgColor;
    (c as unknown as {__creovaExporting?: boolean}).__creovaExporting = true;
    c.renderAll();

    const dataUrl = c.toDataURL({
      format: fmt,
      multiplier: mult,
      quality: qual,
      left: rect.left,
      top: rect.top,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    });

    (c as unknown as {__creovaExporting?: boolean}).__creovaExporting = false;
    c.backgroundColor = prevBg;
    c.setViewportTransform(prevVpt);
    if (active) c.setActiveObject(active);
    c.renderAll();
    return dataUrl;
  };

  const handleExport = async () => {
    if (!canvas || exporting) return;
    setExporting(true);
    setProgress(20);

    try {
      await new Promise((r) => setTimeout(r, 40));
      setProgress(45);

      if (format === 'json') {
        const jsonPayload = JSON.stringify(
          {
            app: 'CREOVA',
            name: projectName,
            width: abW,
            height: abH,
            background: canvasBackground,
            artboards: artboards.length > 0 ? artboards : undefined,
            exportedAt: new Date().toISOString(),
            canvas: canvas.toJSON(),
          },
          null,
          2
        );
        const blob = new Blob([jsonPayload], {type: 'application/json'});
        setProgress(90);
        triggerDownload(blob, `${safeSlug}.creova.json`);
      } else if (format === 'pdf') {
        const list =
          scope === 'all-artboards' && artboards.length > 1
            ? artboards
            : [{id: 'active', name: projectName, x: abX, y: abY, width: abW, height: abH, background: canvasBackground, fabricJson: ''}];

        const first = list[0];
        const orientation = first.width >= first.height ? 'landscape' : 'portrait';
        const pdf = new jsPDF({
          orientation,
          unit: 'px',
          format: [first.width, first.height],
        });

        list.forEach((ab, idx) => {
          if (idx > 0) {
            pdf.addPage([ab.width, ab.height], ab.width >= ab.height ? 'landscape' : 'portrait');
          }
          const dataUrl = renderRegionToDataUrl(
            canvas,
            {left: ab.x ?? 0, top: ab.y ?? 0, width: ab.width, height: ab.height},
            ab.background || '#FFFFFF',
            'png',
            Math.min(2, scale),
            0.95
          );
          pdf.addImage(dataUrl, 'PNG', 0, 0, ab.width, ab.height);
        });

        const pdfBlob = pdf.output('blob');
        setProgress(90);
        triggerDownload(pdfBlob, `${safeSlug}.pdf`);
      } else if (format === 'svg' || format === 'html') {
        const {svg: svgStr} = exportArtboardToCleanSvg(
          canvas,
          {
            x: abX,
            y: abY,
            width: abW,
            height: abH,
            background: transparentBg ? '' : customBg || canvasBackground,
          },
          !transparentBg
        );
        if (!svgStr.includes('<svg')) throw new Error('Invalid SVG output.');
        setProgress(85);
        if (format === 'svg') {
          triggerDownload(new Blob([svgStr], {type: 'image/svg+xml'}), `${safeSlug}.svg`);
        } else {
          const html = `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>${projectName}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#E9ECF2;}</style></head>\n<body>\n${svgStr}\n</body>\n</html>`;
          triggerDownload(new Blob([html], {type: 'text/html'}), `${safeSlug}.html`);
        }
      } else if (scope === 'all-artboards' && artboards.length > 1) {
        const zip = new JSZip();
        const fmt = format === 'webp' ? 'webp' : format;
        for (let i = 0; i < artboards.length; i += 1) {
          const ab = artboards[i];
          const bg = transparentBg && fmt !== 'jpeg' ? '' : ab.background || customBg || '#FFFFFF';
          const dataUrl = renderRegionToDataUrl(
            canvas,
            {left: ab.x ?? 0, top: ab.y ?? 0, width: ab.width, height: ab.height},
            bg,
            fmt,
            scale,
            quality
          );
          const base64 = dataUrl.split(',')[1] ?? '';
          const abSlug = ab.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `artboard-${i + 1}`;
          zip.file(`${i + 1}-${abSlug}.${fmt}`, base64, {base64: true});
        }
        const zipBlob = await zip.generateAsync({type: 'blob'});
        setProgress(90);
        triggerDownload(zipBlob, `${safeSlug}-artboards.zip`);
      } else {
        const activeObj = canvas.getActiveObject();
        const fmt = format === 'webp' ? 'webp' : format;
        const bg = transparentBg && fmt !== 'jpeg' ? '' : customBg || '#FFFFFF';

        let rect = {left: abX, top: abY, width: abW, height: abH};
        if (scope === 'selection' && activeObj) {
          const tl = activeObj.getPointByOrigin('left', 'top');
          rect = {
            left: tl.x,
            top: tl.y,
            width: Math.max(1, activeObj.getScaledWidth()),
            height: Math.max(1, activeObj.getScaledHeight()),
          };
        }

        const dataUrl = renderRegionToDataUrl(canvas, rect, bg, fmt, scale, quality);
        setProgress(85);
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        triggerDownload(blob, `${safeSlug}.${format}`);
      }

      await logExportActivity({
        projectId,
        targetName: projectName,
        format: format.toUpperCase(),
        details: `${abW * scale}×${abH * scale}`,
      });

      setProgress(100);
      addToast({
        type: 'success',
        title: `Exported ${format.toUpperCase()}`,
        description: `${safeSlug}.${format === 'json' ? 'creova.json' : format}`,
      });
      onClose();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to generate file',
      });
    } finally {
      setExporting(false);
      setProgress(0);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-xs p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Export artwork"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96, y: 8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: 8}}
            transition={{duration: 0.16}}
            onClick={(e) => e.stopPropagation()}
            className="neu-surface w-full max-w-lg rounded-3xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">Export Design</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {abW * scale} × {abH * scale} px · {activeArtboard?.name ?? 'Artboard'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="neu-btn rounded-xl p-2 cursor-pointer"
                aria-label="Close export modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Format Grid */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
                Format
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {(['png', 'jpeg', 'webp', 'svg', 'pdf', 'json', 'html'] as ExportFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`rounded-xl py-2 text-xs font-bold uppercase cursor-pointer ${
                      format === fmt
                        ? 'neu-inset text-[var(--accent)]'
                        : 'neu-surface-sm text-[var(--text-secondary)]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {(format === 'png' || format === 'jpeg' || format === 'webp' || format === 'pdf') && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Export Scope
                    </label>
                    <select
                      value={scope}
                      onChange={(e) => setScope(e.target.value as 'canvas' | 'all-artboards' | 'selection')}
                      className="neu-inset-sm w-full rounded-xl px-3 py-2 text-xs outline-none"
                    >
                      <option value="canvas">Active Artboard</option>
                      {artboards.length > 1 && (
                        <option value="all-artboards">All Artboards ({artboards.length})</option>
                      )}
                      <option value="selection">Selected Object</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Scale Factor
                    </label>
                    <select
                      value={scale}
                      onChange={(e) => setScale(Number(e.target.value))}
                      className="neu-inset-sm w-full rounded-xl px-3 py-2 text-xs outline-none"
                    >
                      <option value={1}>1x ({abW}×{abH})</option>
                      <option value={2}>2x ({abW * 2}×{abH * 2})</option>
                      <option value={3}>3x</option>
                      <option value={4}>4x Ultra</option>
                    </select>
                  </div>
                </div>

                {format !== 'png' && format !== 'pdf' && (
                  <SliderNumberInput
                    label="Quality"
                    ariaLabel="Export quality percentage"
                    unit="%"
                    min={20}
                    max={100}
                    step={2}
                    scale={100}
                    hardMin={1}
                    hardMax={100}
                    value={quality}
                    onChange={(nextVal) => setQuality(nextVal)}
                  />
                )}

                {format !== 'pdf' && (
                  <div className="flex items-center justify-between gap-4">
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={transparentBg}
                        disabled={format === 'jpeg'}
                        onChange={(e) => setTransparentBg(e.target.checked)}
                      />
                      <span>Transparent background</span>
                    </label>
                    {!transparentBg && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--text-secondary)]">Background:</span>
                        <input
                          type="color"
                          value={customBg}
                          onChange={(e) => setCustomBg(e.target.value)}
                          className="h-7 w-9 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {(format === 'svg' || format === 'html') && svgPreviewResult.warnings.length > 0 && (
              <div
                data-testid="svg-export-warnings"
                className="neu-inset-sm rounded-2xl p-3 space-y-1 text-[11px] text-amber-700"
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>SVG Compatibility Notes</span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-[var(--text-secondary)]">
                  {svgPreviewResult.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {exporting && (
              <div className="neu-inset-sm h-2.5 w-full rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-150"
                  style={{width: `${progress}%`}}
                />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport()}
                className="neu-btn-accent flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? 'Exporting...' : `Export ${format.toUpperCase()}`}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

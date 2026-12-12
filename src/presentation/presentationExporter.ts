import {jsPDF} from 'jspdf';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import type {PresentationRecord, PresentationSlide, SlideElement} from '../types/creova';
import {buildDiagramSvg, escapeXml, getDeckDimensions} from './presentationCatalog';

export type PresentationExportFormat = 'pptx' | 'pdf' | 'png' | 'jpeg' | 'svg' | 'video';

export interface PresentationExportOptions {
  format: PresentationExportFormat;
  scope: 'all' | 'selected' | 'range';
  selectedSlideIndices?: number[];
  rangeFrom?: number;
  rangeTo?: number;
  includeHidden?: boolean;
  includeNotes?: boolean;
  resolutionScale?: 1 | 2 | 3;
  pdfOrientation?: 'landscape' | 'portrait';
  onProgress?: (pct: number, label: string) => void;
}

export interface PresentationExportResult {
  fileName: string;
  mimeType: string;
  slideCount: number;
  warning?: string;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function slugify(name: string): string {
  return (name || 'presentation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'presentation';
}

export function resolveSlidesToExport(
  deck: PresentationRecord,
  options: PresentationExportOptions
): PresentationSlide[] {
  let indices = deck.slides.map((_, i) => i);
  if (options.scope === 'selected' && options.selectedSlideIndices?.length) {
    const allowed = new Set(options.selectedSlideIndices);
    indices = indices.filter((i) => allowed.has(i));
  } else if (options.scope === 'range') {
    const from = Math.max(1, options.rangeFrom ?? 1) - 1;
    const to = Math.min(deck.slides.length, options.rangeTo ?? deck.slides.length) - 1;
    indices = indices.filter((i) => i >= from && i <= to);
  }

  let list = indices.map((i) => deck.slides[i]).filter(Boolean);
  if (!options.includeHidden) {
    list = list.filter((s) => !s.hidden);
  }
  return list;
}

function parseHexColor(color?: string): string {
  if (!color || !color.startsWith('#')) return '8174D9';
  const clean = color.replace('#', '').toUpperCase();
  if (clean.length === 3) {
    return clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return clean.length === 6 ? clean : '8174D9';
}

async function loadImageEl(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    out.push(line);
  }
  return out;
}

/**
 * Renders any slide faithfully to an HTML5 Canvas 2D surface using document.fonts.
 */
export async function renderSlideToCanvas(
  slide: PresentationSlide,
  width: number,
  height: number,
  scale = 2,
  progressFactor = 1
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.save();
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = slide.background || '#EEF0F5';
  ctx.fillRect(0, 0, width, height);

  if (slide.backgroundGradient) {
    const matches = slide.backgroundGradient.match(/#[0-9a-fA-F]{3,6}/g);
    if (matches && matches.length >= 2) {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      matches.forEach((hex, idx) => grad.addColorStop(idx / (matches.length - 1), hex));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  if (slide.backgroundImage) {
    const bgImg = await loadImageEl(slide.backgroundImage);
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, width, height);
    }
  }

  const elements = [...(slide.elements ?? [])]
    .filter((e) => !e.hidden)
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const el of elements) {
    ctx.save();
    let alpha = el.opacity ?? 1;
    let dx = 0;
    let dy = 0;
    let animScale = 1;

    if (progressFactor < 1 && el.animation && el.animation.effect !== 'none') {
      const t = Math.min(1, Math.max(0, progressFactor));
      if (el.animation.effect === 'fade-in') alpha *= t;
      if (el.animation.effect === 'fly-in') {
        alpha *= t;
        dx = (el.animation.direction === 'left' ? -80 : 80) * (1 - t);
      }
      if (el.animation.effect === 'zoom' || el.animation.effect === 'grow-shrink') {
        animScale = 0.65 + 0.35 * t;
      }
    }

    ctx.globalAlpha = alpha;
    const cx = el.x + el.w / 2 + dx;
    const cy = el.y + el.h / 2 + dy;
    ctx.translate(cx, cy);
    if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);
    if (animScale !== 1) ctx.scale(animScale, animScale);
    ctx.translate(-el.w / 2, -el.h / 2);

    if (el.kind === 'shape') {
      ctx.fillStyle = el.fill || '#8174D9';
      ctx.strokeStyle = el.stroke && el.stroke !== 'transparent' ? el.stroke : 'transparent';
      ctx.lineWidth = el.strokeWidth ?? 0;

      const drawPoly = (pts: [number, number][]) => {
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.fill();
        if ((el.strokeWidth ?? 0) > 0 && el.stroke !== 'transparent') ctx.stroke();
      };

      if (el.shapeType === 'circle' || el.shapeType === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(el.w / 2, el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        if ((el.strokeWidth ?? 0) > 0 && el.stroke !== 'transparent') ctx.stroke();
      } else if (el.shapeType === 'triangle') {
        drawPoly([
          [el.w / 2, 0],
          [el.w, el.h],
          [0, el.h],
        ]);
      } else if (el.shapeType === 'diamond' || el.shapeType === 'flowchart-decision') {
        drawPoly([
          [el.w / 2, 0],
          [el.w, el.h / 2],
          [el.w / 2, el.h],
          [0, el.h / 2],
        ]);
      } else if (el.shapeType === 'pentagon') {
        drawPoly([
          [el.w / 2, 0],
          [el.w, el.h * 0.38],
          [el.w * 0.82, el.h],
          [el.w * 0.18, el.h],
          [0, el.h * 0.38],
        ]);
      } else if (el.shapeType === 'hexagon') {
        drawPoly([
          [el.w * 0.25, 0],
          [el.w * 0.75, 0],
          [el.w, el.h * 0.5],
          [el.w * 0.75, el.h],
          [el.w * 0.25, el.h],
          [0, el.h * 0.5],
        ]);
      } else if (el.shapeType === 'star') {
        const starPts: [number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 0.5 : 0.21;
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          starPts.push([el.w / 2 + Math.cos(a) * el.w * r, el.h / 2 + Math.sin(a) * el.h * r]);
        }
        drawPoly(starPts);
      } else if (el.shapeType === 'arrow-right') {
        drawPoly([
          [0, el.h * 0.28],
          [el.w * 0.65, el.h * 0.28],
          [el.w * 0.65, 0],
          [el.w, el.h * 0.5],
          [el.w * 0.65, el.h],
          [el.w * 0.65, el.h * 0.72],
          [0, el.h * 0.72],
        ]);
      } else if (el.shapeType === 'arrow-left') {
        drawPoly([
          [el.w, el.h * 0.28],
          [el.w * 0.35, el.h * 0.28],
          [el.w * 0.35, 0],
          [0, el.h * 0.5],
          [el.w * 0.35, el.h],
          [el.w * 0.35, el.h * 0.72],
          [el.w, el.h * 0.72],
        ]);
      } else if (el.shapeType === 'arrow-double') {
        drawPoly([
          [0, el.h * 0.5],
          [el.w * 0.22, 0],
          [el.w * 0.22, el.h * 0.28],
          [el.w * 0.78, el.h * 0.28],
          [el.w * 0.78, 0],
          [el.w, el.h * 0.5],
          [el.w * 0.78, el.h],
          [el.w * 0.78, el.h * 0.72],
          [el.w * 0.22, el.h * 0.72],
          [el.w * 0.22, el.h],
        ]);
      } else if (el.shapeType === 'line') {
        ctx.strokeStyle = el.stroke && el.stroke !== 'transparent' ? el.stroke : el.fill || '#343746';
        ctx.lineWidth = Math.max(3, el.strokeWidth ?? 4);
        ctx.beginPath();
        ctx.moveTo(0, el.h / 2);
        ctx.lineTo(el.w, el.h / 2);
        ctx.stroke();
      } else if (el.shapeType === 'connector') {
        ctx.strokeStyle = el.stroke && el.stroke !== 'transparent' ? el.stroke : el.fill || '#343746';
        ctx.lineWidth = Math.max(3, el.strokeWidth ?? 4);
        ctx.beginPath();
        ctx.moveTo(4, el.h * 0.8);
        ctx.lineTo(el.w * 0.5, el.h * 0.8);
        ctx.lineTo(el.w * 0.5, el.h * 0.2);
        ctx.lineTo(el.w - 4, el.h * 0.2);
        ctx.stroke();
      } else {
        const rad =
          el.shapeType === 'flowchart-terminator' || el.shapeType === 'badge'
            ? Math.min(el.w, el.h) / 2
            : el.borderRadius ?? (el.shapeType === 'rounded-rect' ? 18 : 0);
        drawRoundedRectPath(ctx, 0, 0, el.w, el.h, rad);
        ctx.fill();
        if ((el.strokeWidth ?? 0) > 0 && el.stroke !== 'transparent') ctx.stroke();
      }
      if (el.text) {
        ctx.fillStyle = el.color || '#FFFFFF';
        ctx.font = `700 ${Math.max(12, Math.round(el.fontSize ?? 14))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(el.text, el.w / 2, el.h / 2, el.w - 16);
      }
    } else if (el.kind === 'image' && el.src) {
      const img = await loadImageEl(el.src);
      if (img) {
        drawRoundedRectPath(ctx, 0, 0, el.w, el.h, el.borderRadius ?? 12);
        ctx.clip();
        ctx.filter = [
          `brightness(${100 + (el.brightness ?? 0)}%)`,
          `contrast(${100 + (el.contrast ?? 0)}%)`,
          `saturate(${100 + (el.saturation ?? 0)}%)`,
          el.blur ? `blur(${el.blur}px)` : '',
          el.grayscale ? 'grayscale(100%)' : '',
        ]
          .filter(Boolean)
          .join(' ');
        ctx.drawImage(img, 0, 0, el.w, el.h);
        ctx.filter = 'none';
      }
    } else if (el.kind === 'table' && el.table) {
      const tbl = el.table;
      const rows = tbl.rows;
      const rH = el.h / Math.max(1, rows.length);
      const cW = el.w / Math.max(1, rows[0]?.length ?? 1);
      rows.forEach((r, ri) => {
        r.forEach((cell, ci) => {
          ctx.fillStyle = ri === 0 ? tbl.headerBg : tbl.cellBg;
          ctx.fillRect(ci * cW, ri * rH, cW, rH);
          ctx.strokeStyle = tbl.borderColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(ci * cW, ri * rH, cW, rH);
          ctx.fillStyle = ri === 0 ? tbl.headerColor : tbl.cellColor;
          ctx.font = `${ri === 0 ? '700' : '500'} ${tbl.fontSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.fillText(cell, ci * cW + 8, ri * rH + rH / 2, cW - 16);
        });
      });
    } else if (el.kind === 'chart' && el.chart) {
      const svgMarkup = buildChartSvgString(el.chart, el.w, el.h);
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      const svgImg = await loadImageEl(url);
      if (svgImg) ctx.drawImage(svgImg, 0, 0, el.w, el.h);
    } else if (el.kind === 'diagram') {
      const svgMarkup = buildDiagramSvg(
        el.diagramType || 'process',
        el.diagramNodes || ['Step 1', 'Step 2', 'Step 3'],
        el.fill || '#8174D9',
        el.color || '#1E293B'
      );
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      const svgImg = await loadImageEl(url);
      if (svgImg) ctx.drawImage(svgImg, 0, 0, el.w, el.h);
    } else if (el.kind === 'svg' && el.svgMarkup) {
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(el.svgMarkup)}`;
      const svgImg = await loadImageEl(url);
      if (svgImg) ctx.drawImage(svgImg, 0, 0, el.w, el.h);
    } else if (el.kind === 'text') {
      const pad = el.paddingPx ?? 8;
      if (el.fill && el.fill !== 'transparent') {
        ctx.fillStyle = el.fill;
        drawRoundedRectPath(ctx, 0, 0, el.w, el.h, el.borderRadius ?? 8);
        ctx.fill();
      }
      if (el.stroke && el.stroke !== 'transparent' && (el.strokeWidth ?? 0) > 0) {
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = el.strokeWidth ?? 1;
        drawRoundedRectPath(ctx, 0, 0, el.w, el.h, el.borderRadius ?? 8);
        ctx.stroke();
      }
      const fSize = el.fontSize ?? 24;
      const fFamily = el.fontFamily ? `"${el.fontFamily}", sans-serif` : '"Outfit", sans-serif';
      const fWeight = el.fontWeight ?? '600';
      const fStyle = el.fontStyle ?? 'normal';
      ctx.font = `${fStyle} ${fWeight} ${fSize}px ${fFamily}`;
      ctx.fillStyle = el.color ?? '#0F172A';
      ctx.textBaseline = 'top';
      const rawLines = (el.text ?? '').split('\n').map((l, idx) => {
        if (el.listType === 'bullet') return `• ${l}`;
        if (el.listType === 'numbered') return `${idx + 1}. ${l}`;
        return l;
      });
      const wrapped = wrapCanvasText(ctx, rawLines.join('\n'), Math.max(20, el.w - pad * 2));
      const lh = fSize * (el.lineHeight ?? 1.35);
      let curY = pad;
      wrapped.forEach((line) => {
        if (curY + lh > el.h + lh) return;
        const align = el.textAlign ?? 'left';
        ctx.textAlign = align === 'justify' ? 'left' : align;
        const tx = align === 'center' ? el.w / 2 : align === 'right' ? el.w - pad : pad + (el.indentPx ?? 0);
        if (el.highlightColor && el.highlightColor !== 'transparent') {
          const mw = ctx.measureText(line).width;
          const hx = align === 'center' ? tx - mw / 2 : align === 'right' ? tx - mw : tx;
          ctx.fillStyle = el.highlightColor;
          ctx.fillRect(hx - 2, curY, mw + 4, fSize * 1.15);
          ctx.fillStyle = el.color ?? '#0F172A';
        }
        ctx.fillText(line, tx, curY);
        curY += lh;
      });
    }

    ctx.restore();
  }

  ctx.restore();
  return canvas;
}

export function buildChartSvgString(chart: NonNullable<SlideElement['chart']>, w: number, h: number): string {
  const padL = 52;
  const padR = 24;
  const padT = chart.title ? 44 : 24;
  const padB = chart.showLegend ? 54 : 36;
  const plotW = Math.max(80, w - padL - padR);
  const plotH = Math.max(60, h - padT - padB);
  const cats = chart.categories.length ? chart.categories : ['A', 'B', 'C'];
  const series = chart.series.length ? chart.series : [{id: 's1', name: 'Series 1', color: '#8174D9', values: [10, 20, 30]}];
  const maxVal = Math.max(10, ...series.flatMap((s) => s.values), 1);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<rect x="0" y="0" width="${w}" height="${h}" rx="16" fill="#FFFFFF"/>`,
  ];
  if (chart.title) {
    parts.push(`<text x="20" y="28" font-size="16" font-weight="700" fill="#1E293B">${escapeXml(chart.title)}</text>`);
  }

  if (chart.showGridlines && chart.chartType !== 'pie' && chart.chartType !== 'doughnut' && chart.chartType !== 'radar') {
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      const y = padT + plotH * (1 - t);
      const val = Math.round(maxVal * t);
      parts.push(`<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="3 3"/>`);
      parts.push(`<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748B">${val}</text>`);
    });
  }

  if (chart.chartType === 'pie' || chart.chartType === 'doughnut') {
    const vals = cats.map((_, i) => Math.max(0, series[0]?.values[i] ?? 0));
    const total = Math.max(1, vals.reduce((a, b) => a + b, 0));
    const cx = padL + plotW / 2;
    const cy = padT + plotH / 2;
    const outerR = Math.min(plotW, plotH) * 0.42;
    const palette = ['#8174D9', '#10B981', '#F59E0B', '#EC4899', '#38BDF8', '#6366F1'];
    let acc = -Math.PI / 2;
    vals.forEach((v, i) => {
      const slice = (v / total) * Math.PI * 2;
      const x1 = cx + Math.cos(acc) * outerR;
      const y1 = cy + Math.sin(acc) * outerR;
      const x2 = cx + Math.cos(acc + slice) * outerR;
      const y2 = cy + Math.sin(acc + slice) * outerR;
      const large = slice > Math.PI ? 1 : 0;
      parts.push(`<path d="M ${cx} ${cy} L ${x1} ${y1} A ${outerR} ${outerR} 0 ${large} 1 ${x2} ${y2} Z" fill="${palette[i % palette.length]}" stroke="#FFFFFF" stroke-width="2"/>`);
      acc += slice;
    });
    if (chart.chartType === 'doughnut') {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${outerR * 0.54}" fill="#FFFFFF"/>`);
      parts.push(`<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="#1E293B">${total}</text>`);
    }
  } else if (chart.chartType === 'radar') {
    const cx = padL + plotW / 2;
    const cy = padT + plotH / 2;
    const rMax = Math.min(plotW, plotH) * 0.4;
    const n = Math.max(3, cats.length);
    [0.25, 0.5, 0.75, 1].forEach((t) => {
      const pts = cats.map((_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        return `${cx + Math.cos(a) * rMax * t},${cy + Math.sin(a) * rMax * t}`;
      }).join(' ');
      parts.push(`<polygon points="${pts}" fill="none" stroke="#CBD5E1" stroke-width="1"/>`);
    });
    cats.forEach((cat, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      parts.push(`<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(a) * rMax}" y2="${cy + Math.sin(a) * rMax}" stroke="#CBD5E1"/>`);
      parts.push(`<text x="${cx + Math.cos(a) * (rMax + 16)}" y="${cy + Math.sin(a) * (rMax + 16) + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">${escapeXml(cat)}</text>`);
    });
    series.forEach((s) => {
      const pts = cats.map((_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const rad = ((s.values[i] ?? 0) / maxVal) * rMax;
        return `${cx + Math.cos(a) * rad},${cy + Math.sin(a) * rad}`;
      }).join(' ');
      parts.push(`<polygon points="${pts}" fill="${s.color}" fill-opacity="0.28" stroke="${s.color}" stroke-width="2.5"/>`);
    });
  } else if (chart.chartType === 'bar') {
    const groupH = plotH / cats.length;
    const barH = Math.max(8, (groupH * 0.72) / series.length);
    cats.forEach((cat, ci) => {
      parts.push(`<text x="${padL - 8}" y="${padT + ci * groupH + groupH / 2 + 4}" text-anchor="end" font-size="11" font-weight="600" fill="#1E293B">${escapeXml(cat)}</text>`);
      series.forEach((s, si) => {
        const val = s.values[ci] ?? 0;
        const bw = (val / maxVal) * plotW;
        const by = padT + ci * groupH + groupH * 0.14 + si * barH;
        parts.push(`<rect x="${padL}" y="${by}" width="${Math.max(2, bw)}" height="${Math.max(2, barH - 2)}" rx="4" fill="${s.color}"/>`);
      });
    });
  } else if (chart.chartType === 'line' || chart.chartType === 'area' || chart.chartType === 'scatter') {
    const stepX = plotW / Math.max(1, cats.length - 1);
    cats.forEach((cat, ci) => {
      const lx = padL + (cats.length === 1 ? plotW / 2 : ci * stepX);
      parts.push(`<text x="${lx}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">${escapeXml(cat)}</text>`);
    });
    series.forEach((s) => {
      const coords = cats.map((_, ci) => ({
        x: padL + (cats.length === 1 ? plotW / 2 : ci * stepX),
        y: padT + plotH - ((s.values[ci] ?? 0) / maxVal) * plotH,
      }));
      const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      if (chart.chartType === 'area') {
        const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`;
        parts.push(`<path d="${areaPath}" fill="${s.color}" fill-opacity="0.22"/>`);
      }
      if (chart.chartType !== 'scatter') {
        parts.push(`<path d="${linePath}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
      coords.forEach((p) => {
        parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${chart.chartType === 'scatter' ? 7 : 5}" fill="${s.color}" stroke="#FFFFFF" stroke-width="2"/>`);
      });
    });
  } else {
    const groupW = plotW / cats.length;
    const colSeries = chart.chartType === 'combo' && series.length > 1 ? [series[0]] : series;
    const lineSeries = chart.chartType === 'combo' && series.length > 1 ? series.slice(1) : [];
    const barW = Math.max(8, (groupW * 0.66) / colSeries.length);
    cats.forEach((cat, ci) => {
      parts.push(`<text x="${padL + ci * groupW + groupW / 2}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">${escapeXml(cat)}</text>`);
      colSeries.forEach((s, si) => {
        const val = s.values[ci] ?? 0;
        const bh = (val / maxVal) * plotH;
        const bx = padL + ci * groupW + groupW * 0.17 + si * barW;
        const by = padT + plotH - bh;
        parts.push(`<rect x="${bx}" y="${by}" width="${Math.max(4, barW - 3)}" height="${Math.max(2, bh)}" rx="4" fill="${s.color}"/>`);
      });
    });
    lineSeries.forEach((s) => {
      const pts = cats.map((_, ci) => ({
        x: padL + ci * groupW + groupW / 2,
        y: padT + plotH - ((s.values[ci] ?? 0) / maxVal) * plotH,
      }));
      const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      parts.push(`<path d="${pathD}" fill="none" stroke="${s.color}" stroke-width="3"/>`);
      pts.forEach((p) => parts.push(`<circle cx="${p.x}" cy="${p.y}" r="5" fill="${s.color}" stroke="#FFFFFF" stroke-width="2"/>`));
    });
  }

  if (chart.showLegend) {
    parts.push(`<g transform="translate(${padL}, ${h - 16})">`);
    series.forEach((s, idx) => {
      parts.push(`<g transform="translate(${idx * 120}, 0)"><rect x="0" y="-9" width="10" height="10" rx="3" fill="${s.color}"/><text x="15" y="0" font-size="11" font-weight="600" fill="#1E293B">${escapeXml(s.name)}</text></g>`);
    });
    parts.push('</g>');
  }

  parts.push('</svg>');
  return parts.join('');
}

export function buildSlideSvgDocument(slide: PresentationSlide, width: number, height: number): string {
  const elements = [...(slide.elements ?? [])]
    .filter((e) => !e.hidden)
    .sort((a, b) => a.zIndex - b.zIndex);

  const body = elements
    .map((el) => {
      const transform = `translate(${el.x}, ${el.y}) rotate(${el.rotation || 0} ${el.w / 2} ${el.h / 2})`;
      if (el.kind === 'shape') {
        const f = escapeXml(el.fill || '#8174D9');
        const st = escapeXml(el.stroke || 'none');
        if (el.shapeType === 'circle' || el.shapeType === 'ellipse') {
          return `<g transform="${transform}" opacity="${el.opacity}"><ellipse cx="${el.w / 2}" cy="${el.h / 2}" rx="${el.w / 2}" ry="${el.h / 2}" fill="${f}" stroke="${st}" stroke-width="${el.strokeWidth ?? 0}"/></g>`;
        }
        return `<g transform="${transform}" opacity="${el.opacity}"><rect width="${el.w}" height="${el.h}" rx="${el.borderRadius ?? 0}" fill="${f}" stroke="${st}" stroke-width="${el.strokeWidth ?? 0}"/></g>`;
      }
      if (el.kind === 'text') {
        const fs = el.fontSize ?? 24;
        const lines = (el.text ?? '').split('\n');
        const tspans = lines
          .map((line, i) => `<tspan x="8" dy="${i === 0 ? fs : fs * 1.35}">${escapeXml(line)}</tspan>`)
          .join('');
        return `<g transform="${transform}" opacity="${el.opacity}"><text y="8" font-family="${escapeXml(el.fontFamily || 'Outfit')}, sans-serif" font-size="${fs}" font-weight="${el.fontWeight ?? '600'}" fill="${escapeXml(el.color || '#0F172A')}">${tspans}</text></g>`;
      }
      if (el.kind === 'image' && el.src) {
        return `<g transform="${transform}" opacity="${el.opacity}"><image href="${el.src}" width="${el.w}" height="${el.h}" preserveAspectRatio="xMidYMid slice"/></g>`;
      }
      if (el.kind === 'chart' && el.chart) {
        return `<g transform="${transform}" opacity="${el.opacity}">${buildChartSvgString(el.chart, el.w, el.h)}</g>`;
      }
      if (el.kind === 'diagram') {
        return `<g transform="${transform}" opacity="${el.opacity}">${buildDiagramSvg(el.diagramType || 'process', el.diagramNodes || [], el.fill, el.color)}</g>`;
      }
      if (el.kind === 'svg' && el.svgMarkup) {
        return `<g transform="${transform}" opacity="${el.opacity}">${el.svgMarkup}</g>`;
      }
      return '';
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${escapeXml(slide.background || '#EEF0F5')}"/>
  ${body}
</svg>`;
}

export async function exportPresentationDeck(
  deck: PresentationRecord,
  options: PresentationExportOptions
): Promise<PresentationExportResult> {
  const slides = resolveSlidesToExport(deck, options);
  if (slides.length === 0) {
    throw new Error('No visible slides matched your export selection.');
  }

  const {width, height} = getDeckDimensions(deck);
  const baseName = slugify(deck.name);
  const progress = options.onProgress ?? (() => undefined);

  if (options.format === 'pptx') {
    progress(10, 'Initializing PowerPoint generator...');
    const pptx = new PptxGenJS();
    pptx.title = deck.name;
    pptx.author = deck.author || 'CREOVA Studio';
    const wIn = width / 96;
    const hIn = height / 96;
    pptx.defineLayout({name: 'CREOVA_CUSTOM', width: wIn, height: hIn});
    pptx.layout = 'CREOVA_CUSTOM';

    for (let sIdx = 0; sIdx < slides.length; sIdx += 1) {
      const s = slides[sIdx];
      progress(15 + Math.round((sIdx / slides.length) * 75), `Building PowerPoint slide ${sIdx + 1}/${slides.length}...`);
      const pSlide = pptx.addSlide();
      pSlide.background = {color: parseHexColor(s.background)};
      if (options.includeNotes !== false && s.notes) {
        pSlide.addNotes(s.notes);
      }

      const elements = [...(s.elements ?? [])].filter((e) => !e.hidden).sort((a, b) => a.zIndex - b.zIndex);
      for (const el of elements) {
        const x = el.x / 96;
        const y = el.y / 96;
        const w = el.w / 96;
        const h = el.h / 96;

        if (el.kind === 'text') {
          pSlide.addText(el.text || '', {
            x,
            y,
            w,
            h,
            fontFace: el.fontFamily || 'Outfit',
            fontSize: Math.max(8, Math.round((el.fontSize ?? 24) * 0.75)),
            bold: Number(el.fontWeight ?? 600) >= 600,
            italic: el.fontStyle === 'italic',
            underline: el.underline ? {style: 'sng'} : undefined,
            strike: el.strikethrough,
            color: parseHexColor(el.color || '#0F172A'),
            fill: el.fill && el.fill !== 'transparent' ? {color: parseHexColor(el.fill)} : undefined,
            align: el.textAlign === 'justify' ? 'justify' : el.textAlign ?? 'left',
            valign: el.verticalAlign ?? 'top',
            bullet: el.listType === 'bullet' ? true : el.listType === 'numbered' ? {type: 'number'} : undefined,
            hyperlink: el.hyperlink ? {url: el.hyperlink} : undefined,
            rotate: el.rotation || 0,
          });
        } else if (el.kind === 'shape') {
          const shapeMap: Record<string, PptxGenJS.ShapeType> = {
            rect: pptx.ShapeType.rect,
            'rounded-rect': pptx.ShapeType.roundRect,
            circle: pptx.ShapeType.ellipse,
            ellipse: pptx.ShapeType.ellipse,
            triangle: pptx.ShapeType.triangle,
            diamond: pptx.ShapeType.diamond,
            pentagon: pptx.ShapeType.pentagon,
            hexagon: pptx.ShapeType.hexagon,
            star: pptx.ShapeType.star5,
            'arrow-right': pptx.ShapeType.rightArrow,
            'arrow-left': pptx.ShapeType.leftArrow,
            'arrow-double': pptx.ShapeType.leftRightArrow,
            callout: pptx.ShapeType.wedgeRoundRectCallout,
            line: pptx.ShapeType.line,
          };
          const pptxShape = shapeMap[el.shapeType ?? 'rect'] ?? pptx.ShapeType.rect;
          pSlide.addShape(pptxShape, {
            x,
            y,
            w,
            h,
            fill: {color: parseHexColor(el.fill || '#8174D9')},
            line:
              el.stroke && el.stroke !== 'transparent' && (el.strokeWidth ?? 0) > 0
                ? {color: parseHexColor(el.stroke), width: el.strokeWidth}
                : undefined,
            rotate: el.rotation || 0,
          });
        } else if (el.kind === 'image' && el.src) {
          pSlide.addImage({
            data: el.src.startsWith('data:') ? el.src : undefined,
            path: el.src.startsWith('data:') ? undefined : el.src,
            x,
            y,
            w,
            h,
            rounding: (el.borderRadius ?? 0) > 40,
            rotate: el.rotation || 0,
          });
        } else if (el.kind === 'table' && el.table) {
          const rows = el.table.rows.map((r, ri) =>
            r.map((cell) => ({
              text: cell,
              options: {
                fill: {color: parseHexColor(ri === 0 ? el.table!.headerBg : el.table!.cellBg)},
                color: parseHexColor(ri === 0 ? el.table!.headerColor : el.table!.cellColor),
                bold: ri === 0,
                fontSize: Math.max(9, Math.round(el.table!.fontSize * 0.75)),
              },
            }))
          );
          pSlide.addTable(rows, {x, y, w, h, border: {pt: 1, color: parseHexColor(el.table.borderColor)}});
        } else if (el.kind === 'chart' && el.chart) {
          const cTypeMap: Record<string, PptxGenJS.CHART_NAME> = {
            column: pptx.ChartType.bar,
            bar: pptx.ChartType.bar,
            line: pptx.ChartType.line,
            pie: pptx.ChartType.pie,
            doughnut: pptx.ChartType.doughnut,
            area: pptx.ChartType.area,
            scatter: pptx.ChartType.scatter,
            radar: pptx.ChartType.radar,
            combo: pptx.ChartType.bar,
          };
          const chartData = el.chart.series.map((ser) => ({
            name: ser.name,
            labels: el.chart!.categories,
            values: ser.values,
          }));
          pSlide.addChart(cTypeMap[el.chart.chartType] ?? pptx.ChartType.bar, chartData, {
            x,
            y,
            w,
            h,
            barDir: el.chart.chartType === 'bar' ? 'bar' : 'col',
            showTitle: Boolean(el.chart.title),
            title: el.chart.title,
            showLegend: el.chart.showLegend,
            showValue: el.chart.showLabels,
            chartColors: el.chart.series.map((ser) => parseHexColor(ser.color)),
          });
        } else if (el.kind === 'diagram' || el.kind === 'svg') {
          const svgStr =
            el.kind === 'diagram'
              ? buildDiagramSvg(el.diagramType || 'process', el.diagramNodes || [], el.fill, el.color)
              : el.svgMarkup || '';
          if (svgStr) {
            const b64 = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgStr)))}`;
            pSlide.addImage({data: b64, x, y, w, h});
          }
        }
      }
    }

    progress(95, 'Packaging PPTX file...');
    const pptxOut = (await pptx.write({outputType: 'blob'})) as Blob;
    const fileName = `${baseName}.pptx`;
    downloadBlob(pptxOut, fileName);
    progress(100, 'PPTX ready');
    return {
      fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      slideCount: slides.length,
    };
  }

  if (options.format === 'pdf') {
    const orientation = options.pdfOrientation ?? (width >= height ? 'landscape' : 'portrait');
    const pageW = orientation === 'landscape' ? Math.max(width, height) : Math.min(width, height);
    const pageH = orientation === 'landscape' ? Math.min(width, height) : Math.max(width, height);
    const pdf = new jsPDF({orientation, unit: 'px', format: [pageW, pageH]});
    const scale = options.resolutionScale ?? 2;

    for (let i = 0; i < slides.length; i += 1) {
      progress(Math.round(((i + 0.5) / slides.length) * 90), `Rendering PDF page ${i + 1}/${slides.length}...`);
      if (i > 0) pdf.addPage([pageW, pageH], orientation);
      const c = await renderSlideToCanvas(slides[i], width, height, scale);
      const dataUrl = c.toDataURL('image/png');
      const fitScale = Math.min(pageW / width, pageH / height);
      const dw = width * fitScale;
      const dh = height * fitScale;
      pdf.addImage(dataUrl, 'PNG', (pageW - dw) / 2, (pageH - dh) / 2, dw, dh);

      if (options.includeNotes && slides[i].notes) {
        pdf.addPage([pageW, pageH], orientation);
        pdf.setFillColor('#F8FAFC');
        pdf.rect(0, 0, pageW, pageH, 'F');
        pdf.setTextColor('#0F172A');
        pdf.setFontSize(18);
        pdf.text(`Speaker Notes — ${slides[i].title}`, 40, 56);
        pdf.setTextColor('#475569');
        pdf.setFontSize(13);
        pdf.text(slides[i].notes, 40, 96, {maxWidth: pageW - 80});
      }
    }

    const blob = pdf.output('blob');
    const fileName = `${baseName}.pdf`;
    downloadBlob(blob, fileName);
    progress(100, 'PDF exported');
    return {fileName, mimeType: 'application/pdf', slideCount: slides.length};
  }

  if (options.format === 'png' || options.format === 'jpeg') {
    const scale = options.resolutionScale ?? 2;
    const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
    if (slides.length === 1) {
      progress(50, `Rendering ${options.format.toUpperCase()}...`);
      const c = await renderSlideToCanvas(slides[0], width, height, scale);
      const blob = await new Promise<Blob>((res, rej) =>
        c.toBlob((b) => (b ? res(b) : rej(new Error('Failed to encode image'))), mime, 0.94)
      );
      const fileName = `${baseName}-slide-1.${options.format === 'png' ? 'png' : 'jpg'}`;
      downloadBlob(blob, fileName);
      progress(100, 'Image exported');
      return {fileName, mimeType: mime, slideCount: 1};
    }

    const zip = new JSZip();
    for (let i = 0; i < slides.length; i += 1) {
      progress(Math.round(((i + 0.5) / slides.length) * 90), `Rendering slide ${i + 1}/${slides.length}...`);
      const c = await renderSlideToCanvas(slides[i], width, height, scale);
      const blob = await new Promise<Blob>((res, rej) =>
        c.toBlob((b) => (b ? res(b) : rej(new Error('Failed to encode image'))), mime, 0.94)
      );
      zip.file(`slide-${String(i + 1).padStart(2, '0')}.${options.format === 'png' ? 'png' : 'jpg'}`, blob);
    }
    const zipBlob = await zip.generateAsync({type: 'blob'});
    const fileName = `${baseName}-${options.format}-slides.zip`;
    downloadBlob(zipBlob, fileName);
    progress(100, 'Images archive exported');
    return {fileName, mimeType: 'application/zip', slideCount: slides.length};
  }

  if (options.format === 'svg') {
    if (slides.length === 1) {
      const svgText = buildSlideSvgDocument(slides[0], width, height);
      const blob = new Blob([svgText], {type: 'image/svg+xml'});
      const fileName = `${baseName}-slide-1.svg`;
      downloadBlob(blob, fileName);
      progress(100, 'SVG exported');
      return {fileName, mimeType: 'image/svg+xml', slideCount: 1};
    }
    const zip = new JSZip();
    slides.forEach((s, i) => {
      zip.file(`slide-${String(i + 1).padStart(2, '0')}.svg`, buildSlideSvgDocument(s, width, height));
    });
    const zipBlob = await zip.generateAsync({type: 'blob'});
    const fileName = `${baseName}-svg-slides.zip`;
    downloadBlob(zipBlob, fileName);
    progress(100, 'SVG archive exported');
    return {fileName, mimeType: 'application/zip', slideCount: slides.length};
  }

  // Genuine Video Encoding Pipeline via Canvas + MediaRecorder
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser environment.');
  }

  const mp4Supported = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1') || MediaRecorder.isTypeSupported('video/mp4');
  const webmSupported = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') || MediaRecorder.isTypeSupported('video/webm');
  if (!mp4Supported && !webmSupported) {
    throw new Error('No video codec (MP4 or WebM) is supported by MediaRecorder in this browser.');
  }

  const chosenMime = mp4Supported
    ? MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')
      ? 'video/mp4;codecs=avc1'
      : 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
  const ext = mp4Supported ? 'mp4' : 'webm';

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = width;
  stageCanvas.height = height;
  const ctx = stageCanvas.getContext('2d');
  if (!ctx || typeof stageCanvas.captureStream !== 'function') {
    throw new Error('Canvas stream capture is unavailable in this browser.');
  }

  const stream = stageCanvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {mimeType: chosenMime});
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, {type: chosenMime}));
  });

  recorder.start(120);
  for (let i = 0; i < slides.length; i += 1) {
    progress(Math.round(((i + 0.5) / slides.length) * 90), `Encoding slide ${i + 1}/${slides.length} (${ext.toUpperCase()})...`);
    const frames = 24;
    for (let f = 1; f <= frames; f += 1) {
      const frameCanvas = await renderSlideToCanvas(slides[i], width, height, 1, Math.min(1, f / 12));
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(frameCanvas, 0, 0);
      await new Promise((r) => setTimeout(r, 42));
    }
  }
  recorder.stop();
  const videoBlob = await stoppedPromise;
  const fileName = `${baseName}.${ext}`;
  downloadBlob(videoBlob, fileName);
  progress(100, `Video exported (${ext.toUpperCase()})`);
  return {
    fileName,
    mimeType: chosenMime,
    slideCount: slides.length,
    warning: mp4Supported
      ? undefined
      : 'This browser’s MediaRecorder supports WebM encoding rather than MP4 muxing, so an authentic WebM video was generated.',
  };
}

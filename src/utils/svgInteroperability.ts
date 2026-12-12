import {type Canvas, type FabricObject, loadSVGFromString, util} from 'fabric';
import type {CanvasPage} from '../types/creova';
import type {CreovaAppearance, CreovaEffectsConfig, CreovaStrokeConfig} from '../types/vector';
import {sanitizeSvgContent} from './sanitize';

export interface SvgExportResult {
  svg: string;
  warnings: string[];
}

export interface SvgImportResult {
  objects: FabricObject[];
  warnings: string[];
}

type SvgInspectObj = FabricObject & {
  creovaStrokeConfig?: CreovaStrokeConfig;
  creovaAppearance?: CreovaAppearance;
  creovaEffects?: CreovaEffectsConfig;
};

/**
 * Inspects vector objects inside the exported Artboard and generates clean SVG markup
 * plus a transparent compatibility report listing any features approximated in SVG.
 */
export function exportArtboardToCleanSvg(
  canvas: Canvas,
  artboard: Pick<CanvasPage, 'x' | 'y' | 'width' | 'height' | 'background'>,
  includeBackground = true
): SvgExportResult {
  const ax = artboard.x ?? 0;
  const ay = artboard.y ?? 0;
  const aw = Math.max(1, artboard.width);
  const ah = Math.max(1, artboard.height);

  const warnings: string[] = [];
  const objs = canvas.getObjects();

  let hasMeshOrConic = false;
  let hasInnerShadow = false;
  let hasArrow = false;
  let hasMultiLayer = false;
  let hasVariableWidth = false;

  for (const o of objs) {
    const aug = o as SvgInspectObj;
    if (aug.creovaAppearance?.fills.some((f) => f.kind === 'conic' || f.kind === 'mesh')) {
      hasMeshOrConic = true;
    }
    if ((aug.creovaAppearance?.fills.length ?? 0) > 1 || (aug.creovaAppearance?.strokes.length ?? 0) > 1) {
      hasMultiLayer = true;
    }
    if (aug.creovaEffects?.innerShadow?.enabled) {
      hasInnerShadow = true;
    }
    if (aug.creovaStrokeConfig && (aug.creovaStrokeConfig.startArrow !== 'none' || aug.creovaStrokeConfig.endArrow !== 'none')) {
      hasArrow = true;
    }
    if (aug.creovaStrokeConfig && aug.creovaStrokeConfig.widthProfile !== 'uniform') {
      hasVariableWidth = true;
    }
  }

  if (hasMeshOrConic) {
    warnings.push('Conic & Mesh gradients export as embedded high-res patterns in SVG (SVG 1.1 limitation).');
  }
  if (hasInnerShadow) {
    warnings.push('Inner Shadow renders interactively on canvas; flatten or use Drop Shadow for universal SVG viewers.');
  }
  if (hasMultiLayer) {
    warnings.push('Multi-fill/multi-stroke stack: use "Expand Appearance" to bake all extra layers into separate SVG paths.');
  }
  if (hasArrow || hasVariableWidth) {
    warnings.push('Arrowheads & variable-width strokes: click "Expand Stroke" for 100% geometric SVG portability.');
  }

  const rawSvg = canvas.toSVG({
    viewBox: {x: ax, y: ay, width: aw, height: ah},
    width: `${aw}`,
    height: `${ah}`,
  });

  if (!includeBackground || !artboard.background) {
    return {svg: rawSvg, warnings};
  }

  // Inject crisp Artboard background rect right after opening <svg ...> tag if not present
  const bgRect = `<rect x="${ax}" y="${ay}" width="${aw}" height="${ah}" fill="${artboard.background}"/>`;
  const svg = rawSvg.replace(/(<svg[^>]*>)/i, `$1\n${bgRect}`);

  return {svg, warnings};
}

/**
 * Parses and sanitizes an SVG file or markup string into editable CREOVA Fabric objects
 * preserving paths, primitives, groups, transforms, gradients, clipPaths, and text, while
 * reporting unsupported SVG tags cleanly.
 */
export async function importSvgToFabricObjects(rawSvg: string): Promise<SvgImportResult> {
  const clean = sanitizeSvgContent(rawSvg);
  const warnings: string[] = [];

  if (!clean.includes('<svg')) {
    return {objects: [], warnings: ['Missing <svg> root element.']};
  }

  if (/<filter[\s>]/i.test(clean) || /<feGaussianBlur/i.test(clean)) {
    warnings.push('Custom SVG <filter> effects may be simplified when imported as editable vectors.');
  }
  if (/<foreignObject[\s>]/i.test(clean)) {
    warnings.push('<foreignObject> HTML blocks cannot be edited as vector paths.');
  }

  const parsed = await loadSVGFromString(clean);
  const validObjs = parsed.objects.filter((o): o is FabricObject => o !== null);
  if (validObjs.length === 0) {
    return {objects: [], warnings: ['No drawable vector shapes found inside SVG.']};
  }

  if (validObjs.length === 1) {
    return {objects: [validObjs[0]], warnings};
  }

  const grouped = util.groupSVGElements(validObjs, parsed.options);
  return {objects: [grouped], warnings};
}

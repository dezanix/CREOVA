import 'fake-indexeddb/auto';
import {beforeEach, describe, expect, it} from 'vitest';
import {
  createProjectWithDocument,
  db,
  deleteProjectCascade,
  duplicateProjectRecord,
  exportFullBackup,
  initializeDatabaseDefaults,
  restoreFullBackup,
  restoreProject,
  saveDocumentSnapshot,
  softDeleteProject,
} from '../db/database';
import {
  generateHarmonyPalette,
  getContrastRatio,
  hexToHsl,
  hexToRgb,
  hslToHex,
  normalizeHex,
  oklchToRgb,
  rgbToHex,
  rgbToOklch,
  simulateColorBlindness,
} from '../utils/color';
import {buildGradientCSS} from '../utils/gradient';
import {
  buildNeumorphicShadowCSS,
  computeShadowOffsets,
  deriveShadowColors,
} from '../utils/shadow';
import {formatBytes, sanitizeSvgContent, validateBackupBundle} from '../utils/sanitize';
import {
  computePinchCamera,
  createPinchSnapshot,
  measureTouchPair,
} from '../utils/touchGestureEngine';

describe('CREOVA Color Engine', () => {
  it('normalizes 3-digit and 6-digit hex strings', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('8174d9')).toBe('#8174D9');
  });

  it('converts HEX <-> RGB <-> HSL accurately', () => {
    const rgb = hexToRgb('#8174D9');
    expect(rgb).toEqual({r: 129, g: 116, b: 217});
    expect(rgbToHex(rgb)).toBe('#8174D9');

    const hsl = hexToHsl('#8174D9');
    const back = hslToHex(hsl);
    expect(back).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('converts RGB <-> OKLCH round-trip within 2 channel units', () => {
    const original = {r: 129, g: 116, b: 217};
    const oklch = rgbToOklch(original);
    const roundTrip = oklchToRgb(oklch);
    expect(Math.abs(roundTrip.r - original.r)).toBeLessThanOrEqual(2);
    expect(Math.abs(roundTrip.g - original.g)).toBeLessThanOrEqual(2);
    expect(Math.abs(roundTrip.b - original.b)).toBeLessThanOrEqual(2);
  });

  it('calculates WCAG contrast ratio and harmonies', () => {
    expect(getContrastRatio('#000000', '#FFFFFF')).toBe(21);
    expect(getContrastRatio('#343746', '#EEF0F5')).toBeGreaterThan(7);
    const triadic = generateHarmonyPalette('#8174D9', 'triadic');
    expect(triadic).toHaveLength(5);
  });

  it('simulates color blindness matrices', () => {
    expect(simulateColorBlindness('#FF0000', 'normal')).toBe('#FF0000');
    expect(simulateColorBlindness('#FF0000', 'achromatopsia')).toBe('#4C4C4C');
  });
});

describe('CREOVA Gradient & Shadow Engines', () => {
  it('builds sorted linear, radial, and conic CSS gradients', () => {
    const css = buildGradientCSS({
      type: 'linear',
      angle: 135,
      stops: [
        {id: '2', color: '#FFD0E4', position: 100, opacity: 1},
        {id: '1', color: '#8174D9', position: 0, opacity: 1},
      ],
    });
    expect(css).toBe('linear-gradient(135deg, #8174D9 0%, #FFD0E4 100%)');

    const conic = buildGradientCSS({
      type: 'conic',
      angle: 90,
      stops: [
        {id: 'a', color: '#C6F1DF', position: 0, opacity: 1},
        {id: 'b', color: '#C9E5FF', position: 100, opacity: 1},
      ],
    });
    expect(conic).toContain('conic-gradient(from 90deg');
  });

  it('computes shadow offsets and CSS strings', () => {
    expect(computeShadowOffsets(0, 10)).toEqual({x: 10, y: 0});
    const derived = deriveShadowColors('#EEF0F5');
    expect(derived.lightColor).toBe('#FFFFFF');
    const css = buildNeumorphicShadowCSS({
      mode: 'inset',
      lightAngle: 45,
      distance: 8,
      blur: 16,
      spread: 0,
      opacity: 1,
      lightColor: '#FFFFFF',
      darkColor: '#CFD2DA',
    });
    expect(css).toContain('inset');
  });
});

describe('CREOVA Sanitization & Backup Validation', () => {
  it('strips dangerous scripts and event handlers from SVGs', () => {
    const dirty = '<svg onload="alert(1)"><script>evil()</script><circle cx="10" cy="10" r="5" /></svg>';
    const clean = sanitizeSvgContent(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload');
    expect(clean).toContain('<circle');
  });

  it('validates CREOVA backup bundles and rejects malformed payloads', () => {
    expect(validateBackupBundle(null).valid).toBe(false);
    expect(validateBackupBundle({app: 'OTHER'}).valid).toBe(false);
    const ok = validateBackupBundle({
      app: 'CREOVA',
      schemaVersion: 2,
      exportedAt: 1000,
      projects: [],
      documents: [],
    });
    expect(ok.valid).toBe(true);
    expect(formatBytes(2048)).toBe('2.0 KB');
  });
});

describe('CREOVA IndexedDB Persistence, Serialization & History', () => {
  beforeEach(async () => {
    await db.projects.clear();
    await db.documents.clear();
    await db.elements.clear();
    await db.history.clear();
    await db.palettes.clear();
    await db.gradients.clear();
    await db.settings.clear();
  });

  it('initializes defaults, creates, snapshots, duplicates, and deletes projects', async () => {
    const settings = await initializeDatabaseDefaults();
    expect(settings.theme).toBe('light');
    expect(await db.palettes.count()).toBeGreaterThanOrEqual(2);

    const {project, document} = await createProjectWithDocument({
      id: 'proj-test-1',
      name: 'Brand Hero',
      templateName: 'Website Hero',
      width: 1440,
      height: 800,
      background: '#FFFFFF',
    });

    await saveDocumentSnapshot({
      projectId: project.id,
      documentId: document.id,
      width: 1440,
      height: 800,
      background: '#FFFFFF',
      fabricJson: '{"objects":[{"type":"rect"}]}',
      elements: [
        {
          id: 'el-1',
          documentId: document.id,
          type: 'rect',
          name: 'Hero Box',
          properties: {left: 100, top: 100},
          zIndex: 0,
        },
      ],
      thumbnail: 'data:image/png;base64,abc',
      actionLabel: 'Add Rect',
    });

    await saveDocumentSnapshot({
      projectId: project.id,
      documentId: document.id,
      width: 1440,
      height: 800,
      background: '#FFFFFF',
      fabricJson: '{"objects":[{"type":"rect"},{"type":"i-text"}]}',
      elements: [],
      thumbnail: 'data:image/png;base64,def',
      actionLabel: 'Add Text',
    });

    const historyRows = await db.history.where('documentId').equals(document.id).sortBy('timestamp');
    expect(historyRows).toHaveLength(2);
    expect(historyRows[0].action).toBe('Add Rect');
    expect(historyRows[1].action).toBe('Add Text');

    const copy = await duplicateProjectRecord(project.id);
    expect(copy).not.toBeNull();
    expect(copy?.name).toBe('Brand Hero (Copy)');

    const backup = await exportFullBackup();
    expect(backup.projects).toHaveLength(2);
    expect(backup.documents).toHaveLength(2);

    await deleteProjectCascade(project.id);
    expect(await db.projects.get(project.id)).toBeUndefined();
    expect(await db.history.where('documentId').equals(document.id).count()).toBe(0);

    await restoreFullBackup(backup);
    expect(await db.projects.count()).toBe(2);
  });
});

import {Rect, Circle, Path, Polygon} from 'fabric';
import {
  addPathNode,
  buildCubicSvgPath,
  buildSmoothCurvaturePath,
  computeBooleanPath,
  createBlendSteps,
  createRegularPolygonPoints,
  createStarPoints,
  extractPathNodes,
  fitPolygonPointsToBounds,
  isPointInsideShape,
  normalizePolygonPoints,
  objectToSvgPathData,
  rebuildPathFromNodes,
  splitPathIntoSubpaths,
  toggleNodeCurve,
  VECTOR_GRAPHIC_PRESETS,
} from '../utils/vectorEngine';
import {computeAutoLayoutPlacements, DEFAULT_AUTO_LAYOUT} from '../utils/autoLayoutEngine';
import {
  applyPlaceholdersToFabricJson,
  BUILT_IN_TEMPLATES,
  extractTemplatePlaceholders,
  getTemplateDefaults,
  parseCsvRows,
} from '../utils/editableTemplates';

describe('CREOVA Vector, AutoLayout & Canva/Illustrator Engines', () => {
  it('converts shapes to paths, edits nodes, toggles curves, splits, and computes booleans', () => {
    const rect = new Rect({left: 10, top: 20, width: 100, height: 60});
    const d = objectToSvgPathData(rect);
    expect(d).toContain('M 10 20');

    const path = new Path(d!);
    const nodes = extractPathNodes(path);
    expect(nodes.length).toBeGreaterThanOrEqual(4);

    const moved = rebuildPathFromNodes(path, {...nodes[0], x: 35, y: 45});
    expect(extractPathNodes(moved)[0].x).toBe(35);

    const curved = toggleNodeCurve(moved, 1);
    expect(extractPathNodes(curved)[1].command).toBe('Q');
    const backToLine = toggleNodeCurve(curved, 1);
    expect(extractPathNodes(backToLine)[1].command).toBe('L');

    const added = addPathNode(moved);
    expect(extractPathNodes(added).length).toBe(nodes.length + 1);

    const parts = splitPathIntoSubpaths(added);
    expect(parts.length).toBe(2);

    const circle = new Circle({left: 40, top: 30, radius: 40});
    const unionPath = computeBooleanPath(rect, circle, 'union');
    expect(unionPath.path.length).toBeGreaterThan(2);
    expect(unionPath.originX).toBe('left');
    expect(unionPath.originY).toBe('top');
  });

  it('normalizes polygon points, fits bounds, and accurately hit-tests interior vs AABB corners', () => {
    const star5 = createStarPoints(5, 70, 32);
    expect(star5).toHaveLength(10);
    expect(Math.min(...star5.map((p) => p.x))).toBeCloseTo(0, 5);
    expect(Math.min(...star5.map((p) => p.y))).toBeCloseTo(0, 5);

    const hex = createRegularPolygonPoints(6, 60);
    expect(hex).toHaveLength(6);
    expect(Math.min(...hex.map((p) => p.x))).toBeCloseTo(0, 5);
    expect(Math.min(...hex.map((p) => p.y))).toBeCloseTo(0, 5);

    const fitted = fitPolygonPointsToBounds(normalizePolygonPoints(createRegularPolygonPoints(3, 50)), 200, 120);
    expect(Math.max(...fitted.map((p) => p.x))).toBeCloseTo(200, 3);
    expect(Math.max(...fitted.map((p) => p.y))).toBeCloseTo(120, 3);

    const circle = new Circle({originX: 'left', originY: 'top', left: 100, top: 100, radius: 50});
    expect(isPointInsideShape(circle, 150, 150)).toBe(true);
    // Top-left corner of bounding box is inside AABB (100,100) but outside the circle!
    expect(isPointInsideShape(circle, 102, 102)).toBe(false);

    const tri = new Polygon(fitted, {originX: 'left', originY: 'top', left: 50, top: 50});
    expect(isPointInsideShape(tri, 150, 130)).toBe(true);
    expect(isPointInsideShape(tri, 52, 52)).toBe(false);

    expect(VECTOR_GRAPHIC_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(VECTOR_GRAPHIC_PRESETS.some((p) => p.category === 'Logo Marks')).toBe(true);
  });

  it('validates all built-in templates have explicit origins and clean bounds when customized', () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(18);
    for (const tpl of BUILT_IN_TEMPLATES) {
      const defaults = getTemplateDefaults(tpl);
      const filled = applyPlaceholdersToFabricJson(tpl.fabricJson, defaults);
      expect(filled).not.toMatch(/\{\{[^}]+\}\}/);
      const parsed = JSON.parse(filled) as {objects: Array<Record<string, unknown>>};
      expect(Array.isArray(parsed.objects)).toBe(true);
      expect(parsed.objects.length).toBeGreaterThan(0);
      for (const obj of parsed.objects) {
        expect(obj.originX).toBeTruthy();
        expect(obj.originY).toBeTruthy();
        const left = Number(obj.left ?? 0);
        const top = Number(obj.top ?? 0);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(left).toBeLessThanOrEqual(tpl.width);
        expect(top).toBeLessThanOrEqual(tpl.height);
      }
    }
  });

  it('computes deterministic horizontal and vertical Auto Layout placements', () => {
    const res = computeAutoLayoutPlacements(
      [
        {width: 100, height: 40},
        {width: 80, height: 60},
      ],
      {...DEFAULT_AUTO_LAYOUT, direction: 'horizontal', gap: 20, paddingLeft: 10, paddingRight: 10},
      {left: 0, top: 0}
    );
    expect(res.containerWidth).toBe(220);
    expect(res.placements[0].left).toBe(10);
    expect(res.placements[1].left).toBe(130);
  });

  it('includes CV, Logo, Poster, and Business Card templates and populates placeholders', () => {
    const categories = new Set(BUILT_IN_TEMPLATES.map((t) => t.category));
    expect(categories.has('CV / Resume')).toBe(true);
    expect(categories.has('Logos')).toBe(true);
    expect(categories.has('Posters')).toBe(true);
    expect(categories.has('Business Cards')).toBe(true);

    const cvTpl = BUILT_IN_TEMPLATES.find((t) => t.category === 'CV / Resume')!;
    const fields = extractTemplatePlaceholders(cvTpl.fabricJson);
    expect(fields).toContain('headline');

    const csv = parseCsvRows('headline,subheadline,cta\nAlpha,Beta,Go');
    expect(csv.headers).toEqual(['headline', 'subheadline', 'cta']);
    expect(csv.rows[0].headline).toBe('Alpha');

    const filled = applyPlaceholdersToFabricJson(cvTpl.fabricJson, csv.rows[0]);
    expect(filled).toContain('Alpha');
    expect(filled).not.toContain('{{headline}}');
  });

  it('persists v4 studio tables: tokens, brandKits, tasks, notes', async () => {
    await db.tokens.clear();
    await db.brandKits.clear();
    await db.tasks.clear();
    await db.notes.clear();

    await initializeDatabaseDefaults();
    expect(await db.tokens.count()).toBeGreaterThanOrEqual(4);
    expect(await db.brandKits.count()).toBeGreaterThanOrEqual(1);

    await db.tasks.put({
      id: 't1',
      title: 'Ship CREOVA',
      description: 'Verify offline PWA',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-12-31',
      category: 'Release',
      tags: ['pwa'],
      checklist: [],
      createdAt: 1,
      updatedAt: 1,
    });
    await db.notes.put({
      id: 'n1',
      folder: 'Specs',
      title: 'Release Notes',
      content: '# Shipped',
      createdAt: 1,
      updatedAt: 1,
    });
    expect(await db.tasks.count()).toBe(1);
    expect(await db.notes.count()).toBe(1);
  });

  it('soft-deletes to Trash and restores projects cleanly', async () => {
    const {project} = await createProjectWithDocument({
      id: 'proj-trash-1',
      name: 'Trashable Poster',
      templateName: 'Poster',
      width: 1080,
      height: 1350,
      background: '#FFFFFF',
    });

    const deletedAt = await softDeleteProject(project.id);
    expect(deletedAt).toBeGreaterThan(0);
    expect((await db.projects.get(project.id))?.deletedAt).toBe(deletedAt);

    await restoreProject(project.id);
    expect((await db.projects.get(project.id))?.deletedAt).toBeUndefined();
  });

  it('builds Illustrator cubic bezier paths, smooth curvature splines, and blend steps', async () => {
    const cubic = buildCubicSvgPath(
      [
        {x: 0, y: 0, outX: 40, outY: 0},
        {x: 100, y: 100, inX: 100, inY: 40},
        {x: 0, y: 100},
      ],
      true
    );
    expect(cubic).toContain('M 0 0');
    expect(cubic).toContain('C 40 0 100 40 100 100');
    expect(cubic).toContain('L 0 100');
    expect(cubic.endsWith('Z')).toBe(true);

    const smooth = buildSmoothCurvaturePath(
      [
        {x: 10, y: 20},
        {x: 80, y: 120},
        {x: 180, y: 40},
      ],
      false
    );
    expect(smooth).toContain('M 10 20');
    expect(smooth).toContain('C ');

    const a = new Rect({left: 0, top: 0, width: 40, height: 40, fill: '#000000'});
    const b = new Rect({left: 120, top: 60, width: 40, height: 40, fill: '#FFFFFF'});
    const steps = await createBlendSteps(a, b, 3);
    expect(steps).toHaveLength(3);
    expect(Math.round(steps[1].left ?? 0)).toBe(60);
    expect(steps[1].fill).toBe('#808080');
  });
});

import PptxGenJS from 'pptxgenjs';
import {
  buildDiagramSvg,
  buildSlideLayoutElements,
  buildThemeTemplateDeck,
  createDefaultChartConfig,
  createSlideFromLayout,
  getDeckDimensions,
  PRESENTATION_THEMES,
} from '../presentation/presentationCatalog';
import {
  buildChartSvgString,
  buildSlideSvgDocument,
  resolveSlidesToExport,
} from '../presentation/presentationExporter';
import {BUNDLED_FONT_LIST, GOOGLE_FONT_CATALOG} from '../utils/fontManager';

describe('CREOVA Presentation Studio & Font Engines', () => {
  it('supports 10 theme categories, aspect ratios, slide layouts, and chart configs', () => {
    expect(PRESENTATION_THEMES.length).toBeGreaterThanOrEqual(10);
    const categories = new Set(PRESENTATION_THEMES.map((t) => t.category));
    expect(categories.size).toBe(10);

    expect(getDeckDimensions({aspect: '16:9'})).toEqual({width: 960, height: 540});
    expect(getDeckDimensions({aspect: '4:3'})).toEqual({width: 960, height: 720});
    expect(getDeckDimensions({aspect: '16:10'})).toEqual({width: 960, height: 600});
    expect(getDeckDimensions({aspect: 'custom', customWidth: 1200, customHeight: 700})).toEqual({
      width: 1200,
      height: 700,
    });

    const deck = buildThemeTemplateDeck(PRESENTATION_THEMES[0]);
    expect(deck.slides.length).toBe(4);
    expect(deck.slides.every((s) => (s.elements ?? []).length > 0)).toBe(true);

    const chartSlide = createSlideFromLayout(2, 'chart');
    const chartEl = chartSlide.elements?.find((e) => e.kind === 'chart');
    expect(chartEl?.chart?.series.length).toBeGreaterThan(0);

    const splitEls = buildSlideLayoutElements({...chartSlide, layout: 'comparison'}, 960, 540);
    expect(splitEls.some((e) => e.kind === 'shape')).toBe(true);
  });

  it('builds SVG documents, all chart types, SmartArt diagrams, and real PPTX binary output', async () => {
    const slide = createSlideFromLayout(1, 'chart');
    const {width, height} = getDeckDimensions({aspect: '16:9'});
    const svgDoc = buildSlideSvgDocument(slide, width, height);
    expect(svgDoc).toContain('<svg');
    expect(svgDoc).toContain(slide.heading);

    const chart = createDefaultChartConfig('#8174D9');
    for (const cType of ['column', 'bar', 'line', 'area', 'pie', 'doughnut', 'scatter', 'radar', 'combo'] as const) {
      const svgChart = buildChartSvgString({...chart, chartType: cType}, 500, 300);
      expect(svgChart).toContain('<svg');
    }

    const diagramSvg = buildDiagramSvg('process', ['Plan', 'Build', 'Ship']);
    expect(diagramSvg).toContain('<marker id="arr"');

    const deck = buildThemeTemplateDeck(PRESENTATION_THEMES[1]);
    deck.slides[1].hidden = true;
    expect(
      resolveSlidesToExport(deck, {format: 'pdf', scope: 'all', includeHidden: false})
    ).toHaveLength(3);
    expect(
      resolveSlidesToExport(deck, {format: 'pdf', scope: 'range', rangeFrom: 1, rangeTo: 2, includeHidden: true})
    ).toHaveLength(2);

    const pptx = new PptxGenJS();
    const ps = pptx.addSlide();
    ps.addText('CREOVA PPTX Unit Check', {x: 1, y: 1, w: 6, h: 1});
    const out = (await pptx.write({outputType: 'uint8array'})) as Uint8Array;
    expect(out.byteLength).toBeGreaterThan(2000);
  });

  it('provides curated Google Fonts catalog and persists uploaded fonts in Dexie v5', async () => {
    expect(BUNDLED_FONT_LIST.length).toBeGreaterThanOrEqual(6);
    expect(GOOGLE_FONT_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(GOOGLE_FONT_CATALOG.some((f) => f.name === 'Poppins')).toBe(true);

    await db.customFonts.clear();
    await db.customFonts.put({
      id: 'font-test-1',
      name: 'Studio Sans Custom',
      fileName: 'studio-sans.woff2',
      format: 'woff2',
      dataUrl: 'data:font/woff2;base64,AAAA',
      createdAt: Date.now(),
    });
    const stored = await db.customFonts.get('font-test-1');
    expect(stored?.name).toBe('Studio Sans Custom');
  });
});

import {SpatialHashGrid} from '../utils/spatialIndex';
import {computeSmartSnap, DEFAULT_SNAP_CONFIG} from '../utils/smartSnapEngine';
import {
  applyResponsiveConstraints,
  computeFitCamera,
  normalizeArtboardPositions,
  screenToWorld,
  zoomCameraAtPoint,
} from '../utils/canvasViewportEngine';

describe('CREOVA Infinite Canvas, Spatial Index, Snapping & Artboards', () => {
  it('indexes and queries canvas objects inside SpatialHashGrid accurately', () => {
    const grid = new SpatialHashGrid<string>(256);
    const items = Array.from({length: 5}, (_, i) => {
      const left = i * 180;
      const top = 140;
      return {
        id: `obj-${i}`,
        order: i,
        bounds: {left, top, right: left + 120, bottom: top + 90},
        item: `item-${i}`,
      };
    });

    grid.rebuild(items);
    expect(grid.size).toBe(5);

    const visible = grid.queryRect({left: 150, top: 120, right: 600, bottom: 300});
    expect(visible.length).toBeGreaterThanOrEqual(2);
    expect(visible.length).toBeLessThanOrEqual(4);

    const pointHits = grid.queryPoint(360 + 20, 140 + 20, 2);
    expect(pointHits.length).toBe(1);
    expect(pointHits[0].bounds.left).toBe(360);
  });

  it('computes smart edge/center snapping, guide snapping, and equal-spacing badges', () => {
    const moving = {left: 204, top: 100, right: 304, bottom: 180};
    const leftSibling = {left: 20, top: 112, right: 120, bottom: 192};
    const rightSibling = {left: 380, top: 112, right: 480, bottom: 192};
    const alignPartner = {left: 200, top: 260, right: 300, bottom: 340};

    const res = computeSmartSnap(
      moving,
      [leftSibling, rightSibling, alignPartner],
      [{id: 'ab-1', name: 'Artboard 1', x: 0, y: 0, width: 1280, height: 720, background: '#fff', fabricJson: ''}],
      [{id: 'g-1', axis: 'y', position: 102}],
      {...DEFAULT_SNAP_CONFIG, sensitivityPx: 8},
      1
    );

    expect(res.dx).toBe(-4); // snaps cleanly to left: 200
    expect(res.dy).toBe(2); // snaps cleanly to guide y=102
    expect(res.lines.some((l) => l.axis === 'x' && l.position === 200)).toBe(true);
    expect(res.spacings.length).toBe(2); // balanced 80px horizontal gaps between left & right siblings
    expect(res.spacings[0].distance).toBe(80);
  });

  it('maintains fixed world focal point on cursor zoom, fits multi-artboards, and applies constraints', () => {
    const cam0 = {zoom: 1, panX: 120, panY: 80};
    const anchorScreen = {x: 420, y: 260};
    const worldBefore = screenToWorld(anchorScreen.x, anchorScreen.y, cam0);
    const cam1 = zoomCameraAtPoint(cam0, 2.25, anchorScreen.x, anchorScreen.y);
    const worldAfter = screenToWorld(anchorScreen.x, anchorScreen.y, cam1);

    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 5);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 5);

    const pages = normalizeArtboardPositions([
      {id: 'p1', name: 'Desktop', width: 1440, height: 900, background: '#fff', fabricJson: ''},
      {id: 'p2', name: 'Mobile', width: 390, height: 844, background: '#fff', fabricJson: ''},
    ]);
    expect(pages[0].x).toBe(0);
    expect(pages[1].x).toBe(1560);

    const fit = computeFitCamera({left: 0, top: 0, width: 1950, height: 900}, 1000, 600);
    expect(fit.zoom).toBeLessThan(1);

    const pinned = applyResponsiveConstraints(
      {left: 100, top: 200, width: 80, height: 40},
      {width: 400, height: 300},
      {width: 600, height: 450},
      {horizontal: 'right', vertical: 'scale'}
    );
    expect(pinned.left).toBe(300); // shifted by +200 width delta
    expect(pinned.top).toBe(300); // scaled 1.5x
    expect(pinned.height).toBe(60); // scaled 1.5x
  });
});

import {Path as FabricPath, Polygon as FabricPolygon, Rect as FabricRect} from 'fabric';
import {
  applyCornerConfigToSingleObject,
  computeLiveCornerHandles,
  getShapeCornerInfo,
} from '../utils/cornerRadiusEngine';

describe('CREOVA Universal Corner Radius Engine (All Shapes & Per-Corner Control)', () => {
  it('supports independent per-corner radii and Round/Squircle/Chamfer/Scoop styles on Rect non-destructively', () => {
    const rect = new FabricRect({
      originX: 'left',
      originY: 'top',
      left: 100,
      top: 120,
      width: 200,
      height: 120,
      rx: 0,
      ry: 0,
    });

    const info0 = getShapeCornerInfo(rect);
    expect(info0.supported).toBe(true);
    expect(info0.isRectLike).toBe(true);
    expect(info0.labels).toEqual(['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left']);

    // Individual corners + chamfer
    const res1 = applyCornerConfigToSingleObject(rect, {
      mode: 'individual',
      uniformRadius: 0,
      radii: [36, 0, 24, 8],
      style: 'chamfer',
      smoothing: 0,
    });
    expect(res1.replaced).toBe(true);
    expect(res1.object.type).toBe('path');
    expect((res1.object as unknown as {creovaCornerConfig?: {radii: number[]}}).creovaCornerConfig?.radii).toEqual([36, 0, 24, 8]);

    // Non-destructively revert back to 0px scoop -> round without losing corner metadata
    const res2 = applyCornerConfigToSingleObject(res1.object, {
      mode: 'individual',
      uniformRadius: 0,
      radii: [0, 0, 0, 0],
      style: 'scoop',
      smoothing: 0.7,
    });
    const info2 = getShapeCornerInfo(res2.object);
    expect(info2.cornerCount).toBe(4);
    expect(info2.config.style).toBe('scoop');
    expect(info2.config.radii).toEqual([0, 0, 0, 0]);
  });

  it('detects outer tips vs inner valleys on Stars and supports Triangle, Hexagon, and Vector Paths', () => {
    const starPts = createStarPoints(5, 80, 34);
    const star = new FabricPolygon(starPts, {originX: 'left', originY: 'top', left: 50, top: 60});
    const starInfo = getShapeCornerInfo(star);

    expect(starInfo.supported).toBe(true);
    expect(starInfo.isStarLike).toBe(true);
    expect(starInfo.cornerCount).toBe(10);
    expect(starInfo.labels[0]).toBe('Tip 1');
    expect(starInfo.labels[1]).toBe('Valley 1');

    // Extreme per-corner radii get proportionally edge-clamped with zero NaNs
    const starRes = applyCornerConfigToSingleObject(star, {
      mode: 'individual',
      uniformRadius: 20,
      radii: starInfo.vertices.map((v) => (v.isOuterSpike ? 40 : 12)),
      style: 'squircle',
      smoothing: 0.8,
    });
    expect(starRes.replaced).toBe(true);
    expect(JSON.stringify((starRes.object as FabricPath).path)).not.toContain('NaN');

    // Triangle & Hexagon
    const tri = new FabricPolygon(createRegularPolygonPoints(3, 60), {originX: 'left', originY: 'top'});
    expect(getShapeCornerInfo(tri).cornerCount).toBe(3);

    // Mixed curved & sharp Trust Shield SVG Path preserves curves while exposing sharp corners
    const shield = new FabricPath(
      'M 70 10 L 125 30 L 125 72 C 125 106 96 128 70 138 C 44 128 15 106 15 72 L 15 30 Z',
      {originX: 'left', originY: 'top', left: 40, top: 40}
    );
    const shieldInfo = getShapeCornerInfo(shield);
    expect(shieldInfo.supported).toBe(true);
    expect(shieldInfo.cornerCount).toBeGreaterThanOrEqual(2);
    const shieldRes = applyCornerConfigToSingleObject(shield, {
      mode: 'uniform',
      uniformRadius: 12,
      radii: shieldInfo.vertices.map(() => 12),
      style: 'round',
      smoothing: 0,
    });
    expect(shieldRes.replaced).toBe(true);

    // Live corner handles map cleanly into world space
    const handles = computeLiveCornerHandles(tri, 1.5);
    expect(handles.length).toBe(3);
    expect(Number.isFinite(handles[0].worldHandlePos.x)).toBe(true);
  });
});

import {Canvas as FabricCanvas, Line as FabricLine, Point as FabricPoint, util as fabricUtil} from 'fabric';
import {
  applyDeltaToSelectedCorners,
  applyRadiusToSelectedCorners,
  toggleCornerSelection,
} from '../utils/cornerRadiusEngine';
import {
  alignOrDistributeAnchors,
  breakSubpathAtAnchor,
  buildFabricPathFromSubpaths,
  deleteSelectedAnchors,
  insertNodeOnSegment,
  joinSelectedEndpoints,
  parsePathToSubpaths,
  reverseSubpaths,
  serializeSubpathsToPathData,
  setAnchorsMode,
} from '../utils/vectorNodeModel';
import {buildArcPathData, buildSpiralPathData} from '../utils/vectorPrimitives';
import {
  combineIntoCompoundPath,
  computeAdvancedBoolean,
  extractShapeBuilderRegions,
  separateCompoundPath,
} from '../utils/booleanEngine';
import {
  createOffsetPathObject,
  expandStrokeToEditablePath,
  simplifyPathObject,
  smoothPathObject,
} from '../utils/vectorAppearanceEngine';
import {exportArtboardToCleanSvg, importSvgToFabricObjects} from '../utils/svgInteroperability';

describe('CREOVA Direct Multi-Corner, Node Model, Planar Booleans & Vector Appearance', () => {
  it('selects specific corners individually/additively and edits only those selected corners', () => {
    let sel: number[] = [];
    sel = toggleCornerSelection(sel, 0, false, 4);
    expect(sel).toEqual([0]);
    sel = toggleCornerSelection(sel, 2, true, 4);
    expect(sel).toEqual([0, 2]);
    // Plain click on a uniquely selected corner toggles it off
    expect(toggleCornerSelection([1], 1, false, 4)).toEqual([]);

    const rect = new FabricRect({
      originX: 'left',
      originY: 'top',
      left: 20,
      top: 20,
      width: 160,
      height: 100,
    });
    const r1 = applyCornerConfigToSingleObject(rect, {
      mode: 'individual',
      uniformRadius: 0,
      radii: [0, 10, 0, 22],
      style: 'round',
      smoothing: 0,
    });
    const info = getShapeCornerInfo(r1.object);
    const updatedCfg = applyRadiusToSelectedCorners(info, [0, 2], 34);
    expect(updatedCfg.mode).toBe('individual');
    expect(updatedCfg.radii).toEqual([34, 10, 34, 22]);

    // Relative delta preserves unequal differences between selected corners and leaves others intact
    const deltaCfg = applyDeltaToSelectedCorners(
      {...info, config: updatedCfg},
      [1, 3],
      12
    );
    expect(deltaCfg.mode).toBe('individual');
    expect(deltaCfg.radii).toEqual([34, 22, 34, 34]);

    // Mixed curved+straight closed path detects all 4 real corners (both straight-straight and straight-curve junctions)
    const mixedClosed = new FabricPath(
      'M 0 0 L 100 0 C 120 40 120 80 100 100 L 0 100 L 0 0 Z',
      {originX: 'left', originY: 'top'}
    );
    const mixedInfo = getShapeCornerInfo(mixedClosed);
    expect(mixedInfo.cornerCount).toBe(4);
    expect(mixedInfo.vertices[0].x).toBe(0);
    expect(mixedInfo.vertices[0].y).toBe(0);
  });

  it('parses subpaths, subdivides Beziers via de Casteljau, breaks, joins, reverses, aligns, and deletes nodes', () => {
    const curve = new FabricPath('M 0 0 C 0 80 100 80 100 0', {
      originX: 'left',
      originY: 'top',
    });
    const subs0 = parsePathToSubpaths(curve);
    expect(subs0).toHaveLength(1);
    expect(subs0[0].closed).toBe(false);
    expect(subs0[0].anchors).toHaveLength(2);

    // Insert exact midpoint on cubic curve
    const ins = insertNodeOnSegment(subs0, 0, 0, 0.5);
    expect(ins.inserted).toEqual({subpathIndex: 0, anchorIndex: 1});
    expect(ins.subpaths[0].anchors).toHaveLength(3);
    expect(ins.subpaths[0].anchors[1].x).toBeCloseTo(50, 2);
    expect(ins.subpaths[0].anchors[1].y).toBeCloseTo(60, 2);

    // Switch node handle mode & reverse path direction
    const sym = setAnchorsMode(ins.subpaths, [{subpathIndex: 0, anchorIndex: 1}], 'symmetric');
    expect(sym[0].anchors[1].mode).toBe('symmetric');
    const rev = reverseSubpaths(sym);
    expect(rev[0].anchors[0].x).toBeCloseTo(100, 2);

    // Align two endpoints vertically & break/join closed square
    const aligned = alignOrDistributeAnchors(
      rev,
      [
        {subpathIndex: 0, anchorIndex: 0},
        {subpathIndex: 0, anchorIndex: 2},
      ],
      'bottom'
    );
    expect(aligned[0].anchors[0].y).toBe(aligned[0].anchors[2].y);

    const closedBox = new FabricPath('M 0 0 L 80 0 L 80 80 L 0 80 Z', {
      originX: 'left',
      originY: 'top',
    });
    const broken = breakSubpathAtAnchor(parsePathToSubpaths(closedBox), {
      subpathIndex: 0,
      anchorIndex: 1,
    });
    expect(broken[0].closed).toBe(false);
    expect(broken[0].anchors.length).toBeGreaterThanOrEqual(4);

    const joined = joinSelectedEndpoints(broken, [
      {subpathIndex: 0, anchorIndex: 0},
      {subpathIndex: 0, anchorIndex: broken[0].anchors.length - 1},
    ]);
    expect(joined[0].closed).toBe(true);

    const afterDelete = deleteSelectedAnchors(joined, [{subpathIndex: 0, anchorIndex: 2}]);
    expect(afterDelete[0].anchors.length).toBe(joined[0].anchors.length - 1);
    expect(serializeSubpathsToPathData(afterDelete).d).toContain('M ');
  });

  it('builds parametric Arc/Donut/Spiral geometry and computes all 8 planar Booleans + Shape Builder + Compound paths', () => {
    const pie = buildArcPathData(60, 60, -90, 180, 0);
    expect(pie).toContain('A 60.00 60.00');
    const donut = buildArcPathData(60, 60, 0, 270, 0.45);
    expect(donut).toContain('A 27.00 27.00');

    const spiral = buildSpiralPathData(80, 3, 0.1);
    expect(spiral.startsWith('M ')).toBe(true);
    expect(spiral).toContain('C ');

    const outer = new FabricRect({originX: 'left', originY: 'top', left: 0, top: 0, width: 120, height: 120, fill: '#8174D9'});
    const overlap = new FabricRect({originX: 'left', originY: 'top', left: 60, top: 20, width: 100, height: 80, fill: '#C6F1DF'});
    const innerHole = new FabricRect({originX: 'left', originY: 'top', left: 30, top: 30, width: 40, height: 40, fill: '#F472B6'});

    for (const op of ['union', 'subtract', 'intersect', 'exclude', 'divide', 'split', 'trim', 'outline'] as const) {
      const results = computeAdvancedBoolean([outer, overlap], op);
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].path.length).toBeGreaterThanOrEqual(3);
    }

    // Interior hole containment subtract yields 2 contours (outer + reversed inner loop)
    const punched = computeAdvancedBoolean([outer, innerHole], 'subtract');
    expect(punched).toHaveLength(1);
    const subpathStarts = punched[0].path.filter((cmd) => cmd[0] === 'M');
    expect(subpathStarts.length).toBe(2);

    // Shape Builder extracts all 3 minimal faces (left-only, intersection, right-only) and punches overlap cleanly
    const arrangement = extractShapeBuilderRegions([outer, overlap]);
    expect(arrangement.regions.length).toBe(3);
    const interReg = arrangement.regions.find((r) => r.sourceIndices.length === 2)!;
    expect(interReg).toBeTruthy();
    const afterPunch = arrangement.mergeRegionIds([interReg.id], true);
    expect(afterPunch.length).toBe(2);

    // Compound Path combine & separate round-trip
    const compound = combineIntoCompoundPath([outer, innerHole])!;
    expect(compound.fillRule).toBe('evenodd');
    const separated = separateCompoundPath(compound);
    expect(separated).toHaveLength(2);
  });

  it('creates offset paths, simplifies/smooths paths, expands strokes, and exports/imports clean SVG with warnings', async () => {
    const box = new FabricRect({
      originX: 'left',
      originY: 'top',
      left: 50,
      top: 50,
      width: 100,
      height: 80,
      fill: '#8174D9',
      stroke: '#343746',
      strokeWidth: 8,
    });

    const offset = createOffsetPathObject(box, 14, 'round');
    expect(offset).not.toBeNull();
    expect((offset!.width ?? 0)).toBeGreaterThan(120);

    const zig = new FabricPath('M 0 0 L 20 1 L 40 0 L 60 40 L 100 40', {
      originX: 'left',
      originY: 'top',
    });
    const simplified = simplifyPathObject(zig, 4);
    expect(simplified.path.length).toBeLessThan(zig.path.length);

    const smoothed = smoothPathObject(new FabricPath('M 0 0 L 40 60 L 80 0 L 40 -40 Z', {originX: 'left', originY: 'top'}));
    expect(smoothed.path.some((seg) => seg[0] === 'C')).toBe(true);

    const lineWithArrows = new FabricLine([10, 40, 150, 40], {
      stroke: '#343746',
      strokeWidth: 6,
    });
    (lineWithArrows as unknown as {creovaStrokeConfig?: unknown}).creovaStrokeConfig = {
      align: 'center',
      miterLimit: 4,
      startArrow: 'circle',
      endArrow: 'triangle',
      widthProfile: 'taper-both',
      dashPatternText: '',
    };
    const expanded = expandStrokeToEditablePath(lineWithArrows);
    expect(expanded).not.toBeNull();
    expect(expanded!.path.length).toBeGreaterThan(5);

    (box as unknown as {creovaEffects?: unknown}).creovaEffects = {
      innerShadow: {enabled: true, color: '#000000', blur: 8, offsetX: 0, offsetY: 4, opacity: 0.3},
    };
    const mockCanvas = {
      getObjects: () => [box, lineWithArrows],
      toSVG: () => '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"></svg>',
    } as unknown as FabricCanvas;

    const svgRes = exportArtboardToCleanSvg(mockCanvas, {
      x: 0,
      y: 0,
      width: 400,
      height: 300,
      background: '#FFFFFF',
    });
    expect(svgRes.svg).toContain('<svg');
    expect(svgRes.svg).toContain('<rect x="0" y="0" width="400" height="300" fill="#FFFFFF"/>');
    expect(svgRes.warnings.length).toBeGreaterThanOrEqual(2);

    const noSvgRes = await importSvgToFabricObjects('<div>not svg</div>');
    expect(noSvgRes.objects).toHaveLength(0);
    expect(noSvgRes.warnings[0]).toContain('Missing <svg>');
  });

  it('keeps unedited anchor nodes fixed in world space across node edits, additions, simplify, and smooth on transformed paths', () => {
    const getWorldAnchors = (p: FabricPath) => {
      const mat = p.calcTransformMatrix();
      const off = p.pathOffset ?? {x: 0, y: 0};
      const subs = parsePathToSubpaths(p);
      return subs[0].anchors.map((a) =>
        fabricUtil.transformPoint(new FabricPoint(a.x - off.x, a.y - off.y), mat)
      );
    };

    const src = new FabricPath('M 10 20 L 130 20 L 130 100 L 10 100 Z', {
      originX: 'left',
      originY: 'top',
      left: 320,
      top: 190,
      scaleX: 1.4,
      scaleY: 0.75,
      angle: 28,
      flipX: true,
    });
    const beforePts = getWorldAnchors(src);

    // 1. Move only anchor 0 strongly outward (changes bounding box & pathOffset!)
    const subs = parsePathToSubpaths(src);
    subs[0].anchors[0] = {...subs[0].anchors[0], x: -60, y: -40};
    const rebuiltSub = buildFabricPathFromSubpaths(src, subs);
    const afterSubPts = getWorldAnchors(rebuiltSub);

    // Anchors 1, 2, 3 must remain in the exact same world coordinates (< 0.1px drift)
    for (const idx of [1, 2, 3]) {
      expect(afterSubPts[idx].x).toBeCloseTo(beforePts[idx].x, 1);
      expect(afterSubPts[idx].y).toBeCloseTo(beforePts[idx].y, 1);
    }

    // 2. rebuildPathFromNodes & addPathNode preserve unedited nodes in world space
    const legacyNodes = extractPathNodes(src);
    const rebuiltLegacy = rebuildPathFromNodes(src, {...legacyNodes[0], x: -35, y: -15});
    const afterLegacyPts = getWorldAnchors(rebuiltLegacy);
    for (const idx of [1, 2, 3]) {
      expect(afterLegacyPts[idx].x).toBeCloseTo(beforePts[idx].x, 1);
      expect(afterLegacyPts[idx].y).toBeCloseTo(beforePts[idx].y, 1);
    }

    const withAdded = addPathNode(src);
    const afterAddPts = getWorldAnchors(withAdded);
    expect(afterAddPts[0].x).toBeCloseTo(beforePts[0].x, 1);
    expect(afterAddPts[0].y).toBeCloseTo(beforePts[0].y, 1);

    // 3. simplifyPathObject & smoothPathObject preserve start/end anchor world coordinates
    const zigTransformed = new FabricPath('M 0 0 L 25 2 L 50 0 L 90 60 L 140 60', {
      originX: 'left',
      originY: 'top',
      left: 240,
      top: 160,
      scaleX: 1.25,
      angle: -18,
    });
    const zigBefore = getWorldAnchors(zigTransformed);
    const zigSimplified = simplifyPathObject(zigTransformed, 5);
    const zigAfter = getWorldAnchors(zigSimplified);
    expect(zigAfter[0].x).toBeCloseTo(zigBefore[0].x, 1);
    expect(zigAfter[0].y).toBeCloseTo(zigBefore[0].y, 1);
    expect(zigAfter[zigAfter.length - 1].x).toBeCloseTo(zigBefore[zigBefore.length - 1].x, 1);
    expect(zigAfter[zigAfter.length - 1].y).toBeCloseTo(zigBefore[zigBefore.length - 1].y, 1);

    const smoothedTrans = smoothPathObject(src);
    const smoothPts = getWorldAnchors(smoothedTrans);
    expect(smoothPts[0].x).toBeCloseTo(beforePts[0].x, 1);
    expect(smoothPts[0].y).toBeCloseTo(beforePts[0].y, 1);
  });
});

describe('CREOVA Multi-Touch Pinch & Pan Gesture Engine', () => {
  it('measures clamped pair distance and viewport-relative midpoint accurately', () => {
    const pair = measureTouchPair(
      {clientX: 200, clientY: 300},
      {clientX: 260, clientY: 380},
      {left: 100, top: 50}
    );
    expect(pair.dist).toBeCloseTo(100, 5);
    expect(pair.midX).toBeCloseTo(130, 5);
    expect(pair.midY).toBeCloseTo(290, 5);

    const collapsed = measureTouchPair(
      {clientX: 150, clientY: 150},
      {clientX: 152, clientY: 151},
      {left: 0, top: 0}
    );
    expect(collapsed.dist).toBe(10);
  });

  it('zooms around the pinch midpoint while preserving the world coordinate beneath the fingers', () => {
    const rect = {left: 100, top: 80};
    const startCamera = {zoom: 1.5, panX: -40, panY: 20};
    // Finger 1 & 2 separated by 80px around client (400, 320) -> viewport (300, 240)
    const snap = createPinchSnapshot(
      {clientX: 360, clientY: 320},
      {clientX: 440, clientY: 320},
      rect,
      startCamera
    );

    const worldXBefore = (snap.startMidX - startCamera.panX) / startCamera.zoom;
    const worldYBefore = (snap.startMidY - startCamera.panY) / startCamera.zoom;

    // Pinch out to 2x separation (160px) at the same midpoint
    const curPair = measureTouchPair(
      {clientX: 320, clientY: 320},
      {clientX: 480, clientY: 320},
      rect
    );
    const nextCam = computePinchCamera(snap, curPair, 0.1, 6);
    expect(nextCam.zoom).toBeCloseTo(3.0, 4);

    const worldXAfter = (curPair.midX - nextCam.panX) / nextCam.zoom;
    const worldYAfter = (curPair.midY - nextCam.panY) / nextCam.zoom;
    expect(worldXAfter).toBeCloseTo(worldXBefore, 5);
    expect(worldYAfter).toBeCloseTo(worldYBefore, 5);
  });

  it('pans cleanly when two fingers move together at constant separation and clamps zoom bounds', () => {
    const rect = {left: 0, top: 0};
    const startCamera = {zoom: 1.2, panX: 100, panY: 50};
    const snap = createPinchSnapshot(
      {clientX: 200, clientY: 200},
      {clientX: 300, clientY: 200},
      rect,
      startCamera
    );

    // Pure two-finger pan (+75px X, -40px Y), separation unchanged (100px)
    const pannedPair = measureTouchPair(
      {clientX: 275, clientY: 160},
      {clientX: 375, clientY: 160},
      rect
    );
    const pannedCam = computePinchCamera(snap, pannedPair, 0.3, 2.6);
    expect(pannedCam.zoom).toBeCloseTo(1.2, 5);
    expect(pannedCam.panX).toBeCloseTo(175, 5);
    expect(pannedCam.panY).toBeCloseTo(10, 5);

    // Combined extreme pinch-out clamps at maxZoom (2.6) and extreme pinch-in clamps at minZoom (0.3)
    const maxPair = measureTouchPair(
      {clientX: 0, clientY: 200},
      {clientX: 800, clientY: 200},
      rect
    );
    expect(computePinchCamera(snap, maxPair, 0.3, 2.6).zoom).toBe(2.6);

    const minPair = measureTouchPair(
      {clientX: 245, clientY: 200},
      {clientX: 255, clientY: 200},
      rect
    );
    expect(computePinchCamera(snap, minPair, 0.3, 2.6).zoom).toBe(0.3);
  });
});

import {constrainAxisMove, constrainDrawEndpoint} from '../utils/vectorEngine';

describe('CREOVA Precision Shift Draw, Axis-Locked Copy & Boolean Corner Reduction', () => {
  it('constrains Shift drawing to exact 1:1 squares across all 4 quadrants and 45deg for lines', () => {
    const q1 = constrainDrawEndpoint(100, 100, 260, 140, true, false);
    expect(q1.constrained).toBe(true);
    expect(q1.x).toBe(260);
    expect(q1.y).toBe(260);

    const q3 = constrainDrawEndpoint(200, 200, 140, 80, true, false);
    expect(q3.x).toBe(80);
    expect(q3.y).toBe(80);

    const lin = constrainDrawEndpoint(100, 100, 200, 118, true, true);
    expect(lin.y).toBeCloseTo(100, 4);
    expect(Math.hypot(lin.x - 100, lin.y - 100)).toBeCloseTo(Math.hypot(100, 18), 4);

    const free = constrainDrawEndpoint(100, 100, 230, 145, false, false);
    expect(free).toEqual({x: 230, y: 145, constrained: false});
  });

  it('constrains drag offsets cleanly to horizontal, vertical, and 45deg diagonal axes', () => {
    const horiz = constrainAxisMove(120, 18);
    expect(horiz).toEqual({dx: 120, dy: 0, axis: 'x'});

    const vert = constrainAxisMove(-12, 150);
    expect(vert).toEqual({dx: 0, dy: 150, axis: 'y'});

    const diag = constrainAxisMove(90, -110);
    expect(diag).toEqual({dx: 100, dy: -100, axis: 'diag'});
  });

  it('keeps straight Boolean intersections minimal and reconstructs smooth cubic Beziers for circles', () => {
    const r1 = new FabricRect({originX: 'left', originY: 'top', left: 0, top: 0, width: 140, height: 140});
    const r2 = new FabricRect({originX: 'left', originY: 'top', left: 60, top: 40, width: 140, height: 140});
    const interRect = computeAdvancedBoolean([r1, r2], 'intersect');
    expect(interRect).toHaveLength(1);
    expect(interRect[0].path.length).toBeLessThanOrEqual(7);

    const subRect = computeAdvancedBoolean([r1, r2], 'subtract');
    expect(subRect).toHaveLength(1);
    expect(subRect[0].path.length).toBeLessThanOrEqual(9);

    const c1 = new Circle({originX: 'left', originY: 'top', left: 40, top: 40, radius: 60});
    const c2 = new Circle({originX: 'left', originY: 'top', left: 95, top: 40, radius: 60});
    const subCircle = computeAdvancedBoolean([c1, c2], 'subtract');
    expect(subCircle).toHaveLength(1);
    expect(subCircle[0].path.some((cmd) => cmd[0] === 'C')).toBe(true);
    expect(subCircle[0].path.length).toBeLessThanOrEqual(14);

    // Larger canvas-zoomed circles (~95px and ~260px radii) must also fit smooth cubic arcs cleanly
    const big1 = new Circle({originX: 'left', originY: 'top', left: 100, top: 100, radius: 95});
    const big2 = new Circle({originX: 'left', originY: 'top', left: 190, top: 100, radius: 95});
    const bigSub = computeAdvancedBoolean([big1, big2], 'subtract');
    expect(bigSub).toHaveLength(1);
    expect(bigSub[0].path.some((cmd) => cmd[0] === 'C')).toBe(true);
    expect(bigSub[0].path.length).toBeLessThanOrEqual(12);

    const huge1 = new Circle({originX: 'left', originY: 'top', left: 50, top: 50, radius: 260});
    const huge2 = new Circle({originX: 'left', originY: 'top', left: 300, top: 50, radius: 260});
    const hugeInter = computeAdvancedBoolean([huge1, huge2], 'intersect');
    expect(hugeInter).toHaveLength(1);
    expect(hugeInter[0].path.some((cmd) => cmd[0] === 'C')).toBe(true);
    expect(hugeInter[0].path.length).toBeLessThanOrEqual(12);
  });

  it('computes clean Booleans on corner-rounded Rects, custom individual corners, and rounded Polygons', () => {
    const rA = new FabricRect({
      originX: 'left',
      originY: 'top',
      left: 100,
      top: 100,
      width: 140,
      height: 100,
      rx: 16,
      ry: 16,
      fill: '#8174D9',
    });
    const rB = new FabricRect({
      originX: 'left',
      originY: 'top',
      left: 170,
      top: 130,
      width: 140,
      height: 100,
      rx: 16,
      ry: 16,
      fill: '#C6F1DF',
    });

    for (const op of ['union', 'subtract', 'intersect', 'exclude', 'divide', 'split', 'trim'] as const) {
      const out = computeAdvancedBoolean([rA, rB], op);
      expect(out.length).toBeGreaterThan(0);
      expect(JSON.stringify(out[0].path)).not.toContain('NaN');
      expect((out[0].width ?? 0)).toBeGreaterThan(5);
      expect((out[0].height ?? 0)).toBeGreaterThan(5);
    }

    // Small corner radius (rx = 6), pill (rx = 48), and rx-only (ry = 0)
    const smallR1 = new FabricRect({originX: 'left', originY: 'top', left: 0, top: 0, width: 120, height: 80, rx: 6, ry: 0});
    const smallR2 = new FabricRect({originX: 'left', originY: 'top', left: 50, top: 0, width: 120, height: 80, rx: 6, ry: 0});
    const alignedUnion = computeAdvancedBoolean([smallR1, smallR2], 'union');
    expect(alignedUnion).toHaveLength(1);
    expect(alignedUnion[0].path.some((seg) => seg[0] === 'C')).toBe(true);

    const pill1 = new FabricRect({originX: 'left', originY: 'top', left: 0, top: 0, width: 160, height: 96, rx: 48, ry: 48});
    const pill2 = new FabricRect({originX: 'left', originY: 'top', left: 70, top: 20, width: 160, height: 96, rx: 48, ry: 48});
    const pillInter = computeAdvancedBoolean([pill1, pill2], 'intersect');
    expect(pillInter).toHaveLength(1);
    expect(pillInter[0].path.some((seg) => seg[0] === 'C')).toBe(true);

    // Individual custom corner styles (round, chamfer, squircle, scoop)
    const baseRect = new FabricRect({originX: 'left', originY: 'top', left: 20, top: 20, width: 140, height: 110});
    const customIndiv = applyCornerConfigToSingleObject(baseRect, {
      mode: 'individual',
      uniformRadius: 0,
      radii: [36, 0, 24, 8],
      style: 'round',
      smoothing: 0,
    }).object;
    const squircleObj = applyCornerConfigToSingleObject(
      new FabricRect({originX: 'left', originY: 'top', left: 85, top: 55, width: 140, height: 110}),
      {mode: 'uniform', uniformRadius: 20, radii: [20, 20, 20, 20], style: 'squircle', smoothing: 0.7}
    ).object;
    const scoopObj = applyCornerConfigToSingleObject(
      new FabricRect({originX: 'left', originY: 'top', left: 85, top: 55, width: 140, height: 110}),
      {mode: 'uniform', uniformRadius: 18, radii: [18, 18, 18, 18], style: 'scoop', smoothing: 0}
    ).object;
    const chamferObj = applyCornerConfigToSingleObject(
      new FabricRect({originX: 'left', originY: 'top', left: 85, top: 55, width: 140, height: 110}),
      {mode: 'uniform', uniformRadius: 18, radii: [18, 18, 18, 18], style: 'chamfer', smoothing: 0}
    ).object;

    for (const partner of [squircleObj, scoopObj, chamferObj]) {
      for (const op of ['union', 'subtract', 'intersect'] as const) {
        const res = computeAdvancedBoolean([customIndiv, partner], op);
        expect(res).toHaveLength(1);
        expect((res[0].width ?? 0)).toBeGreaterThan(10);
      }
    }

    // Rounded Polygon
    const hex = new FabricPolygon(createRegularPolygonPoints(6, 70), {originX: 'left', originY: 'top', left: 10, top: 10});
    const roundedHex = applyCornerConfigToSingleObject(hex, {
      mode: 'uniform',
      uniformRadius: 16,
      radii: [16, 16, 16, 16, 16, 16],
      style: 'round',
      smoothing: 0,
    }).object;
    const hexSub = computeAdvancedBoolean([roundedHex, squircleObj], 'subtract');
    expect(hexSub).toHaveLength(1);
    expect(hexSub[0].path.some((seg) => seg[0] === 'C')).toBe(true);
  });

  it('orders Shape Builder merged result LAST (topmost) after surrounding leftover fragments', () => {
    const a = new FabricRect({originX: 'left', originY: 'top', left: 0, top: 0, width: 120, height: 120, fill: '#8174D9'});
    const b = new FabricRect({originX: 'left', originY: 'top', left: 40, top: 40, width: 120, height: 120, fill: '#C6F1DF'});
    const arrangement = extractShapeBuilderRegions([a, b]);
    const interReg = arrangement.regions.find((r) => r.sourceIndices.length === 2)!;
    const out = arrangement.mergeRegionIds([interReg.id], false);
    expect(out.length).toBe(3);
    expect(out[0].isMerged).toBe(false);
    expect(out[1].isMerged).toBe(false);
    expect(out[out.length - 1].isMerged).toBe(true);
  });

  it('keeps pre-existing corners selectable and editable after modifying a vector (node drag, curve handles, Convert to Path, and rounded fillets)', () => {
    // 1. Default Rect (rx = 16) converted to Path preserves all 4 corner fillet arcs as selectable corners with radius 16
    const bakedRectPath = new FabricPath(
      'M 16 0 L 144 0 C 152.84 0 160 7.16 160 16 L 160 84 C 160 92.84 152.84 100 144 100 L 16 100 C 7.16 100 0 92.84 0 84 L 0 16 C 0 7.16 7.16 0 16 0 Z',
      {originX: 'left', originY: 'top'}
    );
    const bakedInfo = getShapeCornerInfo(bakedRectPath);
    expect(bakedInfo.supported).toBe(true);
    expect(bakedInfo.cornerCount).toBe(4);
    expect(bakedInfo.config.radii).toEqual([16, 16, 16, 16]);

    // Modifying ONLY corner 0 and corner 2 works cleanly on the converted path
    const selectiveCfg = applyRadiusToSelectedCorners(bakedInfo, [0, 2], 28);
    const afterCornerEdit = applyCornerConfigToSingleObject(bakedRectPath, selectiveCfg).object as FabricPath;
    const infoAfterEdit = getShapeCornerInfo(afterCornerEdit);
    expect(infoAfterEdit.cornerCount).toBe(4);
    expect(infoAfterEdit.config.radii[0]).toBe(28);
    expect(infoAfterEdit.config.radii[1]).toBe(16);
    expect(infoAfterEdit.config.radii[2]).toBe(28);
    expect(infoAfterEdit.config.radii[3]).toBe(16);

    // 2. Modifying an anchor node or Bezier curve handle on a path keeps all pre-existing corners selectable
    const baseQuad = new FabricPath('M 0 0 L 120 0 L 120 100 L 0 100 Z', {originX: 'left', originY: 'top'});
    const subs = parsePathToSubpaths(baseQuad);
    // Curve the top edge by pulling out-handle on anchor 0 and in-handle on anchor 1
    subs[0].anchors[0].outX = 35;
    subs[0].anchors[0].outY = -30;
    subs[0].anchors[1].inX = 85;
    subs[0].anchors[1].inY = -30;
    const curvedTopPath = buildFabricPathFromSubpaths(baseQuad, subs);

    const curvedInfo = getShapeCornerInfo(curvedTopPath);
    expect(curvedInfo.supported).toBe(true);
    expect(curvedInfo.cornerCount).toBe(4);

    // Select curve-adjacent corner 0 and bottom-right corner 2 and round both cleanly
    const curvedRoundedCfg = applyRadiusToSelectedCorners(curvedInfo, [0, 2], 14);
    const curvedRoundedPath = applyCornerConfigToSingleObject(curvedTopPath, curvedRoundedCfg).object as FabricPath;
    const curvedRoundedInfo = getShapeCornerInfo(curvedRoundedPath);
    expect(curvedRoundedInfo.cornerCount).toBe(4);
    expect(curvedRoundedInfo.config.radii[0]).toBeGreaterThanOrEqual(12);
    expect(curvedRoundedInfo.config.radii[2]).toBeGreaterThanOrEqual(12);

    // 3. Modifying a single node on an ALREADY rounded Path still keeps existing corners selectable
    const subsModified = parsePathToSubpaths(curvedRoundedPath);
    subsModified[0].anchors[subsModified[0].anchors.length - 1].x -= 15;
    const postNodeMove = buildFabricPathFromSubpaths(curvedRoundedPath, subsModified);
    const postMoveInfo = getShapeCornerInfo(postNodeMove);
    expect(postMoveInfo.supported).toBe(true);
    expect(postMoveInfo.cornerCount).toBeGreaterThanOrEqual(3);

    // 4. Ellipse/Circle converted to 4 smooth cubic arcs does NOT hallucinate sharp corners
    const circlePath = new FabricPath(
      'M 50 0 C 77.61 0 100 22.39 100 50 C 100 77.61 77.61 100 50 100 C 22.39 100 0 77.61 0 50 C 0 22.39 22.39 0 50 0 Z',
      {originX: 'left', originY: 'top'}
    );
    expect(getShapeCornerInfo(circlePath).cornerCount).toBe(0);
  });
});


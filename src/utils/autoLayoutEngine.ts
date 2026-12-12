import type {FabricObject} from 'fabric';
import type {AutoLayoutConfig} from '../types/creova';

export const DEFAULT_AUTO_LAYOUT: AutoLayoutConfig = {
  enabled: true,
  direction: 'horizontal',
  gap: 16,
  paddingTop: 20,
  paddingRight: 20,
  paddingBottom: 20,
  paddingLeft: 20,
  alignItems: 'center',
  justifyContent: 'start',
  sizingMode: 'hug',
};

export interface AutoLayoutBounds {
  containerWidth: number;
  containerHeight: number;
  placements: Array<{left: number; top: number; width: number; height: number}>;
}

/**
 * Deterministic Flexbox-style Auto Layout computation for canvas objects.
 */
export function computeAutoLayoutPlacements(
  items: Array<{width: number; height: number}>,
  config: AutoLayoutConfig,
  origin: {left: number; top: number},
  fixedSize?: {width: number; height: number}
): AutoLayoutBounds {
  if (items.length === 0) {
    return {
      containerWidth: fixedSize?.width ?? config.paddingLeft + config.paddingRight + 100,
      containerHeight: fixedSize?.height ?? config.paddingTop + config.paddingBottom + 60,
      placements: [],
    };
  }

  const isRow = config.direction === 'horizontal';
  const totalMainItems = items.reduce(
    (sum, item) => sum + (isRow ? item.width : item.height),
    0
  );
  const totalGaps = Math.max(0, items.length - 1) * config.gap;
  const maxCrossItem = Math.max(...items.map((i) => (isRow ? i.height : i.width)));

  const hugW = isRow
    ? config.paddingLeft + totalMainItems + totalGaps + config.paddingRight
    : config.paddingLeft + maxCrossItem + config.paddingRight;
  const hugH = isRow
    ? config.paddingTop + maxCrossItem + config.paddingBottom
    : config.paddingTop + totalMainItems + totalGaps + config.paddingBottom;

  const containerWidth =
    config.sizingMode === 'fixed' && fixedSize ? Math.max(hugW, fixedSize.width) : hugW;
  const containerHeight =
    config.sizingMode === 'fixed' && fixedSize ? Math.max(hugH, fixedSize.height) : hugH;

  const innerMain =
    (isRow ? containerWidth : containerHeight) -
    (isRow ? config.paddingLeft + config.paddingRight : config.paddingTop + config.paddingBottom);
  const innerCross =
    (isRow ? containerHeight : containerWidth) -
    (isRow ? config.paddingTop + config.paddingBottom : config.paddingLeft + config.paddingRight);

  let effectiveGap = config.gap;
  let mainCursor = isRow ? origin.left + config.paddingLeft : origin.top + config.paddingTop;

  const freeSpace = Math.max(0, innerMain - (totalMainItems + totalGaps));
  if (config.justifyContent === 'center') {
    mainCursor += freeSpace / 2;
  } else if (config.justifyContent === 'end') {
    mainCursor += freeSpace;
  } else if (config.justifyContent === 'space-between' && items.length > 1) {
    effectiveGap = config.gap + freeSpace / (items.length - 1);
  }

  const placements = items.map((item) => {
    const itemW =
      !isRow && config.sizingMode === 'fill' ? Math.max(20, innerCross) : item.width;
    const itemH =
      isRow && config.sizingMode === 'fill' ? Math.max(20, innerCross) : item.height;

    const crossSize = isRow ? itemH : itemW;
    const crossStart = isRow ? origin.top + config.paddingTop : origin.left + config.paddingLeft;
    let crossPos = crossStart;

    if (config.alignItems === 'center') {
      crossPos = crossStart + (innerCross - crossSize) / 2;
    } else if (config.alignItems === 'end') {
      crossPos = crossStart + (innerCross - crossSize);
    }

    const placement = isRow
      ? {left: Math.round(mainCursor), top: Math.round(crossPos), width: itemW, height: itemH}
      : {left: Math.round(crossPos), top: Math.round(mainCursor), width: itemW, height: itemH};

    mainCursor += (isRow ? itemW : itemH) + effectiveGap;
    return placement;
  });

  return {containerWidth, containerHeight, placements};
}

/**
 * Applies Auto Layout rules directly to an array of Fabric objects on the active canvas.
 */
export function applyAutoLayoutToObjects(
  objects: FabricObject[],
  config: AutoLayoutConfig
): AutoLayoutBounds | null {
  if (objects.length === 0) return null;
  const origin = {
    left: Math.min(...objects.map((o) => o.left ?? 0)),
    top: Math.min(...objects.map((o) => o.top ?? 0)),
  };

  const dims = objects.map((o) => ({
    width: Math.max(10, (o.width ?? 60) * (o.scaleX ?? 1)),
    height: Math.max(10, (o.height ?? 40) * (o.scaleY ?? 1)),
  }));

  const result = computeAutoLayoutPlacements(dims, config, origin);
  objects.forEach((obj, i) => {
    const p = result.placements[i];
    if (!p) return;
    obj.set({
      left: p.left,
      top: p.top,
    });
    if (config.sizingMode === 'fill') {
      const baseW = obj.width || 1;
      const baseH = obj.height || 1;
      obj.set({scaleX: p.width / baseW, scaleY: p.height / baseH});
    }
    obj.setCoords();
  });

  return result;
}

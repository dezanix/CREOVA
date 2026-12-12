export type NodeHandleMode = 'corner' | 'smooth' | 'symmetric';

export type StrokeAlign = 'center' | 'inside' | 'outside';
export type ArrowheadKind = 'none' | 'triangle' | 'stealth' | 'circle' | 'diamond';
export type StrokeProfileKind = 'uniform' | 'taper-both' | 'taper-end' | 'callout-bulge';

export interface CreovaStrokeConfig {
  align: StrokeAlign;
  miterLimit: number;
  dashPattern?: number[];
  startArrow: ArrowheadKind;
  endArrow: ArrowheadKind;
  widthProfile: StrokeProfileKind;
  opacity: number;
}

export interface GradientStopItem {
  id: string;
  color: string;
  offset: number; // 0..1
  opacity: number; // 0..1
}

export interface FillLayerItem {
  id: string;
  visible: boolean;
  kind: 'none' | 'solid' | 'linear' | 'radial' | 'conic' | 'pattern' | 'mesh';
  color?: string;
  opacity: number;
  blendMode?: string;
  gradient?: {
    angle: number;
    cx?: number;
    cy?: number;
    stops: GradientStopItem[];
  };
  patternKind?: 'dots' | 'stripes' | 'grid' | 'chevron';
  patternColor?: string;
  patternScale?: number;
  meshColors?: [string, string, string, string];
}

export interface StrokeLayerItem {
  id: string;
  visible: boolean;
  color: string;
  width: number;
  align: StrokeAlign;
  dashArray?: number[];
  opacity: number;
}

export interface CreovaAppearance {
  fills: FillLayerItem[];
  strokes: StrokeLayerItem[];
}

export interface CreovaEffectsConfig {
  dropShadow?: {
    enabled: boolean;
    color: string;
    blur: number;
    offsetX: number;
    offsetY: number;
  };
  innerShadow?: {
    enabled: boolean;
    color: string;
    blur: number;
    offsetX: number;
    offsetY: number;
  };
  layerBlur: number;
  transformEffect?: {
    enabled: boolean;
    copies: number;
    offsetX: number;
    offsetY: number;
    scale: number;
    rotate: number;
  };
}

export type CreovaShapePrimitive =
  | {kind: 'rect'; width: number; height: number}
  | {kind: 'ellipse'; rx: number; ry: number}
  | {kind: 'polygon'; sides: number; radius: number}
  | {kind: 'star'; points: number; outerRadius: number; innerRatio: number}
  | {
      kind: 'arc';
      rx: number;
      ry: number;
      startAngle: number;
      endAngle: number;
      innerRadiusRatio: number;
    }
  | {kind: 'spiral'; radius: number; turns: number; innerRatio: number}
  | {kind: 'polyline'; closed: boolean};

export interface EffectPresetDefinition {
  id: string;
  name: string;
  effects: CreovaEffectsConfig;
}

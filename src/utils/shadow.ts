import {hexToRgb, rgbToHex} from './color';
import type {ShadowConfig, ShadowMode} from '../types/creova';

function adjustHexBrightness(hex: string, delta: number): string {
  const {r, g, b} = hexToRgb(hex);
  return rgbToHex({
    r: r + delta,
    g: g + delta,
    b: b + delta,
  });
}

function hexWithOpacity(hex: string, opacity: number): string {
  if (opacity >= 1) return hex;
  const {r, g, b} = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Number(opacity.toFixed(2))})`;
}

export function deriveShadowColors(surfaceHex: string): {lightColor: string; darkColor: string} {
  return {
    lightColor: adjustHexBrightness(surfaceHex, 24),
    darkColor: adjustHexBrightness(surfaceHex, -30),
  };
}

export function computeShadowOffsets(lightAngle: number, distance: number): {
  x: number;
  y: number;
} {
  const rad = (lightAngle * Math.PI) / 180;
  return {
    x: Math.round(Math.cos(rad) * distance),
    y: Math.round(Math.sin(rad) * distance),
  };
}

export function buildNeumorphicShadowCSS(config: {
  mode: ShadowMode;
  lightAngle: number;
  distance: number;
  blur: number;
  spread: number;
  opacity: number;
  lightColor: string;
  darkColor: string;
}): string {
  const {x, y} = computeShadowOffsets(config.lightAngle, config.distance);
  const dark = hexWithOpacity(config.darkColor, config.opacity);
  const light = hexWithOpacity(config.lightColor, config.opacity);
  const blur = Math.round(config.blur);
  const spread = Math.round(config.spread);

  if (config.mode === 'raised') {
    return `${x}px ${y}px ${blur}px ${spread}px ${dark}, ${-x}px ${-y}px ${blur}px ${spread}px ${light}`;
  }
  if (config.mode === 'inset') {
    return `inset ${x}px ${y}px ${blur}px ${spread}px ${dark}, inset ${-x}px ${-y}px ${blur}px ${spread}px ${light}`;
  }
  const innerX = Math.round(x * 0.45);
  const innerY = Math.round(y * 0.45);
  const innerBlur = Math.max(4, Math.round(blur * 0.5));
  return `${x}px ${y}px ${blur}px ${spread}px ${dark}, ${-x}px ${-y}px ${blur}px ${spread}px ${light}, inset ${innerX}px ${innerY}px ${innerBlur}px 0px ${light}, inset ${-innerX}px ${-innerY}px ${innerBlur}px 0px ${dark}`;
}

export function generateShadowSnippet(config: ShadowConfig): string {
  const boxShadow = buildNeumorphicShadowCSS(config);
  return `.neu-element {\n  background: ${config.surfaceColor};\n  border-radius: ${config.borderRadius}px;\n  box-shadow: ${boxShadow};\n}`;
}

export const SHADOW_PRESETS: Array<Omit<ShadowConfig, 'id' | 'createdAt'>> = [
  {
    name: 'Soft Cloud',
    mode: 'raised',
    lightAngle: 45,
    distance: 10,
    blur: 22,
    spread: 0,
    opacity: 0.9,
    surfaceColor: '#EEF0F5',
    lightColor: '#FFFFFF',
    darkColor: '#CFD2DA',
    borderRadius: 24,
  },
  {
    name: 'Carved Well',
    mode: 'inset',
    lightAngle: 45,
    distance: 7,
    blur: 14,
    spread: 0,
    opacity: 0.9,
    surfaceColor: '#E8EBF2',
    lightColor: '#FFFFFF',
    darkColor: '#CDD0D9',
    borderRadius: 20,
  },
  {
    name: 'Lavender Pillow',
    mode: 'dual',
    lightAngle: 135,
    distance: 9,
    blur: 20,
    spread: 0,
    opacity: 0.85,
    surfaceColor: '#EAE4FB',
    lightColor: '#FFFFFF',
    darkColor: '#C9BFE6',
    borderRadius: 28,
  },
  {
    name: 'Mint Keycap',
    mode: 'raised',
    lightAngle: 55,
    distance: 8,
    blur: 16,
    spread: 1,
    opacity: 0.85,
    surfaceColor: '#DDF5EC',
    lightColor: '#FFFFFF',
    darkColor: '#B5D9CB',
    borderRadius: 16,
  },
];

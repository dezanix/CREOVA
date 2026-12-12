import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Copy,
  Eye,
  Heart,
  Plus,
  RefreshCw,
  Save,
  Shuffle,
  Trash2,
} from 'lucide-react';
import {db} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {SavedPalette} from '../types/creova';
import {SliderNumberInput} from '../components/common/SliderNumberInput';
import {
  type ColorBlindnessType,
  type HarmonyMode,
  generateHarmonyPalette,
  generateRandomHex,
  getContrastRatio,
  hexToHsl,
  hexToRgb,
  hslToHex,
  isValidHex,
  normalizeHex,
  oklchToRgb,
  rgbToHex,
  rgbToOklch,
  simulateColorBlindness,
} from '../utils/color';

const HARMONIES: Array<{id: HarmonyMode; label: string}> = [
  {id: 'complementary', label: 'Complementary'},
  {id: 'analogous', label: 'Analogous'},
  {id: 'triadic', label: 'Triadic'},
  {id: 'split-complementary', label: 'Split Comp.'},
  {id: 'monochromatic', label: 'Monochromatic'},
];

const CVD_MODES: Array<{id: ColorBlindnessType; label: string}> = [
  {id: 'normal', label: 'Normal Vision'},
  {id: 'protanopia', label: 'Protanopia'},
  {id: 'deuteranopia', label: 'Deuteranopia'},
  {id: 'tritanopia', label: 'Tritanopia'},
  {id: 'achromatopsia', label: 'Achromatopsia'},
];

export const ColorLabWorkspace: React.FC = () => {
  const addToast = useAppStore((s) => s.addToast);

  const [baseColor, setBaseColor] = useState('#8174D9');
  const [hexInput, setHexInput] = useState('#8174D9');
  const [harmonyMode, setHarmonyMode] = useState<HarmonyMode>('analogous');
  const [activePalette, setActivePalette] = useState<string[]>(() =>
    generateHarmonyPalette('#8174D9', 'analogous')
  );
  const [paletteName, setPaletteName] = useState('Studio Harmony');
  const [savedPalettes, setSavedPalettes] = useState<SavedPalette[]>([]);
  const [colorHistory, setColorHistory] = useState<string[]>(['#8174D9', '#C6F1DF', '#FFD7C2']);
  const [favoriteColors, setFavoriteColors] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('creova-fav-colors');
      return raw ? (JSON.parse(raw) as string[]) : ['#8174D9', '#343746'];
    } catch {
      return ['#8174D9', '#343746'];
    }
  });
  const [contrastBg, setContrastBg] = useState('#EEF0F5');
  const [cvdType, setCvdType] = useState<ColorBlindnessType>('normal');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    void db.palettes.orderBy('createdAt').reverse().toArray().then(setSavedPalettes);
  }, []);

  const rgb = useMemo(() => hexToRgb(baseColor), [baseColor]);
  const hsl = useMemo(() => hexToHsl(baseColor), [baseColor]);
  const oklch = useMemo(() => rgbToOklch(rgb), [rgb]);
  const contrastRatio = useMemo(
    () => getContrastRatio(baseColor, contrastBg),
    [baseColor, contrastBg]
  );

  const commitColor = (nextHex: string, regenerateHarmony = true) => {
    const norm = normalizeHex(nextHex);
    setBaseColor(norm);
    setHexInput(norm);
    setColorHistory((prev) => [norm, ...prev.filter((c) => c !== norm)].slice(0, 12));
    if (regenerateHarmony) {
      setActivePalette(generateHarmonyPalette(norm, harmonyMode));
    }
  };

  const handleHarmonyChange = (mode: HarmonyMode) => {
    setHarmonyMode(mode);
    setActivePalette(generateHarmonyPalette(baseColor, mode));
  };

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1400);
      addToast({type: 'info', title: `Copied ${label}`, description: value});
    } catch {
      addToast({type: 'error', title: 'Clipboard unavailable'});
    }
  };

  const toggleFavoriteColor = (hex: string) => {
    const next = favoriteColors.includes(hex)
      ? favoriteColors.filter((c) => c !== hex)
      : [hex, ...favoriteColors].slice(0, 16);
    setFavoriteColors(next);
    try {
      localStorage.setItem('creova-fav-colors', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleSavePalette = async () => {
    const entry: SavedPalette = {
      id: `pal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: paletteName.trim() || 'Untitled Palette',
      colors: activePalette,
      harmonyType: harmonyMode,
      createdAt: Date.now(),
    };
    await db.palettes.put(entry);
    setSavedPalettes((prev) => [entry, ...prev]);
    addToast({type: 'success', title: 'Palette saved locally', description: entry.name});
  };

  const handleDuplicatePalette = async (pal: SavedPalette) => {
    const copy: SavedPalette = {
      ...pal,
      id: `pal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${pal.name} (Copy)`,
      createdAt: Date.now(),
    };
    await db.palettes.put(copy);
    setSavedPalettes((prev) => [copy, ...prev]);
  };

  const handleDeletePalette = async (id: string) => {
    await db.palettes.delete(id);
    setSavedPalettes((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-2">
      {/* Picker + Color Spaces */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 neu-surface rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Color Inspector</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleFavoriteColor(baseColor)}
                className="neu-btn rounded-xl p-2 cursor-pointer"
                title="Toggle favorite color"
                aria-label="Toggle favorite color"
              >
                <Heart
                  className={`h-4 w-4 ${
                    favoriteColors.includes(baseColor) ? 'fill-rose-500 text-rose-500' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => commitColor(generateRandomHex())}
                className="neu-btn flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Random</span>
              </button>
            </div>
          </div>

          <div
            className="neu-inset h-36 w-full rounded-2xl flex items-end justify-between p-4 transition-colors"
            style={{backgroundColor: baseColor}}
          >
            <span
              className="font-mono-tabular text-sm font-bold px-2.5 py-1 rounded-lg bg-white/85 text-slate-900"
            >
              {baseColor}
            </span>
            <label className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer">
              Pick Color
              <input
                type="color"
                value={baseColor}
                onChange={(e) => commitColor(e.target.value)}
                className="sr-only"
              />
            </label>
          </div>

          {/* Interactive HSL Sliders */}
          <div className="space-y-3">
            <SliderNumberInput
              label="Hue"
              ariaLabel="HSL Hue"
              unit="°"
              min={0}
              max={359}
              hardMin={0}
              hardMax={360}
              value={hsl.h}
              onChange={(val) => commitColor(hslToHex({...hsl, h: Math.round(val) % 360}))}
            />
            <SliderNumberInput
              label="Saturation"
              ariaLabel="HSL Saturation"
              unit="%"
              min={0}
              max={100}
              hardMin={0}
              hardMax={100}
              value={hsl.s}
              onChange={(val) => commitColor(hslToHex({...hsl, s: Math.round(val)}))}
            />
            <SliderNumberInput
              label="Lightness"
              ariaLabel="HSL Lightness"
              unit="%"
              min={0}
              max={100}
              hardMin={0}
              hardMax={100}
              value={hsl.l}
              onChange={(val) => commitColor(hslToHex({...hsl, l: Math.round(val)}))}
            />
          </div>

          {/* Numeric Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">HEX</span>
                <button
                  type="button"
                  onClick={() => void copyValue('HEX', baseColor)}
                  className="text-[11px] text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedKey === 'HEX' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
              </div>
              <input
                type="text"
                value={hexInput}
                onChange={(e) => {
                  setHexInput(e.target.value);
                  if (isValidHex(e.target.value)) {
                    commitColor(e.target.value);
                  }
                }}
                className="neu-inset-sm font-mono-tabular w-full rounded-xl px-3 py-2 text-xs outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">RGB</span>
                <button
                  type="button"
                  onClick={() => void copyValue('RGB', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`)}
                  className="text-[11px] text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedKey === 'RGB' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['r', 'g', 'b'] as const).map((ch) => (
                  <input
                    key={ch}
                    type="number"
                    min={0}
                    max={255}
                    value={rgb[ch]}
                    onChange={(e) =>
                      commitColor(rgbToHex({...rgb, [ch]: Number(e.target.value)}))
                    }
                    className="neu-inset-sm font-mono-tabular w-full rounded-lg px-2 py-2 text-xs text-center outline-none"
                    aria-label={`RGB ${ch.toUpperCase()}`}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">HSL</span>
                <button
                  type="button"
                  onClick={() => void copyValue('HSL', `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`)}
                  className="text-[11px] text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedKey === 'HSL' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
              </div>
              <div className="neu-inset-sm font-mono-tabular rounded-xl px-3 py-2 text-xs">
                {hsl.h}°, {hsl.s}%, {hsl.l}%
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">OKLCH</span>
                <button
                  type="button"
                  onClick={() =>
                    void copyValue('OKLCH', `oklch(${oklch.l} ${oklch.c} ${oklch.h})`)
                  }
                  className="text-[11px] text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedKey === 'OKLCH' ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={1}
                  value={oklch.l}
                  onChange={(e) =>
                    commitColor(
                      rgbToHex(oklchToRgb({...oklch, l: Number(e.target.value)}))
                    )
                  }
                  className="neu-inset-sm font-mono-tabular w-full rounded-lg px-1.5 py-2 text-[11px] text-center outline-none"
                  aria-label="OKLCH Lightness"
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={0.4}
                  value={oklch.c}
                  onChange={(e) =>
                    commitColor(
                      rgbToHex(oklchToRgb({...oklch, c: Number(e.target.value)}))
                    )
                  }
                  className="neu-inset-sm font-mono-tabular w-full rounded-lg px-1.5 py-2 text-[11px] text-center outline-none"
                  aria-label="OKLCH Chroma"
                />
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={oklch.h}
                  onChange={(e) =>
                    commitColor(
                      rgbToHex(oklchToRgb({...oklch, h: Number(e.target.value)}))
                    )
                  }
                  className="neu-inset-sm font-mono-tabular w-full rounded-lg px-1.5 py-2 text-[11px] text-center outline-none"
                  aria-label="OKLCH Hue"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Harmony Generator + Contrast + CVD */}
        <section className="lg:col-span-7 space-y-5 sm:space-y-6">
          <div className="neu-surface rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">Palette & Harmony Generator</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Edit any swatch directly or test color blindness simulation
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[var(--text-muted)]" />
                <select
                  value={cvdType}
                  onChange={(e) => setCvdType(e.target.value as ColorBlindnessType)}
                  className="neu-inset-sm rounded-xl px-3 py-1.5 text-xs font-medium outline-none cursor-pointer"
                  aria-label="Color blindness simulation"
                >
                  {CVD_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Harmony Tabs */}
            <div className="neu-inset-sm flex flex-wrap gap-1.5 rounded-2xl p-1.5">
              {HARMONIES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => handleHarmonyChange(h.id)}
                  className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    harmonyMode === h.id
                      ? 'neu-surface-sm text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>

            {/* Editable Swatches */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
              {activePalette.map((swatch, idx) => {
                const simulated = simulateColorBlindness(swatch, cvdType);
                return (
                  <div key={idx} className="space-y-2">
                    <div
                      className="neu-surface-sm h-28 rounded-2xl p-2 flex flex-col justify-between transition-colors"
                      style={{backgroundColor: simulated}}
                    >
                      <input
                        type="color"
                        value={swatch}
                        onChange={(e) => {
                          const next = [...activePalette];
                          next[idx] = normalizeHex(e.target.value);
                          setActivePalette(next);
                        }}
                        className="h-6 w-6 rounded-lg border-0 bg-transparent cursor-pointer"
                        title="Edit swatch"
                      />
                      <button
                        type="button"
                        onClick={() => void copyValue('Swatch', simulated)}
                        className="rounded-lg bg-white/85 px-1.5 py-1 text-[10px] font-mono-tabular font-semibold text-slate-900 text-center cursor-pointer"
                      >
                        {simulated}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Save Palette Bar */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <input
                type="text"
                value={paletteName}
                onChange={(e) => setPaletteName(e.target.value)}
                placeholder="Palette name"
                className="neu-inset-sm flex-1 min-w-0 w-full sm:w-auto sm:min-w-44 rounded-xl px-3.5 py-2 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => setActivePalette(generateHarmonyPalette(baseColor, harmonyMode))}
                className="neu-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSavePalette()}
                className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Palette</span>
              </button>
            </div>
          </div>

          {/* WCAG Contrast Checker */}
          <div className="neu-surface rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold">WCAG Contrast Checker</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Foreground ({baseColor}) against background ({contrastBg})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-[var(--text-secondary)]">Background:</label>
                <input
                  type="color"
                  value={contrastBg}
                  onChange={(e) => setContrastBg(normalizeHex(e.target.value))}
                  className="h-7 w-9 rounded cursor-pointer border-0 bg-transparent"
                />
                <input
                  type="text"
                  value={contrastBg}
                  onChange={(e) => {
                    if (isValidHex(e.target.value)) setContrastBg(normalizeHex(e.target.value));
                  }}
                  className="neu-inset-sm font-mono-tabular w-24 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div
                className="neu-inset-sm rounded-2xl p-4"
                style={{backgroundColor: contrastBg, color: baseColor}}
              >
                <p className="font-display text-lg font-bold">Sample Headline AA/AAA</p>
                <p className="text-xs mt-1">
                  The quick brown fox jumps over the lazy dog in tactile Neumorphism.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[var(--text-secondary)]">Contrast Ratio</span>
                  <span className="font-mono-tabular text-2xl font-bold">{contrastRatio}:1</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="neu-inset-sm rounded-xl px-3 py-2 flex items-center justify-between">
                    <span>AA Normal</span>
                    <span
                      className="font-semibold"
                      style={{
                        color: contrastRatio >= 4.5 ? 'var(--status-success)' : 'var(--status-danger)',
                      }}
                    >
                      {contrastRatio >= 4.5 ? 'Pass' : 'Fail'}
                    </span>
                  </div>
                  <div className="neu-inset-sm rounded-xl px-3 py-2 flex items-center justify-between">
                    <span>AAA Normal</span>
                    <span
                      className="font-semibold"
                      style={{
                        color: contrastRatio >= 7 ? 'var(--status-success)' : 'var(--status-warning)',
                      }}
                    >
                      {contrastRatio >= 7 ? 'Pass' : 'Fail'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* History, Favorites & Saved Palettes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="neu-surface rounded-3xl p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold">Color History</h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {colorHistory.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => commitColor(hex)}
                  className="h-8 w-8 rounded-xl border border-white/70 shadow-xs cursor-pointer"
                  style={{backgroundColor: hex}}
                  title={hex}
                  aria-label={`Select color ${hex}`}
                />
              ))}
            </div>
          </div>
          <div className="pt-2 border-t border-[var(--border-hairline)]">
            <h3 className="font-display text-base font-bold">Favorite Colors</h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {favoriteColors.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => commitColor(hex)}
                  className="h-8 w-8 rounded-xl border border-white/70 shadow-xs cursor-pointer"
                  style={{backgroundColor: hex}}
                  title={hex}
                  aria-label={`Select favorite ${hex}`}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-2 neu-surface rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold">Saved Palettes</h3>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {savedPalettes.length} saved
            </span>
          </div>
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {savedPalettes.map((pal) => (
              <div
                key={pal.id}
                className="neu-inset-sm rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActivePalette(pal.colors);
                    setPaletteName(pal.name);
                    if (pal.colors[0]) commitColor(pal.colors[0], false);
                  }}
                  className="text-left min-w-32 cursor-pointer"
                >
                  <div className="text-xs font-semibold">{pal.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)] capitalize">
                    {pal.harmonyType} · {pal.colors.length} colors
                  </div>
                </button>
                <div className="flex items-center gap-1.5">
                  {pal.colors.map((hex, i) => (
                    <button
                      key={`${pal.id}-${i}`}
                      type="button"
                      onClick={() => void copyValue('HEX', hex)}
                      className="h-7 w-7 rounded-lg border border-white/70 cursor-pointer"
                      style={{backgroundColor: hex}}
                      title={`Copy ${hex}`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleDuplicatePalette(pal)}
                    className="neu-btn rounded-lg p-1.5 cursor-pointer"
                    title="Duplicate palette"
                    aria-label="Duplicate palette"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePalette(pal.id)}
                    className="neu-btn rounded-lg p-1.5 text-[var(--status-danger)] cursor-pointer"
                    title="Delete palette"
                    aria-label="Delete palette"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

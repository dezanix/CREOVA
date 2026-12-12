import React, {useEffect, useMemo, useState} from 'react';
import {AlignCenter, AlignLeft, AlignRight, Check, Copy} from 'lucide-react';
import {useAppStore} from '../store/useAppStore';
import {FontPickerControl} from '../components/ui/FontPickerControl';
import {NumberStepper} from '../components/common/NumberStepper';
import {SliderNumberInput} from '../components/common/SliderNumberInput';
import {type FontOption, loadAllSavedFonts, loadGoogleFont} from '../utils/fontManager';

interface BundledFont {
  id: string;
  name: string;
  family: string;
  category: string;
  weights: number[];
}

export const BUNDLED_FONTS: BundledFont[] = [
  {
    id: 'plus-jakarta',
    name: 'Plus Jakarta Sans',
    family: '"Plus Jakarta Sans", sans-serif',
    category: 'Neo-Grotesque Sans',
    weights: [400, 500, 600, 700],
  },
  {
    id: 'outfit',
    name: 'Outfit',
    family: '"Outfit", sans-serif',
    category: 'Geometric Display',
    weights: [500, 600, 700],
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    family: '"DM Sans", sans-serif',
    category: 'Geometric Sans',
    weights: [400, 500, 700],
  },
  {
    id: 'fraunces',
    name: 'Fraunces',
    family: '"Fraunces", serif',
    category: 'Soft Editorial Serif',
    weights: [500, 700],
  },
  {
    id: 'playfair',
    name: 'Playfair Display',
    family: '"Playfair Display", serif',
    category: 'High-Contrast Serif',
    weights: [500, 700],
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    family: '"JetBrains Mono", monospace',
    category: 'Monospace',
    weights: [400, 500, 600],
  },
];

const FONT_PAIRINGS = [
  {
    title: 'Modern Product UI',
    headingFont: 'outfit',
    bodyFont: 'plus-jakarta',
    note: 'Geometric display clarity paired with balanced UI readability.',
  },
  {
    title: 'Editorial Atelier',
    headingFont: 'fraunces',
    bodyFont: 'dm-sans',
    note: 'Warm expressive serif headlines over clean geometric body copy.',
  },
  {
    title: 'Luxury Publication',
    headingFont: 'playfair',
    bodyFont: 'plus-jakarta',
    note: 'High-contrast magazine title voice with crisp contemporary prose.',
  },
  {
    title: 'Technical Spec',
    headingFont: 'outfit',
    bodyFont: 'jetbrains-mono',
    note: 'Structured geometric headers paired with tabular monospace specs.',
  },
];

const SCALE_RATIOS = [
  {label: '1.125 Major Second', value: 1.125},
  {label: '1.200 Minor Third', value: 1.2},
  {label: '1.250 Major Third', value: 1.25},
  {label: '1.333 Perfect Fourth', value: 1.333},
  {label: '1.500 Perfect Fifth', value: 1.5},
];

export const TypographyLabWorkspace: React.FC = () => {
  const addToast = useAppStore((s) => s.addToast);

  const [allFonts, setAllFonts] = useState<FontOption[]>([]);
  const [fontId, setFontId] = useState('Outfit');
  const [bodyFontId, setBodyFontId] = useState('Plus Jakarta Sans');
  const [fontSize, setFontSize] = useState(42);
  const [fontWeight, setFontWeight] = useState(700);
  const [lineHeight, setLineHeight] = useState(1.2);
  const [letterSpacing, setLetterSpacing] = useState(-0.02);
  const [wordSpacing, setWordSpacing] = useState(0);
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('left');
  const [textTransform, setTextTransform] = useState<'none' | 'uppercase' | 'lowercase' | 'capitalize'>('none');
  const [textDecoration, setTextDecoration] = useState<'none' | 'underline' | 'line-through'>('none');
  const [sampleHeadline, setSampleHeadline] = useState('Tactile craft meets precision.');
  const [sampleBody, setSampleBody] = useState(
    'CREOVA bundles curated typefaces locally and lets you load any Google Font or upload TTF/OTF/WOFF files.'
  );
  const [baseSize, setBaseSize] = useState(16);
  const [scaleRatio, setScaleRatio] = useState(1.25);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void loadAllSavedFonts().then(setAllFonts);
  }, []);

  const activeFont: FontOption =
    allFonts.find((f) => f.id === fontId || f.name.toLowerCase() === fontId.toLowerCase()) ?? {
      id: fontId,
      name: fontId,
      family: `"${fontId}", sans-serif`,
      category: 'Custom / Google Font',
      weights: [400, 500, 600, 700, 800],
      source: 'google',
    };
  const activeBodyFont: FontOption =
    allFonts.find((f) => f.id === bodyFontId || f.name.toLowerCase() === bodyFontId.toLowerCase()) ?? {
      id: bodyFontId,
      name: bodyFontId,
      family: `"${bodyFontId}", sans-serif`,
      category: 'Custom / Google Font',
      weights: [400, 500, 600, 700],
      source: 'google',
    };

  const cssSnippet = useMemo(
    () =>
      `font-family: ${activeFont.family};\nfont-size: ${fontSize}px;\nfont-weight: ${fontWeight};\nline-height: ${lineHeight};\nletter-spacing: ${letterSpacing}em;\nword-spacing: ${wordSpacing}px;\ntext-align: ${textAlign};\ntext-transform: ${textTransform};\ntext-decoration: ${textDecoration};`,
    [
      activeFont.family,
      fontSize,
      fontWeight,
      letterSpacing,
      lineHeight,
      textAlign,
      textDecoration,
      textTransform,
      wordSpacing,
    ]
  );

  const typeScale = useMemo(() => {
    const steps = [
      {name: 'Caption', exp: -1},
      {name: 'Body', exp: 0},
      {name: 'Subheading', exp: 1},
      {name: 'H3', exp: 2},
      {name: 'H2', exp: 3},
      {name: 'H1', exp: 4},
      {name: 'Display', exp: 5},
    ];
    return steps.map((s) => ({
      ...s,
      px: Math.round(baseSize * Math.pow(scaleRatio, s.exp)),
    })).reverse();
  }, [baseSize, scaleRatio]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(cssSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    addToast({type: 'info', title: 'Typography CSS copied'});
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-2">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Specimen Preview */}
        <section className="lg:col-span-7 neu-surface rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>{activeFont.name} · {activeFont.category} · Bundled Offline</span>
              <span className="font-mono-tabular">{fontSize}px / {lineHeight}</span>
            </div>

            <div className="neu-inset rounded-2xl p-4 sm:p-6 min-h-40 sm:min-h-56 flex flex-col justify-center gap-4 overflow-x-auto">
              <div
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) => setSampleHeadline(e.currentTarget.textContent || '')}
                style={{
                  fontFamily: activeFont.family,
                  fontSize: `${fontSize}px`,
                  fontWeight,
                  lineHeight,
                  letterSpacing: `${letterSpacing}em`,
                  wordSpacing: `${wordSpacing}px`,
                  textAlign,
                  textTransform,
                  textDecoration,
                }}
                className="outline-none break-words"
              >
                {sampleHeadline}
              </div>
              <p
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) => setSampleBody(e.currentTarget.textContent || '')}
                style={{
                  fontFamily: activeBodyFont.family,
                  textAlign,
                }}
                className="text-sm text-[var(--text-secondary)] leading-relaxed outline-none"
              >
                {sampleBody}
              </p>
            </div>
          </div>

          <div className="neu-inset rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-start justify-between gap-3">
            <pre className="font-mono-tabular text-xs text-[var(--text-primary)] w-full overflow-x-auto">
              {cssSnippet}
            </pre>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="neu-btn-accent flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0 self-end sm:self-auto cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>Copy CSS</span>
            </button>
          </div>
        </section>

        {/* Controls */}
        <section className="lg:col-span-5 neu-surface rounded-3xl p-5 space-y-4">
          <h2 className="font-display text-lg font-bold">Typography Controls</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Heading Font
              </label>
              <FontPickerControl
                value={activeFont.name}
                onChange={(name) => {
                  void loadGoogleFont(name);
                  setFontId(name);
                  void loadAllSavedFonts().then(setAllFonts);
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Body Font
              </label>
              <FontPickerControl
                value={activeBodyFont.name}
                onChange={(name) => {
                  void loadGoogleFont(name);
                  setBodyFontId(name);
                  void loadAllSavedFonts().then(setAllFonts);
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <SliderNumberInput
              label="Font Size"
              ariaLabel="Specimen font size"
              unit="px"
              min={14}
              max={88}
              hardMin={1}
              value={fontSize}
              onChange={(val) => setFontSize(val)}
            />

            <div>
              <label className="block text-xs mb-1">Weight</label>
              <select
                value={fontWeight}
                onChange={(e) => setFontWeight(Number(e.target.value))}
                className="neu-inset-sm w-full rounded-xl px-3 py-1.5 text-xs outline-none"
              >
                {activeFont.weights.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <SliderNumberInput
              label="Line Height"
              ariaLabel="Specimen line height"
              min={0.9}
              max={2.2}
              step={0.05}
              hardMin={0.4}
              value={lineHeight}
              onChange={(val) => setLineHeight(val)}
            />

            <SliderNumberInput
              label="Letter Spacing"
              ariaLabel="Specimen letter spacing"
              unit="em"
              min={-0.06}
              max={0.25}
              step={0.01}
              value={letterSpacing}
              onChange={(val) => setLetterSpacing(val)}
            />

            <SliderNumberInput
              label="Word Spacing"
              ariaLabel="Specimen word spacing"
              unit="px"
              min={-4}
              max={24}
              step={1}
              value={wordSpacing}
              onChange={(val) => setWordSpacing(val)}
            />

            <div>
              <label className="block text-xs mb-1">Alignment</label>
              <div className="neu-inset-sm grid grid-cols-3 gap-1 rounded-xl p-1">
                {(
                  [
                    {id: 'left', icon: AlignLeft},
                    {id: 'center', icon: AlignCenter},
                    {id: 'right', icon: AlignRight},
                  ] as const
                ).map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setTextAlign(a.id)}
                      className={`rounded-lg py-1.5 flex justify-center cursor-pointer ${
                        textAlign === a.id ? 'neu-surface-sm text-[var(--accent)]' : ''
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">Transform</label>
              <select
                value={textTransform}
                onChange={(e) =>
                  setTextTransform(e.target.value as 'none' | 'uppercase' | 'lowercase' | 'capitalize')
                }
                className="neu-inset-sm w-full rounded-xl px-3 py-1.5 text-xs outline-none"
              >
                <option value="none">Normal</option>
                <option value="uppercase">Uppercase</option>
                <option value="lowercase">Lowercase</option>
                <option value="capitalize">Capitalize</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1">Decoration</label>
              <select
                value={textDecoration}
                onChange={(e) =>
                  setTextDecoration(e.target.value as 'none' | 'underline' | 'line-through')
                }
                className="neu-inset-sm w-full rounded-xl px-3 py-1.5 text-xs outline-none"
              >
                <option value="none">None</option>
                <option value="underline">Underline</option>
                <option value="line-through">Strikethrough</option>
              </select>
            </div>
          </div>
        </section>
      </div>

      {/* Type Scale & Bundled Pairings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="neu-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold">Modular Type Scale</h3>
            <div className="flex items-center gap-2.5">
              <NumberStepper
                size="sm"
                unit="px"
                min={12}
                max={24}
                ariaLabel="Base font size"
                value={baseSize}
                onChange={(val) => setBaseSize(val)}
                className="w-36"
              />
              <select
                value={scaleRatio}
                onChange={(e) => setScaleRatio(Number(e.target.value))}
                className="neu-inset-sm rounded-lg px-2.5 py-1 text-xs outline-none"
              >
                {SCALE_RATIOS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            {typeScale.map((step) => (
              <div
                key={step.name}
                className="neu-inset-sm rounded-xl px-3.5 py-2 flex items-center justify-between gap-4"
              >
                <span className="text-xs font-medium text-[var(--text-secondary)] w-24 shrink-0">
                  {step.name}
                </span>
                <span
                  className="truncate flex-1"
                  style={{
                    fontFamily: activeFont.family,
                    fontSize: `${Math.min(34, step.px)}px`,
                    fontWeight: step.exp > 0 ? 700 : 400,
                  }}
                >
                  CREOVA Specimen
                </span>
                <span className="font-mono-tabular text-xs text-[var(--accent)] shrink-0">
                  {step.px}px
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="neu-surface rounded-3xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold">Curated Offline Pairings</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FONT_PAIRINGS.map((pair) => {
              const hFont = BUNDLED_FONTS.find((f) => f.id === pair.headingFont)!;
              const bFont = BUNDLED_FONTS.find((f) => f.id === pair.bodyFont)!;
              return (
                <button
                  key={pair.title}
                  type="button"
                  onClick={() => {
                    setFontId(pair.headingFont);
                    setBodyFontId(pair.bodyFont);
                  }}
                  className="neu-surface-sm rounded-2xl p-4 text-left hover:translate-y-[-2px] transition-transform cursor-pointer"
                >
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {hFont.name} + {bFont.name}
                  </div>
                  <div
                    className="text-base font-bold mt-1"
                    style={{fontFamily: hFont.family}}
                  >
                    {pair.title}
                  </div>
                  <div
                    className="text-xs text-[var(--text-secondary)] mt-1"
                    style={{fontFamily: bFont.family}}
                  >
                    {pair.note}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

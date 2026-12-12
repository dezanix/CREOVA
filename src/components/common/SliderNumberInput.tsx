import React, {useEffect, useState} from 'react';

export interface SliderNumberInputProps {
  value: number;
  onChange: (nextValue: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Multiply internal value by `scale` for UI display/input (e.g. 100 for 0..1 ratios shown as %). */
  scale?: number;
  /** Optional hard lower bound in display units (e.g. 0 for dimensions). Values beyond `min` are allowed unless constrained here. */
  hardMin?: number;
  /** Optional hard upper bound in display units (e.g. 100 for percentages). Values beyond `max` are allowed unless constrained here. */
  hardMax?: number;
  label?: string;
  unit?: string;
  ariaLabel?: string;
  sliderAriaLabel?: string;
  compact?: boolean;
  className?: string;
  onSliderPointerDown?: () => void;
  onSliderPointerUp?: () => void;
}

function roundDisplay(num: number, stepDisplay: number): number {
  const s = String(stepDisplay);
  const dot = s.indexOf('.');
  if (dot === -1) return Math.round(num * 100) / 100;
  const decimals = Math.min(4, s.length - dot - 1);
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

export const SliderNumberInput: React.FC<SliderNumberInputProps> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
  scale = 1,
  hardMin,
  hardMax,
  label,
  unit,
  ariaLabel,
  sliderAriaLabel,
  compact = false,
  className = '',
  onSliderPointerDown,
  onSliderPointerUp,
}) => {
  const displayVal = Number.isFinite(value)
    ? roundDisplay(value * scale, step)
    : roundDisplay(min, step);

  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    // Keep external updates reflected when not actively typing
    setDraft((prev) => (prev === null ? null : prev));
  }, [displayVal]);

  const commitDisplayValue = (rawDisplay: number) => {
    if (!Number.isFinite(rawDisplay)) return;
    let nextDisplay = rawDisplay;
    if (hardMin !== undefined) nextDisplay = Math.max(hardMin, nextDisplay);
    if (hardMax !== undefined) nextDisplay = Math.min(hardMax, nextDisplay);
    onChange(nextDisplay / scale);
  };

  const sliderClamped = Math.min(max, Math.max(min, displayVal));

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        {label ? (
          <span
            className={`${
              compact ? 'text-[10px]' : 'text-xs'
            } text-[var(--text-muted)] truncate`}
          >
            {label}
          </span>
        ) : (
          <span />
        )}
        <div
          className={`neu-inset-sm flex items-center rounded-lg px-1.5 ${
            compact ? 'py-0.5 w-16' : 'py-1 w-20'
          } shrink-0`}
        >
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min={hardMin}
            max={hardMax}
            aria-label={ariaLabel || (label ? `${label} value` : 'Numeric value')}
            value={draft ?? displayVal}
            onFocus={() => setDraft(String(displayVal))}
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft(raw);
              if (raw === '' || raw === '-' || raw === '.') return;
              const parsed = Number(raw);
              if (!Number.isFinite(parsed)) return;
              commitDisplayValue(parsed);
            }}
            className={`font-mono-tabular w-full bg-transparent text-right font-semibold text-[var(--text-primary)] outline-none ${
              compact ? 'text-[10px]' : 'text-xs'
            }`}
          />
          {unit && (
            <span
              className={`${
                compact ? 'text-[9px]' : 'text-[10px]'
              } text-[var(--text-muted)] pl-0.5 select-none shrink-0`}
            >
              {unit}
            </span>
          )}
        </div>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        aria-label={sliderAriaLabel || label}
        value={sliderClamped}
        onPointerDown={onSliderPointerDown}
        onPointerUp={onSliderPointerUp}
        onChange={(e) => {
          setDraft(null);
          commitDisplayValue(Number(e.target.value));
        }}
        className="neu-range w-full"
      />
    </div>
  );
};

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Minus, Plus} from 'lucide-react';

export interface NumberStepperProps {
  value: number;
  onChange: (nextValue: number) => void;
  min?: number;
  max?: number;
  hardMin?: number;
  hardMax?: number;
  step?: number;
  ariaLabel?: string;
  title?: string;
  unit?: string;
  prefix?: string;
  size?: 'xs' | 'sm' | 'md';
  surface?: 'inset' | 'raised';
  className?: string;
  disabled?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
}

function snapPrecision(num: number, step: number): number {
  const stepStr = String(step);
  const dot = stepStr.indexOf('.');
  if (dot === -1) return Math.round(num);
  const decimals = Math.min(4, stepStr.length - dot - 1);
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

export const NumberStepper: React.FC<NumberStepperProps> = ({
  value,
  onChange,
  min,
  hardMin,
  hardMax,
  step = 1,
  ariaLabel,
  title,
  unit,
  prefix,
  size = 'sm',
  surface = 'inset',
  className = '',
  disabled = false,
  onFocus,
  onBlur,
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const effectiveMin = hardMin !== undefined ? hardMin : min !== undefined && min >= 0 ? min : undefined;

  const clampTypedValue = useCallback(
    (raw: number): number => {
      let next = Number.isFinite(raw) ? raw : effectiveMin ?? 0;
      if (effectiveMin !== undefined) next = Math.max(effectiveMin, next);
      if (hardMax !== undefined) next = Math.min(hardMax, next);
      return snapPrecision(next, step);
    },
    [effectiveMin, hardMax, step]
  );

  const stopHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const applyDelta = useCallback(
    (direction: -1 | 1, multiplier = 1) => {
      if (disabled) return;
      const base = Number.isFinite(latestValueRef.current)
        ? latestValueRef.current
        : effectiveMin ?? 0;
      const next = clampTypedValue(base + direction * step * multiplier);
      latestValueRef.current = next;
      setDraft(null);
      onChange(next);
    },
    [clampTypedValue, disabled, effectiveMin, onChange, step]
  );

  const startHold = (direction: -1 | 1, e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0) return;
    stopHold();
    const mult = e.shiftKey ? 10 : 1;
    applyDelta(direction, mult);
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        applyDelta(direction, mult);
      }, 65);
    }, 360);
  };

  const atMin = effectiveMin !== undefined && value <= effectiveMin;
  const atMax = hardMax !== undefined && value >= hardMax;

  const sizeConfig =
    size === 'xs'
      ? {
          shell: 'rounded-xl p-1 gap-1.5',
          btn: 'h-7 w-7 xl:h-6 xl:w-6 rounded-lg',
          icon: 'h-3 w-3',
          input: 'text-[11px] min-w-[2rem] px-1',
          affix: 'text-[9px]',
        }
      : size === 'md'
      ? {
          shell: 'rounded-2xl p-1.5 gap-2.5',
          btn: 'h-8 w-8 rounded-xl',
          icon: 'h-3.5 w-3.5',
          input: 'text-xs min-w-[2.75rem] px-1.5',
          affix: 'text-[10px]',
        }
      : {
          shell: 'rounded-xl p-1 gap-2',
          btn: 'h-7 w-7 rounded-lg',
          icon: 'h-3.5 w-3.5',
          input: 'text-xs min-w-[2.25rem] px-1',
          affix: 'text-[10px]',
        };

  const shellSurface = surface === 'raised' ? 'neu-surface-sm' : 'neu-inset-sm';

  return (
    <div
      className={`${shellSurface} flex items-center justify-between ${sizeConfig.shell} ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
      title={title}
    >
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || atMin}
        aria-label="Decrease"
        title="Decrease (Shift: ×10)"
        onPointerDown={(e) => startHold(-1, e)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            applyDelta(-1, e.shiftKey ? 10 : 1);
          }
        }}
        className={`neu-btn shrink-0 flex items-center justify-center ${sizeConfig.btn} text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed`}
      >
        <Minus className={sizeConfig.icon} strokeWidth={2.25} />
      </button>

      <div className="flex items-center justify-center gap-1 min-w-0 flex-1">
        {prefix && (
          <span
            className={`${sizeConfig.affix} font-semibold text-[var(--text-muted)] shrink-0 select-none`}
          >
            {prefix}
          </span>
        )}
        <input
          type="number"
          inputMode="decimal"
          aria-label={ariaLabel}
          min={effectiveMin}
          max={hardMax}
          step="any"
          disabled={disabled}
          value={draft ?? (Number.isFinite(value) ? value : 0)}
          onFocus={() => {
            setDraft(String(Number.isFinite(value) ? value : 0));
            onFocus?.();
          }}
          onBlur={() => {
            setDraft(null);
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              applyDelta(1, e.shiftKey ? 10 : 1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              applyDelta(-1, e.shiftKey ? 10 : 1);
            }
          }}
          onChange={(e) => {
            const rawStr = e.target.value;
            setDraft(rawStr);
            if (rawStr === '' || rawStr === '-' || rawStr === '.') return;
            const parsed = Number(rawStr);
            if (!Number.isFinite(parsed)) return;
            const next = clampTypedValue(parsed);
            latestValueRef.current = next;
            onChange(next);
          }}
          className={`font-mono-tabular w-full bg-transparent text-center font-semibold text-[var(--text-primary)] outline-none ${sizeConfig.input}`}
        />
        {unit && (
          <span
            className={`${sizeConfig.affix} font-medium text-[var(--text-muted)] shrink-0 pr-0.5 select-none`}
          >
            {unit}
          </span>
        )}
      </div>

      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || atMax}
        aria-label="Increase"
        title="Increase (Shift: ×10)"
        onPointerDown={(e) => startHold(1, e)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            applyDelta(1, e.shiftKey ? 10 : 1);
          }
        }}
        className={`neu-btn shrink-0 flex items-center justify-center ${sizeConfig.btn} text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed`}
      >
        <Plus className={sizeConfig.icon} strokeWidth={2.25} />
      </button>
    </div>
  );
};

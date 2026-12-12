import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  Heart,
  Plus,
  Save,
  Shuffle,
  Trash2,
} from 'lucide-react';
import {db} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {GradientStop, GradientType, SavedGradient} from '../types/creova';
import {
  GRADIENT_PRESETS,
  buildGradientCSS,
  exportGradientPngBlob,
  generateRandomStops,
} from '../utils/gradient';
import {generateRandomHex} from '../utils/color';
import {SliderNumberInput} from '../components/common/SliderNumberInput';

export const GradientStudioWorkspace: React.FC = () => {
  const addToast = useAppStore((s) => s.addToast);

  const [name, setName] = useState('Iris Silk');
  const [type, setType] = useState<GradientType>('linear');
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState<GradientStop[]>(GRADIENT_PRESETS[0].stops);
  const [selectedStopId, setSelectedStopId] = useState<string>(GRADIENT_PRESETS[0].stops[0].id);
  const [savedGradients, setSavedGradients] = useState<SavedGradient[]>([]);
  const [copied, setCopied] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [draggingStopId, setDraggingStopId] = useState<string | null>(null);

  useEffect(() => {
    void db.gradients.orderBy('createdAt').reverse().toArray().then(setSavedGradients);
  }, []);

  const cssValue = useMemo(() => buildGradientCSS({type, angle, stops}), [type, angle, stops]);
  const fullCssSnippet = `background: ${cssValue};`;

  const selectedStop = stops.find((s) => s.id === selectedStopId) ?? stops[0];

  useEffect(() => {
    if (!draggingStopId) return;
    const onMove = (e: PointerEvent) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const pct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      setStops((prev) =>
        prev.map((s) => (s.id === draggingStopId ? {...s, position: pct} : s))
      );
    };
    const onUp = () => setDraggingStopId(null);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingStopId]);

  const updateStop = (id: string, patch: Partial<GradientStop>) => {
    setStops((prev) => prev.map((s) => (s.id === id ? {...s, ...patch} : s)));
  };

  const addStop = (position = 50) => {
    const newStop: GradientStop = {
      id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      color: generateRandomHex(),
      position,
      opacity: 1,
    };
    setStops((prev) => [...prev, newStop]);
    setSelectedStopId(newStop.id);
  };

  const removeStop = (id: string) => {
    if (stops.length <= 2) {
      addToast({type: 'warning', title: 'Minimum 2 color stops required'});
      return;
    }
    const next = stops.filter((s) => s.id !== id);
    setStops(next);
    if (selectedStopId === id && next[0]) setSelectedStopId(next[0].id);
  };

  const handleSave = async () => {
    const item: SavedGradient = {
      id: `grad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || 'Custom Gradient',
      type,
      angle,
      stops,
      favorite: false,
      createdAt: Date.now(),
    };
    await db.gradients.put(item);
    setSavedGradients((prev) => [item, ...prev]);
    addToast({type: 'success', title: 'Gradient saved locally', description: item.name});
  };

  const toggleFavorite = async (grad: SavedGradient) => {
    const updated = {...grad, favorite: !grad.favorite};
    await db.gradients.put(updated);
    setSavedGradients((prev) => prev.map((g) => (g.id === grad.id ? updated : g)));
  };

  const handleExportPng = async () => {
    try {
      const blob = await exportGradientPngBlob({type, angle, stops, width: 1600, height: 1000});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(name || 'gradient').toLowerCase().replace(/\s+/g, '-')}.png`;
      a.click();
      URL.revokeObjectURL(url);
      addToast({type: 'success', title: 'Exported gradient PNG (1600×1000)'});
    } catch {
      addToast({type: 'error', title: 'Could not export gradient PNG'});
    }
  };

  const handleCopyCss = async () => {
    await navigator.clipboard.writeText(fullCssSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    addToast({type: 'info', title: 'CSS copied to clipboard'});
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-2">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Preview + Stop Track */}
        <section className="lg:col-span-7 neu-surface rounded-3xl p-4 sm:p-5 space-y-4 sm:space-y-5">
          <div
            className="neu-inset h-52 sm:h-80 w-full rounded-2xl border border-white/70 transition-all"
            style={{background: cssValue}}
          />

          {/* Interactive Draggable Stop Bar */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Color Stops (drag handles or click bar to add)
              </span>
              <button
                type="button"
                onClick={() => addStop(50)}
                className="neu-btn flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Stop</span>
              </button>
            </div>

            <div
              ref={trackRef}
              onClick={(e) => {
                if (e.target !== trackRef.current) return;
                const rect = trackRef.current.getBoundingClientRect();
                const pct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
                addStop(pct);
              }}
              className="relative h-8 w-full rounded-xl border border-white/80 cursor-crosshair"
              style={{
                background: buildGradientCSS({type: 'linear', angle: 90, stops}),
              }}
            >
              {stops.map((stop) => {
                const isSelected = stop.id === selectedStop?.id;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedStopId(stop.id);
                      setDraggingStopId(stop.id);
                    }}
                    style={{left: `${stop.position}%`, backgroundColor: stop.color}}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full border-2 shadow-md cursor-grab active:cursor-grabbing ${
                      isSelected ? 'border-[var(--accent)] scale-115 ring-2 ring-white' : 'border-white'
                    }`}
                    aria-label={`Color stop at ${stop.position}%`}
                  />
                );
              })}
            </div>
          </div>

          {/* CSS Output */}
          <div className="neu-inset rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <code className="font-mono-tabular text-xs text-[var(--text-primary)] w-full overflow-x-auto whitespace-nowrap">
              {fullCssSnippet}
            </code>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => void handleCopyCss()}
                className="neu-btn flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>Copy CSS</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportPng()}
                className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
            </div>
          </div>
        </section>

        {/* Controls */}
        <section className="lg:col-span-5 neu-surface rounded-3xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Gradient Controls</h2>
            <button
              type="button"
              onClick={() => {
                const next = generateRandomStops(3);
                setStops(next);
                setSelectedStopId(next[0].id);
                setAngle(Math.floor(Math.random() * 360));
              }}
              className="neu-btn flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Random</span>
            </button>
          </div>

          {/* Type Selector */}
          <div className="neu-inset-sm grid grid-cols-3 gap-1.5 rounded-2xl p-1.5">
            {(['linear', 'radial', 'conic'] as GradientType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`rounded-xl py-2 text-xs font-semibold capitalize cursor-pointer ${
                  type === t
                    ? 'neu-surface-sm text-[var(--accent)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {type !== 'radial' && (
            <SliderNumberInput
              label="Angle"
              ariaLabel="Gradient angle"
              unit="°"
              min={0}
              max={360}
              value={angle}
              onChange={(val) => setAngle(val)}
            />
          )}

          {/* Selected Stop Inspector */}
          {selectedStop && (
            <div className="neu-inset-sm rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Selected Stop</span>
                <button
                  type="button"
                  onClick={() => removeStop(selectedStop.id)}
                  className="text-xs text-[var(--status-danger)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={selectedStop.color}
                  onChange={(e) => updateStop(selectedStop.id, {color: e.target.value.toUpperCase()})}
                  className="h-10 w-12 rounded-xl border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={selectedStop.color}
                  onChange={(e) => updateStop(selectedStop.id, {color: e.target.value})}
                  className="neu-surface-sm font-mono-tabular flex-1 rounded-xl px-3 py-2 text-xs outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SliderNumberInput
                  compact
                  label="Position"
                  ariaLabel="Stop position"
                  unit="%"
                  min={0}
                  max={100}
                  hardMin={0}
                  hardMax={100}
                  value={selectedStop.position}
                  onChange={(val) => updateStop(selectedStop.id, {position: Math.round(val)})}
                />
                <SliderNumberInput
                  compact
                  label="Opacity"
                  ariaLabel="Stop opacity"
                  unit="%"
                  min={0}
                  max={100}
                  step={5}
                  scale={100}
                  hardMin={0}
                  hardMax={100}
                  value={selectedStop.opacity}
                  onChange={(val) => updateStop(selectedStop.id, {opacity: val})}
                />
              </div>
            </div>
          )}

          {/* Save */}
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Gradient name"
              className="neu-inset-sm flex-1 rounded-xl px-3.5 py-2 text-xs outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSave()}
              className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </div>
        </section>
      </div>

      {/* Presets & Saved Gradients */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="neu-surface rounded-3xl p-5">
          <h3 className="font-display text-base font-bold mb-3">Built-In Presets</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {GRADIENT_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setName(preset.name);
                  setType(preset.type);
                  setAngle(preset.angle);
                  setStops(preset.stops.map((s) => ({...s})));
                  setSelectedStopId(preset.stops[0].id);
                }}
                className="neu-surface-sm rounded-2xl p-2.5 text-left cursor-pointer"
              >
                <div
                  className="h-14 w-full rounded-xl border border-white/60"
                  style={{background: buildGradientCSS(preset)}}
                />
                <div className="mt-2 text-xs font-semibold truncate">{preset.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] capitalize">
                  {preset.type}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="neu-surface rounded-3xl p-5">
          <h3 className="font-display text-base font-bold mb-3">Saved Gradients</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-64 overflow-y-auto pr-1">
            {savedGradients.map((grad) => (
              <div key={grad.id} className="neu-surface-sm rounded-2xl p-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setName(grad.name);
                    setType(grad.type);
                    setAngle(grad.angle);
                    setStops(grad.stops);
                    if (grad.stops[0]) setSelectedStopId(grad.stops[0].id);
                  }}
                  className="w-full text-left cursor-pointer"
                >
                  <div
                    className="h-14 w-full rounded-xl border border-white/60"
                    style={{background: buildGradientCSS(grad)}}
                  />
                  <div className="mt-2 text-xs font-semibold truncate">{grad.name}</div>
                </button>
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(grad)}
                    className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                    aria-label="Favorite gradient"
                  >
                    <Heart className={`h-3.5 w-3.5 ${grad.favorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await db.gradients.delete(grad.id);
                      setSavedGradients((prev) => prev.filter((g) => g.id !== grad.id));
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    aria-label="Delete gradient"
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

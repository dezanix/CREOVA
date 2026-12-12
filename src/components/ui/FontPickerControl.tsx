import React, {useEffect, useRef, useState} from 'react';
import {Check, Plus, Sparkles, Upload} from 'lucide-react';
import {
  addGoogleFontByName,
  type FontOption,
  installCustomFontFile,
  loadAllSavedFonts,
  loadGoogleFont,
} from '../../utils/fontManager';
import {useAppStore} from '../../store/useAppStore';

interface FontPickerControlProps {
  value: string;
  onChange: (fontName: string) => void;
  extraOptions?: Array<{label: string; value: string}>;
  compact?: boolean;
}

export const FontPickerControl: React.FC<FontPickerControlProps> = ({
  value,
  onChange,
  extraOptions = [],
  compact = false,
}) => {
  const addToast = useAppStore((s) => s.addToast);
  const [fonts, setFonts] = useState<FontOption[]>([]);
  const [showManager, setShowManager] = useState(false);
  const [googleInput, setGoogleInput] = useState('');
  const [loadingFont, setLoadingFont] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refresh = async () => {
    const all = await loadAllSavedFonts();
    setFonts(all);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleSelectChange = async (nextName: string) => {
    await loadGoogleFont(nextName);
    onChange(nextName);
  };

  const handleAddGoogleFont = async () => {
    const trimmed = googleInput.trim();
    if (!trimmed) return;
    setLoadingFont(true);
    try {
      await addGoogleFontByName(trimmed);
      await refresh();
      onChange(trimmed);
      setGoogleInput('');
      setShowManager(false);
      addToast({type: 'success', title: `Google Font "${trimmed}" loaded`});
    } catch {
      addToast({type: 'error', title: 'Could not load Google Font'});
    } finally {
      setLoadingFont(false);
    }
  };

  const handleUploadCustomFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingFont(true);
    try {
      const rec = await installCustomFontFile(file);
      await refresh();
      onChange(rec.name);
      setShowManager(false);
      addToast({
        type: 'success',
        title: `Custom font "${rec.name}" installed`,
        description: `${rec.format.toUpperCase()} saved locally in IndexedDB`,
      });
    } catch {
      addToast({type: 'error', title: 'Invalid font file (use TTF, OTF, WOFF, or WOFF2)'});
    } finally {
      setLoadingFont(false);
      e.target.value = '';
    }
  };

  const bundled = fonts.filter((f) => f.source === 'bundled');
  const custom = fonts.filter((f) => f.source === 'custom');
  const google = fonts.filter((f) => f.source === 'google');

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <select
          value={value}
          onChange={(e) => void handleSelectChange(e.target.value)}
          className={`neu-inset-sm w-full rounded-xl px-2.5 ${compact ? 'py-1 text-[11px]' : 'py-1.5 text-xs'} outline-none`}
          style={{fontFamily: `"${value}", sans-serif`}}
          aria-label="Font Family"
        >
          {custom.length > 0 && (
            <optgroup label="Uploaded Custom Fonts">
              {custom.map((f) => (
                <option key={f.id} value={f.name}>
                  {f.name} ({f.category})
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Bundled Offline Fonts">
            {bundled.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Google Fonts">
            {google.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </optgroup>
          {extraOptions.length > 0 && (
            <optgroup label="Brand / System Tokens">
              {extraOptions.map((o) => (
                <option key={o.value + o.label} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        <button
          type="button"
          onClick={() => setShowManager((v) => !v)}
          className="neu-btn rounded-xl px-2 py-1.5 text-[10px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer"
          title="Load Google Font or upload custom font (.ttf/.otf/.woff)"
        >
          <Plus className="h-3 w-3 text-[var(--accent)]" />
          <span>Font</span>
        </button>
      </div>

      {showManager && (
        <div className="neu-inset-sm rounded-xl p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text-secondary)] flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[var(--accent)]" />
              Google &amp; Custom Fonts
            </span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={loadingFont}
              className="neu-btn rounded-lg px-2 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Upload className="h-3 w-3" />
              <span>Upload TTF/OTF/WOFF</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              onChange={(e) => void handleUploadCustomFont(e)}
              className="hidden"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={googleInput}
              onChange={(e) => setGoogleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddGoogleFont();
                }
              }}
              placeholder="Any Google Font (e.g. Syne, Lobster)"
              className="neu-inset-sm flex-1 rounded-lg px-2 py-1 text-[11px] outline-none bg-transparent"
            />
            <button
              type="button"
              onClick={() => void handleAddGoogleFont()}
              disabled={loadingFont || !googleInput.trim()}
              className="neu-btn-accent rounded-lg px-2.5 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Check className="h-3 w-3" />
              <span>Load</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

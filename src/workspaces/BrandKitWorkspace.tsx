import React, {useEffect, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {db} from '../db/database';
import {useAppStore} from '../store/useAppStore';
import type {
  BrandKitRecord,
  DesignTokenRecord,
  ProjectRecord,
  TokenType,
} from '../types/creova';
import {FontPickerControl} from '../components/ui/FontPickerControl';
import {loadGoogleFont} from '../utils/fontManager';

export const BrandKitWorkspace: React.FC = () => {
  const addToast = useAppStore((s) => s.addToast);
  const openProjectInCanvas = useAppStore((s) => s.openProjectInCanvas);

  const [kits, setKits] = useState<BrandKitRecord[]>([]);
  const [selectedKitId, setSelectedKitId] = useState<string>('');
  const [tokens, setTokens] = useState<DesignTokenRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [targetProjectId, setTargetProjectId] = useState<string>('');

  const [newKitName, setNewKitName] = useState('');
  const [newTokName, setNewTokName] = useState('');
  const [newTokType, setNewTokType] = useState<TokenType>('color');
  const [newTokValue, setNewTokValue] = useState('#8174D9');

  useEffect(() => {
    const loadAll = async () => {
      const [k, t, p] = await Promise.all([
        db.brandKits.toArray(),
        db.tokens.toArray(),
        db.projects.orderBy('updatedAt').reverse().toArray(),
      ]);
      setKits(k);
      if (k[0]) setSelectedKitId(k[0].id);
      setTokens(t);
      setProjects(p);
      if (p[0]) setTargetProjectId(p[0].id);
    };
    void loadAll();
  }, []);

  const activeKit = kits.find((k) => k.id === selectedKitId) ?? kits[0];

  const updateKit = async (patch: Partial<BrandKitRecord>) => {
    if (!activeKit) return;
    const next = {...activeKit, ...patch, updatedAt: Date.now()};
    await db.brandKits.put(next);
    setKits((prev) => prev.map((k) => (k.id === next.id ? next : k)));
  };

  const handleCreateKit = async () => {
    const clean = newKitName.trim();
    if (!clean) return;
    const kit: BrandKitRecord = {
      id: `brand-${Date.now()}`,
      name: clean,
      colors: ['#8174D9', '#343746', '#EEF0F5', '#C6F1DF', '#FFD7C2'],
      headingFont: 'Outfit',
      bodyFont: 'Plus Jakarta Sans',
      tagline: 'Crafted in CREOVA',
      updatedAt: Date.now(),
    };
    await db.brandKits.put(kit);
    setKits((prev) => [kit, ...prev]);
    setSelectedKitId(kit.id);
    setNewKitName('');
    addToast({type: 'success', title: `Brand Kit "${clean}" created`});
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeKit) return;
    const reader = new FileReader();
    reader.onload = () => {
      void updateKit({logoDataUrl: reader.result as string});
      addToast({type: 'success', title: 'Brand logo saved locally'});
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplyBrandToProject = async () => {
    if (!activeKit || !targetProjectId) return;
    const doc = await db.documents.where('projectId').equals(targetProjectId).first();
    if (!doc) {
      addToast({type: 'error', title: 'Target project document not found'});
      return;
    }

    const bg = activeKit.colors[2] || '#EEF0F5';
    const primary = activeKit.colors[0] || '#8174D9';
    const ink = activeKit.colors[1] || '#343746';

    const applyToFabric = (jsonStr?: string): string => {
      if (!jsonStr) return '';
      try {
        const parsed = JSON.parse(jsonStr) as {
          background?: string;
          objects?: Array<Record<string, unknown>>;
        };
        parsed.background = bg;
        parsed.objects = (parsed.objects ?? []).map((obj, idx) => {
          const type = String(obj.type || '');
          if (type.includes('text')) {
            return {
              ...obj,
              fill: ink,
              fontFamily: idx === 0 ? activeKit.headingFont : activeKit.bodyFont,
            };
          }
          if (type === 'rect' || type === 'circle' || type === 'polygon') {
            return {
              ...obj,
              fill: activeKit.colors[idx % activeKit.colors.length] ?? primary,
            };
          }
          return obj;
        });
        return JSON.stringify(parsed);
      } catch {
        return jsonStr;
      }
    };

    const nextFabric = applyToFabric(doc.fabricJson);
    const nextPages = (doc.pages ?? []).map((pg) => ({
      ...pg,
      background: bg,
      fabricJson: applyToFabric(pg.fabricJson),
    }));

    await db.documents.update(doc.id, {
      background: bg,
      fabricJson: nextFabric,
      pages: nextPages,
    });

    addToast({
      type: 'success',
      title: `Applied "${activeKit.name}" to project`,
      description: 'Open in Design Canvas to view updated brand styles.',
    });
  };

  const handleAddToken = async () => {
    const clean = newTokName.trim().toLowerCase().replace(/\s+/g, '-');
    if (!clean || !newTokValue.trim()) return;
    const tok: DesignTokenRecord = {
      id: `tok-${Date.now()}`,
      name: clean,
      type: newTokType,
      value: newTokValue.trim(),
      updatedAt: Date.now(),
    };
    await db.tokens.put(tok);
    setTokens((prev) => [...prev, tok]);
    setNewTokName('');
    addToast({type: 'success', title: `Token --${clean} created`});
  };

  const handleUpdateTokenValue = async (tok: DesignTokenRecord, value: string) => {
    const next = {...tok, value, updatedAt: Date.now()};
    await db.tokens.put(next);
    setTokens((prev) => prev.map((t) => (t.id === tok.id ? next : t)));
  };

  const handleExportCssTokens = () => {
    const lines = [':root {', ...tokens.map((t) => `  --${t.name}: ${t.value};`), '}'];
    const blob = new Blob([lines.join('\n')], {type: 'text/css'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'creova-tokens.css';
    a.click();
    URL.revokeObjectURL(url);
    addToast({type: 'success', title: 'Exported CSS design tokens'});
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-2">
      {/* Header */}
      <section className="neu-surface rounded-3xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
            Brand Kit & Design Tokens
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Centralize brand palettes, bundled typography, logos, and reusable design tokens across projects.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <input
            type="text"
            value={newKitName}
            onChange={(e) => setNewKitName(e.target.value)}
            placeholder="New Brand Kit name..."
            className="neu-inset-sm rounded-xl px-3.5 py-2 text-xs outline-none flex-1 min-w-0 sm:flex-none sm:w-48"
          />
          <button
            type="button"
            onClick={() => void handleCreateKit()}
            className="neu-btn-accent rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Brand Kit</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Brand Kits Manager */}
        <section className="lg:col-span-7 neu-surface rounded-3xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {kits.map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => setSelectedKitId(kit.id)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeKit?.id === kit.id
                      ? 'neu-inset text-[var(--accent)]'
                      : 'neu-btn'
                  }`}
                >
                  {kit.name}
                </button>
              ))}
            </div>
            {activeKit && kits.length > 1 && (
              <button
                type="button"
                onClick={async () => {
                  await db.brandKits.delete(activeKit.id);
                  const remaining = kits.filter((k) => k.id !== activeKit.id);
                  setKits(remaining);
                  setSelectedKitId(remaining[0]?.id ?? '');
                }}
                className="neu-btn rounded-xl p-2 text-[var(--status-danger)] cursor-pointer"
                title="Delete Brand Kit"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {activeKit && (
            <div className="space-y-5">
              {/* Identity & Logo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Brand Name & Tagline
                  </label>
                  <input
                    type="text"
                    value={activeKit.name}
                    onChange={(e) => void updateKit({name: e.target.value})}
                    className="neu-inset-sm w-full rounded-xl px-3 py-2 text-xs outline-none mb-2"
                  />
                  <input
                    type="text"
                    value={activeKit.tagline ?? ''}
                    onChange={(e) => void updateKit({tagline: e.target.value})}
                    placeholder="Brand tagline"
                    className="neu-inset-sm w-full rounded-xl px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Brand Logo
                  </label>
                  <div className="neu-inset-sm rounded-2xl p-3 flex items-center justify-between gap-3">
                    {activeKit.logoDataUrl ? (
                      <img
                        src={activeKit.logoDataUrl}
                        alt="Brand logo"
                        className="h-12 w-12 rounded-xl object-contain bg-white/80 p-1"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-xl neu-surface-sm flex items-center justify-center text-xs text-[var(--text-muted)]">
                        Logo
                      </div>
                    )}
                    <label className="neu-btn rounded-xl px-3 py-2 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*,.svg"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Brand Colors */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Brand Color Swatches
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void updateKit({colors: [...activeKit.colors, '#C9E5FF']})
                    }
                    className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    + Color
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {activeKit.colors.map((hex, i) => (
                    <div key={i} className="neu-surface-sm rounded-2xl p-2 space-y-1.5">
                      <input
                        type="color"
                        value={hex}
                        onChange={(e) => {
                          const nextColors = [...activeKit.colors];
                          nextColors[i] = e.target.value.toUpperCase();
                          void updateKit({colors: nextColors});
                        }}
                        className="h-10 w-full rounded-xl border-0 bg-transparent cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                        <span>{hex}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(hex);
                            addToast({type: 'info', title: `Copied ${hex}`});
                          }}
                          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Brand Fonts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 flex items-center gap-1.5">
                    <Type className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Heading Font
                  </label>
                  <FontPickerControl
                    value={activeKit.headingFont}
                    onChange={(name) => {
                      void loadGoogleFont(name);
                      void updateKit({headingFont: name});
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Body Font
                  </label>
                  <FontPickerControl
                    value={activeKit.bodyFont}
                    onChange={(name) => {
                      void loadGoogleFont(name);
                      void updateKit({bodyFont: name});
                    }}
                  />
                </div>
              </div>

              {/* One-Click Apply to Design Project */}
              <div className="neu-inset-sm rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto sm:flex-1">
                  <Sparkles className="h-4 w-4 text-[var(--accent)] shrink-0" />
                  <select
                    value={targetProjectId}
                    onChange={(e) => setTargetProjectId(e.target.value)}
                    className="neu-surface-sm rounded-xl px-3 py-1.5 text-xs outline-none flex-1 min-w-0 sm:min-w-40"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleApplyBrandToProject()}
                    className="neu-btn-accent rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Apply Brand</span>
                  </button>
                  {targetProjectId && (
                    <button
                      type="button"
                      onClick={() => openProjectInCanvas(targetProjectId)}
                      className="neu-btn rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Open Canvas
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Centralized Design Tokens */}
        <section className="lg:col-span-5 neu-surface rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold">Design Tokens</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Linked directly inside the Canvas Inspector
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCssTokens}
              className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSS</span>
            </button>
          </div>

          <div className="neu-inset-sm rounded-2xl p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newTokName}
                onChange={(e) => setNewTokName(e.target.value)}
                placeholder="Token name (e.g. accent-mint)"
                className="neu-surface-sm rounded-xl px-2.5 py-1.5 text-xs outline-none"
              />
              <select
                value={newTokType}
                onChange={(e) => setNewTokType(e.target.value as TokenType)}
                className="neu-surface-sm rounded-xl px-2.5 py-1.5 text-xs outline-none"
              >
                <option value="color">Color</option>
                <option value="typography">Typography</option>
                <option value="spacing">Spacing</option>
                <option value="radius">Radius</option>
                <option value="shadow">Shadow</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newTokValue}
                onChange={(e) => setNewTokValue(e.target.value)}
                placeholder="Token value (#HEX, Outfit, 16px...)"
                className="neu-surface-sm font-mono-tabular flex-1 rounded-xl px-2.5 py-1.5 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => void handleAddToken()}
                className="neu-btn-accent rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {tokens.map((tok) => (
              <div
                key={tok.id}
                className="neu-surface-sm rounded-2xl p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {tok.type === 'color' && (
                    <input
                      type="color"
                      value={tok.value.startsWith('#') ? tok.value : '#8174D9'}
                      onChange={(e) => void handleUpdateTokenValue(tok, e.target.value.toUpperCase())}
                      className="h-7 w-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">
                      --{tok.name}{' '}
                      <span className="text-[10px] font-normal text-[var(--text-muted)]">
                        · {tok.type}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={tok.value}
                      onChange={(e) => void handleUpdateTokenValue(tok, e.target.value)}
                      className="font-mono-tabular w-full bg-transparent text-[11px] text-[var(--text-secondary)] outline-none"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await db.tokens.delete(tok.id);
                    setTokens((prev) => prev.filter((t) => t.id !== tok.id));
                  }}
                  className="p-1 text-[var(--status-danger)] cursor-pointer shrink-0"
                  aria-label="Delete token"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

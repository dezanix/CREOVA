import React, {useEffect, useState} from 'react';
import {Download, HardDrive, ShieldCheck, Trash2, Upload} from 'lucide-react';
import {
  cleanupOrphanedAssets,
  exportFullBackup,
  restoreFullBackup,
} from '../db/database';
import {getStorageQuotaInfo} from '../storage/opfs';
import {useAppStore} from '../store/useAppStore';
import {NumberStepper} from '../components/common/NumberStepper';
import {formatBytes, validateBackupBundle} from '../utils/sanitize';

const ACCENT_SWATCHES = [
  {label: 'Default Iris', value: ''},
  {label: 'Lavender', value: '#7A63DC'},
  {label: 'Ocean Blue', value: '#4D8CE8'},
  {label: 'Mint Emerald', value: '#2B9C78'},
  {label: 'Coral Rose', value: '#D86387'},
];

export const SettingsWorkspace: React.FC = () => {
  const settings = useAppStore((s) => s.settings);
  const setTheme = useAppStore((s) => s.setTheme);
  const setAccentOverride = useAppStore((s) => s.setAccentOverride);
  const setDensity = useAppStore((s) => s.setDensity);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addToast = useAppStore((s) => s.addToast);

  const [quota, setQuota] = useState({
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
    opfsAvailable: false,
  });

  useEffect(() => {
    void getStorageQuotaInfo().then(setQuota);
  }, []);

  const handleExportAll = async () => {
    const bundle = await exportFullBackup();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `creova-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({type: 'success', title: 'All CREOVA data exported'});
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateBackupBundle(parsed);
      if (!res.valid || !res.bundle) {
        addToast({type: 'error', title: res.error || 'Invalid backup file'});
        return;
      }
      await restoreFullBackup(res.bundle);
      addToast({type: 'success', title: 'Backup restored successfully'});
    } catch {
      addToast({type: 'error', title: 'Failed to parse backup JSON'});
    }
    e.target.value = '';
  };

  const handleClearCache = async () => {
    const removed = await cleanupOrphanedAssets();
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    const q = await getStorageQuotaInfo();
    setQuota(q);
    addToast({
      type: 'info',
      title: 'Cache & temporary assets cleaned',
      description: `${removed} orphaned records removed`,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 py-2">
      {/* Appearance */}
      <section className="neu-surface rounded-3xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold">Appearance & Neumorphism</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Switch seamlessly between Light Neumorphism and Colorful Neumorphism
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`rounded-2xl p-4 text-left cursor-pointer ${
              settings.theme === 'light' ? 'neu-inset text-[var(--accent)]' : 'neu-surface-sm'
            }`}
          >
            <div className="h-14 rounded-xl bg-[#E9ECF2] border border-white/80 mb-3 shadow-inner" />
            <div className="text-sm font-bold">Light Neumorphism</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              Soft white surfaces, gentle cool shadows, minimal noise
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('colorful')}
            className={`rounded-2xl p-4 text-left cursor-pointer ${
              settings.theme === 'colorful' ? 'neu-inset text-[var(--accent)]' : 'neu-surface-sm'
            }`}
          >
            <div
              className="h-14 rounded-xl border border-white/80 mb-3"
              style={{
                background: 'linear-gradient(135deg, #D8C8FF 0%, #C6F1DF 50%, #FFD0E4 100%)',
              }}
            />
            <div className="text-sm font-bold">Colorful Neumorphism</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              Expressive pastel surfaces, lavender mist base, playful dual shadows
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Theme Accent Color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  onClick={() => setAccentOverride(sw.value)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer flex items-center gap-1.5 ${
                    settings.accentOverride === sw.value
                      ? 'neu-inset text-[var(--accent)]'
                      : 'neu-btn'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{backgroundColor: sw.value || '#8174D9'}}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              UI Density
            </label>
            <div className="neu-inset-sm grid grid-cols-2 gap-1.5 rounded-2xl p-1">
              {(['comfortable', 'compact'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDensity(d)}
                  className={`rounded-xl py-2 text-xs font-semibold capitalize cursor-pointer ${
                    settings.density === d ? 'neu-surface-sm text-[var(--accent)]' : ''
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Defaults & Performance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="neu-surface rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Workspace Defaults</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                Default Width (px)
              </label>
              <NumberStepper
                size="md"
                min={64}
                max={8192}
                step={10}
                ariaLabel="Default canvas width"
                value={settings.defaultCanvasWidth}
                onChange={(val) => updateSettings({defaultCanvasWidth: val || 1280})}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                Default Height (px)
              </label>
              <NumberStepper
                size="md"
                min={64}
                max={8192}
                step={10}
                ariaLabel="Default canvas height"
                value={settings.defaultCanvasHeight}
                onChange={(val) => updateSettings({defaultCanvasHeight: val || 720})}
              />
            </div>
          </div>

          <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
            <span>Show Alignment Grid on Canvas</span>
            <input
              type="checkbox"
              checked={settings.showGrid}
              onChange={(e) => updateSettings({showGrid: e.target.checked})}
            />
          </label>
          <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
            <span>Snap Objects to Grid</span>
            <input
              type="checkbox"
              checked={settings.snapToGrid}
              onChange={(e) => updateSettings({snapToGrid: e.target.checked})}
            />
          </label>
        </section>

        <section className="neu-surface rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Performance & Motion</h2>
          <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
            <span>Reduced Motion Mode</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({reducedMotion: e.target.checked})}
            />
          </label>
          <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
            <span>High-Precision Canvas Rendering</span>
            <input
              type="checkbox"
              checked={settings.highPrecisionCanvas}
              onChange={(e) => updateSettings({highPrecisionCanvas: e.target.checked})}
            />
          </label>
        </section>
      </div>

      {/* Storage & Backup */}
      <section className="neu-surface rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="neu-inset rounded-2xl p-3 text-[var(--accent)]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">Local Storage & Backups</h2>
              <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
                Used {formatBytes(quota.usageBytes)} of {formatBytes(quota.quotaBytes)} (
                {quota.percentUsed.toFixed(1)}%) ·{' '}
                {quota.opfsAvailable ? 'OPFS Enabled' : 'IndexedDB Fallback'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleClearCache()}
              className="neu-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Cache</span>
            </button>
            <label className="neu-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Restore Backup</span>
              <input
                type="file"
                accept=".json"
                onChange={(e) => void handleRestore(e)}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => void handleExportAll()}
              className="neu-btn-accent flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export All Data</span>
            </button>
          </div>
        </div>
      </section>

      {/* About */}
      <section className="neu-surface rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[var(--status-success)]" />
          <div>
            <div className="font-display text-sm font-bold">
              CREOVA — Create beyond imagination.
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              Version 1.0.0 · 100% Offline-First Local Privacy · Developed by Fahim
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

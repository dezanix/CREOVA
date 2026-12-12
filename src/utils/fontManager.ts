import {db} from '../db/database';
import type {CustomFontRecord} from '../types/creova';

export interface FontOption {
  id: string;
  name: string;
  family: string;
  category: string;
  weights: number[];
  source: 'bundled' | 'google' | 'custom';
}

export const BUNDLED_FONT_LIST: FontOption[] = [
  {
    id: 'plus-jakarta',
    name: 'Plus Jakarta Sans',
    family: '"Plus Jakarta Sans", sans-serif',
    category: 'Neo-Grotesque Sans',
    weights: [400, 500, 600, 700],
    source: 'bundled',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    family: '"Outfit", sans-serif',
    category: 'Geometric Display',
    weights: [400, 500, 600, 700, 800],
    source: 'bundled',
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    family: '"DM Sans", sans-serif',
    category: 'Geometric Sans',
    weights: [400, 500, 700],
    source: 'bundled',
  },
  {
    id: 'fraunces',
    name: 'Fraunces',
    family: '"Fraunces", serif',
    category: 'Soft Editorial Serif',
    weights: [400, 500, 700],
    source: 'bundled',
  },
  {
    id: 'playfair',
    name: 'Playfair Display',
    family: '"Playfair Display", serif',
    category: 'High-Contrast Serif',
    weights: [400, 500, 700],
    source: 'bundled',
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    family: '"JetBrains Mono", monospace',
    category: 'Monospace',
    weights: [400, 500, 600, 700],
    source: 'bundled',
  },
];

export const GOOGLE_FONT_CATALOG: FontOption[] = [
  {id: 'gf-poppins', name: 'Poppins', family: '"Poppins", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700, 800], source: 'google'},
  {id: 'gf-montserrat', name: 'Montserrat', family: '"Montserrat", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700, 800], source: 'google'},
  {id: 'gf-inter', name: 'Inter', family: '"Inter", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700, 800], source: 'google'},
  {id: 'gf-space-grotesk', name: 'Space Grotesk', family: '"Space Grotesk", sans-serif', category: 'Display', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-syne', name: 'Syne', family: '"Syne", sans-serif', category: 'Display', weights: [500, 600, 700, 800], source: 'google'},
  {id: 'gf-bricolage', name: 'Bricolage Grotesque', family: '"Bricolage Grotesque", sans-serif', category: 'Display', weights: [400, 500, 600, 700, 800], source: 'google'},
  {id: 'gf-bebas', name: 'Bebas Neue', family: '"Bebas Neue", sans-serif', category: 'Condensed Display', weights: [400], source: 'google'},
  {id: 'gf-oswald', name: 'Oswald', family: '"Oswald", sans-serif', category: 'Condensed Display', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-anton', name: 'Anton', family: '"Anton", sans-serif', category: 'Poster Display', weights: [400], source: 'google'},
  {id: 'gf-manrope', name: 'Manrope', family: '"Manrope", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700, 800], source: 'google'},
  {id: 'gf-raleway', name: 'Raleway', family: '"Raleway", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-work-sans', name: 'Work Sans', family: '"Work Sans", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-sora', name: 'Sora', family: '"Sora", sans-serif', category: 'Sans Serif', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-lora', name: 'Lora', family: '"Lora", serif', category: 'Serif', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-cormorant', name: 'Cormorant Garamond', family: '"Cormorant Garamond", serif', category: 'Editorial Serif', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-merriweather', name: 'Merriweather', family: '"Merriweather", serif', category: 'Serif', weights: [400, 700], source: 'google'},
  {id: 'gf-libre-baskerville', name: 'Libre Baskerville', family: '"Libre Baskerville", serif', category: 'Serif', weights: [400, 700], source: 'google'},
  {id: 'gf-cinzel', name: 'Cinzel', family: '"Cinzel", serif', category: 'Luxury Serif', weights: [400, 600, 700], source: 'google'},
  {id: 'gf-bodoni', name: 'Bodoni Moda', family: '"Bodoni Moda", serif', category: 'Editorial Serif', weights: [400, 600, 700], source: 'google'},
  {id: 'gf-dancing-script', name: 'Dancing Script', family: '"Dancing Script", cursive', category: 'Handwriting / Script', weights: [400, 600, 700], source: 'google'},
  {id: 'gf-pacifico', name: 'Pacifico', family: '"Pacifico", cursive', category: 'Handwriting / Script', weights: [400], source: 'google'},
  {id: 'gf-caveat', name: 'Caveat', family: '"Caveat", cursive', category: 'Handwriting / Script', weights: [400, 600, 700], source: 'google'},
  {id: 'gf-ibm-plex-mono', name: 'IBM Plex Mono', family: '"IBM Plex Mono", monospace', category: 'Monospace', weights: [400, 500, 600, 700], source: 'google'},
  {id: 'gf-space-mono', name: 'Space Mono', family: '"Space Mono", monospace', category: 'Monospace', weights: [400, 700], source: 'google'},
];

const loadedGoogleFamilies = new Set<string>();
const loadedCustomFontIds = new Set<string>();

/**
 * Dynamically injects a Google Fonts stylesheet link into document.head and awaits readiness.
 */
export async function loadGoogleFont(fontName: string): Promise<boolean> {
  const clean = fontName.replace(/['"]/g, '').trim();
  if (!clean) return false;
  if (BUNDLED_FONT_LIST.some((f) => f.name.toLowerCase() === clean.toLowerCase())) {
    return true;
  }
  if (loadedGoogleFamilies.has(clean)) {
    return true;
  }
  if (typeof document === 'undefined') return false;

  const encoded = encodeURIComponent(clean).replace(/%20/g, '+');
  const href = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,700&display=swap`;
  const existing = document.querySelector(`link[data-creova-font="${clean}"]`);
  if (!existing) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-creova-font', clean);
    document.head.appendChild(link);
  }
  loadedGoogleFamilies.add(clean);

  try {
    if (document.fonts && typeof document.fonts.load === 'function') {
      await Promise.race([
        document.fonts.load(`16px "${clean}"`),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    }
  } catch {
    // offline or blocked CDN fallback gracefully uses CSS fallback family
  }
  return true;
}

/**
 * Registers a custom binary font (TTF/OTF/WOFF/WOFF2) in the browser FontFaceSet.
 */
export async function registerCustomFontFace(record: CustomFontRecord): Promise<boolean> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return false;
  if (loadedCustomFontIds.has(record.id)) return true;
  try {
    const face = new FontFace(record.name, `url(${record.dataUrl})`, {
      weight: record.weight || 'normal',
      style: record.style || 'normal',
    });
    const loaded = await face.load();
    document.fonts.add(loaded);
    loadedCustomFontIds.add(record.id);
    return true;
  } catch (err) {
    console.warn('Custom font load warning:', record.name, err);
    return false;
  }
}

/**
 * Saves an uploaded font file (.ttf, .otf, .woff, .woff2) to IndexedDB and registers it immediately.
 */
export async function installCustomFontFile(file: File): Promise<CustomFontRecord> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read font file'));
    reader.readAsDataURL(file);
  });

  const rawName = file.name.replace(/\.(ttf|otf|woff2?|eot)$/i, '').replace(/[-_]+/g, ' ').trim();
  const displayName = rawName || `Custom Font ${Date.now()}`;
  const record: CustomFontRecord = {
    id: `cfont-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: displayName,
    fileName: file.name,
    format: file.name.split('.').pop()?.toLowerCase() || 'ttf',
    dataUrl,
    weight: 'normal',
    style: 'normal',
    createdAt: Date.now(),
  };

  await db.customFonts.put(record);
  await registerCustomFontFace(record);
  return record;
}

/**
 * Installs a Google Font name into user's active Google Fonts list in Dexie and loads its CSS.
 */
export async function addGoogleFontByName(fontName: string): Promise<CustomFontRecord> {
  const clean = fontName.trim();
  const record: CustomFontRecord = {
    id: `gfont-${clean.toLowerCase().replace(/\s+/g, '-')}`,
    name: clean,
    fileName: 'Google Fonts',
    format: 'google',
    dataUrl: '',
    weight: '400..800',
    style: 'normal',
    createdAt: Date.now(),
  };
  await db.customFonts.put(record);
  await loadGoogleFont(clean);
  return record;
}

export async function loadAllSavedFonts(): Promise<FontOption[]> {
  let saved: CustomFontRecord[] = [];
  try {
    saved = await db.customFonts.orderBy('createdAt').reverse().toArray();
  } catch {
    saved = [];
  }

  for (const rec of saved) {
    if (rec.format === 'google') {
      void loadGoogleFont(rec.name);
    } else if (rec.dataUrl) {
      void registerCustomFontFace(rec);
    }
  }

  const customOpts: FontOption[] = saved.map((rec) => ({
    id: rec.id,
    name: rec.name,
    family: `"${rec.name}", sans-serif`,
    category: rec.format === 'google' ? 'Saved Google Font' : `Custom (${rec.format.toUpperCase()})`,
    weights: [400, 500, 600, 700],
    source: rec.format === 'google' ? 'google' : 'custom',
  }));

  const seen = new Set<string>();
  const combined: FontOption[] = [];
  for (const f of [...customOpts, ...BUNDLED_FONT_LIST, ...GOOGLE_FONT_CATALOG]) {
    const key = f.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(f);
  }
  return combined;
}

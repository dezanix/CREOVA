import DOMPurify from 'dompurify';
import type {CreovaBackupBundle} from '../types/creova';

export function sanitizeSvgContent(rawSvg: string): string {
  let working = rawSvg;

  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    working = DOMPurify.sanitize(working, {
      USE_PROFILES: {svg: true, svgFilters: true},
      FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus'],
    });
  }

  // Defense-in-depth stripping for both browser and non-DOM environments
  working = working
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');

  return working.trim();
}

export function validateBackupBundle(raw: unknown): {
  valid: boolean;
  error?: string;
  bundle?: CreovaBackupBundle;
} {
  if (!raw || typeof raw !== 'object') {
    return {valid: false, error: 'Backup file is not a valid JSON object.'};
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'CREOVA') {
    return {valid: false, error: 'File is not a recognized CREOVA backup bundle.'};
  }
  if (!Array.isArray(obj.projects) || !Array.isArray(obj.documents)) {
    return {valid: false, error: 'Backup bundle is missing required project or document arrays.'};
  }
  return {
    valid: true,
    bundle: {
      app: 'CREOVA',
      schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      projects: obj.projects,
      documents: obj.documents,
      elements: Array.isArray(obj.elements) ? obj.elements : [],
      palettes: Array.isArray(obj.palettes) ? obj.palettes : [],
      gradients: Array.isArray(obj.gradients) ? obj.gradients : [],
      shadows: Array.isArray(obj.shadows) ? obj.shadows : [],
      settings: Array.isArray(obj.settings) ? obj.settings : [],
      components: Array.isArray(obj.components) ? obj.components : undefined,
      tokens: Array.isArray(obj.tokens) ? obj.tokens : undefined,
      brandKits: Array.isArray(obj.brandKits) ? obj.brandKits : undefined,
      templates: Array.isArray(obj.templates) ? obj.templates : undefined,
      presentations: Array.isArray(obj.presentations) ? obj.presentations : undefined,
      tasks: Array.isArray(obj.tasks) ? obj.tasks : undefined,
      notes: Array.isArray(obj.notes) ? obj.notes : undefined,
      folders: Array.isArray(obj.folders) ? obj.folders : undefined,
    },
  };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

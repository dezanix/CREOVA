import Dexie, {type Table} from 'dexie';
import type {
  AppSettings,
  AssetRecord,
  BrandKitRecord,
  CanvasElementRecord,
  CreovaBackupBundle,
  CustomFontRecord,
  DesignComponentRecord,
  DesignTokenRecord,
  DocumentRecord,
  EditableTemplateRecord,
  ExportHistoryRecord,
  HistoryEntry,
  NoteRecord,
  PresentationRecord,
  ProjectFolder,
  ProjectRecord,
  SavedGradient,
  SavedPalette,
  SettingEntry,
  ShadowConfig,
  TaskRecord,
} from '../types/creova';
import {deleteOPFSFile, readOPFSFile, writeOPFSFile} from '../storage/opfs';

export class CreovaDatabase extends Dexie {
  projects!: Table<ProjectRecord, string>;
  documents!: Table<DocumentRecord, string>;
  elements!: Table<CanvasElementRecord, string>;
  assets!: Table<AssetRecord, string>;
  palettes!: Table<SavedPalette, string>;
  gradients!: Table<SavedGradient, string>;
  shadows!: Table<ShadowConfig, string>;
  history!: Table<HistoryEntry, string>;
  settings!: Table<SettingEntry, string>;
  components!: Table<DesignComponentRecord, string>;
  tokens!: Table<DesignTokenRecord, string>;
  brandKits!: Table<BrandKitRecord, string>;
  templates!: Table<EditableTemplateRecord, string>;
  presentations!: Table<PresentationRecord, string>;
  tasks!: Table<TaskRecord, string>;
  notes!: Table<NoteRecord, string>;
  folders!: Table<ProjectFolder, string>;
  exportLogs!: Table<ExportHistoryRecord, string>;
  customFonts!: Table<CustomFontRecord, string>;

  constructor() {
    super('creova_studio_db');

    this.version(1).stores({
      projects: 'id, name, updatedAt, favorite',
      documents: 'id, projectId',
      elements: 'id, documentId, zIndex',
      assets: 'id, name, mimeType, createdAt',
      palettes: 'id, name, createdAt',
      gradients: 'id, name, type, favorite, createdAt',
      shadows: 'id, name, mode, createdAt',
      history: 'id, documentId, timestamp',
      settings: 'key',
    });

    this.version(2)
      .stores({
        projects: 'id, name, templateName, updatedAt, favorite',
        documents: 'id, projectId',
        elements: 'id, documentId, type, zIndex',
        assets: 'id, name, mimeType, createdAt',
        palettes: 'id, name, createdAt',
        gradients: 'id, name, type, favorite, createdAt',
        shadows: 'id, name, mode, createdAt',
        history: 'id, documentId, timestamp',
        settings: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('projects')
          .toCollection()
          .modify((p: ProjectRecord) => {
            if (!p.templateName) p.templateName = 'Custom Canvas';
          });
      });

    this.version(3)
      .stores({
        projects: 'id, name, templateName, folderId, status, updatedAt, favorite',
        documents: 'id, projectId',
        elements: 'id, documentId, type, zIndex',
        assets: 'id, name, mimeType, createdAt',
        palettes: 'id, name, createdAt',
        gradients: 'id, name, type, favorite, createdAt',
        shadows: 'id, name, mode, createdAt',
        history: 'id, documentId, timestamp',
        settings: 'key',
        components: 'id, name, category, variantGroup, updatedAt',
        tokens: 'id, name, type, updatedAt',
        brandKits: 'id, name, updatedAt',
        templates: 'id, name, category, favorite, createdAt',
        presentations: 'id, projectId, name, updatedAt',
        tasks: 'id, projectId, status, priority, dueDate, updatedAt',
        notes: 'id, projectId, folder, title, updatedAt',
        folders: 'id, name, createdAt',
        exportLogs: 'id, projectId, timestamp',
      })
      .upgrade(async (tx) => {
        await tx
          .table('projects')
          .toCollection()
          .modify((p: ProjectRecord) => {
            if (!p.status) p.status = 'active';
            if (!p.tags) p.tags = [];
          });
      });

    this.version(4).stores({
      websites: null,
    });

    this.version(5).stores({
      customFonts: 'id, name, format, createdAt',
    });
  }
}

export const db = new CreovaDatabase();

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  accentOverride: '',
  density: 'comfortable',
  sidebarCollapsed: false,
  defaultCanvasWidth: 1280,
  defaultCanvasHeight: 720,
  defaultZoom: 1,
  showGrid: true,
  snapToGrid: true,
  reducedMotion: false,
  highPrecisionCanvas: true,
  historyLimit: 50,
  favoriteTools: ['canvas', 'templates', 'brand-kit', 'color-lab'],
};

const STARTER_PALETTES: SavedPalette[] = [
  {
    id: 'pal-soft-nordic',
    name: 'Nordic Mist',
    colors: ['#343746', '#8174D9', '#A8A2EC', '#D6D9E4', '#EEF0F5'],
    harmonyType: 'monochromatic',
    createdAt: 1735689600000,
  },
  {
    id: 'pal-pastel-atelier',
    name: 'Pastel Atelier',
    colors: ['#D8C8FF', '#C6F1DF', '#FFD7C2', '#C9E5FF', '#FFD0E4'],
    harmonyType: 'custom',
    createdAt: 1735689601000,
  },
];

const STARTER_GRADIENTS: SavedGradient[] = [
  {
    id: 'grad-iris-silk',
    name: 'Iris Silk',
    type: 'linear',
    angle: 135,
    stops: [
      {id: 's1', color: '#8174D9', position: 0, opacity: 1},
      {id: 's2', color: '#C9E5FF', position: 55, opacity: 1},
      {id: 's3', color: '#FFD0E4', position: 100, opacity: 1},
    ],
    favorite: true,
    createdAt: 1735689600000,
  },
  {
    id: 'grad-mint-horizon',
    name: 'Mint Horizon',
    type: 'linear',
    angle: 120,
    stops: [
      {id: 's4', color: '#C6F1DF', position: 0, opacity: 1},
      {id: 's5', color: '#8FD6E8', position: 50, opacity: 1},
      {id: 's6', color: '#D8C8FF', position: 100, opacity: 1},
    ],
    favorite: false,
    createdAt: 1735689601000,
  },
];

const STARTER_TOKENS: DesignTokenRecord[] = [
  {id: 'tok-primary', name: 'brand-primary', type: 'color', value: '#8174D9', updatedAt: 1735689600000},
  {id: 'tok-surface', name: 'surface-soft', type: 'color', value: '#EEF0F5', updatedAt: 1735689600000},
  {id: 'tok-ink', name: 'text-ink', type: 'color', value: '#343746', updatedAt: 1735689600000},
  {id: 'tok-font-display', name: 'font-display', type: 'typography', value: 'Outfit', updatedAt: 1735689600000},
  {id: 'tok-font-body', name: 'font-body', type: 'typography', value: 'Plus Jakarta Sans', updatedAt: 1735689600000},
  {id: 'tok-space-md', name: 'space-md', type: 'spacing', value: '16px', updatedAt: 1735689600000},
  {id: 'tok-radius-lg', name: 'radius-card', type: 'radius', value: '24px', updatedAt: 1735689600000},
  {id: 'tok-shadow-soft', name: 'shadow-raised', type: 'shadow', value: '8px 8px 18px #CFD2DA, -8px -8px 18px #FFFFFF', updatedAt: 1735689600000},
];

const STARTER_BRAND_KIT: BrandKitRecord = {
  id: 'brand-creova-studio',
  name: 'CREOVA Atelier',
  colors: ['#8174D9', '#343746', '#EEF0F5', '#C6F1DF', '#FFD0E4'],
  headingFont: 'Outfit',
  bodyFont: 'Plus Jakarta Sans',
  tagline: 'Create beyond imagination.',
  updatedAt: 1735689600000,
};

export async function initializeDatabaseDefaults(): Promise<AppSettings> {
  try {
    if ((await db.palettes.count()) === 0) {
      await db.palettes.bulkPut(STARTER_PALETTES);
    }
    if ((await db.gradients.count()) === 0) {
      await db.gradients.bulkPut(STARTER_GRADIENTS);
    }
    if ((await db.tokens.count()) === 0) {
      await db.tokens.bulkPut(STARTER_TOKENS);
    }
    if ((await db.brandKits.count()) === 0) {
      await db.brandKits.put(STARTER_BRAND_KIT);
    }

    const stored = await db.settings.get('app_settings');
    if (stored) {
      return {...DEFAULT_SETTINGS, ...(JSON.parse(stored.value) as Partial<AppSettings>)};
    }

    await db.settings.put({key: 'app_settings', value: JSON.stringify(DEFAULT_SETTINGS)});
    return DEFAULT_SETTINGS;
  } catch (err) {
    console.warn('Database initialization fallback:', err);
    return DEFAULT_SETTINGS;
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await db.settings.put({key: 'app_settings', value: JSON.stringify(settings)});
}

export async function createProjectWithDocument(params: {
  id: string;
  name: string;
  templateName: string;
  width: number;
  height: number;
  background: string;
  fabricJson?: string;
  thumbnail?: string;
  folderId?: string;
  category?: string;
}): Promise<{project: ProjectRecord; document: DocumentRecord}> {
  const now = Date.now();
  const pageId = `page-${now}`;
  const project: ProjectRecord = {
    id: params.id,
    name: params.name,
    templateName: params.templateName,
    createdAt: now,
    updatedAt: now,
    thumbnail: params.thumbnail ?? '',
    favorite: false,
    folderId: params.folderId,
    category: params.category ?? 'Design',
    status: 'active',
    tags: [],
  };
  const doc: DocumentRecord = {
    id: `doc-${params.id}`,
    projectId: params.id,
    width: params.width,
    height: params.height,
    background: params.background,
    version: 1,
    fabricJson: params.fabricJson ?? '',
    activePageId: pageId,
    startingPageId: pageId,
    pages: [
      {
        id: pageId,
        name: 'Page 1',
        width: params.width,
        height: params.height,
        background: params.background,
        fabricJson: params.fabricJson ?? '',
        thumbnail: params.thumbnail ?? '',
        prototypeLinks: [],
      },
    ],
  };

  await db.transaction('rw', db.projects, db.documents, async () => {
    await db.projects.put(project);
    await db.documents.put(doc);
  });

  return {project, document: doc};
}

export async function saveDocumentSnapshot(params: {
  projectId: string;
  documentId: string;
  width: number;
  height: number;
  background: string;
  fabricJson: string;
  elements: CanvasElementRecord[];
  thumbnail: string;
  actionLabel?: string;
  pages?: DocumentRecord['pages'];
  activePageId?: string;
  startingPageId?: string;
  guides?: DocumentRecord['guides'];
}): Promise<void> {
  const now = Date.now();
  await db.transaction(
    'rw',
    [db.projects, db.documents, db.elements, db.history],
    async () => {
      await db.projects.update(params.projectId, {
        updatedAt: now,
        thumbnail: params.thumbnail,
      });

      const existingDoc = await db.documents.get(params.documentId);
      await db.documents.put({
        id: params.documentId,
        projectId: params.projectId,
        width: params.width,
        height: params.height,
        background: params.background,
        version: (existingDoc?.version ?? 0) + 1,
        fabricJson: params.fabricJson,
        pages: params.pages ?? existingDoc?.pages,
        activePageId: params.activePageId ?? existingDoc?.activePageId,
        startingPageId: params.startingPageId ?? existingDoc?.startingPageId,
        guides: params.guides ?? existingDoc?.guides,
      });

      await db.elements.where('documentId').equals(params.documentId).delete();
      if (params.elements.length > 0) {
        await db.elements.bulkPut(params.elements);
      }

      if (params.actionLabel) {
        await db.history.put({
          id: `hist-${now}-${Math.random().toString(36).slice(2, 7)}`,
          documentId: params.documentId,
          action: params.actionLabel,
          snapshot: params.fabricJson,
          timestamp: now,
        });

        const allHistory = await db.history
          .where('documentId')
          .equals(params.documentId)
          .sortBy('timestamp');
        if (allHistory.length > 50) {
          const toDelete = allHistory.slice(0, allHistory.length - 50).map((h) => h.id);
          await db.history.bulkDelete(toDelete);
        }
      }
    }
  );
}

export async function logExportActivity(entry: Omit<ExportHistoryRecord, 'id' | 'timestamp'>): Promise<void> {
  await db.exportLogs.put({
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    ...entry,
  });
}

export async function softDeleteProject(projectId: string): Promise<number> {
  const deletedAt = Date.now();
  await db.projects.update(projectId, {deletedAt, updatedAt: deletedAt});
  return deletedAt;
}

export async function restoreProject(projectId: string): Promise<void> {
  await db.projects.update(projectId, {deletedAt: undefined, updatedAt: Date.now()});
}

export async function deleteProjectCascade(projectId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.projects, db.documents, db.elements, db.history],
    async () => {
      const docs = await db.documents.where('projectId').equals(projectId).toArray();
      for (const doc of docs) {
        await db.elements.where('documentId').equals(doc.id).delete();
        await db.history.where('documentId').equals(doc.id).delete();
      }
      await db.documents.where('projectId').equals(projectId).delete();
      await db.projects.delete(projectId);
    }
  );
}

export async function duplicateProjectRecord(projectId: string): Promise<ProjectRecord | null> {
  const original = await db.projects.get(projectId);
  if (!original) return null;
  const doc = await db.documents.where('projectId').equals(projectId).first();
  const elements = doc ? await db.elements.where('documentId').equals(doc.id).toArray() : [];

  const newProjectId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newDocId = `doc-${newProjectId}`;
  const now = Date.now();

  const newProject: ProjectRecord = {
    ...original,
    id: newProjectId,
    name: `${original.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
    favorite: false,
  };

  await db.transaction('rw', [db.projects, db.documents, db.elements], async () => {
    await db.projects.put(newProject);
    if (doc) {
      await db.documents.put({
        ...doc,
        id: newDocId,
        projectId: newProjectId,
        version: 1,
      });
      if (elements.length > 0) {
        await db.elements.bulkPut(
          elements.map((el, i) => ({
            ...el,
            id: `el-${newProjectId}-${i}`,
            documentId: newDocId,
          }))
        );
      }
    }
  });

  return newProject;
}

export async function storeLocalAsset(params: {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  width?: number;
  height?: number;
  thumbnail: string;
  svgContent?: string;
}): Promise<AssetRecord> {
  const storagePath = `assets/${params.id}`;
  const savedInOpfs = await writeOPFSFile(storagePath, params.blob);

  const record: AssetRecord = {
    id: params.id,
    name: params.name,
    mimeType: params.mimeType,
    size: params.blob.size,
    width: params.width,
    height: params.height,
    storagePath: savedInOpfs ? storagePath : `idb:${params.id}`,
    thumbnail: params.thumbnail,
    createdAt: Date.now(),
    svgContent: params.svgContent,
    fallbackBlob: savedInOpfs ? undefined : params.blob,
  };

  await db.assets.put(record);
  return record;
}

export async function loadAssetBlob(asset: AssetRecord): Promise<Blob | null> {
  if (asset.storagePath.startsWith('assets/')) {
    const opfsBlob = await readOPFSFile(asset.storagePath);
    if (opfsBlob) return opfsBlob;
  }
  if (asset.fallbackBlob) return asset.fallbackBlob;
  return null;
}

export async function deleteAssetRecord(asset: AssetRecord): Promise<void> {
  if (asset.storagePath.startsWith('assets/')) {
    await deleteOPFSFile(asset.storagePath);
  }
  await db.assets.delete(asset.id);
}

export async function cleanupOrphanedAssets(): Promise<number> {
  const docs = await db.documents.toArray();
  const allJson = docs.map((d) => d.fabricJson ?? '').join('\n');
  const assets = await db.assets.toArray();
  let removed = 0;

  for (const asset of assets) {
    if (asset.name.startsWith('__temp_') && !allJson.includes(asset.id)) {
      await deleteAssetRecord(asset);
      removed += 1;
    }
  }
  return removed;
}

export async function exportFullBackup(): Promise<CreovaBackupBundle> {
  const [
    projects,
    documents,
    elements,
    palettes,
    gradients,
    shadows,
    settings,
    components,
    tokens,
    brandKits,
    templates,
    presentations,
    tasks,
    notes,
    folders,
  ] = await Promise.all([
    db.projects.toArray(),
    db.documents.toArray(),
    db.elements.toArray(),
    db.palettes.toArray(),
    db.gradients.toArray(),
    db.shadows.toArray(),
    db.settings.toArray(),
    db.components.toArray(),
    db.tokens.toArray(),
    db.brandKits.toArray(),
    db.templates.toArray(),
    db.presentations.toArray(),
    db.tasks.toArray(),
    db.notes.toArray(),
    db.folders.toArray(),
  ]);

  return {
    app: 'CREOVA',
    schemaVersion: 4,
    exportedAt: Date.now(),
    projects,
    documents,
    elements,
    palettes,
    gradients,
    shadows,
    settings,
    components,
    tokens,
    brandKits,
    templates,
    presentations,
    tasks,
    notes,
    folders,
  };
}

export async function restoreFullBackup(bundle: CreovaBackupBundle): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.projects,
      db.documents,
      db.elements,
      db.palettes,
      db.gradients,
      db.shadows,
      db.settings,
      db.components,
      db.tokens,
      db.brandKits,
      db.templates,
      db.presentations,
      db.tasks,
      db.notes,
      db.folders,
    ],
    async () => {
      if (bundle.projects.length > 0) await db.projects.bulkPut(bundle.projects);
      if (bundle.documents.length > 0) await db.documents.bulkPut(bundle.documents);
      if (bundle.elements.length > 0) await db.elements.bulkPut(bundle.elements);
      if (bundle.palettes.length > 0) await db.palettes.bulkPut(bundle.palettes);
      if (bundle.gradients.length > 0) await db.gradients.bulkPut(bundle.gradients);
      if (bundle.shadows.length > 0) await db.shadows.bulkPut(bundle.shadows);
      if (bundle.settings.length > 0) await db.settings.bulkPut(bundle.settings);
      if (bundle.components?.length) await db.components.bulkPut(bundle.components);
      if (bundle.tokens?.length) await db.tokens.bulkPut(bundle.tokens);
      if (bundle.brandKits?.length) await db.brandKits.bulkPut(bundle.brandKits);
      if (bundle.templates?.length) await db.templates.bulkPut(bundle.templates);
      if (bundle.presentations?.length) await db.presentations.bulkPut(bundle.presentations);
      if (bundle.tasks?.length) await db.tasks.bulkPut(bundle.tasks);
      if (bundle.notes?.length) await db.notes.bulkPut(bundle.notes);
      if (bundle.folders?.length) await db.folders.bulkPut(bundle.folders);
    }
  );
}

export type WorkspaceId =
  | 'dashboard'
  | 'canvas'
  | 'templates'
  | 'brand-kit'
  | 'presentation-studio'
  | 'color-lab'
  | 'gradient-studio'
  | 'typography-lab'
  | 'mockup-studio'
  | 'project-library'
  | 'settings';

export type ThemeMode = 'light' | 'colorful';
export type UiDensity = 'comfortable' | 'compact';
export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export type ProjectStatus = 'draft' | 'active' | 'review' | 'completed' | 'archived';

export interface ProjectFolder {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  templateName: string;
  createdAt: number;
  updatedAt: number;
  thumbnail: string;
  favorite: boolean;
  folderId?: string;
  category?: string;
  status?: ProjectStatus;
  description?: string;
  tags?: string[];
  deadline?: string;
  deletedAt?: number;
}

export interface CanvasPage {
  id: string;
  name: string;
  x?: number;
  y?: number;
  width: number;
  height: number;
  background: string;
  fabricJson: string;
  thumbnail?: string;
  prototypeLinks?: PrototypeLink[];
}

export interface CanvasGuide {
  id: string;
  axis: 'x' | 'y';
  position: number;
}

export type HorizontalConstraint = 'left' | 'right' | 'center' | 'scale';
export type VerticalConstraint = 'top' | 'bottom' | 'center' | 'scale';

export interface ObjectConstraints {
  horizontal: HorizontalConstraint;
  vertical: VerticalConstraint;
}

export interface PrototypeLink {
  id: string;
  sourceObjectId: string;
  sourceObjectName: string;
  trigger: 'click' | 'hover';
  action: 'navigate' | 'overlay' | 'back';
  targetPageId: string;
  transition: 'instant' | 'dissolve' | 'slide-left' | 'slide-right' | 'smart-animate';
  durationMs: number;
}

export interface DocumentRecord {
  id: string;
  projectId: string;
  width: number;
  height: number;
  background: string;
  version: number;
  fabricJson?: string;
  pages?: CanvasPage[];
  activePageId?: string;
  startingPageId?: string;
  guides?: CanvasGuide[];
}

export interface CanvasElementRecord {
  id: string;
  documentId: string;
  type: string;
  name: string;
  properties: Record<string, unknown>;
  zIndex: number;
}

export interface DesignComponentRecord {
  id: string;
  name: string;
  category: string;
  variantGroup?: string;
  variantName?: string;
  fabricObjectJson: string;
  thumbnail: string;
  width: number;
  height: number;
  createdAt: number;
  updatedAt: number;
}

export type TokenType = 'color' | 'typography' | 'spacing' | 'radius' | 'shadow';

export interface DesignTokenRecord {
  id: string;
  name: string;
  type: TokenType;
  value: string;
  description?: string;
  updatedAt: number;
}

export interface AutoLayoutConfig {
  enabled: boolean;
  direction: 'horizontal' | 'vertical';
  gap: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  alignItems: 'start' | 'center' | 'end';
  justifyContent: 'start' | 'center' | 'end' | 'space-between';
  sizingMode: 'fixed' | 'hug' | 'fill';
}

export interface BrandKitRecord {
  id: string;
  name: string;
  colors: string[];
  headingFont: string;
  bodyFont: string;
  logoDataUrl?: string;
  tagline?: string;
  updatedAt: number;
}

export type TemplateCategory =
  | 'CV / Resume'
  | 'Logos'
  | 'Posters'
  | 'Business Cards'
  | 'Flyers'
  | 'Social media'
  | 'Marketing'
  | 'Business'
  | 'Education'
  | 'Presentations'
  | 'Branding'
  | 'Advertising'
  | 'Invitations'
  | 'Certificates'
  | 'Product promotions';

export interface EditableTemplateRecord {
  id: string;
  name: string;
  category: TemplateCategory;
  width: number;
  height: number;
  background: string;
  fabricJson: string;
  thumbnail: string;
  favorite: boolean;
  isBuiltIn?: boolean;
  createdAt: number;
}

export interface CustomFontRecord {
  id: string;
  name: string;
  fileName: string;
  format: string;
  dataUrl: string;
  weight?: string;
  style?: string;
  createdAt: number;
}

export type SlideTransitionType =
  | 'none'
  | 'fade'
  | 'slide'
  | 'push'
  | 'wipe'
  | 'split'
  | 'reveal'
  | 'zoom'
  | 'morph';

export type SlideAnimationEffect =
  | 'none'
  | 'fade-in'
  | 'fade-out'
  | 'fly-in'
  | 'fly-out'
  | 'zoom'
  | 'grow-shrink'
  | 'rotate'
  | 'float'
  | 'motion-path';

export interface SlideObjectAnimation {
  effect: SlideAnimationEffect;
  durationMs: number;
  delayMs: number;
  direction: 'left' | 'right' | 'top' | 'bottom';
  trigger: 'on-click' | 'with-previous' | 'after-previous';
  order: number;
}

export type SlideChartType =
  | 'bar'
  | 'column'
  | 'line'
  | 'pie'
  | 'doughnut'
  | 'area'
  | 'scatter'
  | 'radar'
  | 'combo';

export interface SlideChartSeries {
  id: string;
  name: string;
  color: string;
  values: number[];
}

export interface SlideChartConfig {
  chartType: SlideChartType;
  title: string;
  categories: string[];
  series: SlideChartSeries[];
  showLegend: boolean;
  showLabels: boolean;
  showGridlines: boolean;
  xAxisLabel?: string;
  yAxisLabel?: string;
}

export interface SlideTableConfig {
  rows: string[][];
  headerBg: string;
  headerColor: string;
  cellBg: string;
  cellColor: string;
  borderColor: string;
  fontSize: number;
}

export interface SlideElement {
  id: string;
  kind: 'text' | 'shape' | 'image' | 'chart' | 'table' | 'media' | 'diagram' | 'svg';
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  locked?: boolean;
  groupId?: string;
  hidden?: boolean;
  // Text properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800';
  fontStyle?: 'normal' | 'italic';
  underline?: boolean;
  strikethrough?: boolean;
  color?: string;
  highlightColor?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  letterSpacing?: number;
  paragraphSpacing?: number;
  listType?: 'none' | 'bullet' | 'numbered';
  indentPx?: number;
  paddingPx?: number;
  autoFit?: boolean;
  wrapText?: boolean;
  hyperlink?: string;
  textShadow?: string;
  // Box / Shape properties
  shapeType?:
    | 'rect'
    | 'rounded-rect'
    | 'circle'
    | 'ellipse'
    | 'triangle'
    | 'diamond'
    | 'pentagon'
    | 'hexagon'
    | 'star'
    | 'arrow-right'
    | 'arrow-left'
    | 'arrow-double'
    | 'callout'
    | 'line'
    | 'connector'
    | 'flowchart-process'
    | 'flowchart-decision'
    | 'flowchart-terminator'
    | 'badge';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderRadius?: number;
  shadow?: string;
  svgMarkup?: string;
  // Image properties
  src?: string;
  fitMode?: 'cover' | 'contain' | 'fill';
  flipX?: boolean;
  flipY?: boolean;
  cropX?: number;
  cropY?: number;
  cropZoom?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  blur?: number;
  grayscale?: boolean;
  // Media properties
  mediaType?: 'video' | 'audio';
  autoplay?: boolean;
  loop?: boolean;
  volume?: number;
  // Chart / Table / Diagram
  chart?: SlideChartConfig;
  table?: SlideTableConfig;
  diagramType?: 'process' | 'org' | 'timeline' | 'cycle' | 'comparison' | 'mindmap';
  diagramNodes?: string[];
  // Animation
  animation?: SlideObjectAnimation;
  role?: 'heading' | 'subheading' | 'body' | 'accent-bar' | 'footer';
}

export interface SlideComment {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export interface PresentationSlide {
  id: string;
  title: string;
  section?: string;
  hidden?: boolean;
  layout: 'title' | 'split' | 'statement' | 'metrics' | 'blank' | 'comparison' | 'chart';
  background: string;
  backgroundGradient?: string;
  backgroundImage?: string;
  accentColor: string;
  heading: string;
  subheading: string;
  body: string;
  notes: string;
  transition: SlideTransitionType;
  transitionDurationMs?: number;
  fontFamily: string;
  elements?: SlideElement[];
  comments?: SlideComment[];
  fabricJson?: string;
  thumbnail?: string;
}

export interface PresentationVersion {
  id: string;
  label: string;
  createdAt: number;
  slidesSnapshot: string;
}

export interface PresentationRecord {
  id: string;
  projectId?: string;
  name: string;
  aspect: '16:9' | '4:3' | '16:10' | 'custom';
  customWidth?: number;
  customHeight?: number;
  themeId?: string;
  slides: PresentationSlide[];
  sections?: string[];
  versions?: PresentationVersion[];
  author?: string;
  updatedAt: number;
}


export type TaskStatus = 'todo' | 'in-progress' | 'review' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskRecord {
  id: string;
  projectId?: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  category: string;
  tags: string[];
  checklist: TaskChecklistItem[];
  createdAt: number;
  updatedAt: number;
}

export interface NoteRecord {
  id: string;
  projectId?: string;
  folder: string;
  title: string;
  content: string;
  updatedAt: number;
  createdAt: number;
}

export interface ExportHistoryRecord {
  id: string;
  projectId?: string;
  targetName: string;
  format: string;
  details: string;
  timestamp: number;
}

export interface AssetRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  storagePath: string;
  thumbnail: string;
  createdAt: number;
  svgContent?: string;
  fallbackBlob?: Blob;
}

export interface SavedPalette {
  id: string;
  name: string;
  colors: string[];
  harmonyType: string;
  createdAt: number;
}

export interface GradientStop {
  id: string;
  color: string;
  position: number;
  opacity: number;
}

export type GradientType = 'linear' | 'radial' | 'conic';

export interface SavedGradient {
  id: string;
  name: string;
  type: GradientType;
  angle: number;
  stops: GradientStop[];
  favorite: boolean;
  createdAt: number;
}

export type ShadowMode = 'raised' | 'inset' | 'dual';

export interface ShadowConfig {
  id: string;
  name: string;
  mode: ShadowMode;
  lightAngle: number;
  distance: number;
  blur: number;
  spread: number;
  opacity: number;
  surfaceColor: string;
  lightColor: string;
  darkColor: string;
  borderRadius: number;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  documentId: string;
  action: string;
  snapshot: string;
  timestamp: number;
}

export interface SettingEntry {
  key: string;
  value: string;
}

export interface AppSettings {
  theme: ThemeMode;
  accentOverride: string;
  density: UiDensity;
  sidebarCollapsed: boolean;
  defaultCanvasWidth: number;
  defaultCanvasHeight: number;
  defaultZoom: number;
  showGrid: boolean;
  snapToGrid: boolean;
  reducedMotion: boolean;
  highPrecisionCanvas: boolean;
  historyLimit: number;
  favoriteTools: WorkspaceId[];
}

export interface ProjectTemplate {
  id: string;
  name: string;
  category: string;
  width: number;
  height: number;
  background: string;
  description: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
}

export interface CreovaBackupBundle {
  app: 'CREOVA';
  schemaVersion: number;
  exportedAt: number;
  projects: ProjectRecord[];
  documents: DocumentRecord[];
  elements: CanvasElementRecord[];
  palettes: SavedPalette[];
  gradients: SavedGradient[];
  shadows: ShadowConfig[];
  settings: SettingEntry[];
  components?: DesignComponentRecord[];
  tokens?: DesignTokenRecord[];
  brandKits?: BrandKitRecord[];
  templates?: EditableTemplateRecord[];
  presentations?: PresentationRecord[];
  tasks?: TaskRecord[];
  notes?: NoteRecord[];
  folders?: ProjectFolder[];
}

// ============================================================
// Expo UI Builder - 绫诲瀷瀹氫箟
// ============================================================

export type ElementType = 'image' | 'button' | 'text' | 'bubble';

export type PrototypeAction =
  | { type: 'navigate' | 'overlay'; targetPageId: string }
  | { type: 'back' }
  | { type: 'close' };

export interface BaseCanvasElement {
  interaction?: PrototypeAction;
  id: string;
  type: ElementType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  locked: boolean;
  hidden: boolean;
}

// ---------- 鍥剧墖鍏冪礌 ----------
export interface ImageCanvasElement extends BaseCanvasElement {
  type: 'image';
  isPageBackground?: boolean;
  previewUrl: string;
  originalFileName: string;
  assetName: string;
  requirePath: string;
  resizeMode: 'contain' | 'cover' | 'stretch' | 'center' | 'repeat';
  borderRadius: number;
  lockAspectRatio: boolean;
}

// ---------- 鎸夐挳鍏冪礌 ----------
export type BackgroundType = 'solid' | 'gradient' | 'image';
export type GradientDirection = 'horizontal' | 'vertical' | 'diagonal';

export interface ButtonCanvasElement extends BaseCanvasElement {
  shape?: 'rounded' | 'chamfer' | 'ticket';
  type: 'button';
  text: string;
  backgroundType: BackgroundType;
  backgroundColor: string;
  gradientColors: string[];
  gradientDirection: GradientDirection;
  backgroundImageUrl?: string;
  backgroundAssetName?: string;
  backgroundRequirePath?: string;
  borderRadius: number;
  borderTopLeftRadius: number;
  borderTopRightRadius: number;
  borderBottomLeftRadius: number;
  borderBottomRightRadius: number;
  borderWidth: number;
  borderColor: string;
  textColor: string;
  fontSize: number;
  fontWeight: string;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right';
  shadowEnabled: boolean;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
}

// ---------- 鏂囧瓧鍏冪礌 ----------
export interface TextCanvasElement extends BaseCanvasElement {
  fontFamily?: string;
  type: 'text';
  text: string;
  color: string;
  fontSize: number;
  fontWeight: string;
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right';
  numberOfLines: number;
  autoShrink: boolean;
}

export type CanvasElement =
  | ImageCanvasElement
  | ButtonCanvasElement
  | TextCanvasElement
  | BubbleCanvasElement;

// ---------- 气泡元素 ----------
export type BubbleTailDirection =
  | 'none'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'top-left'
  | 'top-right';

export interface BubbleCanvasElement extends BaseCanvasElement {
  type: 'bubble';
  text: string;
  backgroundColor: string;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  textColor: string;
  fontSize: number;
  fontWeight: string;
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right';
  /** 尾巴方向 */
  tailDirection: BubbleTailDirection;
  /** 尾巴大小（等腰直角三角形边长） */
  tailSize: number;
}

// ---------- 鐢诲竷鐘舵€?----------
export interface CanvasSettings {
  responsiveLayout?: { reflowText?: boolean; backgroundIds: string[]; surfaceIds: string[]; footerIds: string[] };
  previewInsets?: { top: number; bottom: number; left: number; right: number };
  width: number;
  height: number;
  backgroundColor: string;
  scale: number;
  showGrid: boolean;
  gridSize: number;
  landscape: boolean;
  /** 基准宽度：等比缩放与代码生成以此为参照，默认 390 */
  baseWidth: number;
  baseHeight?: number;
  /** 是否启用按基准等比例缩放预览 */
  proportionalScaling: boolean;
}

/** 代码导出模式：固定像素 / 运行时等比自适应 / 写回导入源码 */
export type ExportMode = 'fixed' | 'adaptive' | 'writeback';

// ---------- 璁惧棰勮 ----------
export interface DevicePreset {
  name: string;
  width: number;
  height: number;
  /** 机型分组：iPhone / Android / 通用 / 平板 */
  group: string;
}

// ---------- 椤圭洰鏁版嵁 ----------
export interface ProjectAsset { id: string; name: string; data: string }

export interface ProjectData {
  assetLibrary?: ProjectAsset[];
  name: string;
  canvas: CanvasSettings;
  elements: CanvasElement[];
  version: number;
  /** 代码往返状态（从源码导入的项目才有） */
  imported?: ImportedCodeState;
  pages?: ProjectPage[];
  activePageId?: string;
}

export interface ProjectPage {
  id: string;
  name: string;
  canvas: CanvasSettings;
  elements: CanvasElement[];
  imported?: ImportedCodeState;
  runtime?: RuntimePage;
}

export interface RuntimePage {
  previousVersion?: { source: string; filename: string; assetMap: Record<string, string> };
  source: string;
  filename: string;
  assetMap: Record<string, string>;
}

// ---------- 婧㈠嚭妫€鏌?----------
export interface OverflowWarning {
  elementId: string;
  message: string;
}

// ============================================================
// 代码往返（Code Round-Trip）：导入源码 → 画布编辑 → 写回源码
// ============================================================

/** 单个样式属性在导入源码中的位置（字符区间） */
export interface StylePropRange {
  prop: string;
  start: number;
  end: number;
  /** 字面量类型：number / string */
  kind: 'number' | 'string';
}

/** 一个元素对应的源码样式映射 */
export interface ElementSourceMap {
  /** Only literal JSX text can be replaced without changing an expression. */
  textContent?: { start: number; end: number; value: string };
  /** 主样式名（styles.xxx 中的 xxx） */
  styleKey: string;
  /** 主样式条目内的属性区间（left/top/width/height/...） */
  ranges: StylePropRange[];
  /** 内层 Text 样式名（按钮/气泡的文字样式） */
  textStyleKey?: string;
  /** 内层 Text 样式的属性区间（fontSize/color/...） */
  textRanges?: StylePropRange[];
}

/** 导入报告：成功/跳过明细 */
export interface ImportReport {
  importedCount: number;
  skipped: { reason: string; detail: string }[];
  requires: { varName: string; path: string }[];
}

export interface ImportedCodeState {
  /** 用户粘贴的原始源码（写回的基准） */
  source: string;
  /** elementId → 源码样式映射 */
  sourceMap: Record<string, ElementSourceMap>;
  report: ImportReport;
}

// ---------- 项目状态 ----------
export type ProjectStatus = 'draft' | 'completed' | 'archived';

// ---------- 完整项目结构 ----------
export interface BuilderProject {
  assetLibrary?: ProjectAsset[];
  id: string;
  name: string;
  pageName: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  status: ProjectStatus;
  thumbnail?: string;
  canvas: CanvasSettings;
  elements: CanvasElement[];
  version: number;
  /** 代码往返状态（从源码导入的项目才有） */
  imported?: ImportedCodeState;
  pages?: ProjectPage[];
  activePageId?: string;
}

// ---------- 新建项目选项 ----------
export interface CreateProjectOptions {
  name: string;
  pageName?: string;
  width?: number;
  height?: number;
  backgroundColor?: string;
  description?: string;
}

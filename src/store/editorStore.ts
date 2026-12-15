import { create } from 'zustand';
import type {
  CanvasElement,
  CanvasSettings,
  ImageCanvasElement,
  ButtonCanvasElement,
  TextCanvasElement,
  BubbleCanvasElement,
  ProjectData,
  ImportedCodeState,
  ProjectPage,
  RuntimePage,
} from '../types/editor';
import { createId } from '../utils/ids';
import {
  DEVICE_PRESETS,
  DEFAULT_ZOOM,
} from '../utils/dimensions';
import { importCode } from '../utils/codeImport';
import { useProjectStore } from './projectStore';

// ---------- 默认画布设置 ----------
const DEFAULT_CANVAS: CanvasSettings = {
  width: 390,
  height: 844,
  backgroundColor: '#F5E6E8',
  scale: DEFAULT_ZOOM,
  showGrid: false,
  gridSize: 8,
  landscape: false,
  baseWidth: 390,
  proportionalScaling: true,
};

// ---------- 工厂：创建默认元素 ----------
function createDefaultImage(previewUrl: string, fileName: string): ImageCanvasElement {
  return {
    id: createId(),
    type: 'image',
    name: fileNameToCamel(fileName),
    x: 135,
    y: 360,
    width: 120,
    height: 120,
    rotation: 0,
    opacity: 1,
    zIndex: 0,
    locked: false,
    hidden: false,
    previewUrl,
    originalFileName: fileName,
    assetName: fileNameToCamel(fileName),
    requirePath: `../assets/${fileName}`,
    resizeMode: 'contain',
    borderRadius: 0,
    lockAspectRatio: false,
  };
}

function fileNameToCamel(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  return base
    .replace(/[-\s]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^(.)/, (c) => c.toLowerCase());
}

function createDefaultButton(): ButtonCanvasElement {
  return {
    id: createId(),
    type: 'button',
    name: '按钮',
    x: 125,
    y: 500,
    width: 140,
    height: 48,
    rotation: 0,
    opacity: 1,
    zIndex: 0,
    locked: false,
    hidden: false,
    text: '按钮',
    backgroundType: 'solid',
    backgroundColor: '#9A6DEB',
    gradientColors: ['#B881F5', '#ED87ED'],
    gradientDirection: 'diagonal',
    borderRadius: 24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderWidth: 0,
    borderColor: '#FFFFFF',
    textColor: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0,
    textAlign: 'center',
    shadowEnabled: false,
    shadowColor: '#000000',
    shadowOffsetX: 0,
    shadowOffsetY: 2,
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 0,
  };
}

function createDefaultText(): TextCanvasElement {
  return {
    id: createId(),
    type: 'text',
    name: '文字',
    x: 130,
    y: 420,
    width: 200,
    height: 30,
    rotation: 0,
    opacity: 1,
    zIndex: 0,
    locked: false,
    hidden: false,
    text: '请输入文字',
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 24,
    letterSpacing: 0,
    textAlign: 'left',
    numberOfLines: 0,
    autoShrink: false,
  };
}

function createDefaultBubble(): BubbleCanvasElement {
  return {
    id: createId(),
    type: 'bubble',
    name: '气泡',
    x: 110,
    y: 560,
    width: 170,
    height: 64,
    rotation: 0,
    opacity: 1,
    zIndex: 0,
    locked: false,
    hidden: false,
    text: '这是一条气泡',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 0,
    borderColor: '#E3D9F5',
    textColor: '#4A4458',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: 0,
    textAlign: 'center',
    tailDirection: 'bottom-left',
    tailSize: 14,
  };
}

// ---------- 撤销栈 ----------
interface HistorySnapshot {
  canvas: CanvasSettings;
  elements: CanvasElement[];
}

// ---------- 示例元素（首屏加载） ----------
export function createSampleElements(): CanvasElement[] {
  const star = (id: string, name: string, x: number, y: number, size: number): ImageCanvasElement => ({
    id, type: 'image', name,
    x, y, width: size, height: size,
    rotation: 0, opacity: 1, zIndex: 0,
    locked: false, hidden: false,
    previewUrl: '', // 用 SVG 程序生成
    originalFileName: name,
    assetName: fileNameToCamel(name),
    requirePath: `../assets/${name}`,
    resizeMode: 'contain',
    borderRadius: 0,
    lockAspectRatio: false,
  });

  const gift: ImageCanvasElement = {
    id: 'sample-gift', type: 'image', name: 'gift-illustration.png',
    x: 135, y: 100, width: 120, height: 120,
    rotation: 0, opacity: 1, zIndex: 1,
    locked: true, hidden: false,
    previewUrl: '🎁',
    originalFileName: 'gift-illustration.png',
    assetName: 'giftIllustration',
    requirePath: '../assets/gift-illustration.png',
    resizeMode: 'contain',
    borderRadius: 0,
    lockAspectRatio: false,
  };

  const title: TextCanvasElement = {
    id: 'sample-title', type: 'text', name: '主标题：福利中心',
    x: 96, y: 250, width: 200, height: 38,
    rotation: 0, opacity: 1, zIndex: 2,
    locked: false, hidden: false,
    text: '福利中心',
    color: '#2A2620',
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 36,
    letterSpacing: 0,
    textAlign: 'center',
    numberOfLines: 0,
    autoShrink: false,
  };

  const sub: TextCanvasElement = {
    id: 'sample-sub', type: 'text', name: '副标题文字',
    x: 60, y: 298, width: 270, height: 22,
    rotation: 0, opacity: 1, zIndex: 3,
    locked: false, hidden: false,
    text: '每天登录领取限时奖励与红包',
    color: '#6B6558',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    letterSpacing: 0,
    textAlign: 'center',
    numberOfLines: 0,
    autoShrink: false,
  };

  const btn: ButtonCanvasElement = {
    id: 'sample-btn', type: 'button', name: '领取奖励按钮',
    x: 120, y: 420, width: 150, height: 52,
    rotation: 0, opacity: 1, zIndex: 4,
    locked: false, hidden: false,
    text: '立即领取',
    backgroundType: 'gradient',
    backgroundColor: '#9A6DEB',
    gradientColors: ['#B881F5', '#ED87ED'],
    gradientDirection: 'diagonal',
    borderRadius: 26,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderWidth: 0,
    borderColor: '#FFFFFF',
    textColor: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0,
    textAlign: 'center',
    shadowEnabled: true,
    shadowColor: '#B881F5',
    shadowOffsetX: 0,
    shadowOffsetY: 6,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 0,
  };

  return [
    { ...star('sample-star1', 'sparkle-star-icon.png', 38, 70, 34), zIndex: 0 },
    { ...gift, zIndex: 1 },
    { ...star('sample-star2', 'sparkle-star-icon-2.png', 290, 150, 26), zIndex: 2 },
    { ...title, zIndex: 3 },
    { ...sub, zIndex: 4 },
    { ...btn, zIndex: 5 },
  ];
}

// ---------- Store ----------
interface EditorState {
  runtimePage: RuntimePage | undefined;
  setRuntimePage: (page: RuntimePage) => void;
  pages: ProjectPage[];
  activePageId: string | null;
  pageHistory: Record<string, { past: HistorySnapshot[]; future: HistorySnapshot[] }>;
  addPage: () => void;
  switchPage: (id: string) => void;
  renamePage: (id: string, name: string) => void;
  // 项目
  projectName: string;
  canvas: CanvasSettings;
  elements: CanvasElement[];
  selectedId: string | null;

  // 历史
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  // 剪贴板 (用于 Ctrl+C/V)
  clipboardId: string | null;
  // 预览
  previewMode: boolean;
  showCodeModal: boolean;
  currentProjectId: string | null;
  // 代码往返：导入的源码与映射（null = 非导入项目）
  importedCode: ImportedCodeState | null;
  showImportModal: boolean;

  // ---------- actions ----------
  setProjectName: (name: string) => void;
  setCanvas: (patch: Partial<CanvasSettings>) => void;
  setCanvasSize: (w: number, h: number) => void;
  applyDevicePreset: (index: number) => void;
  toggleLandscape: () => void;
  setZoom: (scale: number) => void;

  addImage: (previewUrl: string, fileName: string, backgroundMode?: ImageCanvasElement['resizeMode']) => void;
  fitImageToCanvas: (id: string) => void;
  useCurrentAsBaseline: () => void;
  addButton: () => void;
  addText: () => void;
  addBubble: () => void;

  /** 设置基准宽度（等比缩放与代码生成的参照） */
  setBaseWidth: (w: number) => void;
  /** 开关按基准等比例缩放预览 */
  toggleProportionalScaling: () => void;

  selectElement: (id: string | null) => void;
  updateElement: (id: string, patch: Partial<CanvasElement>) => void;
  deleteElement: (id: string) => void;
  duplicateElement: (id: string) => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;
  moveLayer: (id: string, delta: number) => void;
  toggleLock: (id: string) => void;
  toggleHidden: (id: string) => void;
  renameElement: (id: string, name: string) => void;
  clearCanvas: () => void;

  // 历史
  undo: () => void;
  redo: () => void;
  pushHistory: () => void;

  pasteClipboard: () => void;

  // 预览/代码
  setPreviewMode: (v: boolean) => void;
  setShowCodeModal: (v: boolean) => void;

  // 代码往返
  setShowImportModal: (v: boolean) => void;
  /** 从 TSX 源码导入：解析为画布元素（替换当前画布内容） */
  importCodeFromSource: (source: string) => { ok: boolean; message: string };
  /** 清除导入状态（恢复为普通生成模式） */
  clearImportedCode: () => void;

  // 项目保存
  saveProject: () => void;
  loadProject: () => void;
  exportProject: () => ProjectData;
  importProject: (data: ProjectData) => void;
  newProject: () => void;
  loadProjectById: (id: string) => void;
  autoSave: () => void;
}

const STORAGE_KEY = 'expo-ui-builder:project';

function snapshot(state: EditorState): HistorySnapshot {
  return {
    canvas: { ...state.canvas },
    elements: state.elements.map((e) => ({ ...e })),
  };
}

export const useEditorStore = create<EditorState>((set, get) => ({
  runtimePage: undefined,
  setRuntimePage: (runtimePage) => { set({ runtimePage, selectedId: null }); get().autoSave(); },
  pages: [],
  activePageId: null,
  pageHistory: {},
  addPage: () => {
    get().autoSave();
    const { pages, canvas } = get();
    const page: ProjectPage = { id: createId(), name: `页面 ${pages.length + 1}`, canvas: { ...canvas }, elements: [] };
    set({ pages: [...pages, page] });
    get().switchPage(page.id);
  },
  switchPage: (id) => {
    if (id === get().activePageId || !get().pages.some(page => page.id === id)) return;
    get().autoSave();
    const { pages, activePageId, past, future, pageHistory } = get();
    const page = pages.find(item => item.id === id)!;
    set({
      activePageId: id, canvas: page.canvas, elements: page.elements,
      importedCode: page.imported ?? null, selectedId: null, clipboardId: null,
      runtimePage: page.runtime,
      past: pageHistory[id]?.past ?? [], future: pageHistory[id]?.future ?? [],
      pageHistory: activePageId ? { ...pageHistory, [activePageId]: { past, future } } : pageHistory,
    });
    get().autoSave();
  },
  renamePage: (id, name) => {
    if (!name.trim()) return;
    set(s => ({ pages: s.pages.map(page => page.id === id ? { ...page, name: name.trim() } : page) }));
    get().autoSave();
  },
  projectName: '福利中心页 v2',
  canvas: { ...DEFAULT_CANVAS },
  elements: createSampleElements(),
  selectedId: 'sample-btn',
  past: [],
  future: [],
  clipboardId: null,
  previewMode: false,
  showCodeModal: false,
  currentProjectId: null,
  importedCode: null,
  showImportModal: false,

  setProjectName: (name) => set({ projectName: name }),

  setCanvas: (patch) =>
    set((s) => ({ canvas: { ...s.canvas, ...patch } })),

  setCanvasSize: (w, h) =>
    set((s) => ({ canvas: { ...s.canvas, width: w, height: h } })),

  applyDevicePreset: (index) =>
    set((s) => {
      const preset = DEVICE_PRESETS[index];
      if (!preset) return {};
      return { canvas: { ...s.canvas, width: preset.width, height: preset.height } };
    }),

  toggleLandscape: () =>
    set((s) => ({
      canvas: {
        ...s.canvas,
        landscape: !s.canvas.landscape,
        width: s.canvas.height,
        height: s.canvas.width,
      },
    })),

  setZoom: (scale) => set((s) => ({ canvas: { ...s.canvas, scale } })),

  addImage: (previewUrl, fileName, backgroundMode) => {
    get().pushHistory();
    const el = createDefaultImage(previewUrl, fileName);
    if (backgroundMode) {
      const { canvas } = get();
      const scale = canvas.proportionalScaling && canvas.baseWidth > 0 ? canvas.width / canvas.baseWidth : 1;
      Object.assign(el, { x: 0, y: 0, width: canvas.width / scale, height: canvas.height / scale, resizeMode: backgroundMode, isPageBackground: true });
    }
    set((s) => ({
      elements: (backgroundMode ? [el, ...s.elements.map(item => item.type === 'image' ? { ...item, isPageBackground: false } : item)] : [...s.elements, el]).map((item, i) => ({ ...item, zIndex: i })),
      selectedId: el.id,
    }));
  },

  fitImageToCanvas: (id) => {
    const { canvas, elements } = get();
    const image = elements.find(el => el.id === id);
    if (!image || image.type !== 'image') return;
    get().pushHistory();
    const scale = canvas.proportionalScaling && canvas.baseWidth > 0 ? canvas.width / canvas.baseWidth : 1;
    const background: ImageCanvasElement = {
      ...image, x: 0, y: 0, width: canvas.width / scale, height: canvas.height / scale,
      rotation: 0, borderRadius: 0, resizeMode: 'cover', isPageBackground: true,
    };
    set({ elements: [background, ...elements.filter(el => el.id !== id).map(el => el.type === 'image' ? { ...el, isPageBackground: false } : el)].map((el, zIndex) => ({ ...el, zIndex })) });
  },

  useCurrentAsBaseline: () => {
    const { canvas, elements } = get();
    get().pushHistory();
    const ratio = canvas.proportionalScaling && canvas.baseWidth > 0 ? canvas.width / canvas.baseWidth : 1;
    const dimensions = new Set(['x', 'y', 'width', 'height', 'fontSize', 'lineHeight', 'letterSpacing', 'borderRadius', 'borderWidth', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius', 'shadowOffsetX', 'shadowOffsetY', 'shadowRadius', 'tailSize']);
    set({
      canvas: { ...canvas, baseWidth: canvas.width, baseHeight: canvas.height, proportionalScaling: true },
      elements: elements.map(el => Object.fromEntries(Object.entries(el).map(([key, value]) =>
        [key, dimensions.has(key) && typeof value === 'number' ? value * ratio : value])) as unknown as CanvasElement),
    });
  },

  addButton: () => {
    get().pushHistory();
    const el = createDefaultButton();
    set((s) => ({
      elements: [...s.elements, { ...el, zIndex: s.elements.length }],
      selectedId: el.id,
    }));
  },

  addText: () => {
    get().pushHistory();
    const el = createDefaultText();
    set((s) => ({
      elements: [...s.elements, { ...el, zIndex: s.elements.length }],
      selectedId: el.id,
    }));
  },

  addBubble: () => {
    get().pushHistory();
    const el = createDefaultBubble();
    set((s) => ({
      elements: [...s.elements, { ...el, zIndex: s.elements.length }],
      selectedId: el.id,
    }));
  },

  setBaseWidth: (w) =>
    set((s) => ({
      canvas: { ...s.canvas, baseWidth: Math.max(200, Math.min(2000, Math.round(w))) },
    })),

  toggleProportionalScaling: () =>
    set((s) => ({
      canvas: { ...s.canvas, proportionalScaling: !s.canvas.proportionalScaling },
    })),

  selectElement: (id) => set({ selectedId: id }),

  updateElement: (id, patch) =>
    set((s) => ({
      elements: s.elements.map((e) =>
        e.id === id ? ({ ...e, ...patch } as CanvasElement) : e,
      ),
    })),

  deleteElement: (id) => {
    get().pushHistory();
    set((s) => ({
      elements: s.elements.filter((e) => e.id !== id).map((e, i) => ({ ...e, zIndex: i })),
      selectedId: s.selectedId === id ? null : s.selectedId,
    }));
  },

  duplicateElement: (id) => {
    const el = get().elements.find((e) => e.id === id);
    if (!el) return;
    get().pushHistory();
    const copy = { ...el, id: createId(), x: el.x + 20, y: el.y + 20 } as CanvasElement;
    set((s) => ({
      elements: [...s.elements, { ...copy, zIndex: s.elements.length }],
      selectedId: copy.id,
    }));
  },

  bringToFront: (id) => {
    set((s) => {
      const arr = [...s.elements];
      const idx = arr.findIndex((e) => e.id === id);
      if (idx < 0) return {};
      const [el] = arr.splice(idx, 1);
      arr.push(el);
      return { elements: arr.map((e, i) => ({ ...e, zIndex: i })) };
    });
  },

  sendToBack: (id) => {
    set((s) => {
      const arr = [...s.elements];
      const idx = arr.findIndex((e) => e.id === id);
      if (idx < 0) return {};
      const [el] = arr.splice(idx, 1);
      arr.unshift(el);
      return { elements: arr.map((e, i) => ({ ...e, zIndex: i })) };
    });
  },

  moveLayer: (id, delta) => {
    set((s) => {
      const arr = [...s.elements];
      const idx = arr.findIndex((e) => e.id === id);
      if (idx < 0) return {};
      const target = idx + delta;
      if (target < 0 || target >= arr.length) return {};
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { elements: arr.map((e, i) => ({ ...e, zIndex: i })) };
    });
  },

  toggleLock: (id) =>
    set((s) => ({
      elements: s.elements.map((e) =>
        e.id === id ? { ...e, locked: !e.locked } : e,
      ),
    })),

  toggleHidden: (id) =>
    set((s) => ({
      elements: s.elements.map((e) =>
        e.id === id ? { ...e, hidden: !e.hidden } : e,
      ),
    })),

  renameElement: (id, name) =>
    set((s) => ({
      elements: s.elements.map((e) => (e.id === id ? { ...e, name } : e)),
    })),

  clearCanvas: () => {
    get().pushHistory();
    set({ elements: [], selectedId: null });
  },

  // ---------- 历史 ----------
  pushHistory: () =>
    set((s) => ({
      past: [...s.past.slice(-49), snapshot(s)],
      future: [],
    })),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return {};
      const prev = s.past[s.past.length - 1];
      return {
        past: s.past.slice(0, -1),
        future: [snapshot(s), ...s.future].slice(0, 50),
        canvas: prev.canvas,
        elements: prev.elements,
        selectedId: null,
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return {};
      const next = s.future[0];
      return {
        past: [...s.past, snapshot(s)],
        future: s.future.slice(1),
        canvas: next.canvas,
        elements: next.elements,
        selectedId: null,
      };
    }),

  // ---------- 预览/代码 ----------
  setPreviewMode: (v) => set({ previewMode: v }),
  setShowCodeModal: (v) => set({ showCodeModal: v }),

  // ---------- 代码往返 ----------
  setShowImportModal: (v) => set({ showImportModal: v }),

  importCodeFromSource: (source) => {
    if (!source.trim()) return { ok: false, message: '源码为空' };
    try {
      const result = importCode(source);
      if (result.elements.length === 0) {
        return {
          ok: false,
          message: '没有可导入的元素（需要根容器 View 下的绝对定位子元素）',
        };
      }
      get().pushHistory();
      set({
        elements: result.elements,
        selectedId: null,
        importedCode: {
          source,
          sourceMap: result.sourceMap,
          report: result.report,
        },
        past: [],
        future: [],
      });
      return {
        ok: true,
        message: `已导入 ${result.elements.length} 个元素` +
          (result.report.skipped.length ? `，跳过 ${result.report.skipped.length} 个` : ''),
      };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  },

  clearImportedCode: () => set({ importedCode: null }),

  pasteClipboard: () => {
    const { clipboardId, elements } = get();
    if (!clipboardId) return;
    const el = elements.find((e) => e.id === clipboardId);
    if (!el) return;
    get().pushHistory();
    const copy = { ...el, id: createId(), x: el.x + 20, y: el.y + 20 } as CanvasElement;
    set((s) => ({
      elements: [...s.elements, { ...copy, zIndex: s.elements.length }],
      selectedId: copy.id,
    }));
  },

  // ---------- 项目保存 ----------
  saveProject: () => {
    if (get().currentProjectId) { get().autoSave(); return; }
    const { projectName, canvas, elements, importedCode } = get();
    const data: ProjectData = {
      name: projectName,
      canvas,
      elements,
      version: 1,
      imported: importedCode ?? undefined,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  },

  loadProject: () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return; // 使用内置示例元素
    try {
      const data = JSON.parse(raw) as ProjectData;
      set({
        projectName: data.name,
        canvas: { ...DEFAULT_CANVAS, ...data.canvas },
        elements: data.elements,
        selectedId: null,
        importedCode: data.imported ?? null,
      });
    } catch (e) {
      console.error('loadProject failed', e);
    }
  },

  exportProject: () => {
    if (get().currentProjectId) {
      get().autoSave();
      return useProjectStore.getState().exportProjectData(get().currentProjectId!)!;
    }
    const { projectName, canvas, elements, importedCode } = get();
    return { name: projectName, canvas, elements, version: 1, imported: importedCode ?? undefined };
  },

  importProject: (data) => {
    set({
      projectName: data.name || '导入项目',
      canvas: { ...DEFAULT_CANVAS, ...data.canvas },
      elements: data.elements || [],
      selectedId: null,
      importedCode: data.imported ?? null,
    });
  },

  newProject: () => {
    set({
      projectName: '未命名项目',
      canvas: { ...DEFAULT_CANVAS },
      elements: [],
      selectedId: null,
      past: [],
      future: [],
      importedCode: null,
    });
  },

  // ---------- 按 ID 加载项目 ----------
  loadProjectById: (id) => {
    if (get().currentProjectId && get().currentProjectId !== id) get().autoSave();
    const project = useProjectStore.getState().getProject(id);
    if (!project) return;
    const pages = project.pages?.length ? project.pages : [{
      id: `${id}-page-1`, name: project.pageName || '页面 1',
      canvas: { ...DEFAULT_CANVAS, ...project.canvas }, elements: project.elements, imported: project.imported,
    }];
    const page = pages.find(item => item.id === project.activePageId) ?? pages[0];
    set({
      pages, activePageId: page.id, pageHistory: {}, clipboardId: null,
      runtimePage: page.runtime,
      currentProjectId: id,
      projectName: project.name,
      canvas: { ...DEFAULT_CANVAS, ...page.canvas },
      elements: page.elements.map((e) => ({ ...e })),
      selectedId: null,
      past: [],
      future: [],
      importedCode: page.imported ?? null,
    });
  },

  // ---------- 自动保存到 projectStore ----------
  autoSave: () => {
    const { currentProjectId, canvas, elements, importedCode, activePageId, runtimePage } = get();
    if (!currentProjectId) return;
    const pages = get().pages.map(page => page.id === activePageId
      ? { ...page, canvas, elements, imported: importedCode ?? undefined, runtime: runtimePage } : page);
    set({ pages });
    const first = pages[0];
    useProjectStore.getState().updateProjectData(currentProjectId, first?.canvas ?? canvas, first?.elements ?? elements, first?.imported, pages, activePageId ?? undefined);
  },
}));

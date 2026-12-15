import { validateRuntimeSource } from '../utils/validateRuntimeSource';
import { showToast } from '../components/common/Toast';
import { create } from 'zustand';
import { useEditorStore } from './editorStore';
import { useProjectStore } from './projectStore';
import { prepareRuntimeSource } from '../utils/prepareRuntimeSource';
import { inheritRuntimeAssets } from '../utils/assetInherit';

// ============================================================
// 视图切换 Store
// ============================================================

export type AppView = 'projects' | 'editor' | 'runtime';

interface ViewState {
  view: AppView;
  currentProjectId: string | null;
  /** 运行时预览模式的源码 */
  runtimeSource: string | null;
  runtimeFilename: string;
  runtimeAssetMap: Record<string, string>;

  openProject: (id: string) => void;
  backToProjects: () => void;
  /** 进入运行时预览（Snack 式：代码真实渲染 + 点选调参写回） */
  openRuntime: (source: string, filename?: string) => void;
  backFromRuntime: () => void;
}

export const useViewStore = create<ViewState>((set, get) => ({
  view: 'projects',
  currentProjectId: null,
  runtimeSource: null,
  runtimeFilename: 'Screen.tsx',
  runtimeAssetMap: {},

  openProject: (id) => set({ view: 'editor', currentProjectId: id }),
  backToProjects: () => set({ view: 'projects', currentProjectId: null }),
  openRuntime: (source, filename = 'Screen.tsx') => {
    try {
      source = prepareRuntimeSource(source);
      const editor = useEditorStore.getState();
      validateRuntimeSource(source, { assetMap: editor.runtimePage?.assetMap ?? {}, containerWidth: editor.canvas.width, containerHeight: editor.canvas.height });
    } catch (error) { showToast((error as Error).message); return; }
    let projectId = get().currentProjectId;
    if (!projectId) {
      projectId = useProjectStore.getState().createProject({ name: filename.replace(/\.[^.]+$/, ''), width: 414, height: 760 });
      useEditorStore.getState().loadProjectById(projectId);
    }
    const editor = useEditorStore.getState();
    const previousFilename = editor.runtimePage?.filename;
    // 素材按「素材路径重合」继承，与文件名无关：更新代码（哪怕改了文件名）不会丢已上传的图
    const assetMap = inheritRuntimeAssets(editor.runtimePage?.assetMap, source);
    const kept = Object.keys(assetMap).length;
    // 换了文件名但素材保住了 —— 这种情况以前会整体清空，值得明确告诉用户
    if (kept > 0 && previousFilename && previousFilename !== filename) {
      showToast(`已保留 ${kept} 张已上传素材（按素材路径自动匹配）`);
    }
    editor.setShowImportModal(false);
    const previous = editor.runtimePage;
    const previousVersion = previous && previous.source !== source
      ? { source: previous.source, filename: previous.filename, assetMap: previous.assetMap } : previous?.previousVersion;
    editor.setRuntimePage({ source, filename, assetMap, previousVersion });
    set({ view: 'runtime', currentProjectId: projectId, runtimeSource: source, runtimeFilename: filename, runtimeAssetMap: assetMap });
  },
  backFromRuntime: () => set({ view: 'editor', runtimeSource: null }),
}));

import { create } from 'zustand';
import { persistProjects, readSavedProjects, waitForProjectSave } from './projectPersistence';
import { loadLocalProjects } from './localProjects';
import type {
  BuilderProject,
  CanvasSettings,
  CanvasElement,
  ProjectData,
  CreateProjectOptions,
  ProjectStatus,
  ImportedCodeState,
  ProjectPage,
} from '../types/editor';

// ============================================================
// 项目管理 Store
// ============================================================

const STORAGE_KEY = 'expo-ui-builder:projects';
const LEGACY_KEY = 'expo-ui-builder:project';

// ---------- 默认画布 ----------
const DEFAULT_CANVAS: CanvasSettings = {
  width: 390,
  height: 844,
  backgroundColor: '#F5E6E8',
  scale: 0.75,
  showGrid: false,
  gridSize: 8,
  landscape: false,
  baseWidth: 390,
  proportionalScaling: true,
};

// ---------- ID 生成 ----------
function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- 创建空项目 ----------
function createEmptyProject(opts: CreateProjectOptions): BuilderProject {
  const now = new Date().toISOString();
  const name = opts.name.trim() || '未命名项目';
  return {
    id: createProjectId(),
    name,
    pageName: opts.pageName || name,
    description: opts.description || '',
    createdAt: now,
    updatedAt: now,
    status: 'draft' as ProjectStatus,
    canvas: {
      ...DEFAULT_CANVAS,
      width: opts.width || DEFAULT_CANVAS.width,
      height: opts.height || DEFAULT_CANVAS.height,
      backgroundColor: opts.backgroundColor || DEFAULT_CANVAS.backgroundColor,
    },
    elements: [],
    version: 1,
  };
}

// ---------- localStorage 持久化 ----------
function loadFromStorage(): BuilderProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as BuilderProject[];
    }
  } catch (e) {
    console.error('加载项目列表失败', e);
  }

  // 迁移旧版单项目数据
  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const data = JSON.parse(legacy) as ProjectData;
      const migrated: BuilderProject = {
        id: createProjectId(),
        name: data.name || '迁移项目',
        pageName: data.name || '迁移项目',
        description: '从旧版本迁移的项目',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'draft',
        canvas: data.canvas,
        elements: data.elements,
        version: data.version || 1,
      };
      return [migrated];
    }
  } catch {
    // ignore
  }

  return [];
}

function saveToStorage(projects: BuilderProject[]): void {
  persistProjects(projects);
}

export async function initializeProjects() {
  if (typeof indexedDB === 'undefined') return;
  const saved = await readSavedProjects();
  if (saved !== undefined) {
    useProjectStore.setState({ projects: saved });
  } else {
    persistProjects(useProjectStore.getState().projects);
    await waitForProjectSave();
    // Only remove the old copy once migration has committed successfully.
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_KEY);
  }
  const local = await loadLocalProjects();
  if (import.meta.env.DEV) {
    useProjectStore.setState(state => ({ projects: [...local, ...state.projects.filter(project => !project.id.startsWith('local:'))] }));
  }
}

// ---------- 排序方式 ----------
export type SortMode = 'updated' | 'created' | 'name';

// ============================================================
// Store 接口
// ============================================================
interface ProjectState {
  projects: BuilderProject[];
  searchQuery: string;
  sortMode: SortMode;

  // 查询
  getProject: (id: string) => BuilderProject | undefined;
  getFilteredProjects: () => BuilderProject[];

  // 操作
  setSearchQuery: (q: string) => void;
  setSortMode: (mode: SortMode) => void;

  createProject: (opts: CreateProjectOptions) => string;
  deleteProject: (id: string) => void;
  renameProject: (id: string, name: string) => void;
  duplicateProject: (id: string) => string | null;
  updateProject: (id: string, patch: Partial<BuilderProject>) => void;
  updateProjectData: (id: string, canvas: CanvasSettings, elements: CanvasElement[], imported?: ImportedCodeState, pages?: ProjectPage[], activePageId?: string) => void;
  setProjectStatus: (id: string, status: ProjectStatus) => void;

  // 导入导出
  exportProjectData: (id: string) => ProjectData | null;
  importProjectData: (data: unknown) => string | null;
}

// ============================================================
// Store 实现
// ============================================================
export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: loadFromStorage(),
  searchQuery: '',
  sortMode: 'updated',

  getProject: (id) => get().projects.find((p) => p.id === id),

  getFilteredProjects: () => {
    const { projects, searchQuery, sortMode } = get();
    let list = [...projects];

    // 搜索
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.pageName || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q),
      );
    }

    // 排序
    switch (sortMode) {
      case 'updated':
        list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        break;
      case 'created':
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case 'name':
        list.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
        break;
    }

    return list;
  },

  setSearchQuery: (q) => set({ searchQuery: q }),
  setSortMode: (mode) => set({ sortMode: mode }),

  createProject: (opts) => {
    const project = createEmptyProject(opts);
    set((s) => {
      const next = [project, ...s.projects];
      saveToStorage(next);
      return { projects: next };
    });
    return project.id;
  },

  deleteProject: (id) => {
    set((s) => {
      const next = s.projects.filter((p) => p.id !== id);
      saveToStorage(next);
      return { projects: next };
    });
  },

  renameProject: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((s) => {
      const next = s.projects.map((p) =>
        p.id === id ? { ...p, name: trimmed, updatedAt: new Date().toISOString() } : p,
      );
      saveToStorage(next);
      return { projects: next };
    });
  },

  duplicateProject: (id) => {
    const orig = get().projects.find((p) => p.id === id);
    if (!orig) return null;
    const now = new Date().toISOString();
    const copy: BuilderProject = {
      ...structuredClone(orig),
      id: createProjectId(),
      name: `${orig.name} 副本`,
      pageName: `${orig.pageName} Copy`,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => {
      const next = [copy, ...s.projects];
      saveToStorage(next);
      return { projects: next };
    });
    return copy.id;
  },

  updateProject: (id, patch) => {
    set((s) => {
      const next = s.projects.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p,
      );
      saveToStorage(next);
      return { projects: next };
    });
  },

  updateProjectData: (id, canvas, elements, imported, pages, activePageId) => {
    set((s) => {
      const next = s.projects.map((p) =>
        p.id === id
          ? { ...p, canvas: { ...canvas }, elements: elements.map((e) => ({ ...e })), imported, pages, activePageId, updatedAt: new Date().toISOString() }
          : p,
      );
      saveToStorage(next);
      return { projects: next };
    });
  },

  setProjectStatus: (id, status) => {
    set((s) => {
      const next = s.projects.map((p) =>
        p.id === id ? { ...p, status, updatedAt: new Date().toISOString() } : p,
      );
      saveToStorage(next);
      return { projects: next };
    });
  },

  exportProjectData: (id) => {
    const p = get().projects.find((x) => x.id === id);
    if (!p) return null;
    return {
      assetLibrary: p.assetLibrary,
      name: p.name,
      canvas: p.canvas,
      elements: p.elements,
      version: p.version,
      imported: p.imported,
      pages: p.pages,
      activePageId: p.activePageId,
    } as ProjectData;
  },

  importProjectData: (data) => {
    try {
      const parsed = data as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || !parsed.canvas || !Array.isArray(parsed.elements)) {
        return null;
      }
      const canvas = parsed.canvas as CanvasSettings;
      const elements = parsed.elements as CanvasElement[];
      const name = (typeof parsed.name === 'string' && parsed.name) || '导入项目';
      const now = new Date().toISOString();
      const project: BuilderProject = {
        id: createProjectId(),
        name,
        pageName: name,
        description: '通过 JSON 导入',
        assetLibrary: Array.isArray(parsed.assetLibrary) ? parsed.assetLibrary as BuilderProject['assetLibrary'] : undefined,
        createdAt: now,
        updatedAt: now,
        status: 'draft',
        canvas: { ...DEFAULT_CANVAS, ...canvas },
        elements,
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        imported: parsed.imported as ImportedCodeState | undefined,
        pages: Array.isArray(parsed.pages) && parsed.pages.length ? parsed.pages as ProjectPage[] : undefined,
        activePageId: typeof parsed.activePageId === 'string' ? parsed.activePageId : undefined,
      };
      set((s) => {
        const next = [project, ...s.projects];
        saveToStorage(next);
        return { projects: next };
      });
      return project.id;
    } catch (e) {
      console.error('导入项目失败', e);
      return null;
    }
  },
}));

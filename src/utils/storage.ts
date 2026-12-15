import type { ProjectData } from '../types/editor';

const STORAGE_PREFIX = 'expo-ui-builder:';

/**
 * 保存项目到 localStorage
 */
export function saveProjectToLocal(key: string, data: ProjectData): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data));
  } catch (e) {
    console.error('保存项目失败', e);
  }
}

/**
 * 从 localStorage 读取项目
 */
export function loadProjectFromLocal(key: string): ProjectData | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as ProjectData;
  } catch {
    return null;
  }
}

/**
 * 列出所有已保存的项目名
 */
export function listLocalProjects(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(STORAGE_PREFIX)) {
      keys.push(k.slice(STORAGE_PREFIX.length));
    }
  }
  return keys;
}

/**
 * 删除本地项目
 */
export function removeLocalProject(key: string): void {
  localStorage.removeItem(STORAGE_PREFIX + key);
}

/**
 * 导出项目为 JSON 文件
 */
export function downloadProjectJSON(data: ProjectData, fileName = 'project.json'): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

import type { BuilderProject } from '../types/editor';
import { generateTsx } from '../generators/generateTsx';

const prefix = '/__local-projects';
const tracked = new Map<string, { folder: string; revision: string; snapshot: string }>();

function mapStrings(value: unknown, map: (s: string) => string): unknown {
  if (typeof value === 'string') return map(value);
  if (Array.isArray(value)) return value.map(item => mapStrings(item, map));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, map)]));
  return value;
}

export async function loadLocalProjects(): Promise<BuilderProject[]> {
  if (!import.meta.env.DEV) return [];
  const response = await fetch(`${prefix}/projects`, { cache: 'no-store' });
  // A static preview has no filesystem service.
  if (!response.headers.get('content-type')?.includes('application/json')) return [];
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  tracked.clear();
  return result.map((entry: { folder: string; revision: string; project: BuilderProject }) => {
    const project = mapStrings(entry.project, value => value.startsWith(prefix + '/') ? location.origin + value : value) as BuilderProject;
    tracked.set(project.id, { folder: entry.folder, revision: entry.revision, snapshot: JSON.stringify(project) });
    return project;
  });
}

export async function saveLocalProjects(projects: BuilderProject[]) {
  for (const project of projects) {
    const entry = tracked.get(project.id);
    if (!entry) continue;
    const snapshot = JSON.stringify(project);
    if (snapshot === entry.snapshot) continue;
    const sources: Record<string, string> = {};
    for (const page of project.pages ?? []) {
      sources[page.id] = page.runtime?.source ?? generateTsx(page.elements, {
        embedUploads: true,
        mode: page.canvas.responsiveLayout || page.canvas.proportionalScaling ? 'adaptive' : 'fixed',
        baseWidth: page.canvas.baseWidth || page.canvas.width,
        backgroundColor: page.canvas.backgroundColor,
        responsiveLayout: page.canvas.responsiveLayout,
      });
    }
    const portable = mapStrings(project, value => value.startsWith(location.origin + prefix + '/') ? value.slice(location.origin.length) : value);
    const response = await fetch(`${prefix}/${entry.folder}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': entry.revision },
      body: JSON.stringify({ project: portable, sources }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '本地文件保存失败');
    entry.revision = result.revision;
    entry.snapshot = snapshot;
  }
}

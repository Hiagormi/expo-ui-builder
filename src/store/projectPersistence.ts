import { create } from 'zustand';
import type { BuilderProject } from '../types/editor';
import { saveLocalProjects } from './localProjects';

export const useSaveStatus = create<{ status: 'saved' | 'saving' | 'error'; error: string }>(() => ({ status: 'saved', error: '' }));
let database: Promise<IDBDatabase> | undefined;
let pending: Promise<void> = Promise.resolve();
let revision = 0;

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('expo-ui-builder', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}

export async function readSavedProjects(): Promise<BuilderProject[] | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('projects').objectStore('projects').get('all');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function persistProjects(projects: BuilderProject[]) {
  const current = ++revision;
  useSaveStatus.setState({ status: 'saving', error: '' });
  pending = pending.catch(() => {}).then(async () => {
    await saveLocalProjects(projects);
    // Older environments still get an explicit error if localStorage is full.
    if (typeof indexedDB === 'undefined') {
      localStorage.setItem('expo-ui-builder:projects', JSON.stringify(projects));
      return;
    }
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('projects', 'readwrite');
      transaction.objectStore('projects').put(projects, 'all');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('保存事务中断'));
      transaction.onerror = () => reject(transaction.error);
    });
  });
  void pending.then(() => {
    if (current === revision) useSaveStatus.setState({ status: 'saved', error: '' });
  }, (error: unknown) => {
    if (current === revision) useSaveStatus.setState({ status: 'error', error: String(error) });
  });
}

export function waitForProjectSave() { return pending; }

import assert from 'node:assert/strict';
import { test } from 'node:test';

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
}, configurable: true });
const { useEditorStore: editor } = await import('../src/store/editorStore');
const { useProjectStore: projects } = await import('../src/store/projectStore');
const { waitForProjectSave } = await import('../src/store/projectPersistence');

test('pages isolate edits and history, persist, and survive project export/import', async () => {
  const id = projects.getState().createProject({ name: '产品合集' });
  editor.getState().loadProjectById(id);
  const first = editor.getState().activePageId;
  assert.ok(first, 'a project starts with one page');
  editor.getState().addText();
  const textId = editor.getState().selectedId!;
  editor.getState().updateElement(textId, { text: '第一页' });
  editor.getState().setCanvasSize(414, 896);
  const imported = { source: 'first source', sourceMap: {}, report: { importedCount: 0, skipped: [], requires: [] } };
  editor.setState({ importedCode: imported });
  editor.getState().addPage();
  const second = editor.getState().activePageId;
  assert.notEqual(first, second);
  assert.equal(editor.getState().elements.length, 0);
  assert.equal(editor.getState().importedCode, null);
  editor.getState().addButton();
  editor.getState().setCanvasSize(320, 640);
  editor.getState().switchPage(first!);
  assert.equal(editor.getState().elements[0].id, textId);
  assert.equal(editor.getState().canvas.width, 414);
  assert.deepEqual(editor.getState().importedCode, imported);
  editor.getState().undo();
  assert.equal(editor.getState().elements.length, 0);
  editor.getState().redo();
  editor.getState().switchPage(second!);
  assert.equal(editor.getState().elements[0].type, 'button');
  editor.getState().renamePage(second!, '商城');
  editor.getState().saveProject();
  editor.getState().loadProjectById(id);
  assert.equal(editor.getState().activePageId, second);
  assert.equal(editor.getState().canvas.width, 320);
  const data = projects.getState().exportProjectData(id)!;
  assert.equal(data.pages?.length, 2);
  assert.equal(data.pages?.[1].name, '商城');
  assert.deepEqual(data.pages?.[0].imported, imported);
  await waitForProjectSave();
  assert.equal(JSON.parse(storage.get('expo-ui-builder:projects')!)[0].pages.length, 2);
  const restored = projects.getState().importProjectData(JSON.parse(JSON.stringify(data)))!;
  editor.getState().loadProjectById(restored);
  assert.equal(editor.getState().pages.length, 2);
  assert.equal(editor.getState().elements[0].type, 'button');
  const copy = projects.getState().duplicateProject(id)!;
  assert.equal(projects.getState().getProject(copy)?.pages?.length, 2);
});

test('legacy single-page projects keep their content as the first page', () => {
  const id = projects.getState().importProjectData({
    name: '旧项目', canvas: editor.getState().canvas, elements: [], version: 1,
    imported: { source: 'legacy source', sourceMap: {}, report: { importedCount: 0, skipped: [], requires: [] } },
  })!;
  editor.getState().loadProjectById(id);
  assert.equal(editor.getState().pages.length, 1);
  assert.equal(editor.getState().importedCode?.source, 'legacy source');
  editor.getState().addPage();
  assert.equal(editor.getState().pages.length, 2);
});

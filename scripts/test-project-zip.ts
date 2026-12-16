import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import { buildProjectZip } from '../src/utils/projectZip';
import { unzipSync, strFromU8 } from 'fflate';
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null }, configurable: true });
const { useEditorStore } = await import('../src/store/editorStore');
const state = useEditorStore.getState();
state.addImage('data:image/png;base64,iVBORw0KGgo=', 'same.png');
const img = useEditorStore.getState().elements.at(-1)!;
const canvas = { ...state.canvas, backgroundColor: '#123456' };

test('ZIP contains all pages, collision-free assets, current values and handoff instructions', async () => {
  const elements = [img, { ...img, id: 'second' }];
  const before = JSON.stringify(elements);
  const files = unzipSync(await buildProjectZip({ name: '产品', canvas, elements, version: 1, pages: [
    { id: 'p1', name: '../同名', canvas, elements },
    { id: 'p2', name: '../同名', canvas, elements: [] },
  ] }));
  const codes = Object.keys(files).filter(path => path.endsWith('.tsx'));
  assert.equal(codes.length, 2);
  assert.ok(Object.keys(files).every(path => !path.split('/').includes('..')));
  const code = strFromU8(files[codes[0]]);
  parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  assert.ok(code.includes('#123456'));
  const requires = [...code.matchAll(/require\(["']([^"']+)["']\)/g)];
  assert.equal(requires.length, 2);
  for (const match of requires) {
    const path = decodeURIComponent(new URL(match[1], `https://zip/${codes[0]}`).pathname.slice(1));
    assert.ok(files[path], `asset exists: ${path}`);
    assert.deepEqual([...files[path]], [137,80,78,71,13,10,26,10]);
  }
  assert.ok(Object.keys(files).some(path => path.endsWith('AI接入说明.md')));
  assert.ok(Object.keys(files).some(path => path.endsWith('manifest.json')));
  assert.equal(JSON.stringify(elements), before, 'export must not alter the project');
});

test('button backgrounds are included and hidden missing images are omitted', async () => {
  state.addButton();
  const button = useEditorStore.getState().elements.at(-1)!;
  const elements = [{ ...button, backgroundType: 'image', backgroundImageUrl: 'data:image/png;base64,iVBORw0KGgo=', backgroundAssetName: 'old' }, { ...img, hidden: true, previewUrl: '' }] as typeof state.elements;
  const files = unzipSync(await buildProjectZip({ name: "Bob's UI", canvas, elements, version: 1 }));
  const code = strFromU8(Object.entries(files).find(([name]) => name.endsWith('.tsx'))![1]);
  parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  assert.equal(Object.keys(files).filter(name => name.endsWith('.png')).length, 1);
  assert.ok(!code.includes('const old ='));
});

test('legacy projects export one page; missing images fail explicitly', async () => {
  const project = { name: '旧项目', canvas, elements: [], version: 1 };
  assert.equal(Object.keys(unzipSync(await buildProjectZip(project))).filter(path => path.endsWith('.tsx')).length, 1);
  await assert.rejects(buildProjectZip({ ...project, elements: [{ ...img, previewUrl: '' }] as typeof state.elements }), /图片.*same.png/);
});

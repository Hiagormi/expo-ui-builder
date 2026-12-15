import assert from 'node:assert/strict';
import { test } from 'node:test';
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null }, configurable: true });
const { useEditorStore } = await import('../src/store/editorStore');
import { generateTsx } from '../src/generators/generateTsx';
import { displayElement } from '../src/utils/pageBackground';
import { compileRuntime } from '../src/utils/runtimeCompile';

test('page background stays fitted across aspect ratios and exports responsive dimensions', () => {
  const store = useEditorStore;
  store.setState({ elements: [], canvas: { ...store.getState().canvas, width: 393, height: 873, baseWidth: 390, proportionalScaling: true } });
  store.getState().addImage('data:image/png;base64,AA', 'bg.png');
  store.getState().fitImageToCanvas(store.getState().selectedId!);
  for (const [width, height] of [[320,568], [430,932], [873,393]]) {
    store.getState().setCanvasSize(width, height);
    const { elements, canvas } = store.getState();
    const display = displayElement(elements[0], canvas);
    assert.ok(Math.abs(display.width * width / 390 - width) < 0.001);
    assert.ok(Math.abs(display.height * width / 390 - height) < 0.001);
    const code = generateTsx(elements, { mode: 'adaptive', baseWidth: 390 });
    assert.match(code, /width: '100%'/);
    assert.match(code, /height: '100%'/);
    assert.match(code, /useWindowDimensions\(\)/);
    assert.doesNotThrow(() => compileRuntime(code));
  }
});

test('setting current device as baseline preserves current element size', () => {
  const store = useEditorStore;
  store.setState({ elements: [], canvas: { ...store.getState().canvas, width: 780, height: 1600, baseWidth: 390, proportionalScaling: true } });
  store.getState().addText();
  const before = store.getState().elements[0];
  store.getState().useCurrentAsBaseline();
  assert.equal(store.getState().canvas.baseWidth, 780);
  assert.equal(store.getState().canvas.baseHeight, 1600);
  assert.equal(store.getState().elements[0].width, before.width * 2);
  assert.equal(store.getState().elements[0].x, before.x * 2);
});

test('fit an existing rotated image to the current custom page and undo', () => {
  const store = useEditorStore;
  for (const proportionalScaling of [true, false]) {
    store.setState({ elements: [], canvas: { ...store.getState().canvas, width: 393, height: 873, baseWidth: 390, proportionalScaling } });
    store.getState().addText();
    store.getState().addImage('data:image/png;base64,AA', 'photo.png');
    const id = store.getState().selectedId!;
    store.getState().updateElement(id, { x: 32, y: 60, width: 325, height: 729, rotation: 15 });
    const before = store.getState().elements;
    store.getState().fitImageToCanvas(id);
    const image = store.getState().elements[0];
    const scale = proportionalScaling ? 393 / 390 : 1;
    assert.equal(image.id, id);
    assert.deepEqual([image.x, image.y, image.rotation], [0, 0, 0]);
    assert.ok(Math.abs(image.width * scale - 393) < 0.001);
    assert.ok(Math.abs(image.height * scale - 873) < 0.001);
    assert.equal(image.type === 'image' && image.resizeMode, 'cover');
    store.getState().undo();
    assert.deepEqual(store.getState().elements, before);
  }
});

test('background image fills logical canvas and starts at bottom', () => {
  const store = useEditorStore;
  store.setState({ elements: [], canvas: { ...store.getState().canvas, width: 780, height: 1688, baseWidth: 390, proportionalScaling: true } });
  store.getState().addText();
  store.getState().addImage('data:image/png;base64,AA', 'bg.png', 'repeat');
  const [image, text] = store.getState().elements;
  assert.equal(image.type, 'image');
  assert.equal(text.type, 'text');
  assert.deepEqual([image.x, image.y, image.width, image.height], [0, 0, 390, 844]);
  const code = generateTsx(store.getState().elements, { mode: 'fixed' });
  assert.match(code, /resizeMode="repeat"/);
  assert.ok(code.indexOf('<Image') < code.indexOf('<Text'));
  store.getState().pushHistory();
  store.getState().bringToFront(image.id);
  assert.equal(store.getState().elements.at(-1)?.id, image.id);
  store.getState().undo();
  assert.equal(store.getState().elements[0].id, image.id);
});

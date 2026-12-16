import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import { strFromU8, unzipSync } from 'fflate';
import { generateTsx } from '../src/generators/generateTsx';
import { buildProjectZip } from '../src/utils/projectZip';
import { importCode } from '../src/utils/codeImport';
import { writeBackCode } from '../src/utils/codeWriteback';
import type { CanvasElement, ImageCanvasElement, ButtonCanvasElement } from '../src/types/editor';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null }, configurable: true });
const { useEditorStore: store } = await import('../src/store/editorStore');
const state = store.getState();
state.addButton();
const button = store.getState().elements.at(-1) as ButtonCanvasElement;
const png = 'data:image/png;base64,iVBORw0KGgo=';
function photo(name: string) {
  state.addImage(png, name);
  return store.getState().elements.at(-1) as ImageCanvasElement;
}
const syntax = (code: string) => parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
const layout = { backgroundIds: [], surfaceIds: [], footerIds: [button.id] };
const canvas = { ...state.canvas, responsiveLayout: layout };

test('uploaded filenames and editable names cannot break TSX or shadow screen locals', () => {
  const names = ['123.png', '2026 cover.png', 'hero.v2.png', 'photo (1).png', "O'Brien.png", 'class.png', 'styles.png', 'width.png', 's.png', '封面.png'];
  const images = names.map(photo);
  images.push({ ...photo('edit.png'), assetName: 'Image' });
  for (const mode of ['fixed', 'adaptive'] as const) {
    const code = generateTsx(images, { mode });
    syntax(code);
    const parsed = importCode(code);
    assert.deepEqual(parsed.report.requires.map(ref => ref.path), images.map(img => img.requirePath));
    assert.ok(parsed.report.requires.every(ref => !['Image', 'styles', 'width', 's'].includes(ref.varName)));
  }
});

test('literal text edits round trip without flattening dynamic expressions', () => {
  const src = source("fontSize:16,color:'#334455'", line + '<Text style={styles.title}>{getTitle()}</Text>');
  const changed = '  A "B" {x} & <C>\n第二行  ';
  const result = write(src, ([first, second]) => {
    if (first.type === 'text') first.text = changed;
    if (second.type === 'text') second.text = 'must not replace code';
  });
  syntax(result.code);
  assert.match(result.code, /\{getTitle\(\)\}/);
  const [first] = importCode(result.code).elements;
  assert.equal(first.type === 'text' && first.text, changed);
});

test('generated text is vertically centered and preserves typography and line caps when reimported', () => {
  state.addText();
  const text = { ...store.getState().elements.at(-1)!, zIndex: 0, height: 80, lineHeight: 22, numberOfLines: 2, text: 'A\n  B', fontFamily: 'Test Face' };
  const code = generateTsx([text, button], { mode: 'adaptive' });
  const [copy] = importCode(code).elements;
  assert.ok(copy?.type === 'text');
  assert.deepEqual([copy.text, copy.numberOfLines, copy.fontFamily, copy.lineHeight], ['A\n  B', 2, 'Test Face', 22]);
  assert.match(code, /<View[^>]*>\s*<Text\b[^>]*numberOfLines=\{2\}/);
  const update = write(code, ([el]) => { if (el.type === 'text') { el.fontSize = 34; el.x = 106; } });
  assert.match(update.code, /fontSize: s\(34\)/);
  assert.match(update.code, /left: s\(106\)/);
});

test('only numeric scaling literals are writable, arbitrary calls are untouched', () => {
  const code = source('opacity:getOpacity(0.5),fontSize:s(14, 2)', line + '<View/>');
  const result = write(code, els => {
    const first = els[0];
    first.opacity = 0.3;
    if (first.type === 'text') first.fontSize = 21;
  });
  assert.equal(result.code, code);
});

test('JSX source in ZIP remains JavaScript and image imports have TS declarations', async () => {
  const source = "import img from './img.png'; export default function Picture({size}){ return <Image source={img} style={{width:size}}/> }";
  const pages = ['Card.jsx', 'Graphic.tsx'].map(filename => ({
    id: filename, name: filename, elements: [], canvas, runtime: { filename, source, assetMap: { './img.png': png } },
  }));
  const files = unzipSync(await buildProjectZip({ name: 'app', canvas, version: 1, elements: [], pages }));
  assert.ok(Object.keys(files).some(key => key.endsWith('.jsx')));
  assert.ok(Object.keys(files).some(key => key.endsWith('.d.ts') && strFromU8(files[key]).includes('*.png')));
});

test('colliding image identifiers resolve to their own file including button backgrounds', () => {
  const images = ['a-b.png', 'a b.png', 'hero.png', 'hero.jpg'].map(photo);
  const bg = { ...button, zIndex: 100, backgroundType: 'image' as const, backgroundAssetName: 'hero', backgroundRequirePath: '../assets/banner.png' };
  const code = generateTsx([...images, bg]);
  syntax(code);
  const parsed = importCode(code);
  assert.deepEqual(parsed.report.requires.map(ref => ref.path), [...images.map(i => i.requirePath), '../assets/banner.png']);
  const sources = [...code.matchAll(/source=\{(\w+)\}/g)].map(m => m[1]);
  const bindings = new Map(parsed.report.requires.map(ref => [ref.varName, ref.path]));
  assert.deepEqual(sources.map(id => bindings.get(id)), [...images.map(i => i.requirePath), '../assets/banner.png']);
});

test('two distinct uploads with the same path must not silently share an image', () => {
  const a = photo('same.png');
  const b = { ...photo('same.png'), previewUrl: 'data:image/png;base64,AQID' };
  const code = generateTsx([a, b]);
  assert.ok(code.includes(b.previewUrl) || code.includes('same_2.png'));
});

test('single TSX omits hidden layers and their dependencies just like ZIP', () => {
  const code = generateTsx([{ ...photo('private.png'), hidden: true }, { ...button, hidden: true, text: 'Internal' }]);
  assert.doesNotMatch(code, /private\.png|Internal|Pressable/);
});

test('external project IDs produce distinct styles and event handlers', () => {
  const ids = ['123', '中文', 'a-b', 'ab', 'OK', 'oK', 'container', 'abText', 'abPressed'];
  const code = generateTsx(ids.map(id => ({ ...button, id, text: id })));
  syntax(code);
  const handlers = [...code.matchAll(/onPress=\{(\w+)\}/g)].map(m => m[1]);
  assert.equal(new Set(handlers).size, ids.length);
  const keys = [...code.matchAll(/^\s+(\w+): \{$/gm)].map(m => m[1]);
  assert.equal(new Set(keys).size, keys.length);
});

test('pressed feedback retains rotation and cannot reveal a transparent button', () => {
  const code = generateTsx([{ ...button, rotation: 22, opacity: 0 }]);
  const pressed = code.slice(code.lastIndexOf('Pressed: {'));
  assert.match(pressed, /rotate: '22deg'/);
  assert.match(pressed, /opacity: 0,/);
});

test('free-form font weights generate supported native literals', () => {
  for (const [input, weight] of [['650', '700'], ['Bold', 'bold'], ['', '400'], ["don't", '400']]) {
    const code = generateTsx([{ ...button, fontWeight: input }]);
    syntax(code);
    assert.equal(importCode(code).elements[0].type, 'button');
    const [el] = importCode(code).elements;
    assert.equal(el.type === 'button' && el.fontWeight, weight);
  }
});

test('a quoted external ID is safe in responsive SVG and row keys', () => {
  const el = { ...button, shape: 'ticket' as const, id: '票"号 1' };
  syntax(generateTsx([el], { mode: 'adaptive', responsiveLayout: layout }));
});

test('static import preserves inline image paths and button image bindings', () => {
  const src = source('borderRadius:0', '<Image source={require("../assets/cover.png")} style={styles.title}/>');
  const [picture] = importCode(src).elements;
  assert.equal(picture.type === 'image' && picture.requirePath, '../assets/cover.png');
  const [copy] = importCode(generateTsx([{ ...button, backgroundType: 'image', backgroundAssetName: 'card', backgroundRequirePath: '../assets/card.png' }])).elements;
  assert.ok(copy.type === 'button');
  assert.equal(copy.backgroundType, 'image');
  assert.equal(copy.backgroundRequirePath, '../assets/card.png');
});

test('responsive ZIP keeps scrolling and footers when the editor scaling switch is off', async () => {
  const files = unzipSync(await buildProjectZip({ name: 'demo', canvas: { ...canvas, proportionalScaling: false }, version: 1, elements: [button] }));
  const code = strFromU8(Object.entries(files).find(([key]) => key.endsWith('.tsx'))![1]);
  syntax(code);
  assert.match(code, /responsive-scroll/);
  assert.match(code, /responsive-footer/);
});

test('shaped footer buttons use row-relative coordinates', () => {
  for (const shape of ['ticket', 'chamfer'] as const) {
    const code = generateTsx([{ ...button, shape, y: 722 }], { mode: 'adaptive', responsiveLayout: layout });
    syntax(code);
    const pressable = code.slice(code.indexOf('<Pressable'), code.indexOf('<Svg '));
    assert.match(pressable, /top: s\(0\)/);
  }
});

test('responsive full-screen backgrounds retain opacity', () => {
  const bg = { ...photo('back.png'), opacity: 0.35, isPageBackground: true };
  const code = generateTsx([bg], { mode: 'adaptive', responsiveLayout: { ...layout, backgroundIds: [bg.id] } });
  assert.match(code.slice(code.indexOf('<Image'), code.indexOf('/>', code.indexOf('<Image'))), /opacity: 0.35|styles\./);
});

const source = (style: string, content: string) =>
  "import {View,Text,Pressable,StyleSheet} from 'react-native';\n" +
  'export default function Demo(){return <View style={styles.container}>' + content + '</View>}\n' +
  "const styles=StyleSheet.create({container:{flex:1},title:{position:'absolute',left:5,top:10,width:120,height:32," + style + '}})';
const line = '<Text style={styles.title}>示例</Text>';
function write(code: string, edit: (els: CanvasElement[]) => void) {
  const data = importCode(code);
  edit(data.elements);
  return writeBackCode({ source: code, sourceMap: data.sourceMap, report: data.report }, data.elements);
}

test('identical edits to a shared style produce one intact patch', () => {
  const src = source("color:'#FFF'", line + line);
  const result = write(src, els => { for (const el of els) if (el.type === 'text') el.color = '#112233'; });
  syntax(result.code);
  assert.equal(result.patchCount, 1);
  assert.equal(result.code, src.replace('#FFF', '#112233'));
});

test('divergent values of the same shared style cannot corrupt the source', () => {
  const src = source("color:'#FFF'", line + line);
  assert.throws(() => write(src, ([a, b]) => { a.x = 128; b.x = 999; }), /共用|共享/);
  assert.throws(() => write(src, ([a]) => { a.x = 128; }), /共用|共享/);
});

test('unmodified source preserves precision, quote style and spacing', () => {
  const src = source('color:"#123456",opacity:0.875', line + '<View/>');
  const result = write(src, () => {});
  assert.equal(result.patchCount, 0);
  assert.equal(result.code, src);
});

test('writing a weight respects numeric props and all text-bearing layers', () => {
  const src = source('fontWeight:500', line);
  const output = write(src, ([el]) => { if (el.type === 'text') el.fontWeight = '650'; });
  assert.equal(output.code, src.replace('fontWeight:500', 'fontWeight:700'));
  state.addBubble();
  const bubble = store.getState().elements.at(-1)!;
  const code = generateTsx([bubble]);
  const changed = write(code, ([el]) => {
    if (el.type === 'bubble') { el.fontWeight = '700'; el.textAlign = 'right'; }
  });
  assert.equal(changed.patchCount, 2);
  assert.match(changed.code, /fontWeight: '700'/);
  assert.match(changed.code, /textAlign: 'right'/);
});

test('resetting borders and radii to zero is written back', () => {
  const src = source('borderRadius:12,borderWidth:2', '<Pressable style={styles.title}><Text>确定</Text></Pressable><View/>');
  const result = write(src, ([el]) => { if (el.type === 'button') el.borderWidth = el.borderRadius = 0; });
  assert.equal(result.code, src.replace('borderRadius:12,borderWidth:2', 'borderRadius:0,borderWidth:0'));
});

test('static import supports a single layer and the editor’s own scaled buttons and images', () => {
  const picture = { ...photo('cover.png'), resizeMode: 'cover' as const };
  assert.equal(importCode(generateTsx([button])).elements.length, 1);
  for (const mode of ['fixed', 'adaptive'] as const) {
    const code = generateTsx([button, picture], { mode });
    const els = importCode(code).elements;
    assert.deepEqual(els.map(el => el.type), ['button', 'image']);
    assert.equal(els[1].type === 'image' && els[1].resizeMode, 'cover');
    const changed = write(code, ([btn]) => { btn.width = 208; }).code;
    syntax(changed);
    assert.equal(importCode(changed).elements[0].width, 208);
    if (mode === 'adaptive') assert.match(changed, /width: s\(208\)/);
  }
});

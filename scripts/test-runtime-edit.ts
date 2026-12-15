import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileRuntime } from '../src/utils/runtimeCompile';
import { setElementStyle, setElementText } from '../src/utils/runtimeEdit';

test('adds missing position to selected element without changing shared styles', () => {
  const source = `const styles = {photo: {width: 20}}; export default () => <View><Image style={styles.photo}/><Image style={styles.photo}/></View>`;
  const image = compileRuntime(source).elements[1];
  const edited = setElementStyle(source, image, 'left', 25);
  assert.ok(edited.includes('style={[styles.photo, { left: 25 }]}'));
  assert.ok(edited.includes('<Image style={styles.photo}/>'));
  assert.doesNotThrow(() => compileRuntime(edited));
});

test('adds style to self-closing tag and updates inserted position without stacking overrides', () => {
  const source = 'export default () => <Image />';
  let edited = setElementStyle(source, compileRuntime(source).elements[0], 'top', -8);
  edited = setElementStyle(edited, compileRuntime(edited).elements[0], 'top', 16);
  assert.equal((edited.match(/top:/g) || []).length, 1);
  assert.ok(edited.includes('top: 16'));
});

test('preserves scale wrapper, comments and later style precedence', () => {
  const source = 'export default () => <Image style={[{ left: s(5) /* keep */ }, styles.final]} />';
  const edited = setElementStyle(source, compileRuntime(source).elements[0], 'left', 30);
  assert.ok(edited.includes('left: s(5) /* keep */'));
  assert.ok(edited.includes('styles.final, { left: 30 }'));
  const inline = 'export default () => <Image style={{left: s(5)}} />';
  assert.ok(setElementStyle(inline, compileRuntime(inline).elements[0], 'left', 9).includes('s(9)'));
});

test('edits literal text safely including JSX delimiters and newlines', () => {
  const source = 'export default () => <Text>原有文字</Text>';
  const edited = setElementText(source, compileRuntime(source).elements[0], '新文案 < & { "\n下一行');
  const result = compileRuntime(edited);
  assert.equal(result.elements[0].text?.value, '新文案 < & { "\n下一行');
});

test('does not overwrite dynamic text or nested elements', () => {
  for (const children of ['{title}', '你好<Text>世界</Text>']) {
    const source = `export default () => <Text>${children}</Text>`;
    assert.throws(() => setElementText(source, compileRuntime(source).elements[0], '替换'));
  }
});

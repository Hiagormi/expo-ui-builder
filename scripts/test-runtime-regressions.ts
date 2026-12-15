import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileRuntime, applyRtPatches, numReplacement } from '../src/utils/runtimeCompile';

test('JSX image imports appear in the asset panel', () => {
  const result = compileRuntime("import logo from './assets/logo.png'; import {Image} from 'react-native'; export default () => <Image source={logo} style={{width: 9, height: 80}} />;");
  assert.deepEqual(result.assets, ['./assets/logo.png']);
});

test('simultaneous dimensions preserve source offsets and scale wrappers', () => {
  const source = "import {Image, StyleSheet} from 'react-native'; const s = n => n * 2; const styles = StyleSheet.create({photo: {width: s(9), height: s(80)}}); export default () => <Image style={styles.photo}/>;";
  const result = compileRuntime(source);
  const patched = applyRtPatches(source, result.styleNums.map(n => ({...n, text: numReplacement(source.slice(n.start, n.end), n.prop === 'width' ? 120 : 160)})));
  assert.equal(patched, source.replace('s(9)', 's(120)').replace('s(80)', 's(160)'));
  assert.doesNotThrow(() => compileRuntime(patched));
});

test('multi-argument function calls are not editable scalar dimensions', () => {
  const result = compileRuntime('export default () => <Image style={{width: fn(10, 20), height: 30}}/>;');
  assert.equal(result.elements[0].nums.some(n => n.prop === 'width'), false);
});

test('numeric replacement preserves scaling whitespace and decimal literals', () => {
  assert.equal(numReplacement('s( .5 )', 1.5), 's( 1.5 )');
});

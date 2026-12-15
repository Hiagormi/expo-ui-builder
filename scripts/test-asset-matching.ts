import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchAssetFiles } from '../src/utils/assetMatching';

test('matches filename including extension and ignores unrelated files', () => {
  const files = [{name: 'moon.png'}, {name: 'bg.jpg'}, {name: 'unused.png'}];
  const result = matchAssetFiles(['./assets/moon.png', '../assets/bg.jpg'], files);
  assert.deepEqual(result.matches.map(m => [m.path, m.file.name]), [['./assets/moon.png', 'moon.png'], ['../assets/bg.jpg', 'bg.jpg']]);
  assert.deepEqual(result.unmatched, ['unused.png']);
});
test('does not guess between same-name paths or duplicate uploaded files', () => {
  assert.equal(matchAssetFiles(['./a/icon.png', './b/icon.png'], [{name: 'icon.png'}]).matches.length, 0);
  assert.equal(matchAssetFiles(['./a/icon.png'], [{name: 'icon.png'}, {name: 'icon.png'}]).matches.length, 0);
});
test('matching is case-sensitive and respects extensions', () => {
  assert.equal(matchAssetFiles(['./a/icon.png'], [{name: 'Icon.png'}, {name: 'icon.jpg'}]).matches.length, 0);
});

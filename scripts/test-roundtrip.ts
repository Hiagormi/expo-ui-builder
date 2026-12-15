// 往返测试：导入 → 模拟修改 → 写回 → 校验补丁
// 用 tsx 直接跑：npx tsx scripts/test-roundtrip.ts
import { importCode } from '../src/utils/codeImport';
import { writeBackCode } from '../src/utils/codeWriteback';
import type { CanvasElement } from '../src/types/editor';

const SOURCE = `import * as React from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';

const giftIllustration = require('../assets/gift-illustration.png');

export default function GeneratedScreen() {
  const handleSampleBtnPress = () => {
    // TODO: 按钮点击事件
  };

  return (
    <View style={styles.container}>
      <Image
        source={giftIllustration}
        resizeMode="contain"
        style={styles.giftIllustration}
      />
      <Text style={styles.title}>福利中心</Text>
      <View style={styles.tipBox}>
        <Text style={styles.tipBoxText}>每天登录领奖励</Text>
      </View>
      <Pressable onPress={handleSampleBtnPress} style={styles.sampleBtn}>
        <Text style={styles.sampleBtnText}>立即领取</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  giftIllustration: {
    position: 'absolute',
    left: 135,
    top: 100,
    width: 120,
    height: 120,
    opacity: 1,
    borderRadius: 12,
  },
  title: {
    position: 'absolute',
    left: 96,
    top: 250,
    width: 200,
    height: 38,
    opacity: 1,
    color: '#2A2620',
    fontSize: 28,
    fontWeight: '700',
  },
  tipBox: {
    position: 'absolute',
    left: 60,
    top: 298,
    width: 270,
    height: 40,
    opacity: 1,
    backgroundColor: '#FFF3D6',
    borderRadius: 10,
  },
  tipBoxText: {
    color: '#6B6558',
    fontSize: 14,
    textAlign: 'center',
  },
  sampleBtn: {
    position: 'absolute',
    left: 120,
    top: 420,
    width: 150,
    height: 52,
    opacity: 1,
    backgroundColor: '#9A6DEB',
    borderRadius: 26,
  },
  sampleBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
`;

// 1. 导入
const result = importCode(SOURCE);
console.log('导入元素数:', result.elements.length);
console.log('报告:', JSON.stringify(result.report, null, 2));

// 2. 模拟用户在画布上调整
const elements = result.elements.map((el) => {
  const e = { ...el } as CanvasElement;
  if (e.name === 'giftIllustration') {
    // 素材变大：120x120 → 180x200，位置挪动
    e.width = 180; e.height = 200; e.x = 105; e.y = 80;
  }
  if (e.type === 'text' && (e as any).text === '福利中心') {
    (e as any).fontSize = 32;
    (e as any).color = '#111111';
  }
  if (e.type === 'button') {
    const b = e as any;
    b.width = 200; b.x = 95;
    b.textColor = '#FFEEAA';
  }
  return e;
});

// 3. 写回
const imported = {
  source: SOURCE,
  sourceMap: result.sourceMap,
  report: result.report,
};
const wb = writeBackCode(imported, elements);
console.log('\n写回补丁数:', wb.patchCount);

// 4. 校验关键数值
const checks: [string, boolean][] = [
  ['图片 width 120→180', wb.code.includes('width: 180,')],
  ['图片 height 120→200', wb.code.includes('height: 200,')],
  ['图片 left 135→105', wb.code.includes('left: 105,')],
  ['图片 top 100→80', wb.code.includes('top: 80,')],
  ['标题 fontSize 28→32', wb.code.includes('fontSize: 32,')],
  ["标题颜色变 #111111", wb.code.includes(`color: '#111111',`)],
  ['按钮 width 150→200', wb.code.includes('width: 200,')],
  ['按钮 left 120→95', wb.code.includes('left: 95,')],
  ["按钮文字颜色", wb.code.includes(`color: '#FFEEAA',`)],
  ['未改动值保留 tipBox left 60', wb.code.includes('left: 60,')],
  ['imports 原样保留', wb.code.includes("import { View, Text, Image, Pressable, StyleSheet } from 'react-native';")],
  ['事件函数保留', wb.code.includes('const handleSampleBtnPress = () => {')],
  ['require 保留', wb.code.includes("require('../assets/gift-illustration.png')")],
  ['JSX 结构保留', wb.code.includes('onPress={handleSampleBtnPress}')],
];

let fail = 0;
for (const [name, ok] of checks) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + name);
  if (!ok) fail++;
}
console.log(fail === 0 ? '\n全部通过 ✓' : `\n${fail} 项失败 ✗`);
process.exit(fail === 0 ? 0 : 1);

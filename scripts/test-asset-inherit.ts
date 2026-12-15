// 自测：更新代码（重新导入）时已上传素材的继承策略
// 场景 1 框架不变只改一部分 → 素材路径完全重合 → 全部保留
// 场景 2 改了文件名 + 新增一张图 → 保留旧的，新图待匹配
// 场景 3 换了另一个项目（路径完全不重合）→ 清空，避免错配
// 场景 4 新代码不需要素材 → 原样保留
import { inheritRuntimeAssets } from '../src/utils/assetInherit';

let failed = 0;
function check(name: string, ok: boolean, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failed++;
}

const OLD = {
  '../assets/corner-tl.png': 'data:image/png;base64,AAA',
  '../assets/corner-tr.png': 'data:image/png;base64,BBB',
  '../assets/avatar.png': 'data:image/png;base64,CCC',
};

// ---------- 场景 1：同一份代码改了两个数字 ----------
const src1 = `
import { View, Image } from 'react-native';
export default function A() {
  return <View>
    <Image source={require('../assets/corner-tl.png')} />
    <Image source={require('../assets/corner-tr.png')} />
    <Image source={require('../assets/avatar.png')} />
  </View>;
}
`;
const r1 = inheritRuntimeAssets(OLD, src1);
check('1 框架不变 → 3 张素材全保留', Object.keys(r1).length === 3, JSON.stringify(Object.keys(r1)));

// ---------- 场景 2：改了文件名 + 新增一张图（旧路径都在） ----------
const src2 = `
import { View, Image } from 'react-native';
export default function A() {
  return <View>
    <Image source={require('../assets/corner-tl.png')} />
    <Image source={require('../assets/corner-tr.png')} />
    <Image source={require('../assets/avatar.png')} />
    <Image source={require('../assets/banner.png')} />
  </View>;
}
`;
const r2 = inheritRuntimeAssets(OLD, src2);
check('2 新增素材 → 旧 3 张仍在，新图不预填',
  Object.keys(r2).length === 3 && r2['../assets/corner-tl.png'] === 'data:image/png;base64,AAA' && !r2['../assets/banner.png'],
  JSON.stringify(Object.keys(r2)));

// ---------- 场景 2b：新代码少引用一张（那张也不能丢，素材库里还能拖回） ----------
const src2b = `
import { View, Image } from 'react-native';
export default function A() {
  return <View>
    <Image source={require('../assets/corner-tl.png')} />
  </View>;
}
`;
const r2b = inheritRuntimeAssets(OLD, src2b);
check('2b 新代码少引用 → 仍保留整份（可在素材库拖回）', Object.keys(r2b).length === 3, JSON.stringify(Object.keys(r2b)));

// ---------- 场景 3：换成完全无关的另一个项目 ----------
const src3 = `
import { View, Image } from 'react-native';
export default function B() {
  return <View>
    <Image source={require('./img/logo.png')} />
    <Image source={require('./img/hero.jpg')} />
  </View>;
}
`;
const r3 = inheritRuntimeAssets(OLD, src3);
check('3 换了项目 → 清空，避免错配', Object.keys(r3).length === 0, JSON.stringify(Object.keys(r3)));

// ---------- 场景 4：新代码不需要任何素材 ----------
const src4 = `
import { View, Text } from 'react-native';
export default function C() { return <View><Text>hi</Text></View>; }
`;
const r4 = inheritRuntimeAssets(OLD, src4);
check('4 新代码无素材 → 原样保留', Object.keys(r4).length === 3, JSON.stringify(Object.keys(r4)));

// ---------- 场景 5：首次导入（无历史） ----------
check('5 首次导入 → 空', Object.keys(inheritRuntimeAssets(undefined, src1)).length === 0);

// ---------- 场景 6：语法错误的源码不该丢素材 ----------
const r6 = inheritRuntimeAssets(OLD, 'this is not ((( valid jsx');
check('6 源码语法错误 → 保守保留', Object.keys(r6).length === 3, JSON.stringify(Object.keys(r6)));

console.log(failed === 0 ? '\n全部通过' : `\n${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);

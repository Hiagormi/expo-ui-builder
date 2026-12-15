// ============================================================
// 运行时转译器（Snack 思路）：浏览器内把用户 TSX 转成可执行 JS
// - @babel/standalone 转译（typescript + react + CJS）
// - 自定义插件给每个 JSX 元素注入 data-rt-id，供点击选中溯源
// - 提取所有可调数字（inline style 的 s(N)/N、StyleSheet.create 的 N）
//   及其源码字符区间，供拖拽调参后写回
// ============================================================

import * as Babel from '@babel/standalone';
import { parse } from '@babel/parser';
import type * as BabelTypes from '@babel/types';

// ---------- 类型 ----------

/** 一个可调数字（inline style 内） */
export interface RtNum {
  /** 所属元素 rtId */
  rtId: string;
  /** 属性名 width/height/fontSize/marginLeft... */
  prop: string;
  /** 数字值 */
  value: number;
  /** 源码区间（覆盖整个字面量或 s() 调用） */
  start: number;
  end: number;
  /** 原始文本，如 "s(78)" / "78" / "s(-55)" */
  oldText: string;
}

/** StyleSheet.create 条目里的可调数字 */
export interface StyleNum {
  styleKey: string;
  prop: string;
  value: number;
  start: number;
  end: number;
}

/** 元素信息（供点选后展示） */
export interface RtElementInfo {
  rtId: string;
  openingStart: number;
  sourceLine: number;
  text?: { start: number; end: number; value: string };
  /** 标签名 Image/Text/View/Pressable... */
  tag: string;
  /** style 引用的样式名列表（style={[styles.x, ...]}） */
  styleKeys: string[];
  /** inline style 可调数字 */
  nums: RtNum[];
}

export interface CompileResult {
  /** 转译后的可执行 JS（CommonJS，带 data-rt-id 注入） */
  code: string;
  elements: RtElementInfo[];
  styleNums: StyleNum[];
  /** require 的图片资源路径 */
  assets: string[];
}

// 注入目标标签：可点选溯源的组件
const TRACKED_TAGS = new Set([
  'View', 'Text', 'TextInput', 'Image', 'Pressable', 'ScrollView', 'ImageBackground',
  'LinearGradient', 'TouchableOpacity', 'TouchableHighlight',
  'Svg', 'Rect', 'Circle', 'Stop', 'Defs', 'RadialGradient', 'LinearGradient as _lg',
]);

// 数值型样式属性（允许调参的属性）
const NUMERIC_PROPS = new Set([
  'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'padding', 'margin',
  'fontSize', 'lineHeight', 'letterSpacing',
  'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal', 'paddingVertical',
  'top', 'left', 'right', 'bottom',
  'borderRadius', 'borderWidth',
  'gap', 'rowGap', 'columnGap',
]);

// ---------- 转译 ----------

export function compileRuntime(source: string): CompileResult {
  const elements: RtElementInfo[] = [];
  const styleNums: StyleNum[] = [];
  const assets: string[] = [];
  let rtSeq = 0;

  // 插件：注入 data-rt-id + 收集区间
  const rtPlugin = ({ types: t }: { types: typeof BabelTypes }) => {
    return {
      visitor: {
        JSXOpeningElement(path: any) {
          const node: BabelTypes.JSXOpeningElement = path.node;
          const rawName = node.name.type === 'JSXIdentifier' ? node.name.name : '';
          const name = rawName === '__BuilderAssetImage' ? 'Image' : rawName;
          if (!name || !TRACKED_TAGS.has(name)) return;

          const rtId = String(++rtSeq);
          const info: RtElementInfo = { rtId, tag: name, styleKeys: [], nums: [], openingStart: node.start!, sourceLine: node.loc?.start.line || 1 };
          if (name === 'Text' && path.parent.type === 'JSXElement' && path.parent.closingElement) {
            const parent = path.parent as BabelTypes.JSXElement;
            const children = t.react.buildChildren(parent);
            if (children.every(child => child.type === 'StringLiteral')) {
              info.text = {
                start: node.end!, end: parent.closingElement!.start!,
                value: children.map(child => (child as BabelTypes.StringLiteral).value).join(''),
              };
            }
          }

          // 遍历 style 属性，提取可调数字
          for (const attr of node.attributes) {
            if (attr.type !== 'JSXAttribute') continue;
            const attrName = attr.name && (attr.name as any).name;

            // source={ASSETS.xxx} 不在此处理（assets 在下方 require 收集）

            if (attrName !== 'style') continue;
            const v = attr.value;
            if (!v || v.type !== 'JSXExpressionContainer') continue;
            collectStyleExpression(v.expression, info);
          }

          // 注入 data-rt-id（放最前，DOM 上可见）
          node.attributes.unshift(
            t.jSXAttribute(
              t.jSXIdentifier('data-rt-id'),
              t.stringLiteral(rtId),
            ),
          );
          // React Native Web 过滤未知属性，使用 dataSet 将选中标记传给 DOM。
          if (['View', 'Text', 'TextInput', 'Image', 'Pressable', 'ScrollView', 'ImageBackground',
            'LinearGradient', 'TouchableOpacity', 'TouchableHighlight'].includes(name)) {
            const datasetIndex = node.attributes.findIndex(attr =>
              attr.type === 'JSXAttribute' && attr.name.type === 'JSXIdentifier' && attr.name.name === 'dataSet');
            const dataset = datasetIndex >= 0 ? node.attributes[datasetIndex] as BabelTypes.JSXAttribute : null;
            const existing = dataset?.value?.type === 'JSXExpressionContainer' ? dataset.value.expression : null;
            if (datasetIndex >= 0) node.attributes.splice(datasetIndex, 1);
            node.attributes.push(t.jSXAttribute(t.jSXIdentifier('dataSet'), t.jSXExpressionContainer(
              t.objectExpression([
                ...(existing && existing.type !== 'JSXEmptyExpression' ? [t.spreadElement(existing)] : []),
                t.objectProperty(t.stringLiteral('rt-id'), t.stringLiteral(rtId)),
                ...(info.styleKeys.some(key => /\.corner(TL|TR|BL|BR)$/.test(key)) ? [t.objectProperty(t.stringLiteral('rt-corner'), t.stringLiteral(info.styleKeys.find(key => /\.corner(TL|TR|BL|BR)$/.test(key))!))] : []),
              ]),
            )));
          }
          elements.push(info);
        },
      },
    };
  };

  // 收集样式表达式中的数字与样式名引用
  function collectStyleExpression(expr: BabelTypes.Node, info: RtElementInfo) {
    if (expr.type === 'ObjectExpression') {
      collectStyleObject(expr as BabelTypes.ObjectExpression, info);
    } else if (expr.type === 'ArrayExpression') {
      for (const el of (expr as BabelTypes.ArrayExpression).elements) {
        if (!el) continue;
        if (el.type === 'ArrayExpression') {
          collectStyleExpression(el, info);
        } else if (el.type === 'ObjectExpression') {
          collectStyleObject(el as BabelTypes.ObjectExpression, info);
        } else if (el.type === 'MemberExpression' &&
                   el.object.type === 'Identifier' &&
                   el.property.type === 'Identifier') {
          info.styleKeys.push(el.object.name === 'styles' ? el.property.name : `${el.object.name}.${el.property.name}`);
        }
      }
    } else if (expr.type === 'MemberExpression' &&
               expr.object.type === 'Identifier' &&
               expr.property.type === 'Identifier') {
      // style={styles.xxx}
      info.styleKeys.push(expr.object.name === 'styles' ? expr.property.name : `${expr.object.name}.${expr.property.name}`);
    }
  }

  function collectStyleObject(obj: BabelTypes.ObjectExpression, info: RtElementInfo) {
    for (const p of obj.properties) {
      if (p.type !== 'ObjectProperty') continue;
      const key = p.key.type === 'Identifier' ? p.key.name
        : p.key.type === 'StringLiteral' ? p.key.value : null;
      if (!key || !NUMERIC_PROPS.has(key)) continue;

      const value = extractNumber(p.value);
      if (value === null) continue;
      info.nums.push({
        rtId: info.rtId,
        prop: key,
        value,
        start: p.value.start!,
        end: p.value.end!,
        oldText: source.slice(p.value.start!, p.value.end!),
      });
    }
  }

  /** 从值节点提取数字：78 / -55 / s(78) / s(-55) */
  function extractNumber(node: BabelTypes.Node): number | null {
    if (node.type === 'BinaryExpression' && node.operator === '*' && node.right.type === 'Identifier' &&
        (node.left.type === 'NumericLiteral' || (node.left.type === 'UnaryExpression' && node.left.operator === '-' && node.left.argument.type === 'NumericLiteral'))) {
      return extractNumber(node.left);
    }
    if (node.type === 'NumericLiteral') return node.value;
    if (node.type === 'UnaryExpression' && node.operator === '-' &&
        node.argument.type === 'NumericLiteral') {
      return -(node.argument as BabelTypes.NumericLiteral).value;
    }
    // s(78) / s(-55)：覆盖整个调用区间
    if (node.type === 'CallExpression') {
      const callee = (node as BabelTypes.CallExpression).callee;
      if (callee.type === 'Identifier' && callee.name.length <= 2 && node.arguments.length === 1) {
        // 任意短名缩放函数（s、sx、sc...）
        const arg = (node as BabelTypes.CallExpression).arguments[0];
        if (arg) {
          if (arg.type === 'NumericLiteral') return arg.value;
          if (arg.type === 'UnaryExpression' && arg.operator === '-' &&
              arg.argument.type === 'NumericLiteral') {
            return -(arg.argument as BabelTypes.NumericLiteral).value;
          }
        }
      }
    }
    return null;
  }

  // ---------- 转译 ----------
  let code: string;
  try {
    const out = (Babel as any).transform(source, {
      presets: [
        ['typescript', { isTSX: true, allExtensions: true }],
        ['react', { runtime: 'classic' }],
      ],
      plugins: [rtPlugin as any, 'transform-modules-commonjs'],
      filename: 'user-code.tsx',
      sourceType: 'module',
    });
    code = out.code as string;
  } catch (e) {
    throw new Error(`源码转译失败：${(e as Error).message}`);
  }

  // ---------- 二次解析（轻量遍历）收集 assets 与 StyleSheet 数字 ----------
  // 用 parser 拿 AST（不复用 transform 后的 code，区间要对齐原始 source）
  const ast = parse(source, {
    plugins: ['jsx', 'typescript'],
    sourceType: 'module',
  });

  const walk = (node: any, visit: (n: any, parent?: any) => void, parent?: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const i of node) walk(i, visit); return; }
    if (!node.type) return;
    visit(node, parent);
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc' || k === 'start' || k === 'end' || k === 'range' || k === 'extra' ||
          k === 'leadingComments' || k === 'trailingComments' || k === 'innerComments') continue;
      walk(v, visit, node);
    }
  };

  walk(ast.program, (n, parent) => {
    if (n.type === 'ImportDeclaration' && /\.(png|jpe?g|webp|gif)$/i.test(n.source.value)) {
      assets.push(n.source.value);
    }
    // require('./assets/xx.png')
    if (n.type === 'CallExpression' && n.callee?.type === 'Identifier' && n.callee.name === 'require') {
      const arg = n.arguments?.[0];
      if (arg?.type === 'StringLiteral' && /\.(png|jpe?g|webp|gif)$/i.test(arg.value)) {
        assets.push(arg.value);
      }
    }
    // StyleSheet.create({ key: { prop: N } })
    if (n.type === 'CallExpression' &&
        n.callee?.type === 'MemberExpression' &&
        n.callee.object?.type === 'Identifier' && n.callee.object.name === 'StyleSheet' &&
        n.callee.property?.type === 'Identifier' && n.callee.property.name === 'create') {
      const arg = n.arguments?.[0];
      if (arg?.type === 'ObjectExpression') {
        for (const entry of arg.properties) {
          if (entry.type !== 'ObjectProperty') continue;
          const key = entry.key.type === 'Identifier' ? entry.key.name
            : entry.key.type === 'StringLiteral' ? entry.key.value : null;
          if (!key || entry.value.type !== 'ObjectExpression') continue;
          for (const p of entry.value.properties) {
            if (p.type !== 'ObjectProperty') continue;
            const pk = p.key.type === 'Identifier' ? p.key.name
              : p.key.type === 'StringLiteral' ? p.key.value : null;
            if (!pk || !NUMERIC_PROPS.has(pk)) continue;
            const v = extractNumber(p.value);
            if (v === null) continue;
            const owner = parent?.type === 'VariableDeclarator' && parent.id?.type === 'Identifier' ? parent.id.name : 'styles';
            styleNums.push({ styleKey: owner === 'styles' ? key : `${owner}.${key}`, prop: pk, value: v, start: p.value.start, end: p.value.end });
          }
        }
      }
    }
  });

  return { code, elements, styleNums, assets: Array.from(new Set(assets)) };
}

// ---------- 写回 ----------

export interface RtPatch {
  start: number;
  end: number;
  text: string;
}

/** 把修改后的数字写回源码：保持 s() 包装（s(78)→s(95)），纯数字直接替换 */
export function applyRtPatches(source: string, patches: RtPatch[]): string {
  const sorted = [...patches].sort((a, b) => b.start - a.start);
  let out = source;
  for (const p of sorted) {
    if (p.start < 0 || p.end > out.length || p.start >= p.end) continue;
    out = out.slice(0, p.start) + p.text + out.slice(p.end);
  }
  return out;
}

/** 生成写回文本：s(78) → s(95)；78 → 95 */
export function numReplacement(oldText: string, newValue: number): string {
  const scaled = oldText.match(/^(-?(?:\d+\.?\d*|\.\d+))(\s*\*\s*[a-zA-Z_$][\w$]*)$/);
  if (scaled) return `${Math.round(newValue * 100) / 100}${scaled[2]}`;
  const m = oldText.match(/^([a-zA-Z_$][\w$]*\(\s*)-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(\s*\))$/i);
  if (m) return `${m[1]}${Math.round(newValue * 100) / 100}${m[2]}`;
  return String(Math.round(newValue * 100) / 100);
}

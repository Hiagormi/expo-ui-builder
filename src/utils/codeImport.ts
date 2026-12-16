// ============================================================
// 代码导入：TSX 源码 → 画布元素 + 源码区间映射
// 思路与 Expo Snack 一致：浏览器内解析用户代码。
// 限定子集：根容器 View 的直接子元素，position:'absolute' + 数字字面量样式。
// 每个数值记录其在源码中的字符区间，供写回补丁使用。
// ============================================================

import { parse } from '@babel/parser';
import type * as BabelTypes from '@babel/types';
import type {
  CanvasElement,
  ImageCanvasElement,
  ButtonCanvasElement,
  TextCanvasElement,
  BubbleCanvasElement,
  ElementSourceMap,
  ImportReport,
} from '../types/editor';
import { createId } from './ids';

// ---------- AST 通用遍历（跳过位置/注释元数据） ----------
const SKIP_KEYS = new Set([
  'loc', 'start', 'end', 'range',
  'leadingComments', 'trailingComments', 'innerComments',
  'extra', 'tokens', 'comments',
]);

function walk(node: unknown, visit: (n: BabelTypes.Node) => void): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  const n = node as BabelTypes.Node;
  if (!n.type) return;
  visit(n);
  for (const [key, value] of Object.entries(n)) {
    if (SKIP_KEYS.has(key)) continue;
    walk(value, visit);
  }
}

// ---------- 样式条目 ----------

interface StyleValueRange {
  value: number | string | boolean | null;
  start: number;
  end: number;
  kind: 'number' | 'string';
}

interface StyleEntry {
  /** 样式名 → props */
  props: Map<string, StyleValueRange>;
}

/** 从样式对象字面量提取属性 → 值 + 源码区间 */
function extractStyleProps(obj: BabelTypes.ObjectExpression): Map<string, StyleValueRange> {
  const props = new Map<string, StyleValueRange>();
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty') continue;
    const key = p.key.type === 'Identifier' ? p.key.name
      : p.key.type === 'StringLiteral' ? p.key.value : null;
    if (!key) continue;
    const r = literalRange(p.value);
    if (r) props.set(key, r);
  }
  return props;
}

/** 识别数字/字符串字面量（含负数一元表达式），返回值与区间 */
function literalRange(node: BabelTypes.Node): StyleValueRange | null {
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 's' && node.arguments.length === 1) {
    const arg = node.arguments[0];
    if (arg.type === 'NumericLiteral' || (arg.type === 'UnaryExpression' && arg.operator === '-' && arg.argument.type === 'NumericLiteral')) {
      return literalRange(arg); // Keep s(...) intact when applying edits.
    }
  }
  if (node.type === 'NumericLiteral') {
    return { value: node.value, start: node.start!, end: node.end!, kind: 'number' };
  }
  if (node.type === 'StringLiteral') {
    return { value: node.value, start: node.start!, end: node.end!, kind: 'string' };
  }
  if (node.type === 'UnaryExpression' && node.operator === '-') {
    const inner = literalRange(node.argument);
    if (inner && inner.kind === 'number') {
      return {
        value: -(inner.value as number),
        start: node.start!,
        end: node.end!,
        kind: 'number',
      };
    }
  }
  return null;
}

function num(props: Map<string, StyleValueRange>, key: string): number | undefined {
  const r = props.get(key);
  if (r && typeof r.value === 'number') return r.value;
  return undefined;
}

function str(props: Map<string, StyleValueRange>, key: string): string | undefined {
  const r = props.get(key);
  if (r && typeof r.value === 'string') return r.value;
  return undefined;
}

// ---------- 主结果 ----------

export interface CodeImportResult {
  elements: CanvasElement[];
  sourceMap: Record<string, ElementSourceMap>;
  report: ImportReport;
}

export function importCode(source: string): CodeImportResult {
  const report: ImportReport = {
    importedCount: 0,
    skipped: [],
    requires: [],
  };

  let ast: BabelTypes.File;
  try {
    ast = parse(source, {
      sourceType: 'module',
      plugins: ['jsx', 'typescript'],
    });
  } catch (e) {
    throw new Error(`源码解析失败：${(e as Error).message}`);
  }

  // 1. 收集 require 映射：const xxx = require('../assets/a.png')
  const requires = new Map<string, string>();
  walk(ast.program, (n) => {
    if (n.type === 'ImportDeclaration' && /\.(png|jpe?g|webp|gif)$/i.test(n.source.value)) {
      const binding = n.specifiers.find(item => item.type === 'ImportDefaultSpecifier');
      if (binding) requires.set(binding.local.name, n.source.value);
      return;
    }
    if (n.type !== 'VariableDeclarator') return;
    const init = n.init;
    if (!init || init.type !== 'CallExpression') return;
    if (init.callee.type !== 'Identifier' || init.callee.name !== 'require') return;
    const arg = init.arguments[0];
    if (!arg || arg.type !== 'StringLiteral') return;
    if (n.id.type !== 'Identifier') return;
    requires.set(n.id.name, arg.value);
    report.requires.push({ varName: n.id.name, path: arg.value });
  });

  // 2. 收集所有 StyleSheet.create({ ... }) 条目
  const styleEntries = new Map<string, StyleEntry>();
  walk(ast.program, (n) => {
    if (n.type !== 'CallExpression') return;
    const callee = n.callee;
    if (callee.type !== 'MemberExpression') return;
    if (
      callee.object.type === 'Identifier' && callee.object.name === 'StyleSheet' &&
      callee.property.type === 'Identifier' && callee.property.name === 'create'
    ) {
      const arg = n.arguments[0];
      if (arg && arg.type === 'ObjectExpression') {
        for (const p of arg.properties) {
          if (p.type !== 'ObjectProperty') continue;
          const key = p.key.type === 'Identifier' ? p.key.name
            : p.key.type === 'StringLiteral' ? p.key.value : null;
          if (!key) continue;
          if (p.value.type === 'ObjectExpression') {
            styleEntries.set(key, { props: extractStyleProps(p.value) });
          }
        }
      }
    }
  });

  if (styleEntries.size === 0) {
    throw new Error('未找到 StyleSheet.create({...}) 样式定义，无法导入');
  }

  // 3. 找根容器：style={styles.container}（或第一个含多个子元素的顶层 View）
  let rootJsx: BabelTypes.JSXElement | null = null;
  let rootChildren: BabelTypes.JSXElement[] = [];
  walk(ast.program, (n) => {
    if (n.type !== 'JSXElement' || rootJsx) return;
    const key = styleKeyOf(n.openingElement);
    if (key && (key === 'container' || styleEntries.has(key))) {
      const entry = styleEntries.get(key);
      const isContainer = key === 'container' ||
        (entry && !entry.props.has('position'));
      if (isContainer) {
        const kids = directJsxChildren(n);
        if (kids.length > 0) {
          rootJsx = n;
          rootChildren = kids;
        }
      }
    }
  });
  if (!rootJsx) {
    throw new Error('未找到根容器 View（style={styles.container} 且包含直接子元素）');
  }

  // 4. 逐个子元素映射
  const elements: CanvasElement[] = [];
  const sourceMap: Record<string, ElementSourceMap> = {};
  let zIndex = 0;

  for (const child of rootChildren) {
    const el = mapJsxElement(child, styleEntries, requires, report);
    if (!el) continue;
    if (el.element.type !== 'image') {
      const text = findTag(child, 'Text');
      const literal = text && literalChild(text);
      if (literal) el.mapping.textContent = { start: literal.start!, end: literal.end!, value: el.element.text };
    }
    elements.push({ ...el.element, zIndex: zIndex++ });
    sourceMap[el.element.id] = el.mapping;
    report.importedCount++;
  }

  return { elements, sourceMap, report };
}

// ---------- JSX 辅助 ----------

/** 取 JSX 元素 style={styles.xxx} / style={[styles.xxx, ...]} 的样式名 */
function styleKeyOf(opening: BabelTypes.JSXOpeningElement): string | null {
  for (const attr of opening.attributes) {
    if (attr.type !== 'JSXAttribute' || attr.name.name !== 'style') continue;
    const v = attr.value;
    if (!v) continue;
    let expr: BabelTypes.Node | null = null;
    if (v.type === 'JSXExpressionContainer') expr = v.expression;
    if (!expr) continue;
    if (expr.type === 'ArrowFunctionExpression' && expr.body.type === 'ArrayExpression') expr = expr.body;
    // style={styles.xxx}
    if (expr.type === 'MemberExpression' &&
        expr.object.type === 'Identifier' && expr.object.name === 'styles' &&
        expr.property.type === 'Identifier') {
      return expr.property.name;
    }
    // style={[styles.xxx, ...]} 取第一个 styles 成员
    if (expr.type === 'ArrayExpression') {
      for (const item of expr.elements) {
        if (item && item.type === 'MemberExpression' &&
            item.object.type === 'Identifier' && item.object.name === 'styles' &&
            item.property.type === 'Identifier') {
          return item.property.name;
        }
      }
    }
  }
  return null;
}

/** 直接 JSX 子元素（跳过表达式容器/文本） */
function directJsxChildren(el: BabelTypes.JSXElement): BabelTypes.JSXElement[] {
  const out: BabelTypes.JSXElement[] = [];
  for (const c of el.children) {
    if (c.type === 'JSXElement') out.push(c);
  }
  return out;
}

/** 拼接 JSX 文本内容 */
function literalChild(el: BabelTypes.JSXElement) {
  const children = el.children.filter(node => node.type !== 'JSXText' || node.value.trim());
  const node = children[0];
  if (children.length === 1 && (node.type === 'JSXText' ||
      (node.type === 'JSXExpressionContainer' && node.expression.type === 'StringLiteral'))) return node;
}

function jsxTextContent(el: BabelTypes.JSXElement): string {
  const literal = literalChild(el);
  if (literal?.type === 'JSXExpressionContainer' && literal.expression.type === 'StringLiteral') return literal.expression.value;
  let text = '';
  const collect = (node: BabelTypes.Node) => {
    if (node.type === 'JSXText') text += node.value;
    else if (node.type === 'JSXExpressionContainer' && node.expression.type === 'StringLiteral') {
      text += node.expression.value;
    }
  };
  walk(el, collect);
  return text.replace(/\s+/g, ' ').trim();
}

/** 找子树里第一个指定标签的 JSX 元素 */
function findTag(el: BabelTypes.JSXElement, tag: string): BabelTypes.JSXElement | null {
  let found: BabelTypes.JSXElement | null = null;
  walk(el, (n) => {
    if (found) return;
    if (n.type === 'JSXElement' && n.openingElement.name.type === 'JSXIdentifier' &&
        n.openingElement.name.name === tag) {
      found = n;
    }
  });
  return found;
}

function imageSource(el: BabelTypes.JSXElement, requires: Map<string, string>) {
  const attr = el.openingElement.attributes.find(a => a.type === 'JSXAttribute' && a.name.name === 'source');
  if (attr?.type !== 'JSXAttribute' || attr.value?.type !== 'JSXExpressionContainer') return;
  const expr = attr.value.expression;
  if (expr.type === 'Identifier') return { name: expr.name, path: requires.get(expr.name) };
  if (expr.type === 'CallExpression' && expr.callee.type === 'Identifier' && expr.callee.name === 'require' &&
      expr.arguments[0]?.type === 'StringLiteral') return { name: '', path: expr.arguments[0].value };
}

/** 取 LinearGradient colors=['#a', '#b'] 字面量 */
function gradientColorsOf(el: BabelTypes.JSXElement): string[] | null {
  for (const attr of el.openingElement.attributes) {
    if (attr.type !== 'JSXAttribute') continue;
    if (attr.name.name !== 'colors') continue;
    const v = attr.value;
    if (v && v.type === 'JSXExpressionContainer' && v.expression.type === 'ArrayExpression') {
      const colors: string[] = [];
      for (const item of v.expression.elements) {
        if (item && item.type === 'StringLiteral') colors.push(item.value);
      }
      if (colors.length >= 2) return colors;
    }
  }
  return null;
}

// ---------- 元素映射 ----------

function mapJsxElement(
  jsx: BabelTypes.JSXElement,
  styleEntries: Map<string, StyleEntry>,
  requires: Map<string, string>,
  report: ImportReport,
): { element: CanvasElement; mapping: ElementSourceMap } | null {
  const tag = jsx.openingElement.name.type === 'JSXIdentifier'
    ? jsx.openingElement.name.name : '';
  const styleKey = styleKeyOf(jsx.openingElement);

  if (!styleKey) {
    report.skipped.push({ reason: '无静态样式引用', detail: `<${tag}>（style 不是 styles.xxx 形式）` });
    return null;
  }
  const entry = styleEntries.get(styleKey);
  if (!entry) {
    report.skipped.push({ reason: '样式未定义', detail: `<${tag}> styles.${styleKey} 不在 StyleSheet.create 中` });
    return null;
  }
  const props = entry.props;

  // 必须绝对定位 + 数字几何
  if (str(props, 'position') !== 'absolute') {
    report.skipped.push({ reason: '非绝对定位', detail: `styles.${styleKey}（position 不是 'absolute'，flex 布局暂不支持）` });
    return null;
  }
  const x = num(props, 'left');
  const y = num(props, 'top');
  const w = num(props, 'width');
  const h = num(props, 'height');
  if (x === undefined || y === undefined || w === undefined || h === undefined) {
    report.skipped.push({ reason: '几何属性非数字', detail: `styles.${styleKey}（left/top/width/height 必须是数字字面量）` });
    return null;
  }

  const ranges: ElementSourceMap['ranges'] = [];
  for (const [prop, r] of props) {
    ranges.push({ prop, start: r.start, end: r.end, kind: r.kind });
  }

  const id = createId();
  const base = {
    id,
    x, y, width: w, height: h,
    zIndex: 0,
    rotation: 0, // transform 是对象表达式，暂不导入旋转
    opacity: num(props, 'opacity') ?? 1,
    locked: false,
    hidden: false,
  };

  // 按标签分派
  if (tag === 'Image') {
    const resize = jsx.openingElement.attributes.find(attr => attr.type === 'JSXAttribute' && attr.name.name === 'resizeMode');
    const mode = resize?.type === 'JSXAttribute' && resize.value?.type === 'StringLiteral' ? resize.value.value : str(props, 'resizeMode');
    const source = imageSource(jsx, requires);
    const varName = source?.name || '';
    const path = source?.path || '';
    const fileName = path ? path.replace(/^.*[\\/]/, '') : `${varName || 'image'}.png`;
    const el: ImageCanvasElement = {
      ...base,
      type: 'image',
      name: varName || fileName,
      previewUrl: '',
      originalFileName: fileName,
      assetName: varName || 'imageAsset',
      requirePath: path || `../assets/${fileName}`,
      resizeMode: (mode as ImageCanvasElement['resizeMode']) || 'contain',
      borderRadius: num(props, 'borderRadius') ?? 0,
      lockAspectRatio: false,
    };
    return { element: el, mapping: { styleKey, ranges } };
  }

  // Generated text uses a box for vertical alignment, with typography on the nested Text.
  const label = tag === 'Text' ? jsx : tag === 'View' && styleKey.endsWith('Box') ? findTag(jsx, 'Text') : null;
  const labelKey = label && styleKeyOf(label.openingElement);
  if (label && labelKey && (tag === 'Text' || labelKey + 'Box' === styleKey)) {
    const props = styleEntries.get(labelKey)?.props ?? new Map<string, StyleValueRange>();
    const lines = label.openingElement.attributes.find(attr => attr.type === 'JSXAttribute' && attr.name.name === 'numberOfLines');
    const count = lines?.type === 'JSXAttribute' && lines.value?.type === 'JSXExpressionContainer' ? lines.value.expression : null;
    const el: TextCanvasElement = {
      ...base,
      type: 'text',
      name: (jsxTextContent(label) || '文字').slice(0, 12),
      text: jsxTextContent(label),
      fontFamily: str(props, 'fontFamily'),
      color: str(props, 'color') || '#333333',
      fontSize: num(props, 'fontSize') ?? 14,
      fontWeight: String(props.get('fontWeight')?.value ?? '400'),
      lineHeight: num(props, 'lineHeight') ?? Math.round((num(props, 'fontSize') ?? 14) * 1.4),
      letterSpacing: num(props, 'letterSpacing') ?? 0,
      textAlign: (str(props, 'textAlign') as 'left' | 'center' | 'right') || 'left',
      numberOfLines: count?.type === 'NumericLiteral' ? count.value : 0,
      autoShrink: false,
    };
    const textRanges = label === jsx ? undefined : [...props].map(([prop, r]) => ({ prop, start: r.start, end: r.end, kind: r.kind }));
    return { element: el, mapping: { styleKey, ranges, textRanges } };
  }

  if (tag === 'Pressable' || tag === 'TouchableOpacity' || tag === 'TouchableHighlight') {
    // 按钮几何来自自身样式；文字样式来自内部 Text
    const textChild = findTag(jsx, 'Text');
    const textKey = textChild ? styleKeyOf(textChild.openingElement) : null;
    const textEntry = textKey ? styleEntries.get(textKey) : undefined;
    const textRanges: ElementSourceMap['textRanges'] = [];
    if (textEntry) {
      for (const [prop, r] of textEntry.props) {
        textRanges.push({ prop, start: r.start, end: r.end, kind: r.kind });
      }
    }
    const tp = textEntry?.props;

    const image = findTag(jsx, 'Image');
    const background = image && imageSource(image, requires);
    const grad = findTag(jsx, 'LinearGradient');
    const colors = grad ? gradientColorsOf(grad) : null;

    const el: ButtonCanvasElement = {
      ...base,
      type: 'button',
      name: (textChild ? jsxTextContent(textChild) : '按钮').slice(0, 12),
      text: textChild ? jsxTextContent(textChild) : '按钮',
      backgroundType: colors ? 'gradient' : background?.path ? 'image' : 'solid',
      backgroundRequirePath: background?.path,
      backgroundAssetName: background?.name || undefined,
      backgroundColor: str(props, 'backgroundColor') || '#9A6DEB',
      gradientColors: colors || ['#B881F5', '#ED87ED'],
      gradientDirection: 'diagonal',
      borderRadius: num(props, 'borderRadius') ?? 0,
      borderTopLeftRadius: num(props, 'borderTopLeftRadius') ?? num(props, 'borderRadius') ?? 0,
      borderTopRightRadius: num(props, 'borderTopRightRadius') ?? num(props, 'borderRadius') ?? 0,
      borderBottomLeftRadius: num(props, 'borderBottomLeftRadius') ?? num(props, 'borderRadius') ?? 0,
      borderBottomRightRadius: num(props, 'borderBottomRightRadius') ?? num(props, 'borderRadius') ?? 0,
      borderWidth: num(props, 'borderWidth') ?? 0,
      borderColor: str(props, 'borderColor') || '#FFFFFF',
      textColor: (tp && str(tp, 'color')) || '#FFFFFF',
      fontSize: (tp && num(tp, 'fontSize')) ?? 16,
      fontWeight: String(tp?.get('fontWeight')?.value ?? '600'),
      letterSpacing: (tp && num(tp, 'letterSpacing')) ?? 0,
      textAlign: (tp && str(tp, 'textAlign') as ButtonCanvasElement['textAlign']) || 'center',
      shadowEnabled: props.has('shadowColor'),
      shadowColor: str(props, 'shadowColor') || '#000000',
      shadowOffsetX: 0,
      shadowOffsetY: 2,
      shadowOpacity: num(props, 'shadowOpacity') ?? 0.2,
      shadowRadius: num(props, 'shadowRadius') ?? 4,
      elevation: num(props, 'elevation') ?? 0,
    };
    return {
      element: el,
      mapping: { styleKey, ranges, textStyleKey: textKey ?? undefined, textRanges: textRanges.length ? textRanges : undefined },
    };
  }

  // View / 其它容器 → 气泡（无尾巴 = 圆角矩形块，可带文字）
  const textChild = findTag(jsx, 'Text');
  const textKey = textChild ? styleKeyOf(textChild.openingElement) : null;
  const textEntry = textKey ? styleEntries.get(textKey) : undefined;
  const textRanges: ElementSourceMap['textRanges'] = [];
  if (textEntry) {
    for (const [prop, r] of textEntry.props) {
      textRanges.push({ prop, start: r.start, end: r.end, kind: r.kind });
    }
  }
  const tp = textEntry?.props;

  const el: BubbleCanvasElement = {
    ...base,
    type: 'bubble',
    name: (textChild ? jsxTextContent(textChild) : '块').slice(0, 12) || '块',
    text: textChild ? jsxTextContent(textChild) : '',
    backgroundColor: str(props, 'backgroundColor') || '#FFFFFF',
    borderRadius: num(props, 'borderRadius') ?? 0,
    borderWidth: num(props, 'borderWidth') ?? 0,
    borderColor: str(props, 'borderColor') || '#E3D9F5',
    textColor: (tp && str(tp, 'color')) || '#4A4458',
    fontSize: (tp && num(tp, 'fontSize')) ?? 14,
    fontWeight: String(tp?.get('fontWeight')?.value ?? '500'),
    lineHeight: (tp && num(tp, 'lineHeight')) ?? 20,
    letterSpacing: (tp && num(tp, 'letterSpacing')) ?? 0,
    textAlign: (tp && str(tp, 'textAlign') as BubbleCanvasElement['textAlign']) || 'center',
    tailDirection: 'none',
    tailSize: 14,
  };
  return {
    element: el,
    mapping: { styleKey, ranges, textStyleKey: textKey ?? undefined, textRanges: textRanges.length ? textRanges : undefined },
  };
}

// 重导出便于类型引用
export type { StyleEntry };

import { parse } from '@babel/parser';
import type * as T from '@babel/types';
import { numReplacement, type RtElementInfo } from './runtimeCompile';

export const POSITION_PROPS = ['fontSize', 'lineHeight', 'width', 'height', 'left', 'right', 'top', 'bottom', 'marginLeft', 'marginRight', 'marginTop', 'marginBottom'] as const;
export type PositionProp = typeof POSITION_PROPS[number];

function openingElement(source: string, info: RtElementInfo): T.JSXOpeningElement {
  const ast = parse(source, { plugins: ['jsx', 'typescript'], sourceType: 'module' });
  let found: T.JSXOpeningElement | undefined;
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object' || found) return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const node = value as T.Node;
    if (node.type === 'JSXOpeningElement' && node.start === info.openingStart) { found = node; return; }
    for (const [key, child] of Object.entries(value)) {
      if (!['loc', 'leadingComments', 'trailingComments', 'innerComments'].includes(key)) visit(child);
    }
  };
  visit(ast.program);
  if (!found) throw new Error('元素已发生变化，请重新选中');
  return found;
}

/** Only edit the selected JSX usage; keep shared styles and surrounding source intact. */
export function setElementStyle(source: string, info: RtElementInfo, prop: PositionProp | 'zIndex', value: number): string {
  if (!(prop === 'zIndex' || POSITION_PROPS.includes(prop)) || !Number.isFinite(value)) throw new Error('请输入有效的位置数值');
  const node = openingElement(source, info);
  const replace = (start: number, end: number, text: string) => source.slice(0, start) + text + source.slice(end);
  const attr = node.attributes.find(a => a.type === 'JSXAttribute' && a.name.type === 'JSXIdentifier' && a.name.name === 'style') as T.JSXAttribute | undefined;
  const patch = `{ ${prop}: ${value} }`;
  if (!attr) {
    if (node.attributes.some(a => a.type === 'JSXSpreadAttribute')) throw new Error('样式可能来自展开属性，请定位源码修改');
    const at = node.end! - (node.selfClosing ? 2 : 1);
    return replace(at, at, ` style={${patch}}`);
  }
  if (node.attributes.slice(node.attributes.indexOf(attr) + 1).some(a => a.type === 'JSXSpreadAttribute')) {
    throw new Error('后面的展开属性可能覆盖样式，请定位源码修改');
  }
  const expr = attr.value?.type === 'JSXExpressionContainer' ? attr.value.expression : null;
  if (!expr || expr.type === 'JSXEmptyExpression') throw new Error('该样式不能直接编辑，请定位源码修改');
  if (expr.type === 'ArrowFunctionExpression' || expr.type === 'FunctionExpression') {
    throw new Error('函数样式请通过源码修改，以保留交互状态');
  }
  const last = expr.type === 'ArrayExpression' ? expr.elements.at(-1) : expr;
  if (last?.type === 'ObjectExpression') {
    const index = last.properties.findLastIndex(p => p.type === 'ObjectProperty' && !p.computed &&
      ((p.key.type === 'Identifier' && p.key.name === prop) || (p.key.type === 'StringLiteral' && p.key.value === prop)));
    const property = last.properties[index];
    const laterOverride = last.properties.slice(index + 1).some(p => p.type === 'SpreadElement' || ('computed' in p && p.computed));
    if (property?.type === 'ObjectProperty' && !laterOverride) {
      const old = source.slice(property.value.start!, property.value.end!);
      // Preserve wrappers for recognized numeric values; replace expressions only at this JSX usage.
      const numeric = info.nums.find(n => n.start === property.value.start);
      return replace(property.value.start!, property.value.end!, numeric ? numReplacement(old, value) : String(value));
    }
  }
  if (expr.type === 'ArrayExpression') {
    // Insert immediately after the last member, before trailing comments/comma.
    const tail = expr.elements.filter((item): item is NonNullable<typeof item> => item !== null).at(-1);
    const at = tail?.end ?? expr.start! + 1;
    return replace(at, at, `${tail ? ', ' : ''}${patch}`);
  }
  const old = source.slice(expr.start!, expr.end!);
  return replace(expr.start!, expr.end!, `[${old}, ${patch}]`);
}

export function setElementText(source: string, info: RtElementInfo, value: string): string {
  if (!info.text) throw new Error('动态文字或嵌套文字请定位源码修改');
  const literal = JSON.stringify(value).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return source.slice(0, info.text.start) + `{${literal}}` + source.slice(info.text.end);
}

/**
 * 统一改：写入 StyleSheet.create 里指定样式键的方位数值。
 * 所有 style 中引用该键的元素都会随之变化。
 * 该键尚无此属性时，在其对象内补一个。
 */
export function setSharedStyle(source: string, styleKey: string, prop: PositionProp, value: number): string {
  if (!POSITION_PROPS.includes(prop) || !Number.isFinite(value)) throw new Error('请输入有效的位置数值');
  const dot = styleKey.lastIndexOf('.');
  const ownerName = dot >= 0 ? styleKey.slice(0, dot) : 'styles';
  const keyName = dot >= 0 ? styleKey.slice(dot + 1) : styleKey;

  const ast = parse(source, { plugins: ['jsx', 'typescript'], sourceType: 'module' });
  let target: T.ObjectExpression | undefined;
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object' || target) return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const node = value as T.Node;
    if (node.type === 'CallExpression' &&
        node.callee?.type === 'MemberExpression' &&
        node.callee.object?.type === 'Identifier' && node.callee.object.name === 'StyleSheet' &&
        node.callee.property?.type === 'Identifier' && node.callee.property.name === 'create') {
      const arg = node.arguments?.[0];
      if (arg?.type === 'ObjectExpression') {
        for (const entry of arg.properties) {
          if (entry.type !== 'ObjectProperty') continue;
          const k = entry.key.type === 'Identifier' ? entry.key.name
            : entry.key.type === 'StringLiteral' ? entry.key.value : null;
          if (k === keyName && entry.value.type === 'ObjectExpression') { target = entry.value; return; }
        }
      }
    }
    for (const [key, child] of Object.entries(node)) {
      if (!['loc', 'leadingComments', 'trailingComments', 'innerComments', 'start', 'end'].includes(key)) visit(child);
    }
  };
  visit(ast.program);
  if (!target) {
    const declared = ast.program.body.some(node => node.type === 'VariableDeclaration' &&
      node.declarations.some(d => d.type === 'VariableDeclarator' && d.id.type === 'Identifier' && d.id.name === ownerName));
    if (!declared) throw new Error(`未找到样式表 ${ownerName}，请定位源码修改`);
    throw new Error(`样式表 ${ownerName} 中未找到 ${keyName}，请先在源码中定义该样式键`);
  }

  const obj = target as T.ObjectExpression;
  const replace = (start: number, end: number, text: string) => source.slice(0, start) + text + source.slice(end);
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty') continue;
    const pk = p.key.type === 'Identifier' ? p.key.name : p.key.type === 'StringLiteral' ? p.key.value : null;
    if (pk !== prop) continue;
    const old = source.slice(p.value.start!, p.value.end!);
    return replace(p.value.start!, p.value.end!, numReplacement(old, value));
  }
  // 该键尚无此属性：在对象末尾补一个
  const at = obj.end! - 1;
  return replace(at, at, `${obj.properties.length ? ', ' : ''}${prop}: ${value} `);
}

export function setElementGeometry(source: string, info: RtElementInfo, patch: Record<string, number | string>): string {
  const node = openingElement(source, info);
  const attr = node.attributes.find(a => a.type === 'JSXAttribute' && a.name.name === 'style') as T.JSXAttribute | undefined;
  if (node.attributes.some(a => a.type === 'JSXSpreadAttribute')) throw new Error('该元素使用展开属性，请定位源码调整，避免覆盖动态样式');
  const value = attr?.value?.type === 'JSXExpressionContainer' ? attr.value.expression : null;
  if (value?.type === 'ArrowFunctionExpression' || value?.type === 'FunctionExpression') throw new Error('函数样式请定位源码调整');
  const overrides = JSON.stringify(patch);
  if (attr && value) return source.slice(0, value.start!) + `[${source.slice(value.start!, value.end!)}, ${overrides}]` + source.slice(value.end!);
  const at = node.end! - (node.selfClosing ? 2 : 1);
  return source.slice(0, at) + ` style={${overrides}}` + source.slice(at);
}

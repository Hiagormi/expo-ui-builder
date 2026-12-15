import { parse } from '@babel/parser';
import type * as T from '@babel/types';
import { compileRuntime, type RtElementInfo } from './runtimeCompile';
import { setElementGeometry } from './runtimeEdit';

function walk(value: unknown, visit: (node: T.Node) => void) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) { value.forEach(item => walk(item, visit)); return; }
  if ('type' in value) visit(value as T.Node);
  for (const [key, child] of Object.entries(value)) if (!['loc', 'extra', 'comments'].includes(key)) walk(child, visit);
}
/** Specialize each static component call on the path to the corner decoration. */
export function separateCornerInstances(source: string): string {
  if (/function __BuilderInstance_RococoCornerFrame_\d+\b/.test(source)) return source;
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx', 'typescript'] });
  const functions = new Map<string, T.FunctionDeclaration>();
  walk(ast.program, node => { if (node.type === 'FunctionDeclaration' && node.id) functions.set(node.id.name, node); });
  const root = functions.get('RococoProfileBody');
  if (!root || !functions.has('RococoCornerFrame')) return source;
  const related = new Set(['RococoCornerFrame']);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, fn] of functions) if (!related.has(name)) walk(fn.body, node => {
      if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier' && related.has(node.name.name)) { related.add(name); changed = true; }
    });
  }
  let count = 0;
  const copies: string[] = [];
  const rewrite = (fn: T.FunctionDeclaration, name: string, ancestors: Set<string>): string => {
    const edits: { start: number; end: number; text: string }[] = [{ start: fn.id!.start!, end: fn.id!.end!, text: name }];
    walk(fn.body, node => {
      if (node.type !== 'JSXElement' || node.openingElement.name.type !== 'JSXIdentifier') return;
      const original = node.openingElement.name.name;
      if (!related.has(original)) return;
      if (ancestors.has(original)) throw new Error('四角组件存在递归调用，暂不支持拆分');
      const child = functions.get(original)!;
      const next = `__BuilderInstance_${original}_${++count}`;
      if (source.includes(next)) throw new Error('独立组件名称冲突，请先检查源码');
      copies.push(rewrite(child, next, new Set([...ancestors, original])));
      for (const tag of [node.openingElement.name, node.closingElement?.name]) if (tag) edits.push({ start: tag.start!, end: tag.end!, text: next });
    });
    let text = source.slice(fn.start!, fn.end!);
    for (const edit of edits.sort((a,b) => b.start-a.start)) text = text.slice(0,edit.start-fn.start!) + edit.text + text.slice(edit.end-fn.start!);
    return text;
  };
  const body = rewrite(root, 'RococoProfileBody', new Set(['RococoProfileBody']));
  return source.slice(0,root.start!) + body + source.slice(root.end!) + '\n\n' + copies.join('\n\n');
}
export function cornerKey(element: RtElementInfo): string | undefined {
  return element.styleKeys.find(key => /\.corner(TL|TR|BL|BR)$/.test(key));
}
export function setCornerGeometry(source: string, element: RtElementInfo, patch: Record<string, string | number>, single: boolean) {
  const key = cornerKey(element);
  const targets = !single && key ? compileRuntime(source).elements.filter(item => cornerKey(item) === key) : [element];
  for (const target of targets.sort((a,b) => b.openingStart-a.openingStart)) source = setElementGeometry(source, target, patch);
  return source;
}

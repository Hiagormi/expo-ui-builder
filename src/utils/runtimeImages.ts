import { parse } from '@babel/parser';
import type * as T from '@babel/types';
import type { RtElementInfo } from './runtimeCompile';

export function removeRuntimeImage(source: string, info: RtElementInfo): string {
  if (info.tag !== 'Image') throw new Error('请选择图片');
  const ast = parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  let range: { start: number; end: number } | undefined;
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const node = value as T.Node;
    if (node.type === 'JSXElement' && node.openingElement.start === info.openingStart) range = { start: node.start!, end: node.end! };
    for (const [key, child] of Object.entries(value)) if (!['loc', 'extra', 'comments'].includes(key)) visit(child);
  };
  visit(ast.program);
  if (!range) throw new Error('请重新选择图片');
  // Empty fragments also remain valid in conditional expressions and returns.
  return source.slice(0, range.start) + '<></>' + source.slice(range.end);
}

export function editRuntimeImage(source: string, info: RtElementInfo, asset: string, mode: 'insert' | 'replace', box: { left: number; top: number; width: number; height: number }) {
  const ast = parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  let element: T.JSXElement | undefined;
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const node = value as T.Node;
    if (node.type === 'JSXElement' && node.openingElement.start === info.openingStart) element = node;
    for (const [key, child] of Object.entries(value)) if (!['loc', 'extra', 'comments'].includes(key)) visit(child);
  };
  visit(ast.program);
  if (!element) throw new Error('请重新选择目标元素');
  const node = element as T.JSXElement;
  const opening = node.openingElement;
  const ref = `require(${JSON.stringify(asset)})`;
  const attr = (name: string) => opening.attributes.find(a => a.type === 'JSXAttribute' && a.name.name === name) as T.JSXAttribute | undefined;
  if (mode === 'replace' && info.tag === 'Image') {
    const previous = attr('source');
    if (!previous) throw new Error('图片没有明确的 source，请定位源码检查');
    return source.slice(0, previous.start!) + `source={${ref}}` + source.slice(previous.end!);
  }
  const alias = '__BuilderAssetImage';
  const imported = ast.program.body.some(n => n.type === 'ImportDeclaration' && n.source.value === 'react-native' && n.specifiers.some(s => s.type === 'ImportSpecifier' && s.local.name === alias));
  if (!imported && source.includes(alias)) throw new Error('图片组件名称冲突，请先重命名 __BuilderAssetImage');
  const image = (style: string) => `<${alias} source={${ref}} resizeMode="contain" style={${style}} />`;
  let replacement: string;
  if (mode === 'insert') {
    if (!['View', 'TouchableOpacity', 'Pressable', 'ImageBackground'].includes(info.tag)) throw new Error('请拖到按钮或 View 容器内，不能插入到文字或图片里');
    const picture = image(`{ position: 'absolute', left: ${box.left}, top: ${box.top}, width: ${box.width}, height: ${box.height} }`);
    replacement = opening.selfClosing
      ? source.slice(node.start!, opening.end! - 2) + `>${picture}</${info.tag}>`
      : source.slice(node.start!, node.closingElement!.start!) + picture + source.slice(node.closingElement!.start!, node.end!);
  } else {
    if (!['Text', 'View', 'Svg'].includes(info.tag)) throw new Error('请选择图标、占位图片或装饰容器，不能替换整张按钮');
    const inner = source.slice(opening.end!, node.closingElement?.start ?? opening.end!);
    if (info.tag === 'View' && /<(Text|TouchableOpacity|Pressable|TextInput)\b/.test(inner)) throw new Error('这个容器包含文字或按钮，请选中内部图案再替换');
    const style = attr('style');
    const expression = style?.value?.type === 'JSXExpressionContainer' ? style.value.expression : null;
    const previousStyle = expression ? source.slice(expression.start!, expression.end!) : '{}';
    replacement = image(`[${previousStyle}, { width: ${box.width}, height: ${box.height} }]`);
  }
  const result = source.slice(0, node.start!) + replacement + source.slice(node.end!);
  return (imported ? '' : `import { Image as ${alias} } from 'react-native';\n`) + result;
}

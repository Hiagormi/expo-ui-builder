import { parse } from '@babel/parser';

/** Add an entry only when its component contract is known. Never execute business imports to discover it. */
export function prepareRuntimeSource(source: string): string {
  let ast;
  try { ast = parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] }); }
  catch { return source; } // The compiler presents syntax errors with line numbers.
  if (ast.program.body.some(node => node.type === 'ExportDefaultDeclaration' ||
    (node.type === 'ExportNamedDeclaration' && node.specifiers.some(spec => spec.exported.type === 'Identifier' && spec.exported.name === 'default')))) return source;
  const names = ast.program.body.flatMap(node => node.type === 'ExportNamedDeclaration' &&
    node.declaration?.type === 'FunctionDeclaration' && node.declaration.id ? [node.declaration.id.name] : []);
  // A single named component can be used as the screen; multiple components need an explicit composition.
  const components = names.filter(name => /^[A-Z]/.test(name));
  if (components.length === 1) return source + `\nexport default ${components[0]};\n`;
  return source;
}

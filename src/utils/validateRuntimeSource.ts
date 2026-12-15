import * as Babel from '@babel/standalone';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { compileRuntime } from './runtimeCompile';
import { executeRuntime, type RuntimeRequireOptions } from './runtimeExec';

/** Validate without committing to project state. This probes the initial render only. */
export function validateRuntimeSource(source: string, options: RuntimeRequireOptions) {
  const compiled = compileRuntime(source);
  const missing = new Set<string>();
  const injected = new Set(['require', 'module', 'exports', 'React']);
  Babel.transform(compiled.code, { code: false, plugins: [() => ({ visitor: {
    ReferencedIdentifier(path: any) {
      const name = path.node.name;
      if (!path.scope.hasBinding(name) && !injected.has(name) && !(name in globalThis)) missing.add(name);
    },
  } })] });
  if (missing.size) throw new Error(`缺少定义：${[...missing].join('、')}。请把对应组件、常量或辅助函数放入同一 TSX 文件后重试。当前页面未替换。`);
  try {
    const App = executeRuntime(compiled.code, options);
    renderToString(createElement(App));
  } catch (error) {
    throw new Error(`预览检查失败：${(error as Error).message}。如果引用了本地组件，请将对应文件的展示代码合并到此 TSX。当前页面未替换。`);
  }
}

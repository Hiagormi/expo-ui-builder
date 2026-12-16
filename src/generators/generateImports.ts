import type { CanvasElement, ImageCanvasElement, ButtonCanvasElement } from '../types/editor';

/**
 * 收集需要 import 的依赖
 */
export interface ImportSet {
  react: boolean;
  reactNative: Set<string>;
  linearGradient: boolean;
  shapedButton?: boolean;
  imageRequires: { varName: string; path: string }[];
}

export interface ImportOptions {
  /** 运行时等比自适应模式：需要引入 Dimensions */
  adaptive?: boolean;
}

/** Bindings are local to a screen. Filenames, including apostrophes, stay in string literals. */
export function prepareElements(elements: CanvasElement[], embedUploads = false): CanvasElement[] {
  const paths = new Map<string, string | undefined>();
  function assetPath(path: string, preview?: string) {
    const conflict = paths.has(path) && paths.get(path) !== preview;
    if ((embedUploads || conflict) && preview?.startsWith('data:image/')) return preview;
    if (conflict) throw new Error('同一路径对应多张图片，请使用「导出合集 ZIP」分别打包。');
    paths.set(path, preview);
    return path;
  }
  return elements.filter(el => !el.hidden).map((el, index) => {
    const binding = (name: string) => `asset${index + 1}_${name.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    if (el.type === 'image') {
      return { ...el, assetName: binding(el.assetName), requirePath: assetPath(el.requirePath, el.previewUrl) };
    }
    if (el.type === 'button' && el.backgroundType === 'image') {
      const path = el.backgroundRequirePath || el.backgroundImageUrl;
      if (!path && embedUploads) return { ...el, backgroundType: 'solid' as const };
      if (!path) throw new Error('按钮背景图片缺失，请在「背景」中上传图片后再导出。');
      return { ...el, backgroundAssetName: binding(el.backgroundAssetName || 'button'), backgroundRequirePath: assetPath(path, el.backgroundImageUrl) };
    }
    return el;
  });
}

export function collectImports(elements: CanvasElement[], opts?: ImportOptions): ImportSet {
  const imports: ImportSet = {
    react: true,
    reactNative: new Set<string>(['View', 'Text', 'StyleSheet']),
    linearGradient: false,
    imageRequires: [],
  };

  if (opts?.adaptive) {
    imports.reactNative.add('useWindowDimensions');
  }

  for (const el of elements) {
    if (el.type === 'image') {
      imports.reactNative.add('Image');
      const img = el as ImageCanvasElement;
      imports.imageRequires.push({
        varName: img.assetName,
        path: img.requirePath,
      });
    } else if (el.type === 'button') {
      imports.reactNative.add('Pressable');
      const btn = el as ButtonCanvasElement;
      if (btn.shape && btn.shape !== 'rounded' && btn.backgroundType !== 'image') imports.shapedButton = true;
      if (btn.backgroundType === 'gradient' && (!btn.shape || btn.shape === 'rounded')) {
        imports.linearGradient = true;
      }
      if (btn.backgroundType === 'image') {
        imports.reactNative.add('Image');
        if (btn.backgroundAssetName && btn.backgroundRequirePath) {
          imports.imageRequires.push({
            varName: btn.backgroundAssetName,
            path: btn.backgroundRequirePath,
          });
        }
      }
    } else if (el.type === 'text') {
      // text 元素用 StyleSheet（已默认添加）
    }
  }

  return imports;
}

export function renderImports(set: ImportSet): string {
  const lines: string[] = [];

  // React
  lines.push("import * as React from 'react';");

  // React Native
  const rnList = Array.from(set.reactNative).sort();
  if (rnList.length) {
    lines.push(`import { ${rnList.join(', ')} } from 'react-native';`);
  }

  // LinearGradient — Expo 项目必须用 expo-linear-gradient
  if (set.linearGradient) {
    lines.push("import { LinearGradient } from 'expo-linear-gradient';");
  }

  if (set.shapedButton) lines.push("import Svg, { Path, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';");

  // 图片 require
  if (set.imageRequires.length) {
    lines.push('// ===== image assets =====');
    for (const r of set.imageRequires) {
      const path = JSON.stringify(r.path);
      const source = /^(data:image\/|https?:\/\/)/i.test(r.path) ? `{ uri: ${path} }` : `require(${path})`;
      lines.push(`const ${r.varName} = ${source};`);
    }
  }

  return lines.join('\n');
}

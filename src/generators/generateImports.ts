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
      if (btn.backgroundType === 'gradient') {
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
    const seen = new Set<string>();
    for (const r of set.imageRequires) {
      if (seen.has(r.varName)) continue;
      seen.add(r.varName);
      lines.push(`const ${r.varName} = require('${r.path}');`);
    }
  }

  return lines.join('\n');
}

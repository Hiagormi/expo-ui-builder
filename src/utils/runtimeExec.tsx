// ============================================================
// 运行时执行器：require 映射 + eval 用户组件
// - react / react-native(RNW) / expo-linear-gradient / react-native-svg
// - @expo/vector-icons → 占位组件
// - 图片 require → 素材表 dataURL
// - useWindowDimensions → 容器宽（预览不同机型）
// ============================================================

import * as React from 'react';
import * as THREE from 'three';
import { Text, View } from 'react-native-web';
import * as RNW from 'react-native-web';
import { LinearGradient } from 'expo-linear-gradient';
import { MiniSVG } from './miniSvg';

export interface RuntimeRequireOptions {
  safeInsets?: { top: number; bottom: number; left: number; right: number };
  /** 图片路径 → dataURL */
  assetMap: Record<string, string>;
  /** 预览容器宽度（useWindowDimensions mock） */
  containerWidth: number;
  containerHeight: number;
}

/** 占位图标组件（@expo/vector-icons web 字体加载复杂，用字符占位） */
function IconFallback({ name, size = 24, color = '#999' }: { name?: string; size?: number; color?: string }) {
  return (
    <Text style={{ fontSize: size, color, lineHeight: size }} numberOfLines={1}>
      {name === 'chevron-left' ? '‹' : name === 'chevron-right' ? '›' : name === 'copy' ? '⧉' : name === 'check' ? '✓' : '◆'}
    </Text>
  );
}

/** 按文件名生成占位图（SVG dataURL） */
export function placeholderFor(path: string): string {
  const name = path.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffffff;
  const hue = hash % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue},70%,82%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 40) % 360},65%,60%)"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#g)"/>
  <rect x="8" y="8" width="384" height="384" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="3" stroke-dasharray="12 8"/>
  <text x="200" y="205" text-anchor="middle" font-family="monospace" font-size="26" fill="rgba(255,255,255,0.95)">${name}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * 构建用户代码的 require 映射并执行，返回默认导出组件
 */
export function executeRuntime(
  code: string,
  opts: RuntimeRequireOptions,
): React.ComponentType {
  const requireMap: Record<string, unknown> = {
    react: React,
    three: THREE,
    'react-native': {
      ...RNW,
      // mock useWindowDimensions：基于预览容器
      useWindowDimensions: () => ({
        width: opts.containerWidth,
        height: opts.containerHeight,
        scale: 2,
        fontScale: 1,
      }),
      Dimensions: {
        ...RNW.Dimensions,
        get: () => ({ width: opts.containerWidth, height: opts.containerHeight, scale: 2, fontScale: 1 }),
      },
      // Alert web 静默
      Alert: { alert: (...args: unknown[]) => console.log('[Alert]', args[0]) },
    },
    'expo-linear-gradient': { LinearGradient },
    'react-native-safe-area-context': {
      SafeAreaProvider: ({ children }: { children: React.ReactNode }) => React.createElement(View, { style: { flex: 1 } }, children),
      useSafeAreaInsets: () => opts.safeInsets ?? { top: 0, bottom: 0, left: 0, right: 0 },
    },
    'react-native-svg': { __esModule: true, default: MiniSVG.Svg, ...MiniSVG },
    '@expo/vector-icons/Feather': { __esModule: true, default: IconFallback },
    '@expo/vector-icons/MaterialCommunityIcons': { __esModule: true, default: IconFallback },
    '@expo/vector-icons': { Feather: IconFallback, MaterialCommunityIcons: IconFallback },
  };

  const userRequire = (id: string): unknown => {
    if (requireMap[id]) return requireMap[id];
    // 图片资源 → {uri}
    if (/\.(png|jpe?g|webp|gif)$/i.test(id)) {
      return { uri: opts.assetMap[id] || placeholderFor(id) };
    }
    throw new Error(`当前本地预览不支持模块「${id}」。请将本地组件合并到此文件，或使用 Snack 运行该依赖。`);
  };

  const module = { exports: {} as Record<string, unknown> };
  const fn = new Function('require', 'module', 'exports', 'React', code);
  fn(userRequire, module, module.exports, React);

  const exported = module.exports as { default?: unknown };
  const comp = exported.default;
  if (!comp || (typeof comp !== 'function' && typeof comp !== 'object')) {
    throw new Error('代码没有导出默认组件（export default function App()）');
  }
  return comp as unknown as React.ComponentType;
}

/** ErrorBoundary：用户代码渲染异常不炸主应用 */
export class RuntimeErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[runtime render error]', error);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ padding: 20, alignItems: 'center' }}>
          <Text style={{ color: '#B43A27', fontSize: 13, fontWeight: '700' }}>
            渲染出错：{String(this.state.error.message).slice(0, 300)}
          </Text>
          <Text style={{ color: '#888', fontSize: 11, marginTop: 8 }}>
            修改左侧源码后会自动重新预览
          </Text>
        </View>
      );
    }
    return this.props.children as React.ReactElement;
  }
}

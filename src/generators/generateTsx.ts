import { backgroundFirst } from '../utils/pageBackground';
import { buttonShapePath } from '../utils/buttonShape';
import { responsiveJsx, flowRowSource, type ResponsiveLayout } from './responsiveLayout';
import type {
  CanvasElement,
  ImageCanvasElement,
  ButtonCanvasElement,
  TextCanvasElement,
  BubbleCanvasElement,
  ExportMode,
} from '../types/editor';
import { collectImports, renderImports } from './generateImports';
import {
  generateStyleEntry,
  styleName,
  generateTextStyle,
  generateFullButtonStyles,
  generateBubbleTextStyle,
  generateBubbleTailStyle,
  plainDim,
  scaleDim,
  type DimWrap,
} from './generateStyles';

export interface GenerateOptions {
  responsiveLayout?: ResponsiveLayout;
  /** fixed：按基准尺寸输出固定像素；adaptive：运行时按屏幕宽等比缩放 */
  mode?: ExportMode;
  /** 基准宽度（adaptive 模式下使用） */
  baseWidth?: number;
  backgroundColor?: string;
}

function gradientStartEnd(direction: string): { start: string; end: string } {
  switch (direction) {
    case 'horizontal':
      return { start: '{ x: 0, y: 0 }', end: '{ x: 1, y: 0 }' };
    case 'vertical':
      return { start: '{ x: 0, y: 0 }', end: '{ x: 0, y: 1 }' };
    case 'diagonal':
    default:
      return { start: '{ x: 0, y: 0 }', end: '{ x: 1, y: 1 }' };
  }
}

/**
 * 基于元素名+类型生成语义化的事件函数名
 */
function handlerName(el: CanvasElement): string {
  const base = styleName(el);
  if (el.type === 'button') {
    return `handle${base.charAt(0).toUpperCase() + base.slice(1)}Press`;
  }
  return `handle${base.charAt(0).toUpperCase() + base.slice(1)}`;
}

function renderElementJSX(el: CanvasElement): string {
  const name = styleName(el);
  if (el.type === 'image') {
    const img = el as ImageCanvasElement;
    return [
      `      <Image`,
      `        source={${img.assetName}}`,
      `        resizeMode="${img.resizeMode}"`,
      `        style={styles.${name}}`,
      `      />`,
    ].join('\n');
  }
  if (el.type === 'button') {
    const btn = el as ButtonCanvasElement;
    const handler = handlerName(el);
    const path = buttonShapePath(btn);
    if (path) {
      const gradient = `shape-${btn.id}`;
      const colors = btn.gradientColors;
      return `<Pressable onPress={${handler}} style={({ pressed }) => [styles.${name}, pressed && styles.${name}Pressed]}>
        <Svg width="100%" height="100%" viewBox="0 0 ${btn.width} ${btn.height}" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          <Defs><SvgLinearGradient id=${JSON.stringify(gradient)} x1="0" y1="0" x2="${btn.gradientDirection === 'vertical' ? '0' : '1'}" y2="${btn.gradientDirection === 'horizontal' ? '0' : '1'}">
            <Stop offset="0%" stopColor=${JSON.stringify(colors[0] || btn.backgroundColor)}/><Stop offset="100%" stopColor=${JSON.stringify(colors[1] || colors[0] || btn.backgroundColor)}/>
          </SvgLinearGradient></Defs>
          <Path d=${JSON.stringify(path)} fill=${JSON.stringify(btn.backgroundType === 'gradient' ? `url(#${gradient})` : btn.backgroundColor)} stroke=${JSON.stringify(btn.borderColor)} strokeWidth={${btn.borderWidth}}/>
        </Svg>
        <Text style={styles.${name}Text}>${escapeText(btn.text)}</Text>
      </Pressable>`;
    }
    const inner: string[] = [];

    inner.push(`      <Pressable`);
    inner.push(`        onPress={${handler}}`);
    inner.push(`        style={({ pressed }) => [`);
    inner.push(`          styles.${name},`);
    inner.push(`          pressed && styles.${name}Pressed,`);
    inner.push(`        ]}`);
    inner.push(`      >`);

    if (btn.backgroundType === 'gradient') {
      const { start, end } = gradientStartEnd(btn.gradientDirection);
      const colors = `[${btn.gradientColors.map((c) => `'${c}'`).join(', ')}]`;
      inner.push(`        <LinearGradient`);
      inner.push(`          colors={${colors}}`);
      inner.push(`          start={${start}}`);
      inner.push(`          end={${end}}`);
      inner.push(`          style={styles.${name}Gradient}`);
      inner.push(`        >`);
      inner.push(`          <Text style={styles.${name}Text}>${escapeText(btn.text)}</Text>`);
      inner.push(`        </LinearGradient>`);
    } else if (btn.backgroundType === 'image' && btn.backgroundAssetName) {
      inner.push(`        <Image source={${btn.backgroundAssetName}} resizeMode="stretch" style={StyleSheet.absoluteFill} />`);
      inner.push(`        <Text style={styles.${name}Text}>${escapeText(btn.text)}</Text>`);
    } else {
      inner.push(`        <Text style={styles.${name}Text}>${escapeText(btn.text)}</Text>`);
    }
    inner.push(`      </Pressable>`);
    return inner.join('\n');
  }
  if (el.type === 'bubble') {
    const bub = el as BubbleCanvasElement;
    const hasTail = bub.tailDirection !== 'none' && bub.tailSize > 0;
    const inner: string[] = [];
    inner.push(`      <View style={styles.${name}}>`);
    inner.push(`        <Text style={styles.${name}Text}>${escapeText(bub.text)}</Text>`);
    if (hasTail) {
      inner.push(`        <View style={styles.${name}Tail} />`);
    }
    inner.push(`      </View>`);
    return inner.join('\n');
  }
  // text
  const text = el as TextCanvasElement;
  const textLines = text.numberOfLines > 0 ? ` numberOfLines={${text.numberOfLines}}` : '';
  return [
    `      <Text`,
    `        style={styles.${name}}${textLines}`,
    `      >`,
    `        ${escapeText(text.text)}`,
    `      </Text>`,
  ].join('\n');
}

function escapeText(s: string): string {
  return `{${JSON.stringify(s)}}`;
}

/**
 * 生成完整 GeneratedScreen.tsx
 * mode = 'fixed'    → 按基准尺寸输出固定像素值
 * mode = 'adaptive'  → 运行时按 屏幕宽/基准宽 等比缩放（s() 包装所有尺寸）
 */
export function generateTsx(
  elements: CanvasElement[],
  opts: GenerateOptions = {},
): string {
  const responsive = opts.mode === 'adaptive' && !!opts.responsiveLayout;
  const adaptive = opts.mode === 'adaptive';
  elements = [...elements].sort(backgroundFirst);
  const baseWidth = opts.baseWidth ?? 390;
  const dim: DimWrap = adaptive ? scaleDim : plainDim;

  const importSet = collectImports(elements, { adaptive });
  if (responsive) importSet.reactNative.add('ScrollView');
  const imports = renderImports(importSet) + (responsive ? "\nimport { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';" : '');

  const jsx = responsive ? responsiveJsx(elements, opts.responsiveLayout!, renderElementJSX, styleName) : elements.map((el) => renderElementJSX(el)).join('\n\n');

  // 事件函数: 每个按钮一个语义化 handler
  const buttonElements = elements.filter((e) => e.type === 'button');
  const handlers: string[] = [];
  for (const btn of buttonElements) {
    const handler = handlerName(btn);
    handlers.push(
      `  const ${handler} = () => {`,
      `    // TODO: 按钮点击事件`,
      `  };`,
    );
  }

  // StyleSheet — 渐变按钮用独立 outer/gradient/pressed 样式
  const styleEntries: string[] = [];
  for (const el of elements) {
    if (el.type === 'button') {
      const btn = el as ButtonCanvasElement;
      if (buttonShapePath(btn)) {
        styleEntries.push(generateStyleEntry({ ...btn, backgroundType: 'solid', backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }, dim));
        styleEntries.push(...generateButtonTextAndPressed(btn, dim));
      } else if (btn.backgroundType === 'gradient') {
        // 渐变按钮: 使用完整按钮样式组（outer + gradient + text + pressed）
        styleEntries.push(...generateFullButtonStyles(btn, dim));
      } else {
        // 非渐变按钮: 使用通用样式 + text 样式
        styleEntries.push(generateStyleEntry(el, dim));
        styleEntries.push(...generateButtonTextAndPressed(el as ButtonCanvasElement, dim));
      }
    } else if (el.type === 'bubble') {
      // 气泡: 主体 + 文字 + 尾巴
      styleEntries.push(generateStyleEntry(el, dim));
      styleEntries.push(generateBubbleTextStyle(el as BubbleCanvasElement, dim));
      const tail = generateBubbleTailStyle(el as BubbleCanvasElement, dim);
      if (tail) styleEntries.push(tail);
    } else {
      styleEntries.push(generateStyleEntry(el, dim));
    }
  }

  // 自适应模式的缩放工具
  const scaleHelper = adaptive
    ? [
        '// ============================================================',
        '// 等比自适应：所有尺寸按 屏幕宽 / 基准宽 等比缩放',
        `// 基准宽 ${baseWidth}（在 Expo UI Builder 中设置）`,

        '// ============================================================',
        `const BASE_WIDTH = ${baseWidth};`,

        '',
      ]
    : [];

  const headerNote = adaptive
    ? 'Expo React Native · 等比自适应（基准 ' + baseWidth + '）'
    : 'Expo React Native · 绝对定位 · 固定像素';

  return [
    '// ============================================================',
    '// 由 Expo UI Builder 自动生成',
    `// ${headerNote}`,
    '// ============================================================',
    imports,
    '',
    ...scaleHelper,
    ...(responsive ? [
      'export default function GeneratedScreen() { return <SafeAreaProvider style={{ flex: 1 }}><ResponsiveScreen /></SafeAreaProvider>; }',
      'function ResponsiveScreen() {',
      '  const insets = useSafeAreaInsets();',
      '  const { width: windowWidth } = useWindowDimensions();',
      '  const [measuredWidth, setMeasuredWidth] = React.useState<number | null>(null);',
      '  const contentWidth = Math.max(1, Math.min((measuredWidth ?? windowWidth) - insets.left - insets.right, BASE_WIDTH));',
      '  const s = (v: number) => v * contentWidth / BASE_WIDTH;',
      '  const styles = createStyles(s);',
    ] : ['export default function GeneratedScreen() {', ...(adaptive ? ['  const { width } = useWindowDimensions();', '  const s = (v: number) => Math.round(v * width / BASE_WIDTH * 100) / 100;', '  const styles = createStyles(s);'] : [])]),
    handlers.length ? handlers.join('\n') : '',
    '  return (',
    responsive ? '    <View style={styles.container} onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}>' : '    <View style={styles.container}>',
    jsx || '      {/* 暂无元素 */}',
    '    </View>',
    '  );',
    '}',
    responsive ? flowRowSource : '',
    '',
    adaptive ? 'const createStyles = (s: (v: number) => number) => StyleSheet.create({' : 'const styles = StyleSheet.create({',
    '  container: {',
    '    flex: 1,',
    "    position: 'relative',",
    `    backgroundColor: ${JSON.stringify(opts.backgroundColor ?? '#FFFFFF')},`,
    '    overflow: \'hidden\',',
    '  },',
    styleEntries.join('\n'),
    '});',
    '',
  ].filter((line) => line !== null).join('\n');
}

function generateButtonTextAndPressed(btn: ButtonCanvasElement, dim: DimWrap): string[] {
  const name = styleName(btn as unknown as CanvasElement);
  return [
    `    ${name}Text: {`,
    `      color: '${btn.textColor}',`,
    `      fontSize: ${dim(btn.fontSize)},`,
    `      fontWeight: '${btn.fontWeight}',`,
    `      letterSpacing: ${dim(btn.letterSpacing)},`,
    `      textAlign: '${btn.textAlign}',`,
    `      textAlignVertical: 'center',`,
    `    },`,
    `    ${name}Pressed: {`,
    '      opacity: 0.82,',
    '      transform: [{ scale: 0.97 }],',
    '    },',
  ];
}

// 重导出便于外部使用
export { generateTextStyle };

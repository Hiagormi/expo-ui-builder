import { nativeFontWeight } from '../utils/fontWeight';
import type {
  CanvasElement,
  ImageCanvasElement,
  ButtonCanvasElement,
  TextCanvasElement,
  BubbleCanvasElement,
} from '../types/editor';

function num(n: number): string {
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0';
}

/**
 * 尺寸包装器：
 * - fixed 模式：直接输出数字 (24)
 * - adaptive 模式：包装为 s(24)，运行时按 屏幕宽/基准宽 等比缩放
 */
export type DimWrap = (n: number) => string;

export const plainDim: DimWrap = (n) => num(n);
export const scaleDim: DimWrap = (n) => `s(${num(n)})`;

/**
 * 生成元素的 StyleSheet 样式条目
 */
export function generateStyleEntry(el: CanvasElement, dim: DimWrap = plainDim): string {
  const key = styleKey(el);
  if (el.type === 'image' && el.isPageBackground) {
    return `  ${key}: {\n    position: 'absolute',\n    left: 0,\n    top: 0,\n    width: '100%',\n    height: '100%',\n    opacity: ${num(el.opacity)},\n  },`;
  }
  const lines: string[] = [
    '  position: \'absolute\',',
    `  left: ${dim(el.x)},`,
    `  top: ${dim(el.y)},`,
    `  width: ${dim(el.width)},`,
    `  height: ${dim(el.height)},`,
    `  opacity: ${num(el.opacity)},`,
    `  transform: [{ rotate: '${num(el.rotation)}deg' }],`,
  ];

  if (el.type === 'image') {
    const img = el as ImageCanvasElement;
    if (img.borderRadius > 0) {
      lines.push(`  borderRadius: ${dim(img.borderRadius)},`);
    }
  } else if (el.type === 'button') {
    const btn = el as ButtonCanvasElement;
    lines.push("  justifyContent: 'center',");

    // 纯色背景
    if (btn.backgroundType === 'solid') {
      lines.push(`  backgroundColor: '${btn.backgroundColor}',`);
    }

    // 边框
    if (btn.borderWidth > 0) {
      lines.push(`  borderWidth: ${dim(btn.borderWidth)},`);
      lines.push(`  borderColor: '${btn.borderColor}',`);
    }

    // 四角独立 vs 统一
    const corners = [
      btn.borderTopLeftRadius,
      btn.borderTopRightRadius,
      btn.borderBottomRightRadius,
      btn.borderBottomLeftRadius,
    ];
    const allSame = corners.every((c) => c === corners[0]);
    if (allSame) {
      if (btn.borderRadius > 0) lines.push(`  borderRadius: ${dim(btn.borderRadius)},`);
    } else {
      lines.push(`  borderTopLeftRadius: ${dim(btn.borderTopLeftRadius)},`);
      lines.push(`  borderTopRightRadius: ${dim(btn.borderTopRightRadius)},`);
      lines.push(`  borderBottomRightRadius: ${dim(btn.borderBottomRightRadius)},`);
      lines.push(`  borderBottomLeftRadius: ${dim(btn.borderBottomLeftRadius)},`);
    }

    // 阴影（外层负责）
    if (btn.shadowEnabled) {
      lines.push(`  shadowColor: '${btn.shadowColor}',`);
      lines.push(`  shadowOffset: { width: ${dim(btn.shadowOffsetX)}, height: ${dim(btn.shadowOffsetY)} },`);
      lines.push(`  shadowOpacity: ${num(btn.shadowOpacity)},`);
      lines.push(`  shadowRadius: ${dim(btn.shadowRadius)},`);
      if (btn.elevation > 0) {
        lines.push(`  elevation: ${dim(btn.elevation)},`);
      }
    }

    // 渐变按钮需要 overflow: hidden 裁剪内部渐变
    if (btn.backgroundType === 'gradient' || btn.backgroundType === 'image') {
      lines.push('  overflow: \'hidden\',');
    }
  } else if (el.type === 'text') {
    lines.push("  justifyContent: 'center',", "  overflow: 'hidden',");
    return `    ${key}Box: {\n${lines.join('\n')}\n    },\n    ${key}: {\n${generateTextStyle(el, dim)}\n    },`;
  } else if (el.type === 'bubble') {
    const bub = el as BubbleCanvasElement;
    lines.push(`  backgroundColor: '${bub.backgroundColor}',`);
    lines.push(`  borderRadius: ${dim(bub.borderRadius)},`);
    if (bub.borderWidth > 0) {
      lines.push(`  borderWidth: ${dim(bub.borderWidth)},`);
      lines.push(`  borderColor: '${bub.borderColor}',`);
    }
    lines.push("  alignItems: 'stretch',");
    lines.push('  justifyContent: \'center\',');
  }

  return `    ${key}: {\n${lines.join('\n')}\n    },`;
}

/**
 * 按钮外层 (Pressable) 样式 — 用于渐变/图片背景按钮
 * 负责定位、圆角、阴影，内容由 Inner 层填充
 */
export function generateButtonOuterStyle(btn: ButtonCanvasElement, dim: DimWrap = plainDim): string {
  const name = styleKey(btn as unknown as CanvasElement);
  const lines: string[] = [
    '  position: \'absolute\',',
    `  left: ${dim(btn.x)},`,
    `  top: ${dim(btn.y)},`,
    `  width: ${dim(btn.width)},`,
    `  height: ${dim(btn.height)},`,
    `  opacity: ${num(btn.opacity)},`,
    `  transform: [{ rotate: '${num(btn.rotation)}deg' }],`,
    `  borderRadius: ${dim(btn.borderRadius)},`,
  ];

  // 阴影
  if (btn.shadowEnabled) {
    lines.push(`  shadowColor: '${btn.shadowColor}',`);
    lines.push(`  shadowOffset: { width: ${dim(btn.shadowOffsetX)}, height: ${dim(btn.shadowOffsetY)} },`);
    lines.push(`  shadowOpacity: ${num(btn.shadowOpacity)},`);
    lines.push(`  shadowRadius: ${dim(btn.shadowRadius)},`);
    if (btn.elevation > 0) {
      lines.push(`  elevation: ${dim(btn.elevation)},`);
    }
  }

  lines.push('  overflow: \'hidden\',');

  return `    ${name}: {\n${lines.join('\n')}\n    },`;
}

/**
 * 按钮渐变内层样式 — 铺满外层，负责圆角 + 内容居中
 * 不使用 absoluteFill，而是 flex:1 撑满
 */
export function generateButtonGradientStyle(btn: ButtonCanvasElement, dim: DimWrap = plainDim): string {
  const name = styleKey(btn as unknown as CanvasElement);
  const lines = [
    `    ${name}Gradient: {`,
    '      flex: 1,',
    `      borderRadius: ${dim(btn.borderRadius)},`,
    "      alignItems: 'stretch',",
    '      justifyContent: \'center\',',
  ];
  // 边框
  if (btn.borderWidth > 0) {
    lines.push(`      borderWidth: ${dim(btn.borderWidth)},`);
    lines.push(`      borderColor: '${btn.borderColor}',`);
  }
  lines.push('    },');
  return lines.join('\n');
}

/**
 * 按钮文字样式
 */
export function generateButtonTextStyle(btn: ButtonCanvasElement, dim: DimWrap = plainDim): string {
  const name = styleKey(btn as unknown as CanvasElement);
  const lines = [
    `    ${name}Text: {`,
    `      color: '${btn.textColor}',`,
    `      fontSize: ${dim(btn.fontSize)},`,
    `      fontWeight: '${nativeFontWeight(btn.fontWeight)}',`,
    `      letterSpacing: ${dim(btn.letterSpacing)},`,
    `      textAlign: '${btn.textAlign}',`,
    ...(btn.textAlign !== 'center' && (!btn.shape || btn.shape === 'rounded') ? [`      paddingHorizontal: ${dim(12)},`] : []),
    `      textAlignVertical: 'center',`,
    `    },`,
  ];
  return lines.join('\n');
}

/**
 * 按钮 pressed 样式
 */
export function generateButtonPressedStyle(btn: ButtonCanvasElement): string {
  const name = styleKey(btn as unknown as CanvasElement);
  return [
    `    ${name}Pressed: {`,
    `      opacity: ${num(btn.opacity * 0.82)},`,
    `      transform: [{ rotate: '${num(btn.rotation)}deg' }, { scale: 0.97 }],`,
    `    },`,
  ].join('\n');
}

/**
 * 文字元素样式（完整）
 */
export function generateTextStyle(text: TextCanvasElement, dim: DimWrap = plainDim): string {
  const lines = [
    `  color: '${text.color}',`,
    `  fontSize: ${dim(text.fontSize)},`,
    `  fontWeight: '${nativeFontWeight(text.fontWeight)}',`,
    ...(text.fontFamily ? [`  fontFamily: ${JSON.stringify(text.fontFamily)},`] : []),
    `  lineHeight: ${dim(text.lineHeight)},`,
    `  letterSpacing: ${dim(text.letterSpacing)},`,
    `  textAlign: '${text.textAlign}',`,
  ];
  return lines.join('\n');
}

function styleKey(el: CanvasElement): string {
  // The prefix protects numeric IDs and handler casing. The final separator reserves style suffixes.
  const id = el.id.replace(/[^a-zA-Z0-9]/gu, ch => '_' + ch.codePointAt(0)!.toString(16) + '_');
  return `layer_${id}_`;
}

export function styleName(el: CanvasElement): string {
  return styleKey(el);
}

export function textVar(el: TextCanvasElement): string {
  return styleKey(el);
}

/**
 * 生成完整按钮样式组（outer + gradient + text + pressed）
 */
export function generateFullButtonStyles(btn: ButtonCanvasElement, dim: DimWrap = plainDim): string[] {
  return [
    generateButtonOuterStyle(btn, dim),
    generateButtonGradientStyle(btn, dim),
    generateButtonTextStyle(btn, dim),
    generateButtonPressedStyle(btn),
  ];
}

// ============================================================
// 气泡样式
// ============================================================

/**
 * 气泡文字样式
 */
export function generateBubbleTextStyle(bub: BubbleCanvasElement, dim: DimWrap = plainDim): string {
  const name = styleKey(bub as unknown as CanvasElement);
  const lines = [
    `    ${name}Text: {`,
    `      color: '${bub.textColor}',`,
    `      fontSize: ${dim(bub.fontSize)},`,
    `      fontWeight: '${nativeFontWeight(bub.fontWeight)}',`,
    `      lineHeight: ${dim(bub.lineHeight)},`,
    `      letterSpacing: ${dim(bub.letterSpacing)},`,
    `      textAlign: '${bub.textAlign}',`,
    `      textAlignVertical: 'center',`,
    ...(bub.textAlign === 'center' ? [] : [`      paddingHorizontal: ${dim(12)},`]),
    `    },`,
  ];
  return lines.join('\n');
}

/**
 * 气泡尾巴样式（CSS border 三角技巧，与编辑器预览一致）
 * 尾巴贴在气泡框边缘外侧，外层 View 不能设 overflow: 'hidden'。
 */
export function generateBubbleTailStyle(bub: BubbleCanvasElement, dim: DimWrap = plainDim): string | null {
  if (bub.tailDirection === 'none' || bub.tailSize <= 0) return null;
  const name = styleKey(bub as unknown as CanvasElement);
  const t = bub.tailSize;
  const half = Math.round(t / 2);
  const pointingDown = bub.tailDirection.startsWith('bottom');
  const colorKey = pointingDown ? 'borderTopColor' : 'borderBottomColor';

  const lines: string[] = [`  position: 'absolute',`];

  // 水平定位
  switch (bub.tailDirection) {
    case 'bottom-left':
    case 'top-left':
      lines.push(`  left: ${dim(18)},`);
      break;
    case 'bottom-right':
    case 'top-right':
      lines.push(`  right: ${dim(18)},`);
      break;
    case 'bottom-center':
      lines.push(`  left: '50%',`);
      lines.push(`  marginLeft: ${dim(-half)},`);
      break;
  }
  // 垂直定位：贴气泡边
  lines.push(pointingDown ? `  top: '100%',` : `  bottom: '100%',`);

  lines.push(
    `  width: 0,`,
    `  height: 0,`,
    `  borderLeftWidth: ${dim(half)},`,
    `  borderRightWidth: ${dim(half)},`,
    `${pointingDown ? 'borderTop' : 'borderBottom'}Width: ${dim(t)},`,
    `  borderLeftColor: 'transparent',`,
    `  borderRightColor: 'transparent',`,
    `  ${colorKey}: '${bub.backgroundColor}',`,
  );

  return `    ${name}Tail: {\n${lines.join('\n')}\n    },`;
}

// ============================================================
// 精简 Web SVG 组件集（替代 react-native-svg 的 web 渲染）
// 直接渲染 DOM SVG，支持用户模板中的常用标签：
// Svg / Defs / RadialGradient / LinearGradient / Stop / Rect /
// Circle / Ellipse / Line / Path / Polygon / Polyline / G / Text
// ============================================================

import React from 'react';

/** RN style 对象 → DOM style（数字补 px） */
function toDomStyle(style: unknown): React.CSSProperties {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(toDomStyle));
  if (!style || typeof style !== 'object') return {};
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(style as Record<string, unknown>)) {
    if (typeof v === 'number' && !unitless.has(k)) out[k] = `${v}px`;
    else out[k] = v as string | number;
  }
  return out;
}

const unitless = new Set(['opacity', 'flex', 'flexGrow', 'flexShrink', 'zIndex', 'fontWeight', 'lineHeight', 'zoom', 'flexBasis']);

/** 通用 SVG 元素工厂 */
function makeSvgTag(domTag: string) {
  const Comp = (props: any) => {
    const { style, ...rest } = props || {};
    // 剥离 RN 特有 props，避免 DOM warning
    delete rest.pointerEvents;
    return React.createElement(domTag, {
      ...rest,
      style: style ? toDomStyle(style) : undefined,
    });
  };
  Comp.displayName = domTag;
  return Comp;
}

/** Svg 根：svg 标签，尺寸优先取 props，其次 style */
const Svg = (props: any) => {
  const { style, width, height, viewBox, ...rest } = props || {};
  delete rest.pointerEvents;
  const domStyle = style ? toDomStyle(style) : undefined;
  return React.createElement('svg', {
    ...rest,
    width: width ?? (domStyle as any)?.width,
    height: height ?? (domStyle as any)?.height,
    viewBox,
    style: domStyle,
    xmlns: 'http://www.w3.org/2000/svg',
  });
};
Svg.displayName = 'Svg';

export const MiniSVG = {
  Svg,
  Defs: makeSvgTag('defs'),
  RadialGradient: makeSvgTag('radialGradient'),
  LinearGradient: makeSvgTag('linearGradient'),
  Stop: makeSvgTag('stop'),
  Rect: makeSvgTag('rect'),
  Circle: makeSvgTag('circle'),
  Ellipse: makeSvgTag('ellipse'),
  Line: makeSvgTag('line'),
  Path: makeSvgTag('path'),
  Polygon: makeSvgTag('polygon'),
  Polyline: makeSvgTag('polyline'),
  G: makeSvgTag('g'),
  Text: makeSvgTag('text'),
  TSpan: makeSvgTag('tspan'),
  ClipPath: makeSvgTag('clipPath'),
  Use: makeSvgTag('use'),
  Mask: makeSvgTag('mask'),
  Symbol: makeSvgTag('symbol'),
};

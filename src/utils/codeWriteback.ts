// ============================================================
// 写回源码：把画布元素当前值，替换回导入源码的对应字符区间。
// 外科手术式补丁——只动数字/颜色字面量，模板其余代码原样保留。
// ============================================================

import type {
  CanvasElement,
  ImageCanvasElement,
  ButtonCanvasElement,
  TextCanvasElement,
  BubbleCanvasElement,
  ElementSourceMap,
  ImportedCodeState,
} from '../types/editor';

interface Replacement {
  start: number;
  end: number;
  text: string;
  /** 调试用：哪个元素哪个属性 */
  desc: string;
}

export interface WriteBackResult {
  code: string;
  patchCount: number;
}

function fmtNum(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** 元素类型 → 主样式要写回的属性值表 */
function mainStyleValues(el: CanvasElement): Record<string, number | string> {
  const values: Record<string, number | string> = {
    left: el.x,
    top: el.y,
    width: el.width,
    height: el.height,
    opacity: el.opacity,
  };
  if (el.type === 'image') {
    const img = el as ImageCanvasElement;
    if (img.borderRadius > 0) values.borderRadius = img.borderRadius;
  } else if (el.type === 'button') {
    const btn = el as ButtonCanvasElement;
    if (btn.borderRadius > 0) values.borderRadius = btn.borderRadius;
    if (btn.borderWidth > 0) values.borderWidth = btn.borderWidth;
    if (btn.backgroundType === 'solid') values.backgroundColor = btn.backgroundColor;
  } else if (el.type === 'bubble') {
    const bub = el as BubbleCanvasElement;
    if (bub.borderRadius > 0) values.borderRadius = bub.borderRadius;
    if (bub.borderWidth > 0) values.borderWidth = bub.borderWidth;
    values.backgroundColor = bub.backgroundColor;
  }
  return values;
}

/** 元素类型 → 内层文字样式要写回的属性值表 */
function textStyleValues(el: CanvasElement): Record<string, number | string> {
  if (el.type === 'text') {
    const t = el as TextCanvasElement;
    return {
      fontSize: t.fontSize,
      color: t.color,
      lineHeight: t.lineHeight,
      letterSpacing: t.letterSpacing,
    };
  }
  if (el.type === 'button') {
    const b = el as ButtonCanvasElement;
    return {
      fontSize: b.fontSize,
      color: b.textColor,
      letterSpacing: b.letterSpacing,
    };
  }
  if (el.type === 'bubble') {
    const bub = el as BubbleCanvasElement;
    return {
      fontSize: bub.fontSize,
      color: bub.textColor,
      lineHeight: bub.lineHeight,
      letterSpacing: bub.letterSpacing,
    };
  }
  return {};
}

/**
 * 写回：按导入时记录的字符区间，把当前元素值替换进原源码。
 * 只替换导入时存在的字面量属性，不新增、不删除属性。
 */
export function writeBackCode(
  imported: ImportedCodeState,
  elements: CanvasElement[],
): WriteBackResult {
  const repls: Replacement[] = [];

  for (const el of elements) {
    const mapping: ElementSourceMap | undefined = imported.sourceMap[el.id];
    if (!mapping) continue;

    // 主样式值（几何 + 类型专属）
    const mainValues = mainStyleValues(el);

    // 独立 Text 元素：fontSize/color 等就在主样式条目里
    if (el.type === 'text') {
      Object.assign(mainValues, textStyleValues(el));
    }

    for (const range of mapping.ranges) {
      const v = mainValues[range.prop];
      if (v === undefined) continue;
      const text = range.kind === 'string' ? `'${v}'` : fmtNum(v as number);
      const old = imported.source.slice(range.start, range.end);
      if (old !== text) {
        repls.push({ start: range.start, end: range.end, text, desc: `${el.name}.${range.prop}` });
      }
    }

    // 内层文字样式
    if (mapping.textRanges) {
      const textValues = textStyleValues(el);
      for (const range of mapping.textRanges) {
        const v = textValues[range.prop];
        if (v === undefined) continue;
        const text = range.kind === 'string' ? `'${v}'` : fmtNum(v as number);
        const old = imported.source.slice(range.start, range.end);
        if (old !== text) {
          repls.push({ start: range.start, end: range.end, text, desc: `${el.name}.text.${range.prop}` });
        }
      }
    }
  }

  // 按位置倒序替换，避免偏移失效
  repls.sort((a, b) => b.start - a.start);
  let code = imported.source;
  for (const r of repls) {
    code = code.slice(0, r.start) + r.text + code.slice(r.end);
  }

  return { code, patchCount: repls.length };
}

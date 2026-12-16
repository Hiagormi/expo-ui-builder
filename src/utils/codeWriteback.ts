// ============================================================
// 写回源码：把画布元素当前值，替换回导入源码的对应字符区间。
// 外科手术式补丁——只动可定位的样式与静态文字字面量，模板其余代码原样保留。
// ============================================================

import { nativeFontWeight } from './fontWeight';
import type {
  CanvasElement,
  ImageCanvasElement,
  ButtonCanvasElement,
  TextCanvasElement,
  BubbleCanvasElement,
  StylePropRange,
  ImportedCodeState,
} from '../types/editor';

interface Replacement {
  start: number;
  end: number;
  text: string;
}

export interface WriteBackResult {
  code: string;
  patchCount: number;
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
    values.borderRadius = img.borderRadius;
  } else if (el.type === 'button') {
    const btn = el as ButtonCanvasElement;
    values.borderRadius = btn.borderRadius;
    values.borderWidth = btn.borderWidth;
    values.borderColor = btn.borderColor;
    if (btn.backgroundType === 'solid') values.backgroundColor = btn.backgroundColor;
  } else if (el.type === 'bubble') {
    const bub = el as BubbleCanvasElement;
    values.borderRadius = bub.borderRadius;
    values.borderWidth = bub.borderWidth;
    values.borderColor = bub.borderColor;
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
      fontWeight: t.fontWeight,
      textAlign: t.textAlign,
      color: t.color,
      lineHeight: t.lineHeight,
      letterSpacing: t.letterSpacing,
    };
  }
  if (el.type === 'button') {
    const b = el as ButtonCanvasElement;
    return {
      fontSize: b.fontSize,
      fontWeight: b.fontWeight,
      textAlign: b.textAlign,
      color: b.textColor,
      letterSpacing: b.letterSpacing,
    };
  }
  if (el.type === 'bubble') {
    const bub = el as BubbleCanvasElement;
    return {
      fontSize: bub.fontSize,
      fontWeight: bub.fontWeight,
      textAlign: bub.textAlign,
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
  const patches = new Map<number, Replacement>();
  function patch(start: number, end: number, text: string, prop: string) {
    const previous = patches.get(start);
    if (previous && (previous.end !== end || previous.text !== text)) {
      throw new Error(`多个图层共用样式「${prop}」，修改值不一致。请统一数值、拆分原样式，或切换到重新生成模式。`);
    }
    patches.set(start, { start, end, text });
  }

  function apply(ranges: StylePropRange[], values: Record<string, number | string>) {
    for (const { start, end, prop, kind } of ranges) {
      let value = values[prop];
      if (value === undefined) continue;
      const old = imported.source.slice(start, end);
      if (prop === 'fontWeight') {
        if (String(value) === (kind === 'number' ? String(Number(old)) : old.slice(1, -1))) {
          patch(start, end, old, prop);
          continue;
        }
        const weight = nativeFontWeight(String(value));
        value = kind === 'number' && Number(weight) ? Number(weight) : weight;
      } else if (typeof value !== kind) continue;
      if (typeof value === 'number') {
        patch(start, end, Number(old) === value ? old : String(value), prop);
      } else {
        const quoted = JSON.stringify(value);
        const text = old.startsWith("'") ? "'" + quoted.slice(1, -1).replaceAll("'", "\\'") + "'" : quoted;
        patch(start, end, old.slice(1, -1) === value ? old : text, prop);
      }
    }
  }

  for (const el of elements) {
    const mapping = imported.sourceMap[el.id];
    if (!mapping) continue;
    const main = mainStyleValues(el);
    if (el.type === 'text') Object.assign(main, textStyleValues(el));
    apply(mapping.ranges, main);
    if (mapping.textRanges) apply(mapping.textRanges, textStyleValues(el));
    const literal = mapping.textContent;
    if (el.type !== 'image' && literal && literal.value !== el.text) {
      patch(literal.start, literal.end, `{${JSON.stringify(el.text)}}`, '文字');
    }
  }

  const repls = [...patches.values()].filter(r => imported.source.slice(r.start, r.end) !== r.text);
  // 按位置倒序替换，避免偏移失效
  repls.sort((a, b) => b.start - a.start);
  let code = imported.source;
  for (const r of repls) {
    code = code.slice(0, r.start) + r.text + code.slice(r.end);
  }

  return { code, patchCount: repls.length };
}

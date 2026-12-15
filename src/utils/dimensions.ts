import type { DevicePreset, CanvasElement, OverflowWarning } from '../types/editor';

/**
 * 市售机型库（逻辑分辨率 pt/dp）
 * 注意：不同系统版本/显示大小设置下逻辑分辨率可能略有差异，
 * 此处以主流默认设置为准，特殊需求可用「自定义」输入。
 */
export const DEVICE_PRESETS: DevicePreset[] = [
  // ---------- iPhone ----------
  { name: 'iPhone SE', width: 375, height: 667, group: 'iPhone' },
  { name: 'iPhone 13 mini', width: 375, height: 812, group: 'iPhone' },
  { name: 'iPhone 13 / 14', width: 390, height: 844, group: 'iPhone' },
  { name: 'iPhone 15 / 16', width: 393, height: 852, group: 'iPhone' },
  { name: 'iPhone 14 Plus', width: 428, height: 926, group: 'iPhone' },
  { name: 'iPhone 15 Pro Max', width: 430, height: 932, group: 'iPhone' },
  { name: 'iPhone 16 Pro Max', width: 440, height: 956, group: 'iPhone' },

  // ---------- Android ----------
  { name: '三星 Galaxy S24', width: 360, height: 780, group: 'Android' },
  { name: '华为主流机型', width: 360, height: 800, group: 'Android' },
  { name: '小米 14', width: 393, height: 873, group: 'Android' },
  { name: 'OPPO / vivo 主流', width: 393, height: 873, group: 'Android' },
  { name: '三星 S24 Ultra / Pixel 8 Pro', width: 412, height: 915, group: 'Android' },
  { name: '安卓折叠屏（展开）', width: 673, height: 841, group: 'Android' },

  // ---------- 通用 ----------
  { name: '小屏手机', width: 320, height: 568, group: '通用' },
  { name: '标准手机', width: 375, height: 812, group: '通用' },
  { name: '常见安卓', width: 390, height: 844, group: '通用' },
  { name: '大屏手机', width: 430, height: 932, group: '通用' },

  // ---------- 平板 ----------
  { name: 'iPad mini', width: 744, height: 1133, group: '平板' },
  { name: 'iPad Air', width: 820, height: 1180, group: '平板' },
  { name: 'iPad Pro 12.9', width: 1024, height: 1366, group: '平板' },
];

export const DEVICE_GROUPS = ['iPhone', 'Android', '通用', '平板'];

/** 按宽高匹配预设名称，找不到返回 null */
export function matchDeviceName(w: number, h: number): string | null {
  const hit = DEVICE_PRESETS.find((d) => d.width === w && d.height === h);
  return hit ? hit.name : null;
}

export const ZOOM_LEVELS = [0.5, 0.6, 0.75, 0.9, 1];

export const DEFAULT_ZOOM = 0.75;

export const MIN_CANVAS_SIZE = 200;
export const MAX_CANVAS_SIZE = 2000;

export type ScaleMode = 'custom' | 'fit';

/**
 * 计算适应编辑区的缩放比例
 */
export function calcFitScale(
  canvasW: number,
  canvasH: number,
  viewportW: number,
  viewportH: number,
  padding = 48,
): number {
  const scaleX = (viewportW - padding * 2) / canvasW;
  const scaleY = (viewportH - padding * 2) / canvasH;
  return Math.min(scaleX, scaleY, 1);
}

/**
 * 检查所有元素是否超出画布
 */
export function checkOverflows(
  elements: CanvasElement[],
  canvasW: number,
  canvasH: number,
): OverflowWarning[] {
  const warnings: OverflowWarning[] = [];
  for (const el of elements) {
    if (el.hidden) continue;
    // 右侧溢出
    if (el.x + el.width > canvasW) {
      const overflow = Math.round(el.x + el.width - canvasW);
      warnings.push({
        elementId: el.id,
        message: `该元素超出画布右侧 ${overflow}px`,
      });
    }
    // 底部溢出
    if (el.y + el.height > canvasH) {
      const overflow = Math.round(el.y + el.height - canvasH);
      warnings.push({
        elementId: el.id,
        message: `该元素超出画布底部 ${overflow}px`,
      });
    }
    // 左侧溢出
    if (el.x < 0) {
      warnings.push({
        elementId: el.id,
        message: `该元素超出画布左侧 ${Math.round(-el.x)}px`,
      });
    }
    // 顶部溢出
    if (el.y < 0) {
      warnings.push({
        elementId: el.id,
        message: `该元素超出画布顶部 ${Math.round(-el.y)}px`,
      });
    }
  }
  return warnings;
}

import type { CanvasElement, CanvasSettings } from '../types/editor';

export function displayElement(el: CanvasElement, canvas: CanvasSettings): CanvasElement {
  if (el.type !== 'image' || !el.isPageBackground) return el;
  const scale = canvas.proportionalScaling && canvas.baseWidth > 0 ? canvas.width / canvas.baseWidth : 1;
  return { ...el, x: 0, y: 0, width: canvas.width / scale, height: canvas.height / scale, rotation: 0, borderRadius: 0 };
}

export function backgroundFirst(a: CanvasElement, b: CanvasElement) {
  return Number(b.type === 'image' && b.isPageBackground) - Number(a.type === 'image' && a.isPageBackground) || a.zIndex - b.zIndex;
}

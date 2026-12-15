import type { ButtonCanvasElement } from '../types/editor';

/** A sized path shared by the canvas and Expo export. Existing buttons are unchanged. */
export function buttonShapePath(button: ButtonCanvasElement): string | undefined {
  if (button.backgroundType === 'image') return undefined;
  const w = button.width, h = button.height, b = button.borderWidth / 2;
  const r = Math.min(w, h) * .08;
  if (button.shape === 'chamfer') {
    const cut = Math.min(w, h) * .16;
    return `M${b} ${r}L${w-cut} ${b}L${w-b} ${cut}V${h-r}L${w-r} ${h-b}H${r}L${b} ${h-r}Z`;
  }
  if (button.shape === 'ticket') {
    return `M${r} ${b}H${w/2-r}Q${w/2} ${r*2} ${w/2+r} ${b}H${w-r}L${w-b} ${r}V${h/2-r}Q${w-r*2} ${h/2} ${w-b} ${h/2+r}V${h-r}L${w-r} ${h-b}H${r}L${b} ${h-r}V${h/2+r}Q${r*2} ${h/2} ${b} ${h/2-r}V${r}Z`;
  }
  return undefined;
}

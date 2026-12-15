export interface Box { left: number; top: number; width: number; height: number }
export interface Guide { axis: 'x' | 'y'; value: number }
/** Coordinates and threshold are in visible pixels, independent of preview zoom. */
export function alignBox(box: Box, targets: Box[], handle: string, threshold = 6) {
  const result = { ...box };
  const guides: Guide[] = [];
  for (const axis of ['x', 'y'] as const) {
    const pos = axis === 'x' ? 'left' : 'top';
    const size = axis === 'x' ? 'width' : 'height';
    const near = axis === 'x' ? 'l' : 't';
    const far = axis === 'x' ? 'r' : 'b';
    const move = handle === 'move';
    const factors = move ? [0, 0.5, 1] : handle.includes(near) ? [0] : handle.includes(far) ? [1] : [];
    let best: { delta: number; target: number } | undefined;
    for (const target of targets) for (const factor of factors) for (const anchor of [0, 0.5, 1]) {
      const value = target[pos] + target[size] * anchor;
      const delta = value - (box[pos] + box[size] * factor);
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, target: value };
    }
    if (!move && factors.length && !best) for (const target of targets) {
      const delta = (target[size] - box[size]) * (handle.includes(near) ? -1 : 1);
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
        best = { delta, target: box[pos] + (handle.includes(near) ? delta : target[size]) };
      }
    }
    if (best) {
      if (move) result[pos] += best.delta;
      else if (handle.includes(near)) { result[pos] += best.delta; result[size] -= best.delta; }
      else result[size] += best.delta;
      guides.push({ axis, value: best.target });
    }
  }
  return { box: result, guides };
}

import { useLayoutEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

export function useRuntimeHistory(initial: { source: string; assetMap: Record<string, string> }, beforeChange: () => void) {
  const [present, setPresent] = useState(initial);
  const history = useRef({ past: [] as typeof initial[], future: [] as typeof initial[], last: initial, restoring: false });
  const [, redraw] = useState(0);
  useLayoutEffect(() => {
    const h = history.current;
    if (h.last === present) return;
    if (!h.restoring) { h.past = [...h.past.slice(-49), h.last]; h.future = []; }
    h.last = present; h.restoring = false; redraw(value => value + 1);
  }, [present]);
  const change = <K extends keyof typeof initial>(key: K, value: SetStateAction<typeof initial[K]>) => {
    beforeChange();
    setPresent(current => {
      const next = typeof value === 'function' ? (value as (v: typeof initial[K]) => typeof initial[K])(current[key]) : value;
      if (next === current[key] || (key === 'assetMap' && JSON.stringify(next) === JSON.stringify(current[key]))) return current;
      return { ...current, [key]: next };
    });
  };
  const restore = (redo: boolean) => {
    const h = history.current;
    const next = redo ? h.future.shift() : h.past.pop();
    if (!next) return;
    beforeChange();
    if (redo) h.past.push(present); else h.future.unshift(present);
    h.restoring = true; setPresent(next);
  };
  return { ...present, setSource: ((value) => change('source', value)) as Dispatch<SetStateAction<string>>,
    setAssetMap: ((value) => change('assetMap', value)) as Dispatch<SetStateAction<Record<string, string>>>,
    undo: () => restore(false), redo: () => restore(true), canUndo: history.current.past.length > 0, canRedo: history.current.future.length > 0 };
}

import type { PrototypeAction } from '../types/editor';

export interface PrototypeFrame { pageId: string; overlay: boolean }

export function transitionPrototype(stack: PrototypeFrame[], action: PrototypeAction, pageIds: string[]): PrototypeFrame[] {
  if (action.type === 'back') return stack.length > 1 ? stack.slice(0, -1) : stack;
  if (action.type === 'close') return stack.at(-1)?.overlay ? stack.slice(0, -1) : stack;
  if (!pageIds.includes(action.targetPageId)) return stack;
  if (action.type === 'overlay') return [...stack, { pageId: action.targetPageId, overlay: true }];
  const base = [...stack];
  while (base.at(-1)?.overlay) base.pop();
  if (base.at(-1)?.pageId === action.targetPageId) return base;
  return [...base, { pageId: action.targetPageId, overlay: false }];
}

import { useEditorStore } from '../../store/editorStore';
import type { CanvasElement, PrototypeAction } from '../../types/editor';

export default function InteractionInspector({ element }: { element: CanvasElement }) {
  const { pages, updateElement, pushHistory } = useEditorStore();
  const action = element.interaction;
  const commit = (interaction?: PrototypeAction) => {
    pushHistory();
    updateElement(element.id, { interaction });
  };
  return <section style={{ padding: 14, borderBottom: '1px solid var(--line)', display: 'grid', gap: 10 }}>
    <strong>点击交互</strong>
    <select aria-label="点击动作" value={action?.type ?? 'none'} onChange={e => {
      const type = e.target.value;
      if (type === 'none') commit();
      else if (type === 'back' || type === 'close') commit({ type });
      else commit({ type: type as 'navigate' | 'overlay', targetPageId: pages[0]?.id ?? '' });
    }}>
      <option value="none">无交互</option><option value="navigate">跳转页面</option>
      <option value="overlay">打开弹层</option><option value="back">返回上一页</option><option value="close">关闭弹层</option>
    </select>
    {action && 'targetPageId' in action && <select aria-label="交互目标页面" value={action.targetPageId} onChange={e => commit({ ...action, targetPageId: e.target.value })}>
      {!pages.some(p => p.id === action.targetPageId) && <option value={action.targetPageId}>目标页面不存在，请重新选择</option>}
      {pages.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>}
    <small style={{ color: 'var(--ink-3)' }}>在「交互模式」点击此图层触发。可给按钮、图片或文字设置。</small>
  </section>;
}

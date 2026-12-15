import { useEffect, useState } from 'react';
import type { RtElementInfo, StyleNum } from '../../utils/runtimeCompile';
import { POSITION_PROPS, type PositionProp } from '../../utils/runtimeEdit';

const LABELS: Record<PositionProp, string> = {
  fontSize: '文字大小', lineHeight: '文字行高', width: '宽度', height: '高度',
  left: '左偏移 left', right: '右偏移 right', top: '上偏移 top', bottom: '下偏移 bottom',
  marginLeft: '左外边距', marginRight: '右外边距', marginTop: '上外边距', marginBottom: '下外边距',
};

export default function RuntimeElementEditor({ element, styleNums, scope, onPosition, onText, onLocate }: {
  element: RtElementInfo;
  styleNums: StyleNum[];
  scope: 'shared' | 'single';
  onPosition: (prop: PositionProp, value: number) => void;
  onText: (value: string) => void;
  onLocate: () => void;
}) {
  const [prop, setProp] = useState<PositionProp>('left');
  const [number, setNumber] = useState('');
  const [text, setText] = useState(element.text?.value ?? '');
  useEffect(() => setText(element.text?.value ?? ''), [element.text?.value]);
  // 统一改优先取共享样式表的值；单独精修只认当前元素的内联值
  const existing = scope === 'shared'
    ? [...styleNums].reverse().find(n => n.prop === prop) ?? [...element.nums].reverse().find(n => n.prop === prop)
    : [...element.nums].reverse().find(n => n.prop === prop) ?? [...styleNums].reverse().find(n => n.prop === prop);
  return <>
    <div className="group">
      <div className="group-header"><span className="g-title">位置 / 新增方位</span></div>
      <form className="g-body" onSubmit={event => {
        event.preventDefault();
        if (number.trim() && Number.isFinite(Number(number))) onPosition(prop, Number(number));
      }}>
        <label style={{ display: 'block', marginBottom: 8 }}>方位
          <select aria-label="方位属性" value={prop} onChange={e => { setProp(e.target.value as PositionProp); setNumber(''); }} style={{ display: 'block', width: '100%', marginTop: 6 }}>
            {POSITION_PROPS.map(p => <option key={p} value={p}>{LABELS[p]}</option>)}
          </select>
        </label>
        <label style={{ display: 'block', marginBottom: 8 }}>数值（可为负数）
          <input aria-label="方位数值" type="number" step="any" value={number} onChange={e => setNumber(e.target.value)}
            placeholder={existing ? `源码数值 ${existing.value}` : '未设置 / 动态值'} style={{ width: '100%', boxSizing: 'border-box', marginTop: 6 }} />
        </label>
        <button className="btn-ghost" type="submit" disabled={!number.trim() || !Number.isFinite(Number(number))}>应用方位</button>
        <p style={{ fontSize: 11, color: 'var(--ink-3)', lineHeight: 1.7 }}>
          {scope === 'shared'
            ? '统一改：写入共享样式键，所有引用它的元素一起变。无此属性时自动添加到样式表。'
            : '单独精修：写入当前元素的内联样式。left 正数向右、负数向左；top 正数向下、负数向上。'}
        </p>
      </form>
    </div>
    {element.tag === 'Text' && <div className="group">
      <div className="group-header"><span className="g-title">文字内容</span></div>
      <div className="g-body">
        {element.text ? <>
          <textarea aria-label="文字内容" value={text} onChange={e => setText(e.target.value)} rows={4}
            style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }} />
          <button className="btn-ghost" onClick={() => onText(text)} disabled={text === element.text.value}>应用文字</button>
        </> : <p style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.7 }}>此处包含变量、表达式或嵌套文字，请定位源码修改，保留原有逻辑。</p>}
      </div>
    </div>}
    <div style={{ padding: '8px 12px' }}><button className="btn-ghost" onClick={onLocate}>定位源码 · 第 {element.sourceLine} 行</button></div>
  </>;
}

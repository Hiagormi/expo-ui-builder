import { useEffect, useRef, useState } from 'react';
import type { CanvasElement, ProjectPage, PrototypeAction } from '../../types/editor';
import { ImageContent, ButtonContent, TextContent, BubbleContent } from '../canvas/CanvasElement';
import RuntimePagePreview from '../runtime/RuntimePagePreview';
import { backgroundFirst, displayElement } from '../../utils/pageBackground';
import { transitionPrototype, type PrototypeFrame } from '../../utils/prototypeNavigation';

function Content({ element }: { element: CanvasElement }) {
  if (element.type === 'image') return <ImageContent element={element} />;
  if (element.type === 'button') return <ButtonContent element={element} />;
  if (element.type === 'bubble') return <BubbleContent element={element} />;
  return <TextContent element={element} />;
}

function Page({ page, active, hints, onAction }: { page: ProjectPage; active: boolean; hints: boolean; onAction: (action: PrototypeAction) => void }) {
  const { canvas } = page;
  const s = canvas.proportionalScaling ? canvas.width / canvas.baseWidth : 1;
  const elements = [...page.elements].filter(e => !e.hidden).sort(backgroundFirst).map(e => displayElement(e, canvas));
  return <div data-prototype-page={page.id} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: canvas.backgroundColor, pointerEvents: active ? 'auto' : 'none' }}>
    <div style={{ pointerEvents: page.runtime && active ? 'auto' : 'none' }}>
      {page.runtime ? <RuntimePagePreview page={page.runtime} width={canvas.width} height={canvas.height} baseWidth={canvas.baseWidth} proportionalScaling={canvas.proportionalScaling} /> : elements.map(el => <div key={el.id} style={{ position: 'absolute', left: el.x * s, top: el.y * s, width: el.width, height: el.height, transformOrigin: 'top left', transform: `scale(${s}) rotate(${el.rotation}deg)`, opacity: el.opacity }}><Content element={el} /></div>)}
    </div>
    {active && elements.filter(e => e.interaction).map((el, index) => <button key={el.id}
      data-prototype-hotspot={el.id} aria-label={el.name} title={el.name}
      onClick={() => onAction(el.interaction!)}
      style={{ position: 'absolute', left: el.x * s, top: el.y * s, width: el.width * s, height: el.height * s, transform: `rotate(${el.rotation}deg)`, zIndex: index + 1, border: hints ? '2px dashed #2785ff' : 'none', borderRadius: 4, background: hints ? 'rgba(39,133,255,.14)' : 'transparent', cursor: 'pointer', padding: 0 }} />)}
  </div>;
}

export default function PrototypePlayer({ pages, initialPageId, onExit }: { pages: ProjectPage[]; initialPageId: string; onExit: () => void }) {
  const start = pages.some(p => p.id === initialPageId) ? initialPageId : pages[0].id;
  const [stack, setStack] = useState<PrototypeFrame[]>([{ pageId: start, overlay: false }]);
  const [hints, setHints] = useState(false);
  const [size, setSize] = useState({ width: 600, height: 800 });
  const [error, setError] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const page = pages.find(p => p.id === stack.at(-1)!.pageId)!;
  const run = (action: PrototypeAction) => {
    if ('targetPageId' in action && !pages.some(p => p.id === action.targetPageId)) { setError('目标页面不存在，请退出后重新设置。'); return; }
    setError('');
    setStack(s => transitionPrototype(s, action, pages.map(p => p.id)));
  };
  useEffect(() => {
    const node = stage.current!;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(node); return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); if (stack.at(-1)?.overlay) setStack(s => s.slice(0, -1)); else onExit(); } };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [stack, onExit]);
  const firstVisible = stack.findLastIndex(frame => !frame.overlay);
  const viewport = pages.find(p => p.id === stack[firstVisible].pageId)!.canvas;
  const scale = Math.max(.05, Math.min((size.width - 32) / viewport.width, (size.height - 32) / viewport.height, 1));
  return <div role="dialog" aria-label="交互模式" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 9999, background: '#e9e6e0', display: 'flex', flexDirection: 'column' }}>
    <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: '10px 16px', alignItems: 'center', background: '#fff', borderBottom: '1px solid #ddd' }}>
      <strong>交互模式</strong>
      <select aria-label="试玩页面" value={page.id} onChange={e => { setError(''); setStack([{ pageId: e.target.value, overlay: false }]); }}>
        {pages.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className="btn-ghost" disabled={stack.length < 2} onClick={() => run({ type: 'back' })}>返回</button>
      <button className="btn-ghost" onClick={() => { setError(''); setStack([{ pageId: start, overlay: false }]); }}>重新开始</button>
      <label><input type="checkbox" checked={hints} onChange={e => setHints(e.target.checked)} /> 显示点击区域</label>
      <button className="btn-primary" style={{ marginLeft: 'auto' }} onClick={onExit}>退出交互</button>
    </header>
    {error && <div role="alert" style={{ padding: 10, background: '#fff3d5' }}>{error}</div>}
    <div ref={stage} style={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
      <div style={{ width: viewport.width * scale, height: viewport.height * scale, position: 'relative' }}>
        <div style={{ width: viewport.width, height: viewport.height, position: 'absolute', transformOrigin: 'top left', transform: `scale(${scale})`, boxShadow: '0 12px 48px #0003' }}>
          {stack.slice(firstVisible).map((frame, index, visible) => {
            const p = pages.find(item => item.id === frame.pageId)!;
            return <div key={`${index}-${frame.pageId}`} style={{ position: 'absolute', inset: 0 }}>
              {frame.overlay && <div style={{ position: 'absolute', inset: 0, background: '#0005' }} />}
              <div style={{ position: 'absolute', width: p.canvas.width, height: p.canvas.height, left: (viewport.width - p.canvas.width) / 2, top: (viewport.height - p.canvas.height) / 2 }}>
                <Page page={p} active={index === visible.length - 1} hints={hints} onAction={run} />
              </div>
            </div>;
          })}
        </div>
      </div>
    </div>
  </div>;
}

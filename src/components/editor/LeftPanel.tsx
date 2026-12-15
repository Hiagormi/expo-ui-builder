import { backgroundFirst, displayElement } from '../../utils/pageBackground';
import React, { useRef, useState } from 'react';
import type { ImageCanvasElement } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import { showToast } from '../common/Toast';

const LAYER_ICON = {
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  button: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="8" width="18" height="8" rx="4"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
  bubble: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
};

export default function LeftPanel() {
  const {
    elements, selectedId, canvas,
    selectElement, addImage, addButton, addText, addBubble,
    toggleLock, toggleHidden, deleteElement, moveLayer, bringToFront, sendToBack, pushHistory,
  } = useEditorStore();

  const fileRef = useRef<HTMLInputElement>(null);
  const [background, setBackground] = useState(false);
  const [backgroundMode, setBackgroundMode] = useState<ImageCanvasElement['resizeMode']>('cover');

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return;
    const r = new FileReader();
    r.onload = () => { addImage(r.result as string, f.name, background ? backgroundMode : undefined); showToast(background ? '已添加背景图片到最底层' : '已添加图片'); };
    r.readAsDataURL(f);
    e.target.value = '';
  };

  const layerClick = (ev: React.MouseEvent, id: string) => {
    const act = (ev.target as HTMLElement).closest('[data-act]')?.getAttribute('data-act');
    if (act === 'lock') { toggleLock(id); return; }
    if (act === 'hide') { toggleHidden(id); return; }
    if (act === 'del') { deleteElement(id); showToast('已删除'); return; }
    selectElement(id);
  };

  const hasOverflow = (el: typeof elements[0]) =>
    el.x < 0 || el.y < 0 || el.x + el.width > canvas.width || el.y + el.height > canvas.height;

  // top-most first in layer list
  const reversed = [...elements].sort(backgroundFirst).reverse();

  return (
    <aside className="left-panel">
      <div className="panel-section">
        <div className="section-title">添加元素</div>
        <div style={{ padding: '0 12px 10px', fontSize: 12 }}>
          <label><input type="checkbox" checked={background} onChange={e => setBackground(e.target.checked)} /> 上传图片作为背景</label>
          {background && <select aria-label="背景显示方式" value={backgroundMode} onChange={e => setBackgroundMode(e.target.value as ImageCanvasElement['resizeMode'])} style={{ width: '100%', marginTop: 8 }}>
            <option value="center">居中放置（大图缩小）</option>
            <option value="contain">完整显示</option>
            <option value="cover">铺满裁切</option>
            <option value="stretch">拉伸铺满</option>
            <option value="repeat">平铺重复</option>
          </select>}
        </div>
        <div className="add-tools">
          <div className="add-tool wide" onClick={() => fileRef.current?.click()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span className="name">上传图片</span>
          </div>
          <div className="add-tool" onClick={() => { addButton(); showToast('已添加按钮'); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="8" width="18" height="8" rx="4"/></svg>
            <span className="name">按钮</span>
          </div>
          <div className="add-tool" onClick={() => { addText(); showToast('已添加文字'); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
            <span className="name">文字</span>
          </div>
          <div className="add-tool" onClick={() => { addBubble(); showToast('已添加气泡'); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
            <span className="name">气泡</span>
          </div>
        </div>
        <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg,.webp" style={{ display: 'none' }} onChange={handleUpload} />
      </div>

      <div className="panel-section" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="section-title">
          <span>图层</span>
          <span style={{ color: 'var(--ink-3)', fontSize: 10, textTransform: 'none', letterSpacing: 0 }}>{elements.length} 个元素</span>
        </div>
        <div style={{ padding: '0 12px 8px', fontSize: 11, color: 'var(--ink-3)' }}>拖动自由移动 · Shift 吸附网格 / 15° 旋转</div>
        <div className="layer-list">
          {selectedId && <div style={{ display: 'flex', gap: 4, padding: '4px 8px 10px', flexWrap: 'wrap' }}>
            {[
              { label: '上移', run: () => moveLayer(selectedId, 1) },
              { label: '下移', run: () => moveLayer(selectedId, -1) },
              { label: '置顶', run: () => bringToFront(selectedId) },
              { label: '置底', run: () => sendToBack(selectedId) },
            ].map(action => <button key={action.label} className="btn-ghost" onClick={() => { pushHistory(); action.run(); }}>{action.label}</button>)}
          </div>}
          {reversed.map(el => {
            const sel = el.id === selectedId;
            const over = hasOverflow(displayElement(el, canvas));
            const cls = 'layer-item' + (sel ? ' selected' : '') + (el.locked ? ' locked' : '') + (el.hidden ? ' hidden' : '') + (over ? ' warn' : '');
            return (
              <div key={el.id} className={cls} data-id={el.id} onClick={(e) => layerClick(e, el.id)}>
                <div className="layer-icon" dangerouslySetInnerHTML={{ __html: LAYER_ICON[el.type] }} />
                <span className="layer-name">{el.type === 'image' && el.isPageBackground ? '背景 · ' : ''}{el.name || el.type}</span>
                <div className="layer-actions" style={el.locked || el.hidden ? { opacity: 1 } as any : undefined}>
                  <div className="la-btn" data-act="hide" title={el.hidden ? '显示' : '隐藏'}
                    dangerouslySetInnerHTML={{
                      __html: el.hidden
                        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a19.77 19.77 0 015.16-5.94"/><path d="M9.9 4.24A10.07 10.07 0 0112 4c7 0 11 8 11 8a19.77 19.77 0 01-3.16 3.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
                        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>'
                    }}
                  />
                  <div className="la-btn" data-act="lock" title={el.locked ? '解锁' : '锁定'}>
                    <svg viewBox="0 0 24 24" fill="none" stroke={el.locked ? 'var(--lock)' : 'currentColor'} strokeWidth="2" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                  </div>
                  <div className="la-btn" data-act="del" title="删除">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

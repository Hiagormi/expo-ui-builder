import React from 'react';
import { useEditorStore } from '../../store/editorStore';

export default function CanvasFooter() {
  const { canvas, setZoom } = useEditorStore();
  const zoomPct = Math.round(canvas.scale * 100);
  // scale range 0.5 - 1.5
  const trackPct = Math.max(0, Math.min(100, ((canvas.scale - 0.5) / 1.0) * 100));

  const onSliderClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const newScale = 0.5 + Math.max(0, Math.min(1, x)) * 1.0;
    setZoom(Math.round(newScale * 100) / 100);
  };

  return (
    <div className="canvas-footer">
      <button className="zoom-btn" title="缩小" onClick={() => setZoom(Math.max(0.5, Math.round((canvas.scale - 0.05) * 100) / 100))}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </button>
      <div className="zoom-slider" onMouseDown={onSliderClick}>
        <div className="track" style={{ width: `${trackPct}%` }} />
        <div className="thumb" style={{ left: `${trackPct}%` }} />
      </div>
      <button className="zoom-btn" title="放大" onClick={() => setZoom(Math.min(1.5, Math.round((canvas.scale + 0.05) * 100) / 100))}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </button>
      <span className="zoom-val">{zoomPct}%</span>
      <span style={{ color: 'var(--ink-3)' }}>·</span>
      <span>自动适应</span>

      <div className="hint">
        <span><kbd>Space</kbd> 拖拽画布</span>
        <span><kbd>⌘</kbd><kbd>Z</kbd> 撤销</span>
        <span><kbd>Del</kbd> 删除</span>
      </div>
    </div>
  );
}

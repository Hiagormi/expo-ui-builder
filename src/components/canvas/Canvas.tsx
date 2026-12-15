import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import type { ProjectPage } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import { useViewStore } from '../../store/viewStore';
import RuntimePagePreview from '../runtime/RuntimePagePreview';
import { matchDeviceName } from '../../utils/dimensions';
import DeviceFrame from './DeviceFrame';
import CanvasElementView from './CanvasElement';
import ResponsivePreview from './ResponsivePreview';
import { displayElement, backgroundFirst } from '../../utils/pageBackground';

const MIN_W = 200;
const MAX_W = 2000;

export default function Canvas() {
  const { pages, activePageId, canvas, elements, switchPage, addPage } = useEditorStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ w: 600, h: 600 });
  const pointerDown = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(entries => {
      const e = entries[0];
      if (e) setContainerSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const scrollToPage = (id: string) => {
    const node = containerRef.current?.querySelector<HTMLElement>(`[data-page-id="${id}"]`);
    if (node && containerRef.current) containerRef.current.scrollTop = node.offsetTop - 20;
  };
  useLayoutEffect(() => {
    if (activePageId) scrollToPage(activePageId);
    // Only adding/loading pages should jump; ordinary edits must keep the scroll position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length]);

  useEffect(() => {
    const release = () => { pointerDown.current = false; };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => { window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
  }, []);

  const index = pages.findIndex(page => page.id === activePageId);
  const navigate = (id: string) => { switchPage(id); scrollToPage(id); };
  return (
    <section className="canvas-area">
      <div className="canvas-bar page-navigation">
        <span>页面 {index + 1} / {pages.length}</span>
        <button className="btn-ghost" disabled={index <= 0} onClick={() => navigate(pages[index - 1].id)}>上一页</button>
        <button className="btn-ghost" disabled={index >= pages.length - 1} onClick={() => navigate(pages[index + 1].id)}>下一页</button>
        <button className="btn-primary" onClick={addPage}>＋ 增加页面</button>
      </div>
      <div className="canvas-viewport canvas-pages" ref={containerRef}
        onPointerDownCapture={() => { pointerDown.current = true; }}
        onScroll={() => {
          if (pointerDown.current) return;
          const viewport = containerRef.current;
          if (!viewport) return;
          const center = viewport.getBoundingClientRect().top + viewport.clientHeight / 2;
          let nearest: HTMLElement | null = null;
          let distance = Infinity;
          viewport.querySelectorAll<HTMLElement>('[data-page-id]').forEach(node => {
            const rect = node.getBoundingClientRect();
            const next = center < rect.top ? rect.top - center : center > rect.bottom ? center - rect.bottom : 0;
            if (next < distance) { nearest = node; distance = next; }
          });
          const id = (nearest as HTMLElement | null)?.dataset.pageId;
          if (id && id !== useEditorStore.getState().activePageId) {
            if (document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea')) document.activeElement.blur();
            switchPage(id);
          }
        }}
      >
        {pages.map(page => <PageCanvas key={page.id}
          page={page.id === activePageId ? { ...page, canvas, elements } : page}
          active={page.id === activePageId} containerSize={containerSize}
        />)}
        <button className="btn-ghost add-page-bottom" onClick={addPage}>＋ 增加页面</button>
      </div>
    </section>
  );
}

function PageCanvas({ page, active, containerSize }: {
  page: ProjectPage; active: boolean; containerSize: { w: number; h: number };
}) {
  const previewMode = useEditorStore(state => state.previewMode);
  const { selectedId, setCanvasSize, selectElement, switchPage, renamePage } = useEditorStore();
  const { canvas, elements } = page;
  const [resizing, setResizing] = useState(false);

  // compute fit scale
  const pad = 60;
  const fitScale = Math.min(
    (containerSize.w - pad * 2) / canvas.width,
    (containerSize.h - pad * 2) / canvas.height,
    1,
  );

  const effectiveScale = Math.max(0.1, Math.min(canvas.scale, fitScale));

  // 基准等比缩放系数：画布宽 / 基准宽
  const previewScale =
    canvas.proportionalScaling && canvas.baseWidth > 0
      ? canvas.width / canvas.baseWidth
      : 1;

  const sorted = [...elements].sort(backgroundFirst);

  const deviceName = matchDeviceName(canvas.width, canvas.height) ?? '自定义';

  // ---------- 画布边缘拖拽（改宽/高，实时预览自适应效果） ----------
  const startEdgeDrag = useCallback(
    (e: React.MouseEvent, dir: 'l' | 'r' | 'b') => {
      e.preventDefault();
      e.stopPropagation();
      selectElement(null);
      setResizing(true);
      const startW = canvas.width;
      const startH = canvas.height;
      const mx = e.clientX;
      const my = e.clientY;
      const move = (e2: MouseEvent) => {
        const dx = (e2.clientX - mx) / effectiveScale;
        const dy = (e2.clientY - my) / effectiveScale;
        let w = startW;
        let h = startH;
        if (dir === 'r') w = Math.round(startW + dx);
        if (dir === 'l') w = Math.round(startW - dx);
        if (dir === 'b') h = Math.round(startH + dy);
        w = Math.max(MIN_W, Math.min(MAX_W, w));
        h = Math.max(320, Math.min(MAX_W, h));
        setCanvasSize(w, h);
      };
      const up = () => {
        setResizing(false);
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    },
    [canvas.width, canvas.height, effectiveScale, setCanvasSize, selectElement],
  );

  return (
    <section className={'canvas-page' + (active ? ' active' : '')} data-page-id={page.id}
      onPointerDownCapture={() => switchPage(page.id)} onFocusCapture={() => switchPage(page.id)}>
      {/* Canvas bar */}
      <div className="canvas-bar">
        <input className="page-name" aria-label="页面名称" key={page.name} defaultValue={page.name}
          onBlur={event => { renamePage(page.id, event.target.value); event.target.value = event.target.value.trim() || page.name; }}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <span className="size-tag">{canvas.width} × {canvas.height}</span>
        {page.runtime && <button className="btn-primary" onClick={() => useViewStore.getState().openRuntime(page.runtime!.source, page.runtime!.filename)}>编辑源码页面</button>}
        <span style={{ color: 'var(--ink-3)' }}>·</span>
        <span>{deviceName}</span>
        {canvas.proportionalScaling && (
          <>
            <span style={{ color: 'var(--ink-3)' }}>·</span>
            <span style={{ color: previewScale !== 1 ? 'var(--accent)' : 'var(--ink-3)' }}>
              基准 {canvas.baseWidth} · 等比 {Math.round(previewScale * 100)}%
            </span>
          </>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ color: 'var(--ink-3)', fontSize: 10 }}>拖拽画布边缘可预览自适应</span>
          <span style={{ color: 'var(--ink-3)' }}>背景</span>
          <div
            style={{
              width: 16, height: 16, borderRadius: 4,
              background: canvas.backgroundColor,
              border: '1px solid var(--line)',
              cursor: 'pointer',
            }}
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = canvas.backgroundColor;
              input.addEventListener('input', (e: any) => {
                useEditorStore.getState().setCanvas({ backgroundColor: e.target.value });
              });
              input.click();
            }}
          />
          <span className="size-tag" style={{ fontSize: 10 }}>{canvas.backgroundColor}</span>
        </div>
      </div>

      {/* Viewport */}
      <div className="page-stage" style={{ height: canvas.height * effectiveScale + 56 }}
        onMouseDown={(e) => {
          if (!(e.target as HTMLElement).closest('.canvas-el, .edge-handle')) {
            selectElement(null);
          }
        }}
      >
        <div style={{ width: canvas.width * effectiveScale, height: canvas.height * effectiveScale }}>
        <div
          style={{
            transform: `scale(${effectiveScale})`,
            transformOrigin: 'top left',
            flexShrink: 0,
            position: 'relative',
            width: canvas.width,
            height: canvas.height,
          }}
        >
          <DeviceFrame
            width={canvas.width}
            height={canvas.height}
            backgroundColor={canvas.backgroundColor}
            showGrid={canvas.showGrid}
          >
            {previewMode && canvas.responsiveLayout ? <ResponsivePreview elements={elements} canvas={canvas} /> : page.runtime ? <RuntimePagePreview page={page.runtime} width={canvas.width} height={canvas.height} baseWidth={canvas.baseWidth} proportionalScaling={canvas.proportionalScaling} /> : sorted.map(el => (
              <CanvasElementView
                key={el.id}
                element={displayElement(el, canvas)}
                isSelected={active && el.id === selectedId && !resizing}
                previewScale={previewScale}
                editorScale={effectiveScale}
              />
            ))}
          </DeviceFrame>

          {/* 边缘拖拽把手：左右改宽、底部改高 */}
          {active && <><div
            className="edge-handle eh-l"
            title="拖拽调整画布宽度"
            onMouseDown={(e) => startEdgeDrag(e, 'l')}
          />
          <div
            className="edge-handle eh-r"
            title="拖拽调整画布宽度"
            onMouseDown={(e) => startEdgeDrag(e, 'r')}
          />
          <div
            className="edge-handle eh-b"
            title="拖拽调整画布高度"
            onMouseDown={(e) => startEdgeDrag(e, 'b')}
          />
          </>}
        </div>
        </div>
      </div>
    </section>
  );
}

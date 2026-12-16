import { nativeFontWeight } from '../../utils/fontWeight';
import ImagePreview from '../common/ImagePreview';
import { buttonShapePath } from '../../utils/buttonShape';
import React, { useRef } from 'react';
import { useEditorStore } from '../../store/editorStore';
import type { CanvasElement, ImageCanvasElement, ButtonCanvasElement, TextCanvasElement, BubbleCanvasElement } from '../../types/editor';

interface Props {
  element: CanvasElement;
  isSelected: boolean;
  /** 基准等比缩放系数（画布宽/基准宽），仅影响显示，不改元素数据 */
  previewScale?: number;
  editorScale?: number;
}

export default function CanvasElementView({ element: el, isSelected, previewScale = 1, editorScale = 1 }: Props) {
  const updateElement = useEditorStore(s => s.updateElement);
  const selectElement = useEditorStore(s => s.selectElement);
  const pushHistory = useEditorStore(s => s.pushHistory);
  const canvas = useEditorStore(s => s.canvas);
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number; mx: number; my: number; handle: string | null;
    original: { x: number; y: number; width: number; height: number; rotation: number };
    patch: { x: number; y: number; width: number; height: number; rotation: number };
    cx: number; cy: number; angle: number; rotation: number;
  } | null>(null);
  const frameRef = useRef(0);
  React.useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const vx = el.x * previewScale;
  const vy = el.y * previewScale;
  const vw = el.width * previewScale;
  const vh = el.height * previewScale;
  const overflow = vx < 0 || vy < 0 || vx + vw > canvas.width || vy + vh > canvas.height;
  const cls = 'canvas-el' + (isSelected ? ' selected' : '') + (el.locked ? ' locked-el' : '') + (el.hidden ? ' hidden-el' : '') + (overflow && isSelected ? ' overflow-warn' : '');

  const paint = (patch: { x: number; y: number; width: number; height: number; rotation: number }) => {
    if (!rootRef.current) return;
    Object.assign(rootRef.current.style, {
      left: `${patch.x * previewScale}px`, top: `${patch.y * previewScale}px`,
      width: `${patch.width * previewScale}px`, height: `${patch.height * previewScale}px`,
      transform: `rotate(${patch.rotation}deg)`,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (el.locked || e.button !== 0 || dragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    selectElement(el.id);
    if (el.type === 'image' && el.isPageBackground) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    const cx = bounds.left + bounds.width / 2, cy = bounds.top + bounds.height / 2;
    const original = { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation };
    dragRef.current = {
      pointerId: e.pointerId, mx: e.clientX, my: e.clientY,
      handle: (e.target as HTMLElement).closest('.handle')?.className.match(/h-(\w+)/)?.[1] || null,
      original, patch: original, cx, cy,
      angle: Math.atan2(e.clientY - cy, e.clientX - cx), rotation: el.rotation,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const o = d.original;
    const dx = (e.clientX - d.mx) / editorScale / previewScale;
    const dy = (e.clientY - d.my) / editorScale / previewScale;
    const snap = (value: number) => e.shiftKey ? Math.round(value / canvas.gridSize) * canvas.gridSize : value;
    let patch = { ...o };
    if (!d.handle) {
      patch.x = snap(o.x + dx);
      patch.y = snap(o.y + dy);
    } else if (d.handle === 'rot') {
      const angle = Math.atan2(e.clientY - d.cy, e.clientX - d.cx);
      d.rotation += Math.atan2(Math.sin(angle - d.angle), Math.cos(angle - d.angle)) * 180 / Math.PI;
      d.angle = angle;
      patch.rotation = e.shiftKey ? Math.round(d.rotation / 15) * 15 : d.rotation;
    } else {
      const radians = o.rotation * Math.PI / 180;
      const cos = Math.cos(radians), sin = Math.sin(radians);
      const localX = dx * cos + dy * sin, localY = -dx * sin + dy * cos;
      const sx = d.handle.includes('r') ? 1 : d.handle.includes('l') ? -1 : 0;
      const sy = d.handle.includes('b') ? 1 : d.handle.includes('t') ? -1 : 0;
      patch.width = sx ? Math.max(8, snap(o.width + sx * localX)) : o.width;
      patch.height = sy ? Math.max(8, snap(o.height + sy * localY)) : o.height;
      const cx = sx * (patch.width - o.width) / 2, cy = sy * (patch.height - o.height) / 2;
      patch.x = o.x + cx * cos - cy * sin - (patch.width - o.width) / 2;
      patch.y = o.y + cx * sin + cy * cos - (patch.height - o.height) / 2;
    }
    d.patch = patch;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => paint(patch));
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    cancelAnimationFrame(frameRef.current);
    dragRef.current = null;
    if (cancelled) paint(d.original);
    else {
      paint(d.patch);
      if (Object.keys(d.patch).some(key => d.patch[key as keyof typeof d.patch] !== d.original[key as keyof typeof d.original])) {
        pushHistory();
        updateElement(el.id, d.patch);
      }
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  if (el.hidden) return null;

  // 锁定仅限制编辑，保持图层原有透明度，确保画布与导出一致。
  const baseOpacity = el.opacity;

  return (
    <div
      ref={rootRef}
      data-element-id={el.id}
      className={cls}
      style={{
        touchAction: 'none',
        left: vx, top: vy,
        width: vw, height: vh,
        opacity: baseOpacity,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={e => finishDrag(e)}
      onPointerCancel={e => finishDrag(e, true)}
      onLostPointerCapture={e => finishDrag(e, true)}
    >
      {el.type === 'image' && <ImageContent element={el as ImageCanvasElement} s={previewScale} />}
      {el.type === 'button' && <ButtonContent element={el as ButtonCanvasElement} s={previewScale} />}
      {el.type === 'text' && <TextContent element={el as TextCanvasElement} s={previewScale} />}
      {el.type === 'bubble' && <BubbleContent element={el as BubbleCanvasElement} s={previewScale} />}

      {isSelected && !(el.type === 'image' && el.isPageBackground) && (
        <>
          <div className="handle h-tl" /><div className="handle h-tr" />
          <div className="handle h-bl" /><div className="handle h-br" />
          <div className="handle h-t" /><div className="handle h-b" />
          <div className="handle h-l" /><div className="handle h-r" />
          <div className="handle h-rot" />
          <div className="selection-info">
            {previewScale !== 1
              ? `${Math.round(vw)} × ${Math.round(vh)} (基准 ${el.width} × ${el.height})`
              : `${el.width} × ${el.height}`} · x:{Math.round(vx)} y:{Math.round(vy)}
          </div>
          {overflow && (
            <div className="overflow-tag">
              {vx + vw > canvas.width
                ? `超出画布右侧 ${Math.round(vx + vw - canvas.width)}px`
                : vy + vh > canvas.height
                  ? `超出画布底部 ${Math.round(vy + vh - canvas.height)}px`
                  : vx < 0
                    ? `超出画布左侧 ${Math.round(-vx)}px`
                    : `超出画布顶部 ${Math.round(-vy)}px`}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---- Content Renderers ----

export function ImageContent({ element, s = 1 }: { element: ImageCanvasElement; s?: number }) {
  if (element.previewUrl) {
    return <ImagePreview element={element} scale={s} />;
  }
  // fallback placeholder
  const colors = ['#FFD6A5', '#FF8FA3', '#C77DBE'];
  return (
    <div style={{
      width: '100%', height: '100%',
      background: `radial-gradient(circle at 40% 40%, ${colors[0]}, ${colors[1]} 60%, ${colors[2]} 100%)`,
      borderRadius: 24 * s, display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 32 * s, color: '#fff',
    }}>
      🖼️
    </div>
  );
}

export function ButtonContent({ element, s = 1 }: { element: ButtonCanvasElement; s?: number }) {
  const gradientId = React.useId();
  const path = buttonShapePath(element);
  if (path) {
    const colors = element.gradientColors;
    return <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: element.textAlign === 'left' ? 'flex-start' : element.textAlign === 'right' ? 'flex-end' : 'center' }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${element.width} ${element.height}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2={element.gradientDirection === 'vertical' ? '0' : '1'} y2={element.gradientDirection === 'horizontal' ? '0' : '1'}>
          <stop offset="0%" stopColor={colors[0] || element.backgroundColor}/><stop offset="100%" stopColor={colors[1] || colors[0] || element.backgroundColor}/>
        </linearGradient></defs>
        <path d={path} fill={element.backgroundType === 'gradient' ? `url(#${gradientId})` : element.backgroundColor} stroke={element.borderColor} strokeWidth={element.borderWidth}/>
      </svg>
      <span style={{ position: 'relative', color: element.textColor, fontSize: element.fontSize * s, fontWeight: nativeFontWeight(element.fontWeight), letterSpacing: element.letterSpacing * s }}>{element.text}</span>
    </div>;
  }
  const dirMap: Record<string, string> = {
    horizontal: '90deg',
    vertical: '180deg',
    diagonal: '135deg',
  };
  const bg = element.backgroundType === 'gradient'
    ? `linear-gradient(${dirMap[element.gradientDirection] || '135deg'}, ${element.gradientColors[0] || '#B881F5'}, ${element.gradientColors[1] || '#ED87ED'})`
    : element.backgroundColor;

  const borderRadius = element.borderRadius * s;
  const image = element.backgroundType === 'image' && element.backgroundImageUrl;

  // 阴影：把 shadowOpacity 叠进 rgba 的 alpha，与 RN 的 shadow 表现对齐
  const hexToRgb = (hex: string) => {
    const m = hex.replace('#', '');
    const v = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
    const n = parseInt(v, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
  const rgb = hexToRgb(element.shadowColor || '#000000');
  const alpha = Math.max(0, Math.min(1, element.shadowOpacity ?? 0.35));
  const shadow = element.shadowEnabled
    ? `${(element.shadowOffsetX || 0) * s}px ${(element.shadowOffsetY || 0) * s}px ${Math.max(0, (element.shadowRadius || 0) * s)}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`
    : 'none';

  return (
    <div style={{
      width: '100%', height: '100%',
      background: image ? `url(${JSON.stringify(image)}) center / 100% 100% no-repeat` : bg,
      borderRadius,
      boxShadow: shadow,
      border: element.borderWidth > 0 ? `${element.borderWidth * s}px solid ${element.borderColor}` : undefined,
      display: 'flex', alignItems: 'center', justifyContent:
        element.textAlign === 'left' ? 'flex-start' :
        element.textAlign === 'right' ? 'flex-end' : 'center',
      padding: element.textAlign === 'center' ? 0 : `0 ${12 * s}px`,
      color: element.textColor, fontWeight: nativeFontWeight(element.fontWeight),
      fontSize: element.fontSize * s, letterSpacing: (element.letterSpacing || 0) * s,
      whiteSpace: 'nowrap', overflow: 'hidden',
    }}>
      {element.text}
    </div>
  );
}

export function TextContent({ element, s = 1 }: { element: TextCanvasElement; s?: number }) {
  return (
    <div style={{
      textAlign: element.textAlign as any,
      fontSize: element.fontSize * s,
      fontFamily: element.fontFamily,
      color: element.color,
      fontWeight: nativeFontWeight(element.fontWeight),
      lineHeight: element.lineHeight ? `${element.lineHeight * s}px` : 1.4,
      letterSpacing: (element.letterSpacing || 0) * s,
      width: '100%', height: '100%',
      display: 'flex', alignItems: 'center',
      justifyContent:
        element.textAlign === 'left' ? 'flex-start' :
        element.textAlign === 'right' ? 'flex-end' : 'center',
      overflow: 'hidden',
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    }}>
      {element.text}
    </div>
  );
}

// ---- 气泡渲染：圆角矩形 + 三角尾巴 + 文字 ----

export function BubbleContent({ element, s = 1 }: { element: BubbleCanvasElement; s?: number }) {
  const t = (element.tailSize || 14) * s;
  const dir = element.tailDirection || 'none';

  // 三角尾巴（CSS border 技巧，与 RN 生成代码一致）
  const tailStyle: React.CSSProperties =
    dir === 'bottom-left' ? { left: 18 * s, bottom: -t }
    : dir === 'bottom-center' ? { left: '50%', transform: 'translateX(-50%)', bottom: -t }
    : dir === 'bottom-right' ? { right: 18 * s, bottom: -t }
    : dir === 'top-left' ? { left: 18 * s, top: -t }
    : dir === 'top-right' ? { right: 18 * s, top: -t }
    : { display: 'none' };

  const pointingDown = dir.startsWith('bottom');

  return (
    <div style={{
      width: '100%', height: '100%',
      background: element.backgroundColor,
      borderRadius: element.borderRadius * s,
      border: element.borderWidth > 0 ? `${element.borderWidth * s}px solid ${element.borderColor}` : undefined,
      display: 'flex', alignItems: 'center', justifyContent:
        element.textAlign === 'left' ? 'flex-start' :
        element.textAlign === 'right' ? 'flex-end' : 'center',
      padding: element.textAlign !== 'center' ? `0 ${12 * s}px` : 0,
      color: element.textColor, fontWeight: nativeFontWeight(element.fontWeight),
      fontSize: element.fontSize * s, letterSpacing: (element.letterSpacing || 0) * s,
      lineHeight: element.lineHeight ? `${element.lineHeight * s}px` : undefined,
      overflow: 'visible',
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    }}>
      {element.text}
      {dir !== 'none' && t > 0 && (
        <div style={{
          position: 'absolute',
          ...tailStyle,
          width: 0, height: 0,
          borderLeft: `${t / 2}px solid transparent`,
          borderRight: `${t / 2}px solid transparent`,
          [pointingDown ? 'borderTop' : 'borderBottom']: `${t}px solid ${element.backgroundColor}`,
          pointerEvents: 'none',
        } as React.CSSProperties}
        />
      )}
    </div>
  );
}

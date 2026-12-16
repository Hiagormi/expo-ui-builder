import InteractionInspector from './InteractionInspector';
import { fileNameToAssetName, generateRequirePath, isAllowedImageType, readFileAsDataURL } from '../../utils/file';
import { showToast } from '../common/Toast';
import { displayElement } from '../../utils/pageBackground';
import React, { useState } from 'react';
import { useEditorStore } from '../../store/editorStore';
import type { CanvasElement, ButtonCanvasElement, TextCanvasElement, ImageCanvasElement, BubbleCanvasElement } from '../../types/editor';

// Generic collapsible group
function Group({
  title, collapsed = false, defaultOpen = true, extra,
  children,
}: {
  title: string;
  collapsed?: boolean;
  defaultOpen?: boolean;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(collapsed ? false : defaultOpen);
  return (
    <div className={'group' + (open ? '' : ' collapsed')}>
      <div className="group-header" onClick={(e) => {
        if ((e.target as HTMLElement).closest('.toggle')) return;
        setOpen(o => !o);
      }}>
        <span className="g-title">{title}</span>
        {extra || <span className="g-caret">▾</span>}
      </div>
      <div className="g-body">{children}</div>
    </div>
  );
}

// Number input + suffix
function NumInput({
  value, suffix, onChange, max,
}: {
  value: number;
  suffix?: string;
  onChange?: (v: number) => void;
  max?: number;
}) {
  return (
    <div className="input small">
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const v = parseInt(e.target.value);
          if (!isNaN(v)) {
            const v2 = max !== undefined ? Math.min(max, v) : v;
            onChange?.(v2);
          }
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </div>
  );
}

function Seg<T extends string>({
  value, options, onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {options.map(o => (
        <div
          key={o.value}
          className={'s-item' + (o.value === value ? ' active' : '')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </div>
      ))}
    </div>
  );
}

function ColorSwatch({
  value, opacity, onPick,
}: {
  value: string;
  opacity?: React.ReactNode;
  onPick?: (hex: string) => void;
}) {
  const handleClick = () => {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = value.startsWith('#') ? value : '#000000';
    input.addEventListener('input', (e: any) => {
      onPick?.(e.target.value);
    });
    input.click();
  };
  return (
    <div className="color-swatch" onClick={handleClick}>
      <div className="sw" style={{ background: value }} />
      <span>{value.replace('#', '').toUpperCase()}</span>
      <span style={{ marginLeft: 'auto', color: 'var(--ink-3)' }}>{opacity}</span>
    </div>
  );
}

// Generic editable slider
function Slider({
  value, min, max, step = 1,
  onChange, onCommit,
}: {
  value: number;
  min: number; max: number; step?: number;
  onChange?: (v: number) => void;
  onCommit?: () => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  const handle = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const drag = (e2: MouseEvent) => {
      const x = Math.max(0, Math.min(1, (e2.clientX - rect.left) / rect.width));
      const v = Math.round((min + x * (max - min)) / step) * step;
      if (onCommit) { onCommit(); }
      onChange?.(v);
    };
    const up = () => {
      window.removeEventListener('mousemove', drag);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', drag);
    window.addEventListener('mouseup', up);
  };
  return (
    <div className="slider" style={{ flex: 1, height: 4, background: 'var(--line)', borderRadius: 2, position: 'relative', cursor: 'pointer' }} onMouseDown={handle}>
      <div className="track" style={{ width: `${pct}%` }} />
      <div className="thumb" style={{ left: `${pct}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 12, height: 12, background: 'white', border: '2px solid var(--accent)', borderRadius: '50%', position: 'absolute', pointerEvents: 'none' }} />
    </div>
  );
}

export default function Inspector() {
  const { elements, selectedId } = useEditorStore();
  const el = elements.find(e => e.id === selectedId) as CanvasElement | undefined;

  if (!el) {
    return (
      <aside className="right-panel">
        <div className="rp-header">
          <span className="type-badge">Canvas</span>
          <span className="el-name">画布属性</span>
        </div>
        <div className="inspector">
          <CanvasInspector />
        </div>
      </aside>
    );
  }

  return (
    <aside className="right-panel">
      <div className="rp-header">
        <span className="type-badge">{({ image: 'Image', button: 'Button', text: 'Text', bubble: 'Bubble' } as any)[el.type]}</span>
        <span className="el-name">{el.name}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
      </div>
      <div className="inspector">
        <InteractionInspector element={el} />
        <LayoutRegion element={el} />
        {el.type === 'button' && <ButtonInspector element={el as ButtonCanvasElement} />}
        {el.type === 'text' && <TextInspector element={el as TextCanvasElement} />}
        {el.type === 'image' && <ImageInspector element={el as ImageCanvasElement} />}
        {el.type === 'bubble' && <BubbleInspector element={el as BubbleCanvasElement} />}
      </div>
    </aside>
  );
}

function CanvasInspector() {
  const { canvas, setCanvas } = useEditorStore();
  return (
    <Group title="画布设置" defaultOpen>
      <div className="field">
        <label className="fl" htmlFor="responsive-layout">屏幕适配</label>
        <select id="responsive-layout" value={canvas.responsiveLayout ? 'scroll' : 'original'} onChange={event => setCanvas({
          responsiveLayout: event.target.value === 'scroll' ? { backgroundIds: [], surfaceIds: [], footerIds: [] } : undefined,
          proportionalScaling: true,
        })}>
          <option value="original">原有画布</option><option value="scroll">安全区＋滚动＋固定底部</option>
        </select>
      </div>
      {canvas.responsiveLayout && <>
        <p style={{ fontSize: 12, color: 'var(--ink-3)' }}>编辑时自由摆放；点击顶部“预览”查看实际适配。选中图层可指定固定底部或背景。</p>
        <div className="field"><span className="fl">顶部安全区</span><NumInput value={canvas.previewInsets?.top ?? 0} suffix="dp" onChange={top => setCanvas({ previewInsets: { top: Math.max(0, top), bottom: canvas.previewInsets?.bottom ?? 0, left: 0, right: 0 } })} /></div>
        <div className="field"><span className="fl">底部安全区</span><NumInput value={canvas.previewInsets?.bottom ?? 0} suffix="dp" onChange={bottom => setCanvas({ previewInsets: { bottom: Math.max(0, bottom), top: canvas.previewInsets?.top ?? 0, left: 0, right: 0 } })} /></div>
      </>}
      <div className="field">
        <span className="fl">宽度</span>
        <div className="fc"><NumInput value={canvas.width} suffix="px"
          onChange={(v) => setCanvas({ width: Math.max(200, v) })} /></div>
      </div>
      <div className="field">
        <span className="fl">高度</span>
        <div className="fc"><NumInput value={canvas.height} suffix="px"
          onChange={(v) => setCanvas({ height: Math.max(320, v) })} /></div>
      </div>
      <div className="field">
        <span className="fl">背景</span>
        <div className="fc">
          <div className="color-swatch" onClick={() => {
            const input = document.createElement('input');
            input.type = 'color';
            input.value = canvas.backgroundColor;
            input.addEventListener('input', (e: any) => setCanvas({ backgroundColor: e.target.value }));
            input.click();
          }}>
            <div className="sw" style={{ background: canvas.backgroundColor }} />
            <span>{canvas.backgroundColor.toUpperCase()}</span>
          </div>
        </div>
      </div>
      <div className="field">
        <span className="fl">网格</span>
        <div className="fc">
          <div
            className={'toggle' + (canvas.showGrid ? ' on' : '')}
            onClick={(e) => { e.stopPropagation(); setCanvas({ showGrid: !canvas.showGrid }); }}
          />
        </div>
      </div>
      <div className="field">
        <span className="fl">基准宽</span>
        <div className="fc">
          <NumInput value={canvas.baseWidth} suffix="px"
            onChange={(v) => setCanvas({ baseWidth: Math.max(200, Math.min(2000, v)) })} />
        </div>
      </div>
      <div className="field">
        <span className="fl">等比缩放</span>
        <div className="fc" style={{ gap: 8 }}>
          <div
            className={'toggle' + (canvas.proportionalScaling ? ' on' : '')}
            onClick={(e) => { e.stopPropagation(); setCanvas({ proportionalScaling: !canvas.proportionalScaling }); }}
          />
          <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>
            按 画布宽/基准宽 等比缩放元素
          </span>
        </div>
      </div>
    </Group>
  );
}

function LayoutRegion({ element }: { element: CanvasElement }) {
  const { canvas, setCanvas } = useEditorStore();
  const layout = canvas.responsiveLayout;
  if (!layout) return null;
  const value = layout.backgroundIds.includes(element.id) ? 'backgroundIds' : layout.surfaceIds.includes(element.id) ? 'surfaceIds' : layout.footerIds.includes(element.id) ? 'footerIds' : 'content';
  return <Group title="适配区域"><select aria-label="图层适配区域" value={value} onChange={event => {
    const next = { backgroundIds: layout.backgroundIds.filter(id => id !== element.id), surfaceIds: layout.surfaceIds.filter(id => id !== element.id), footerIds: layout.footerIds.filter(id => id !== element.id) };
    if (event.target.value !== 'content') next[event.target.value as keyof typeof next].push(element.id);
    setCanvas({ responsiveLayout: next });
  }}>
    <option value="content">滚动内容</option><option value="footerIds">固定底部</option>
    {element.type === 'image' && <><option value="backgroundIds">全屏背景</option><option value="surfaceIds">内容背景</option></>}
  </select></Group>;
}

function PositionGroup({ el }: { el: CanvasElement }) {
  const { updateElement, pushHistory } = useEditorStore();
  const commit = () => pushHistory();
  return (
    <Group title="位置与尺寸" defaultOpen>
      <div className="field">
        <div className="fc" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <div className="input"><span className="suffix">X</span>
            <input type="number" value={el.x}
              onChange={(e) => updateElement(el.id, { x: parseInt(e.target.value) || 0 } as any)}
              onPointerDown={commit} /></div>
          <div className="input"><span className="suffix">Y</span>
            <input type="number" value={el.y}
              onChange={(e) => updateElement(el.id, { y: parseInt(e.target.value) || 0 } as any)}
              onPointerDown={commit} /></div>
        </div>
      </div>
      <div className="field">
        <div className="fc" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <div className="input"><span className="suffix">W</span>
            <input type="number" value={el.width}
              onChange={(e) => updateElement(el.id, { width: Math.max(8, parseInt(e.target.value) || 8) } as any)}
              onPointerDown={commit} /></div>
          <div className="input"><span className="suffix">H</span>
            <input type="number" value={el.height}
              onChange={(e) => updateElement(el.id, { height: Math.max(8, parseInt(e.target.value) || 8) } as any)}
              onPointerDown={commit} /></div>
        </div>
      </div>
      <div className="field">
        <span className="fl">旋转</span>
        <div className="fc">
          <NumInput value={el.rotation} suffix="°"
            onChange={(v) => { commit(); updateElement(el.id, { rotation: v } as any); }} />
          <Slider value={el.rotation} min={-180} max={180}
            onChange={(v) => updateElement(el.id, { rotation: v } as any)} onCommit={commit} />
        </div>
      </div>
      <div className="field">
        <span className="fl">不透明</span>
        <div className="fc">
          <NumInput value={Math.round(el.opacity * 100)} suffix="%"
            onChange={(v) => { commit(); updateElement(el.id, { opacity: Math.max(0, Math.min(1, v / 100)) } as any); }} />
          <Slider value={Math.round(el.opacity * 100)} min={0} max={100}
            onChange={(v) => updateElement(el.id, { opacity: v / 100 } as any)} onCommit={commit} />
        </div>
      </div>
    </Group>
  );
}

function ImageFile({ label, onLoad }: { label: string; onLoad: (name: string, url: string) => void }) {
  return <label className="btn-ghost" style={{ display: 'block', textAlign: 'center', cursor: 'pointer' }}>
    {label}
    <input type="file" accept=".png,.jpg,.jpeg,.webp" hidden onChange={async event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (!isAllowedImageType(file.name)) return showToast('请选择 PNG、JPG 或 WebP 图片');
      try { onLoad(file.name, await readFileAsDataURL(file)); }
      catch { showToast('读取图片失败，请重新选择'); }
    }} />
  </label>;
}

function ButtonInspector({ element }: { element: ButtonCanvasElement }) {
  const { updateElement, pushHistory } = useEditorStore();
  const c = () => pushHistory();
  const apply = (patch: Partial<ButtonCanvasElement>) => updateElement(element.id, patch as any);

  // 圆形 / 椭圆 / 胶囊 关键尺寸
  const size = Math.min(element.width, element.height);
  const halfSize = Math.round(size / 2);
  const halfH = Math.round(element.height / 2);
  const isSquare = element.width === element.height;

  // 预设 -> 半径映射
  // p1: 0    p2: 4    p3: 8
  // p4: 胶囊形（height/2, 长方形）  p5: 圆形（min/2, 正方形）  p6: 椭圆（min/2, 长方形）
  const presetRadii = [0, 4, 8, halfH, halfSize, halfSize];

  // 判断当前元素匹配哪个预设（不匹配则为 -1，不高亮任何预设）
  let presetActiveIdx = -1;
  if (element.borderRadius === 0) presetActiveIdx = 0;
  else if (element.borderRadius === 4) presetActiveIdx = 1;
  else if (element.borderRadius === 8) presetActiveIdx = 2;
  else if (isSquare) {
    if (element.borderRadius === halfSize) presetActiveIdx = 4; // 圆形
  } else {
    if (element.borderRadius === halfH) presetActiveIdx = 3; // 胶囊
    else if (element.borderRadius === halfSize) presetActiveIdx = 5; // 椭圆
  }

  const applyShape = (i: number) => {
    c();
    apply({ shape: 'rounded' });
    if (i === 4) {
      // 圆形: 调整为正方形, borderRadius = 边长/2
      const newX = element.x + Math.round((element.width - size) / 2);
      const newY = element.y + Math.round((element.height - size) / 2);
      apply({
        x: newX,
        y: newY,
        width: size,
        height: size,
        borderRadius: halfSize,
        borderTopLeftRadius: halfSize,
        borderTopRightRadius: halfSize,
        borderBottomLeftRadius: halfSize,
        borderBottomRightRadius: halfSize,
      });
    } else if (i === 5) {
      // 椭圆: 保持当前宽高, borderRadius = min/2
      apply({
        borderRadius: halfSize,
        borderTopLeftRadius: halfSize,
        borderTopRightRadius: halfSize,
        borderBottomLeftRadius: halfSize,
        borderBottomRightRadius: halfSize,
      });
    } else {
      const r = presetRadii[i];
      apply({ borderRadius: r });
    }
  };

  return (
    <>
      <PositionGroup el={element} />

      <Group title="形状预设" defaultOpen>
        <select aria-label="底板轮廓" value={element.shape || "rounded"} onChange={event => { c(); apply({ shape: event.target.value as ButtonCanvasElement["shape"] }); }}>
          <option value="rounded">普通圆角</option><option value="chamfer">切角玻璃</option><option value="ticket">缺口票券</option>
        </select>
        <div className="preset-grid">
          {[1, 2, 3, 4, 5, 6].map((p, i) => (
            <div
              key={p}
              title={
                i === 3 ? '胶囊形' :
                i === 4 ? '圆形' :
                i === 5 ? '椭圆' :
                p === 6 ? '自定义' : `${presetRadii[i]}px 圆角`
              }
              className={'preset p' + p + (i === presetActiveIdx ? ' active' : '')}
              onClick={() => applyShape(i)}
            >
              <div className="shape" />
              {(p === 5 || p === 6) && (
                <span className="label">{p === 5 ? '圆形' : '椭圆'}</span>
              )}
            </div>
          ))}
        </div>
        <div className="field">
          <span className="fl">圆角</span>
          <div className="fc">
            <NumInput value={element.borderRadius} suffix="px"
              onChange={(v) => { c(); apply({ borderRadius: Math.max(0, v) }); }} />
            <Slider value={element.borderRadius} min={0} max={Math.max(50, element.height)}
              onChange={(v) => apply({ borderRadius: v })} onCommit={c} />
          </div>
        </div>
      </Group>

      <Group title="背景" defaultOpen>
        <div className="field">
          <Seg
            value={element.backgroundType}
            options={[
              { value: 'solid', label: '实色' },
              { value: 'gradient', label: '渐变' },
              { value: 'image', label: '图片' },
            ]}
            onChange={(v) => { c(); apply({ backgroundType: v }); }}
          />
        </div>
        {element.backgroundType === 'image' && <ImageFile
          label={element.backgroundImageUrl ? '替换按钮背景图' : '上传按钮背景图'}
          onLoad={(name, url) => {
            c();
            apply({ backgroundImageUrl: url, backgroundAssetName: fileNameToAssetName(name), backgroundRequirePath: generateRequirePath(name) });
          }}
        />}
        {element.backgroundType === 'gradient' && (
          <>
            <div className="gradient-preview">
              <span>{element.gradientColors[0]}</span>
              <span>→</span>
              <span>{element.gradientColors[1]}</span>
            </div>
            <div className="field">
              <span className="fl">起始色</span>
              <div className="fc">
                <ColorSwatch value={element.gradientColors[0]}
                  onPick={(hex) => { c(); apply({ gradientColors: [hex, element.gradientColors[1]] }); }} />
              </div>
            </div>
            <div className="field">
              <span className="fl">结束色</span>
              <div className="fc">
                <ColorSwatch value={element.gradientColors[1]}
                  onPick={(hex) => { c(); apply({ gradientColors: [element.gradientColors[0], hex] }); }} />
              </div>
            </div>
            <div className="field">
              <span className="fl">方向</span>
              <Seg
                value={element.gradientDirection}
                options={[
                  { value: 'vertical', label: '↓' },
                  { value: 'horizontal', label: '→' },
                  { value: 'diagonal', label: '↘' },
                ]}
                onChange={(v) => { c(); apply({ gradientDirection: v }); }}
              />
            </div>
          </>
        )}
        {element.backgroundType === 'solid' && (
          <ColorSwatch value={element.backgroundColor}
            onPick={(hex) => { c(); apply({ backgroundColor: hex }); }} />
        )}
      </Group>

      <Group title="按钮文字" defaultOpen>
        <div className="field">
          <div className="input">
            <input value={element.text}
              onChange={(e) => apply({ text: e.target.value })}
              onPointerDown={c} />
          </div>
        </div>
        <div className="field">
          <span className="fl">字号</span>
          <div className="fc">
            <NumInput value={element.fontSize} suffix="px"
              onChange={(v) => apply({ fontSize: v })} />
            <div className="input small">
              <input value={element.fontWeight}
                onChange={(e) => apply({ fontWeight: e.target.value })} />
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">颜色</span>
          <div className="fc">
            <div className="color-swatch" onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = element.textColor;
              input.addEventListener('input', (e: any) => { c(); apply({ textColor: e.target.value }); });
              input.click();
            }}>
              <div className="sw" style={{ background: element.textColor }} />
              <span>{element.textColor.replace('#', '').toUpperCase()}</span>
              <span style={{ marginLeft: 'auto', color: 'var(--ink-3)' }}>100%</span>
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">对齐</span>
          <div className="fc">
            <Seg
              value={element.textAlign}
              options={[
                { value: 'left', label: '左' },
                { value: 'center', label: '中' },
                { value: 'right', label: '右' },
              ]}
              onChange={(v) => { c(); apply({ textAlign: v }); }}
            />
          </div>
        </div>
      </Group>

      <Group title="边框" collapsed>
        <div className="field">
          <span className="fl">宽度</span>
          <div className="fc">
            <NumInput value={element.borderWidth} suffix="px"
              onChange={(v) => { c(); apply({ borderWidth: Math.max(0, v) }); }} />
          </div>
        </div>
        <div className="field">
          <span className="fl">颜色</span>
          <div className="fc">
            <div className="color-swatch" onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = element.borderColor;
              input.addEventListener('input', (e: any) => { c(); apply({ borderColor: e.target.value }); });
              input.click();
            }}>
              <div className="sw" style={{ background: element.borderColor }} />
              <span>{element.borderColor.replace('#', '').toUpperCase()}</span>
            </div>
          </div>
        </div>
      </Group>

      <Group
        title="阴影"
        defaultOpen
        extra={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className={'toggle' + (element.shadowEnabled ? ' on' : '')}
              onClick={(e) => { e.stopPropagation(); c(); apply({ shadowEnabled: !element.shadowEnabled }); }} />
            <span className="g-caret">▾</span>
          </div>
        }
      >
        <div className="field">
          <span className="fl">颜色</span>
          <div className="fc">
            <div className="color-swatch" onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = element.shadowColor;
              input.addEventListener('input', (e: any) => { c(); apply({ shadowColor: e.target.value }); });
              input.click();
            }}>
              <div className="sw" style={{ background: element.shadowColor }} />
              <span>{element.shadowColor.replace('#', '').toUpperCase()}</span>
              <span style={{ marginLeft: 'auto', color: 'var(--ink-3)' }}>{Math.round(element.shadowOpacity * 100)}%</span>
            </div>
          </div>
        </div>
        <div className="field">
          <div className="fc" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <div className="input"><span className="suffix">X</span>
              <input type="number" value={element.shadowOffsetX}
                onChange={(e) => apply({ shadowOffsetX: parseInt(e.target.value) || 0 })} /></div>
            <div className="input"><span className="suffix">Y</span>
              <input type="number" value={element.shadowOffsetY}
                onChange={(e) => apply({ shadowOffsetY: parseInt(e.target.value) || 0 })} /></div>
          </div>
        </div>
        <div className="field">
          <span className="fl">模糊</span>
          <div className="fc">
            <NumInput value={element.shadowRadius} suffix="px"
              onChange={(v) => apply({ shadowRadius: Math.max(0, v) })} />
            <Slider value={element.shadowRadius} min={0} max={50}
              onChange={(v) => apply({ shadowRadius: v })} onCommit={c} />
          </div>
        </div>
      </Group>
    </>
  );
}

function TextInspector({ element }: { element: TextCanvasElement }) {
  const { updateElement, pushHistory } = useEditorStore();
  const c = () => pushHistory();
  const apply = (patch: Partial<TextCanvasElement>) => updateElement(element.id, patch as any);
  return (
    <>
      <PositionGroup el={element} />
      <Group title="文字内容" defaultOpen>
        <div className="field">
          <div className="input">
            <input value={element.text}
              onChange={(e) => apply({ text: e.target.value })}
              onPointerDown={c} />
          </div>
        </div>
        <div className="field">
          <span className="fl">字号</span>
          <div className="fc">
            <NumInput value={element.fontSize} suffix="px"
              onChange={(v) => apply({ fontSize: v })} />
            <div className="input small">
              <input value={element.fontWeight}
                onChange={(e) => apply({ fontWeight: e.target.value })} />
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">颜色</span>
          <div className="fc">
            <div className="color-swatch" onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = element.color;
              input.addEventListener('input', (e: any) => { c(); apply({ color: e.target.value }); });
              input.click();
            }}>
              <div className="sw" style={{ background: element.color }} />
              <span>{element.color.replace('#', '').toUpperCase()}</span>
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">对齐</span>
          <div className="fc">
            <Seg
              value={element.textAlign}
              options={[
                { value: 'left', label: '左' },
                { value: 'center', label: '中' },
                { value: 'right', label: '右' },
              ]}
              onChange={(v) => { c(); apply({ textAlign: v }); }}
            />
          </div>
        </div>
        <div className="field">
          <span className="fl">行高</span>
          <div className="fc">
            <NumInput value={element.lineHeight}
              onChange={(v) => apply({ lineHeight: v })} />
          </div>
        </div>
        <div className="field">
          <span className="fl">字距</span>
          <div className="fc">
            <NumInput value={element.letterSpacing}
              onChange={(v) => apply({ letterSpacing: v })} />
          </div>
        </div>
      </Group>
    </>
  );
}

function ImageInspector({ element }: { element: ImageCanvasElement }) {
  const { updateElement, pushHistory, fitImageToCanvas, canvas } = useEditorStore();
  const c = () => pushHistory();
  const apply = (patch: Partial<ImageCanvasElement>) => updateElement(element.id, patch as any);
  return (
    <>
      {!element.isPageBackground && <PositionGroup el={element} />}
      <Group title="图片设置" defaultOpen>
        <ImageFile label={element.previewUrl ? '替换图片' : '补齐图片'} onLoad={(name, url) => {
          c();
          apply({ previewUrl: url, originalFileName: name, assetName: fileNameToAssetName(name), requirePath: generateRequirePath(name) });
        }} />
        <button className="btn-ghost" onClick={() => fitImageToCanvas(element.id)} style={{ width: '100%', marginBottom: 8 }}>{element.isPageBackground ? '页面背景 · 已自适应' : '一键设为页面背景'}</button>
        <p style={{ fontSize: 11, color: 'var(--ink-3)', lineHeight: 1.6, margin: '0 0 12px' }}>
          自动贴合页面 {canvas.width} × {canvas.height}，切换机型持续生效。等比铺满，多余部分裁切，无需拖动。
        </p>
        {element.isPageBackground && <button className="btn-ghost" onClick={() => { c(); apply({ ...displayElement(element, canvas), isPageBackground: false } as Partial<ImageCanvasElement>); }}>恢复为普通图片</button>}
        <div className="field">
          <span className="fl">资源</span>
          <div className="fc">
            <div className="input"><input value={element.assetName}
              onChange={(e) => apply({ assetName: e.target.value })} /></div>
          </div>
        </div>
        <div className="field">
          <span className="fl">圆角</span>
          <div className="fc">
            <NumInput value={element.borderRadius} suffix="px"
              onChange={(v) => apply({ borderRadius: Math.max(0, v) })} />
            <Slider value={element.borderRadius} min={0} max={Math.max(50, element.height)}
              onChange={(v) => apply({ borderRadius: v })} onCommit={c} />
          </div>
        </div>
        <div className="field">
          <span className="fl">框内显示</span>
          <div className="fc">
            <Seg
              value={element.resizeMode}
              options={[
                { value: 'contain', label: '完整' },
                { value: 'cover', label: '铺满' },
                { value: 'stretch', label: '拉伸' },
                { value: 'center', label: '居中' },
                { value: 'repeat', label: '平铺' },
              ]}
              onChange={(v) => { c(); apply({ resizeMode: v }); }}
            />
          </div>
        </div>
      </Group>
    </>
  );
}

function BubbleInspector({ element }: { element: BubbleCanvasElement }) {
  const { updateElement, pushHistory } = useEditorStore();
  const c = () => pushHistory();
  const apply = (patch: Partial<BubbleCanvasElement>) => updateElement(element.id, patch as any);

  return (
    <>
      <PositionGroup el={element} />

      <Group title="气泡文字" defaultOpen>
        <div className="field">
          <div className="input">
            <input value={element.text}
              onChange={(e) => apply({ text: e.target.value })}
              onPointerDown={c} />
          </div>
        </div>
        <div className="field">
          <span className="fl">字号</span>
          <div className="fc">
            <NumInput value={element.fontSize} suffix="px"
              onChange={(v) => apply({ fontSize: Math.max(8, v) })} />
            <div className="input small">
              <input value={element.fontWeight}
                onChange={(e) => apply({ fontWeight: e.target.value })} />
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">颜色</span>
          <div className="fc">
            <div className="color-swatch" onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = element.textColor;
              input.addEventListener('input', (e: any) => { c(); apply({ textColor: e.target.value }); });
              input.click();
            }}>
              <div className="sw" style={{ background: element.textColor }} />
              <span>{element.textColor.replace('#', '').toUpperCase()}</span>
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">对齐</span>
          <div className="fc">
            <Seg
              value={element.textAlign}
              options={[
                { value: 'left', label: '左' },
                { value: 'center', label: '中' },
                { value: 'right', label: '右' },
              ]}
              onChange={(v) => { c(); apply({ textAlign: v }); }}
            />
          </div>
        </div>
        <div className="field">
          <span className="fl">行高</span>
          <div className="fc">
            <NumInput value={element.lineHeight}
              onChange={(v) => apply({ lineHeight: v })} />
          </div>
        </div>
      </Group>

      <Group title="气泡外观" defaultOpen>
        <div className="field">
          <span className="fl">背景</span>
          <div className="fc">
            <div className="color-swatch" onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = element.backgroundColor;
              input.addEventListener('input', (e: any) => { c(); apply({ backgroundColor: e.target.value }); });
              input.click();
            }}>
              <div className="sw" style={{ background: element.backgroundColor }} />
              <span>{element.backgroundColor.replace('#', '').toUpperCase()}</span>
            </div>
          </div>
        </div>
        <div className="field">
          <span className="fl">圆角</span>
          <div className="fc">
            <NumInput value={element.borderRadius} suffix="px"
              onChange={(v) => apply({ borderRadius: Math.max(0, v) })} />
            <Slider value={element.borderRadius} min={0} max={Math.max(50, element.height)}
              onChange={(v) => apply({ borderRadius: v })} onCommit={c} />
          </div>
        </div>
        <div className="field">
          <span className="fl">边框宽</span>
          <div className="fc">
            <NumInput value={element.borderWidth} suffix="px"
              onChange={(v) => apply({ borderWidth: Math.max(0, v) })} />
          </div>
        </div>
        {element.borderWidth > 0 && (
          <div className="field">
            <span className="fl">边框色</span>
            <div className="fc">
              <div className="color-swatch" onClick={() => {
                const input = document.createElement('input');
                input.type = 'color';
                input.value = element.borderColor;
                input.addEventListener('input', (e: any) => { c(); apply({ borderColor: e.target.value }); });
                input.click();
              }}>
                <div className="sw" style={{ background: element.borderColor }} />
                <span>{element.borderColor.replace('#', '').toUpperCase()}</span>
              </div>
            </div>
          </div>
        )}
      </Group>

      <Group title="气泡尾巴" defaultOpen>
        <div className="field">
          <span className="fl">方向</span>
          <div className="fc">
            <Seg
              value={element.tailDirection}
              options={[
                { value: 'none', label: '无' },
                { value: 'bottom-left', label: '↙' },
                { value: 'bottom-center', label: '↓' },
                { value: 'bottom-right', label: '↘' },
                { value: 'top-left', label: '↖' },
                { value: 'top-right', label: '↗' },
              ]}
              onChange={(v) => { c(); apply({ tailDirection: v }); }}
            />
          </div>
        </div>
        {element.tailDirection !== 'none' && (
          <div className="field">
            <span className="fl">大小</span>
            <div className="fc">
              <NumInput value={element.tailSize} suffix="px"
                onChange={(v) => apply({ tailSize: Math.max(4, v) })} />
              <Slider value={element.tailSize} min={4} max={40}
                onChange={(v) => apply({ tailSize: v })} onCommit={c} />
            </div>
          </div>
        )}
      </Group>
    </>
  );
}

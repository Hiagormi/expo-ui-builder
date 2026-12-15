import { useState, useEffect, useRef } from 'react';
import { useProjectStore } from '../../store/projectStore';
import { useViewStore } from '../../store/viewStore';
import { DEVICE_PRESETS } from '../../utils/dimensions';
import type { CreateProjectOptions } from '../../types/editor';

interface Props {
  onClose: () => void;
}

const BG_PRESETS = [
  { name: '粉米', color: '#F5E6E8' },
  { name: '米白', color: '#F6F3EC' },
  { name: '浅蓝', color: '#E3EDF7' },
  { name: '浅绿', color: '#E8F3EA' },
  { name: '浅紫', color: '#EFE8F5' },
  { name: '纯白', color: '#FFFFFF' },
  { name: '深灰', color: '#1A1A2E' },
  { name: '深蓝', color: '#0F1B2D' },
];

export default function NewProjectModal({ onClose }: Props) {
  const { createProject } = useProjectStore();
  const { openProject } = useViewStore();

  const [name, setName] = useState('');
  const [deviceIdx, setDeviceIdx] = useState(2); // 默认 390×844
  const [customW, setCustomW] = useState(390);
  const [customH, setCustomH] = useState(844);
  const [bgColor, setBgColor] = useState('#F5E6E8');
  const [useCustom, setUseCustom] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const handleCreate = () => {
    const width = useCustom ? customW : DEVICE_PRESETS[deviceIdx].width;
    const height = useCustom ? customH : DEVICE_PRESETS[deviceIdx].height;
    const finalName = name.trim() || `未命名项目 ${new Date().toLocaleDateString('zh-CN')}`;

    const opts: CreateProjectOptions = {
      name: finalName,
      pageName: '页面 1',
      width,
      height,
      backgroundColor: bgColor,
    };

    const id = createProject(opts);
    onClose();
    openProject(id);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleCreate();
    }
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="modal-mask" onMouseDown={onClose}>
      <div className="new-proj-modal" onMouseDown={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="npm-head">
          <div className="npm-title">
            <div className="npm-icon">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </div>
            <span>新建项目</span>
          </div>
          <button className="npm-close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div className="npm-body">
          {/* 项目名称 */}
          <div className="npm-field">
            <label>项目名称</label>
            <input
              ref={nameRef}
              type="text"
              placeholder="输入产品名称，如：我的 APP"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
            />
          </div>

          {/* 设备预设 */}
          <div className="npm-field">
            <label>设备预设</label>
            <div className="npm-device-grid">
              {DEVICE_PRESETS.map((d, i) => (
                <button
                  key={i}
                  className={`npm-device${!useCustom && deviceIdx === i ? ' active' : ''}`}
                  onClick={() => { setDeviceIdx(i); setUseCustom(false); }}
                >
                  <div className="npm-device-shape" style={{ aspectRatio: `${d.width}/${d.height}` }} />
                  <span className="npm-device-name">{d.name}</span>
                  <span className="npm-device-size">{d.width}×{d.height}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 自定义尺寸 */}
          <div className="npm-field">
            <label>
              <span>自定义尺寸</span>
              <button
                className={`npm-toggle${useCustom ? ' on' : ''}`}
                onClick={() => setUseCustom((v) => !v)}
              />
            </label>
            <div className="npm-size-row" style={{ opacity: useCustom ? 1 : 0.4, pointerEvents: useCustom ? 'auto' : 'none' }}>
              <div className="npm-size-input">
                <span>宽</span>
                <input
                  type="number"
                  value={customW}
                  onChange={(e) => setCustomW(Math.max(200, Math.min(2000, parseInt(e.target.value) || 390)))}
                />
                <span>px</span>
              </div>
              <div className="npm-size-input">
                <span>高</span>
                <input
                  type="number"
                  value={customH}
                  onChange={(e) => setCustomH(Math.max(320, Math.min(2000, parseInt(e.target.value) || 844)))}
                />
                <span>px</span>
              </div>
            </div>
          </div>

          {/* 画布背景 */}
          <div className="npm-field">
            <label>画布背景</label>
            <div className="npm-bg-row">
              {BG_PRESETS.map((bg) => (
                <button
                  key={bg.color}
                  className={`npm-bg-swatch${bgColor === bg.color ? ' active' : ''}`}
                  style={{ background: bg.color }}
                  title={bg.name}
                  onClick={() => setBgColor(bg.color)}
                />
              ))}
              <label className="npm-bg-custom" title="自定义颜色">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }}
                />
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </label>
            </div>
          </div>
        </div>

        <div className="npm-foot">
          <div className="npm-hint">
            按 <kbd>Enter</kbd> 创建 · <kbd>Esc</kbd> 取消
          </div>
          <div className="npm-actions">
            <button className="btn-ghost" onClick={onClose}>取消</button>
            <button className="btn-primary" onClick={handleCreate}>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
              创建并编辑
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

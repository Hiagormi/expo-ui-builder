import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { useViewStore } from '../../store/viewStore';
import { DEVICE_PRESETS, DEVICE_GROUPS, matchDeviceName } from '../../utils/dimensions';
import { showToast } from '../common/Toast';
import ProjectZipButton from '../common/ProjectZipButton';
import ProjectImageButton from '../common/ProjectImageButton';
import SaveProjectButton from '../common/SaveProjectButton';
import brandLogo from '../../assets/brand-logo.png';

export default function Toolbar({ onPlay }: { onPlay: () => void }) {
  const {
    projectName, canvas, past, future, previewMode,
    importedCode,
    setCanvas, setCanvasSize, toggleLandscape,
    setBaseWidth, toggleProportionalScaling, useCurrentAsBaseline: setCurrentAsBaseline,
    undo, redo, saveProject, setPreviewMode, setShowCodeModal,
    setShowImportModal, clearImportedCode,
  } = useEditorStore();
  const { backToProjects } = useViewStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭下拉
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const deviceName = matchDeviceName(canvas.width, canvas.height);

  const pickDevice = (idx: number) => {
    const d = DEVICE_PRESETS[idx];
    setCanvasSize(d.width, d.height);
    setMenuOpen(false);
    showToast(`切换到 ${d.name} · ${d.width}×${d.height}`);
  };

  return (
    <div className="toolbar">
      <button className="tb-back" title="返回项目列表" onClick={backToProjects}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
      </button>
      <div className="brand">
        <img className="logo" src={brandLogo} alt="Expo UI Builder" />
        <span>Expo UI Builder</span>
      </div>
      <div className="divider-v" />

      <div className="project-name" title="点击重命名">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4"/><path d="M3 17l9 4 9-4"/></svg>
        <span className="name">{projectName}</span>
        <span className="caret">▾</span>
      </div>

      <div className="divider-v" />

      <div className="tb-group">
        {/* 设备下拉菜单 */}
        <div className="tb-device-wrap" ref={menuRef}>
          <div className="tb-select" title="选择机型" onClick={() => setMenuOpen(o => !o)}>
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="5" y="2" width="14" height="20" rx="3"/><line x1="12" y1="18" x2="12" y2="18"/></svg>
            <span>{deviceName ?? '自定义'}</span>
            <span className="caret">▾</span>
          </div>
          {menuOpen && (
            <div className="device-menu">
              {DEVICE_GROUPS.map(group => (
                <React.Fragment key={group}>
                  <div className="dm-group">{group}</div>
                  {DEVICE_PRESETS.map((d, i) =>
                    d.group === group ? (
                      <div
                        key={d.name}
                        className={'dm-item' + (d.width === canvas.width && d.height === canvas.height ? ' active' : '')}
                        onClick={() => pickDevice(i)}
                      >
                        <span>{d.name}</span>
                        <span className="dm-size">{d.width}×{d.height}</span>
                      </div>
                    ) : null,
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
        <div className="tb-input">
          <span className="label">W</span>
          <input
            value={canvas.width}
            onChange={(e) => setCanvasSize(Math.max(200, parseInt(e.target.value) || 390), canvas.height)}
          />
          <span className="label">×</span>
          <span className="label">H</span>
          <input
            value={canvas.height}
            onChange={(e) => setCanvasSize(canvas.width, Math.max(320, parseInt(e.target.value) || 844))}
          />
        </div>
        <button className="tb-btn" title="横竖屏切换" onClick={toggleLandscape}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18"/><path d="M3 12h18"/><path d="M18 6l3 3-3 3"/><path d="M6 18l-3-3 3-3"/></svg>
        </button>
      </div>

      <div className="divider-v" />

      {/* 基准宽 + 等比缩放开关 */}
      <button className="btn-ghost" title="保持当前视觉尺寸，其他机型按基准宽度等比缩放" onClick={() => { setCurrentAsBaseline(); showToast(`已设为基准机型 ${canvas.width} × ${canvas.height}`); }}>设当前机型为基准</button>
      <div className="tb-group">
        <div className="tb-input tb-base" title="基准宽度：等比缩放与代码生成的参照尺寸">
          <span className="label">基准</span>
          <input
            style={{ width: 46 }}
            value={canvas.baseWidth}
            onChange={(e) => setBaseWidth(parseInt(e.target.value) || canvas.baseWidth)}
          />
        </div>
        <button
          className={'tb-btn' + (canvas.proportionalScaling ? ' active' : '')}
          title="按基准宽等比例缩放：切换机型/拖拽画布宽时，元素按 画布宽/基准宽 等比缩放显示"
          onClick={() => {
            toggleProportionalScaling();
            showToast(canvas.proportionalScaling ? '已关闭等比缩放（显示原始尺寸）' : '已开启等比缩放');
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
          等比缩放
        </button>
      </div>

      <div className="divider-v" />

      <div className="tb-group">
        <button className="tb-btn" title="撤销 (⌘Z)" disabled={past.length === 0} onClick={undo}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 00-15-6.7L3 13"/></svg>
        </button>
        <button className="tb-btn" title="重做 (⌘⇧Z)" disabled={future.length === 0} onClick={redo}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0115-6.7L21 13"/></svg>
        </button>
      </div>

      <div className="divider-v" />

      {/* 代码往返：导入源码 → 画布编辑 → 写回源码 */}
      <div className="tb-group">
        <button
          className={'tb-btn' + (importedCode ? ' active' : '')}
          title={importedCode
            ? `当前为导入的源码项目（${importedCode.report.importedCount} 个元素）。点击重新导入；生成代码时可选「写回源码」`
            : '粘贴 TSX 源码导入到画布：编辑后可把修改写回你的源码'}
          onClick={() => setShowImportModal(true)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          导入代码
        </button>
        {importedCode && (
          <button
            className="tb-btn"
            title="清除导入状态，恢复为普通生成模式"
            onClick={() => { clearImportedCode(); showToast('已退出代码导入模式'); }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            退出导入
          </button>
        )}
      </div>

      <div className="spacer" />

      <div className="tb-group">
        <button
          className={'tb-btn' + (canvas.showGrid ? ' active' : '')}
          title="网格"
          onClick={() => setCanvas({ showGrid: !canvas.showGrid })}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          网格
        </button>
        <button
          className={'tb-btn' + (previewMode ? ' active' : '')}
          title="预览模式"
          onClick={() => setPreviewMode(!previewMode)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>
          预览
        </button>
        <button className="btn-primary" onClick={onPlay}>交互模式</button>
        <SaveProjectButton onSave={saveProject} />
        <ProjectZipButton getProject={() => useEditorStore.getState().exportProject()} />
        <ProjectImageButton getProject={() => useEditorStore.getState().exportProject()} previewMode={previewMode} />
        <button className="btn-primary" onClick={() => setShowCodeModal(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
          生成代码
        </button>
      </div>
    </div>
  );
}

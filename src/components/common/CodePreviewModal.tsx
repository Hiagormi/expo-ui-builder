import React from 'react';
import { useEditorStore } from '../../store/editorStore';
import { screenExtension } from '../../utils/file';
import { showToast } from './Toast';
import { generateTsx } from '../../generators/generateTsx';
import { writeBackCode } from '../../utils/codeWriteback';
import type { ExportMode } from '../../types/editor';

export default function CodePreviewModal() {
  const { elements, canvas, importedCode, runtimePage, setShowCodeModal } = useEditorStore();
  const [mode, setMode] = React.useState<ExportMode>(
    importedCode ? 'writeback' : canvas.responsiveLayout || canvas.proportionalScaling ? 'adaptive' : 'fixed',
  );

  const extension = screenExtension(runtimePage?.filename);
  const { code, error, patchCount } = React.useMemo<{ code: string; error?: string; patchCount?: number }>(() => {
    try {
      if (runtimePage) return { code: runtimePage.source };
      if (mode === 'writeback' && importedCode) return writeBackCode(importedCode, elements);
      return { code: generateTsx(elements, {
        mode,
        baseWidth: canvas.baseWidth || canvas.width,
        backgroundColor: canvas.backgroundColor,
        responsiveLayout: canvas.responsiveLayout,
      }) };
    } catch (e) {
      return { code: '', error: e instanceof Error ? e.message : '生成失败，请检查图层设置。' };
    }
  }, [elements, mode, canvas, importedCode, runtimePage]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      showToast('已复制');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('已复制');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const { pages, activePageId } = useEditorStore.getState();
    const pageName = pages.find(page => page.id === activePageId)?.name || 'GeneratedScreen';
    a.download = `${pageName.replace(/[\\/:*?"<>|]/g, '_')}.${extension}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const highlight = (s: string) => {
    const escaped = s
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return escaped
      .replace(/(&#39;[^&]*?&#39;)/g, '<span class="tok-s">$1</span>')
      .replace(/\b(import|from|const|export|default|return|require|function)\b/g, '<span class="tok-k">$1</span>')
      .replace(/\b(\d+)\b/g, '<span class="tok-n">$1</span>')
      .replace(/(\/\/.*)/g, '<span class="tok-c">$1</span>');
  };

  const assets = runtimePage ? Object.keys(runtimePage.assetMap) : elements.flatMap(el => {
    if (el.hidden) return [];
    if (el.type === 'image') return [el.originalFileName || el.assetName];
    if (el.type === 'button' && el.backgroundType === 'image' && el.backgroundRequirePath) return [el.backgroundRequirePath];
    return [];
  });

  return (
    <div className="modal-mask" onClick={(e) => { if (e.target === e.currentTarget) setShowCodeModal(false); }}>
      <div className="modal" style={{ width: 'min(980px, 94vw)' }}>
        <div className="modal-head" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div className="brand">
              <div className="logo" style={{ width: 18, height: 18, fontSize: 10 }}>T</div>
              <span>{runtimePage?.filename ?? 'GeneratedScreen.tsx'}</span>
            </div>
            {/* 导出模式切换 */}
            {!runtimePage && <div className="export-mode" title={mode === 'adaptive'
              ? '所有尺寸用 s() 包装，运行时按 屏幕宽/基准宽 等比缩放，任意机型自适应'
              : mode === 'writeback'
                ? '只写回可识别的原有样式和静态文字，保留原有事件与结构'
                : '按设计坐标输出固定像素，不使用安全区和滚动布局'}>
              <div
                className={'em-item' + (mode === 'fixed' ? ' active' : '')}
                onClick={() => setMode('fixed')}
              >
                固定像素
              </div>
              <div
                className={'em-item' + (mode === 'adaptive' ? ' active' : '')}
                onClick={() => setMode('adaptive')}
              >
                等比自适应
              </div>
              {importedCode && (
                <div
                  className={'em-item' + (mode === 'writeback' ? ' active' : '')}
                  onClick={() => setMode('writeback')}
                  style={{ color: mode === 'writeback' ? undefined : 'var(--accent)' }}
                >
                  ✎ 写回源码
                </div>
              )}
            </div>}
            <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>
              {runtimePage ? '保留当前页面源码' : mode === 'adaptive'
                ? `基准 ${canvas.baseWidth || 390} · 任意机型自适应`
                : mode === 'writeback'
                  ? (patchCount !== undefined
                    ? `写回你的导入源码 · 本次修改 ${patchCount} 处`
                    : '写回你的导入源码')
                  : canvas.responsiveLayout ? '固定像素不包含滚动和固定底部' : `固定像素 · 基准 ${canvas.baseWidth || canvas.width}`}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-ghost" disabled={!!error} onClick={handleCopy}>复制代码</button>
            <button className="btn-ghost" disabled={!!error} onClick={handleDownload}>下载 {extension.toUpperCase()}</button>
            <button className="btn-ghost" onClick={() => setShowCodeModal(false)}>关闭</button>
          </div>
        </div>
        <div className="modal-body">
          {error ? <p role="alert" style={{ padding: '16px 20px', lineHeight: 1.6 }}>{error}</p> : <pre>
            <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
          </pre>}
        </div>
        <div className="modal-foot">
          <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>
            {mode === 'writeback' && !runtimePage
              ? '仅更新原有样式值与静态文字，保留原始图片路径。图层或素材变动请用固定像素、等比自适应或合集 ZIP。'
              : assets.length ? `图片资源：${assets.join(', ')}。单页下载需按代码路径放置图片，完整素材请导出合集 ZIP。` : '暂无图片'}
          </span>
        </div>
      </div>
    </div>
  );
}

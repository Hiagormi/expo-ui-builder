import React from 'react';
import { useEditorStore } from '../../store/editorStore';
import { showToast } from './Toast';
import { generateTsx } from '../../generators/generateTsx';
import { writeBackCode } from '../../utils/codeWriteback';
import type { ExportMode } from '../../types/editor';

export default function CodePreviewModal() {
  const { elements, canvas, importedCode, runtimePage, setShowCodeModal } = useEditorStore();
  const [mode, setMode] = React.useState<ExportMode>(
    importedCode ? 'writeback' : 'adaptive',
  );

  // 写回模式：把画布上的修改补丁回导入源码；生成模式：重新生成
  const writebackResult = React.useMemo(() => {
    if (mode !== 'writeback' || !importedCode) return null;
    try {
      return writeBackCode(importedCode, elements);
    } catch { return null; }
  }, [mode, importedCode, elements]);

  const code = React.useMemo(() => {
    if (runtimePage) return runtimePage.source;
    if (mode === 'writeback') {
      return writebackResult?.code ?? '// 无导入源码';
    }
    try {
      return generateTsx(elements, {
        mode,
        baseWidth: canvas.baseWidth || 390,
        backgroundColor: canvas.backgroundColor,
        responsiveLayout: canvas.responsiveLayout,
      });
    } catch { return '// Error generating code'; }
  }, [elements, mode, canvas, writebackResult, runtimePage]);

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
    a.download = `${pageName.replace(/[\\/:*?"<>|]/g, '_')}.tsx`;
    a.click();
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

  const imagesInUse = elements.filter(e => e.type === 'image') as any[];

  return (
    <div className="modal-mask" onClick={(e) => { if (e.target === e.currentTarget) setShowCodeModal(false); }}>
      <div className="modal">
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand">
              <div className="logo" style={{ width: 18, height: 18, fontSize: 10 }}>T</div>
              <span>GeneratedScreen.tsx</span>
            </div>
            {/* 导出模式切换 */}
            <div className="export-mode" title={mode === 'adaptive'
              ? '所有尺寸用 s() 包装，运行时按 屏幕宽/基准宽 等比缩放，任意机型自适应'
              : mode === 'writeback'
                ? '只替换你修改过的数字/颜色，模板其余代码（imports、事件函数、JSX 结构）原样保留'
                : '按基准尺寸输出固定像素，布局与编辑器中完全一致'}>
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
            </div>
            <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>
              {mode === 'adaptive'
                ? `基准 ${canvas.baseWidth || 390} · 任意机型自适应`
                : mode === 'writeback'
                  ? (writebackResult
                    ? `写回你的导入源码 · 本次修改 ${writebackResult.patchCount} 处`
                    : '写回你的导入源码')
                  : `固定像素 · 基准 ${canvas.baseWidth || 390}`}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-ghost" onClick={handleCopy}>复制代码</button>
            <button className="btn-ghost" onClick={handleDownload}>下载 TSX</button>
            <button className="btn-ghost" onClick={() => setShowCodeModal(false)}>关闭</button>
          </div>
        </div>
        <div className="modal-body">
          <pre>
            <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
          </pre>
        </div>
        <div className="modal-foot">
          <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>
            图片资源清单：{imagesInUse.length > 0
              ? imagesInUse.map((img: any) => `${img.originalFileName || img.assetName}`).join(', ')
              : '暂无图片'}。
            {imagesInUse.length > 0 && (
              <span style={{ color: 'var(--warn)' }}> 将 png 放置到 <code style={{ fontFamily: "'JetBrains Mono', monospace", background: 'var(--bg-2)', padding: '1px 5px', borderRadius: 3 }}>../assets/</code></span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

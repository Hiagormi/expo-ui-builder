import { useState } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { useViewStore } from '../../store/viewStore';
import { showToast } from './Toast';
import SourceFileInput from './SourceFileInput';

const SAMPLE_HINT = `// 默认导入保留内联样式、Flex、嵌套组件；在源码预览中编辑。
// 预览会在当前浏览器页面执行代码，请只导入可信源码。
// 转为静态画布仅支持以下形态：
// - 根容器 View style={styles.container}
// - 子元素 position: 'absolute' + left/top/width/height 数字
// - Image / Text / Pressable / View（→块/气泡）
// flex 布局、循环渲染的元素会被跳过并报告`;

export default function CodeImportModal() {
  const { setShowImportModal, importCodeFromSource } = useEditorStore();
  const { openRuntime } = useViewStore();
  const [source, setSource] = useState('');
  const [filename, setFilename] = useState('Screen.tsx');
  const [error, setError] = useState<string | null>(null);

  const handleImport = () => {
    const result = importCodeFromSource(source);
    if (result.ok) {
      showToast(result.message);
      setShowImportModal(false);
    } else {
      setError(result.message);
    }
  };

  return (
    <div className="modal-mask" onClick={(e) => { if (e.target === e.currentTarget) setShowImportModal(false); }}>
      <div className="modal" style={{ maxWidth: 760 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand">
              <div className="logo" style={{ width: 18, height: 18, fontSize: 10 }}>I</div>
              <span>导入 JS / TSX 源码</span>
            </div>
            <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>导入页面 → 预览编辑 → 导出 TSX</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-primary" onClick={() => openRuntime(source, filename)} disabled={!source.trim()}>导入并编辑页面</button>
            <button
              className="btn-ghost"
              disabled={!source.trim()}
              title="只将绝对定位元素转换为静态画布"
              onClick={handleImport}
            >
              转为静态画布
            </button>
            <button className="btn-ghost" onClick={() => setShowImportModal(false)}>关闭</button>
          </div>
        </div>
        <div className="modal-body" style={{ padding: '0 0 0 20px' }}>
          <SourceFileInput onLoad={(code, name) => { setSource(code); setFilename(name); setError(null); }} />
          <pre style={{
            margin: '12px 0 0', padding: '10px 14px',
            background: 'var(--bg-2)', borderRadius: 8,
            fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'pre-wrap',
            maxHeight: 92, overflow: 'auto',
          }}>{SAMPLE_HINT}</pre>
          <textarea
            spellCheck={false}
            placeholder="在此粘贴你的 Expo React Native 页面源码…"
            value={source}
            onChange={(e) => { setSource(e.target.value); setError(null); }}
            style={{
              width: '100%', height: 300,
              marginTop: 12, marginBottom: 16,
              padding: 14,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12, lineHeight: 1.6,
              color: 'var(--ink)',
              background: 'var(--bg-2)',
              border: '1px solid var(--line)',
              borderRadius: 8,
              outline: 'none',
              resize: 'vertical',
            }}
          />
          {error && (
            <div style={{ color: 'var(--warn)', fontSize: 12, paddingBottom: 12 }}>
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

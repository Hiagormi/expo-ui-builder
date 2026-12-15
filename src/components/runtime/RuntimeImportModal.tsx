import { useState } from 'react';
import { useViewStore } from '../../store/viewStore';
import SourceFileInput from '../common/SourceFileInput';

const HINT = `// 任意 Expo React Native 页面源码（含 flex 布局、组件嵌套、SVG、渐变）
// 在浏览器中真实渲染 → 点击元素选中 → 拖角点/改数字调整 → 复制写回后的源码
// 图片素材可在预览中上传替换（不上传则显示彩色占位图）
// 更新代码时已上传素材会按素材路径自动保留，不会因为改了文件名而丢失`;

export default function RuntimeImportModal({ onClose }: { onClose: () => void }) {
  const { openRuntime } = useViewStore();
  const [source, setSource] = useState('');
  const [filename, setFilename] = useState('Screen.tsx');

  const canGo = source.trim().length > 0;

  return (
    <div className="modal-mask" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" style={{ maxWidth: 760 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand">
              <div className="logo" style={{ width: 18, height: 18, fontSize: 10 }}>R</div>
              <span>运行时预览代码</span>
            </div>
            <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>Snack 式真实渲染 · 点选调参 · 写回源码</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-primary" disabled={!canGo} onClick={() => openRuntime(source, filename)}>
              开始预览
            </button>
            <button className="btn-ghost" onClick={onClose}>关闭</button>
          </div>
        </div>
        <div className="modal-body" style={{ padding: '0 0 0 20px' }}>
          <SourceFileInput onLoad={(code, name) => { setSource(code); setFilename(name); }} />
          <pre style={{
            margin: '12px 0 0', padding: '10px 14px',
            background: 'var(--bg-2)', borderRadius: 8,
            fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'pre-wrap',
            maxHeight: 92, overflow: 'auto',
          }}>{HINT}</pre>
          <textarea
            spellCheck={false}
            placeholder="在此粘贴你的 Expo React Native 页面源码…"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            style={{
              width: '100%', height: 320,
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
        </div>
      </div>
    </div>
  );
}

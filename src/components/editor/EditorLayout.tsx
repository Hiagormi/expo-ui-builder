import PrototypePlayer from './PrototypePlayer';
import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../../store/editorStore';
import { useViewStore } from '../../store/viewStore';
import Toolbar from './Toolbar';
import LeftPanel from './LeftPanel';
import Canvas from '../canvas/Canvas';
import Inspector from '../inspector/Inspector';
import CanvasFooter from './BottomBar';
import CodePreviewModal from '../common/CodePreviewModal';
import CodeImportModal from '../common/CodeImportModal';
import Toast from '../common/Toast';

export default function EditorLayout() {
  const [playing, setPlaying] = useState(false);
  const {
    selectedId, previewMode, showCodeModal, showImportModal,
    deleteElement, duplicateElement, undo, redo, pasteClipboard,
    updateElement, autoSave,
  } = useEditorStore();

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 自动保存：监听 canvas 和 elements 变化，500ms 防抖
  const { canvas, elements, importedCode, runtimePage } = useEditorStore();

  useEffect(() => {
    if (!useEditorStore.getState().currentProjectId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      autoSave();
    }, 500);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [canvas, elements, importedCode, autoSave]);

  // 离开页面前保存
  useEffect(() => {
    const handler = () => {
      if (useEditorStore.getState().currentProjectId) {
        autoSave();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => { handler(); window.removeEventListener('beforeunload', handler); };
  }, [autoSave]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (playing) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;

      // Undo / redo
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      // Delete
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        deleteElement(selectedId);
        return;
      }
      // Duplicate (Ctrl+D)
      if (mod && e.key.toLowerCase() === 'd' && selectedId) {
        e.preventDefault();
        duplicateElement(selectedId);
        return;
      }
      // Copy / paste
      if (mod && e.key.toLowerCase() === 'c' && selectedId) {
        e.preventDefault();
        useEditorStore.setState({ clipboardId: selectedId });
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboard();
        return;
      }
      // Arrow keys
      if (selectedId && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 8 : 1;
        const el = useEditorStore.getState().elements.find(x => x.id === selectedId);
        if (!el || el.locked) return;
        const p: any = {};
        if (e.key === 'ArrowLeft') p.x = el.x - step;
        if (e.key === 'ArrowRight') p.x = el.x + step;
        if (e.key === 'ArrowUp') p.y = el.y - step;
        if (e.key === 'ArrowDown') p.y = el.y + step;
        updateElement(selectedId, p);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [playing, selectedId, deleteElement, duplicateElement, undo, redo, pasteClipboard, updateElement]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%' }}>
      <Toolbar onPlay={() => { autoSave(); setPlaying(true); }} />
      <div className="main" style={{ height: 'calc(100vh - 48px)' }}>
        {runtimePage ? <aside className="left-panel" style={{ padding: 16, gap: 12 }}>
          <strong>源码页面</strong>
          <p>保留 Flex 和嵌套布局。进入源码编辑器可点选元素修改尺寸、文字和位置，上传图片。</p>
          <button className="btn-primary" onClick={() => useViewStore.getState().openRuntime(runtimePage.source, runtimePage.filename)}>编辑源码页面</button>
        </aside> : <LeftPanel />}
        <Canvas />
        {!previewMode && <Inspector />}
      </div>
      <CanvasFooter />
      {showCodeModal && <CodePreviewModal />}
      {showImportModal && <CodeImportModal />}
      {playing && <PrototypePlayer pages={useEditorStore.getState().pages} initialPageId={useEditorStore.getState().activePageId!} onExit={() => setPlaying(false)} />}
      <Toast />
    </div>
  );
}

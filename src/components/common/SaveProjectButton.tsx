import { useSaveStatus, waitForProjectSave } from '../../store/projectPersistence';
import { showToast } from './Toast';

export default function SaveProjectButton({ onSave, disabled = false }: { onSave: () => void; disabled?: boolean }) {
  const { status, error } = useSaveStatus();
  const save = async () => {
    try {
      onSave();
      await waitForProjectSave();
      showToast('页面和图片已保存到本机');
    } catch {
      showToast('保存失败，请重试；离开前请导出合集备份');
    }
  };
  return <>
    <span role="status" title={error || '保存在当前浏览器，重新打开项目可继续编辑'} style={{ fontSize: 11, whiteSpace: 'nowrap', color: status === 'error' ? 'var(--warn)' : 'var(--ink-3)' }}>
      {status === 'saving' ? '正在保存…' : status === 'error' ? '保存失败，请重试' : '已保存到本机'}
    </span>
    <button className="btn-ghost" title="保存页面和图片到本机" disabled={disabled || status === 'saving'} onClick={() => void save()}>保存</button>
  </>;
}

import { useRef, useState } from 'react';
import type { ProjectData } from '../../types/editor';
import { showToast } from './Toast';

export default function ProjectImageButton({ getProject, className = 'btn-ghost', previewMode = false }: {
  getProject: () => ProjectData | null; className?: string; previewMode?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  return <button className={className} disabled={busy} title="将全部页面的手机首屏合成一张高清 PNG，4 页 2×2、6 页 3×2"
    onClick={async () => {
      if (running.current) return;
      running.current = true; setBusy(true);
      try {
        const project = getProject();
        if (!project) throw new Error('未找到项目，请重新打开后导出。');
        const { downloadProjectImage } = await import('../../utils/projectImage');
        await downloadProjectImage(project, previewMode);
        showToast('页面合集图片已导出');
      } catch (error) { showToast(error instanceof Error ? error.message : '图片导出失败，请重试。'); }
      finally { running.current = false; setBusy(false); }
    }}>{busy ? '正在生成图片…' : '导出合集图片'}</button>;
}

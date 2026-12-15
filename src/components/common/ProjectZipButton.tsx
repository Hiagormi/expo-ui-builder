import { useState } from 'react';
import type { ProjectData } from '../../types/editor';
import { downloadProjectZip } from '../../utils/projectZip';

export default function ProjectZipButton({ getProject, className = 'btn-ghost' }: {
  getProject: () => ProjectData | null; className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return <button className={className} disabled={busy} title="打包所有页面 TSX、图片素材和 AI 接入说明"
    onClick={async () => {
      setBusy(true);
      try {
        const project = getProject();
        if (!project) throw new Error('未找到项目，请重新打开项目后导出。');
        await downloadProjectZip(project);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : '合集导出失败，请重试。');
      } finally { setBusy(false); }
    }}>
    {busy ? '正在打包…' : '导出合集 ZIP'}
  </button>;
}

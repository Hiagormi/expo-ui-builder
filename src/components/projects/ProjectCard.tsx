import { useState, useRef, useEffect } from 'react';
import type { BuilderProject } from '../../types/editor';
import { useProjectStore } from '../../store/projectStore';
import { useViewStore } from '../../store/viewStore';
import ProjectThumbnail from './ProjectThumbnail';
import ProjectZipButton from '../common/ProjectZipButton';
import ProjectImageButton from '../common/ProjectImageButton';

interface Props {
  project: BuilderProject;
  onRename: (project: BuilderProject) => void;
  onDelete: (project: BuilderProject) => void;
}

export default function ProjectCard({ project, onRename, onDelete }: Props) {
  const { duplicateProject, exportProjectData } = useProjectStore();
  const { openProject } = useViewStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭菜单
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  const pageCount = project.pages?.length || 1;
  const updatedDate = new Date(project.updatedAt);
  const timeStr = formatRelativeTime(updatedDate);

  const handleExport = () => {
    const data = exportProjectData(project.id);
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const handleDuplicate = () => {
    duplicateProject(project.id);
    setMenuOpen(false);
  };

  return (
    <div className="proj-card">
      {/* 缩略图 */}
      <div className="proj-thumb" onClick={() => openProject(project.id)}>
        <ProjectThumbnail project={project} width={242} height={148} />
        <div className="proj-thumb-overlay">
          <div className="proj-play">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          </div>
        </div>
      </div>

      {/* 信息 */}
      <div className="proj-info">
        <div className="proj-title-row">
          <h3 className="proj-title" title={project.name}>{project.name}</h3>
          <div className="proj-menu-wrap" ref={menuRef}>
            <button
              className="proj-menu-btn"
              title="更多操作"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="12" cy="5" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="12" cy="19" r="1.5" />
              </svg>
            </button>
            {menuOpen && (
              <div className="proj-dropdown">
                <button className="dd-item" onClick={() => { onRename(project); setMenuOpen(false); }}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  重命名
                </button>
                <button className="dd-item" onClick={handleDuplicate}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                  复制项目
                </button>
                <ProjectZipButton className="dd-item" getProject={() => exportProjectData(project.id)} />
                <ProjectImageButton className="dd-item" getProject={() => exportProjectData(project.id)} />
                <button className="dd-item" onClick={handleExport}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  备份编辑工程（JSON）
                </button>
                <div className="dd-divider" />
                <button className="dd-item dd-danger" onClick={() => { onDelete(project); setMenuOpen(false); }}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                  删除项目
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="proj-meta">
          <span className="meta-item">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="5" y="2" width="14" height="20" rx="3"/><line x1="12" y1="18" x2="12" y2="18"/></svg>
            {project.canvas.width}×{project.canvas.height}
          </span>
          <span className="meta-dot">·</span>
          <span className="meta-item">{pageCount} 个页面</span>
          <span className="meta-dot">·</span>
          <span className="meta-item">{timeStr}</span>
        </div>

        <button className="proj-edit-btn" onClick={() => openProject(project.id)}>
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          编辑
        </button>
      </div>
    </div>
  );
}

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
}

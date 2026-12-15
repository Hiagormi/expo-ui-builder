import { useState, useRef, useCallback } from 'react';
import { useProjectStore, type SortMode } from '../../store/projectStore';
import { useViewStore } from '../../store/viewStore';
import ProjectCard from './ProjectCard';
import NewProjectModal from './NewProjectModal';
import { ConfirmDialog, RenameDialog } from './Dialogs';
import RuntimeImportModal from '../runtime/RuntimeImportModal';
import type { BuilderProject } from '../../types/editor';
import brandLogo from '../../assets/brand-logo.png';

type DialogState =
  | { type: 'none' }
  | { type: 'new' }
  | { type: 'rename'; project: BuilderProject }
  | { type: 'delete'; project: BuilderProject };

export default function ProjectsPage() {
  const { projects, getFilteredProjects, searchQuery, setSearchQuery, sortMode, setSortMode, deleteProject, renameProject, importProjectData } = useProjectStore();
  const { openProject, openRuntime } = useViewStore();

  const [dialog, setDialog] = useState<DialogState>({ type: 'none' });
  const [showRuntimeImport, setShowRuntimeImport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = getFilteredProjects();
  const totalProjects = projects.length;

  // ---------- 导入 ----------
  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (/\.(jsx?|tsx?)$/i.test(file.name)) {
        if (!text.trim()) throw new Error('empty source');
        openRuntime(text, file.name);
        return;
      }
      const data = JSON.parse(text);
      const id = importProjectData(data);
      if (id) {
        openProject(id);
      } else {
        alert('无效的项目文件：缺少必要的 canvas 或 elements 字段');
      }
    } catch {
      alert('无法读取文件，请选择非空 JS / JSX / TS / TSX 源码或有效的 JSON 项目');
    } finally {
      e.target.value = '';
    }
  }, [importProjectData, openProject, openRuntime]);

  // ---------- 空状态 ----------
  if (totalProjects === 0) {
    return (
      <div className="pp-page">
        <ProjectsHeader
          total={0}
          searchQuery={searchQuery}
          onSearch={setSearchQuery}
          sortMode={sortMode}
          onSort={setSortMode}
          onNew={() => setDialog({ type: 'new' })}
          onImport={handleImportClick}
          onRuntimeImport={() => setShowRuntimeImport(true)}
        />
        <input ref={fileInputRef} type="file" accept=".json,.js,.jsx,.ts,.tsx" style={{ display: 'none' }} onChange={handleFileSelect} />
        <div className="pp-empty">
          <div className="empty-illustration">
            <div className="empty-phone">
              <div className="empty-phone-screen">
                <div className="empty-shape s1" />
                <div className="empty-shape s2" />
                <div className="empty-shape s3" />
              </div>
            </div>
          </div>
          <h2>还没有项目</h2>
          <p>从空白画布或模板开始创建你的第一个 Expo 页面</p>
          <div className="empty-actions">
            <button className="btn-primary btn-lg" onClick={() => setDialog({ type: 'new' })}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              新建空白项目
            </button>
            <button className="btn-ghost btn-lg" onClick={handleImportClick}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              导入项目
            </button>
          </div>
        </div>
        {dialog.type === 'new' && <NewProjectModal onClose={() => setDialog({ type: 'none' })} />}
        {showRuntimeImport && <RuntimeImportModal onClose={() => setShowRuntimeImport(false)} />}
      </div>
    );
  }

  return (
    <div className="pp-page">
      <ProjectsHeader
        total={totalProjects}
        searchQuery={searchQuery}
        onSearch={setSearchQuery}
        sortMode={sortMode}
        onSort={setSortMode}
        onNew={() => setDialog({ type: 'new' })}
        onImport={handleImportClick}
        onRuntimeImport={() => setShowRuntimeImport(true)}
      />
      <input ref={fileInputRef} type="file" accept=".json,.js,.jsx,.ts,.tsx" style={{ display: 'none' }} onChange={handleFileSelect} />

      {/* 项目网格 */}
      {filtered.length === 0 ? (
        <div className="pp-no-results">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <p>没有找到匹配的项目</p>
          <button className="btn-ghost" onClick={() => setSearchQuery('')}>清除搜索</button>
        </div>
      ) : (
        <div className="pp-grid">
          {/* 新建卡片 */}
          <button className="proj-card proj-card-new" onClick={() => setDialog({ type: 'new' })}>
            <div className="new-card-icon">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </div>
            <span className="new-card-text">创建空白项目</span>
          </button>

          {/* 项目卡片 */}
          {filtered.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onRename={(p) => setDialog({ type: 'rename', project: p })}
              onDelete={(p) => setDialog({ type: 'delete', project: p })}
            />
          ))}
        </div>
      )}

      {/* 弹窗 */}
      {dialog.type === 'new' && <NewProjectModal onClose={() => setDialog({ type: 'none' })} />}
      {dialog.type === 'rename' && (
        <RenameDialog
          title="重命名项目"
          defaultValue={dialog.project.name}
          onConfirm={(name) => { renameProject(dialog.project.id, name); setDialog({ type: 'none' }); }}
          onCancel={() => setDialog({ type: 'none' })}
        />
      )}
      {dialog.type === 'delete' && (
        <ConfirmDialog
          title="删除项目"
          message={`确定要删除「${dialog.project.name}」吗？此操作无法撤销，项目数据将永久丢失。`}
          confirmText="删除"
          danger
          onConfirm={() => { deleteProject(dialog.project.id); setDialog({ type: 'none' }); }}
          onCancel={() => setDialog({ type: 'none' })}
        />
      )}
      {showRuntimeImport && <RuntimeImportModal onClose={() => setShowRuntimeImport(false)} />}
    </div>
  );
}

// ============================================================
// 页面顶部
// ============================================================
interface HeaderProps {
  total: number;
  searchQuery: string;
  onSearch: (q: string) => void;
  sortMode: SortMode;
  onSort: (m: SortMode) => void;
  onNew: () => void;
  onImport: () => void;
  onRuntimeImport: () => void;
}

function ProjectsHeader({ total, searchQuery, onSearch, sortMode, onSort, onNew, onImport, onRuntimeImport }: HeaderProps) {
  return (
    <>
      {/* 导航栏 */}
      <nav className="pp-nav">
        <div className="brand">
          <img className="logo" src={brandLogo} alt="Expo UI Builder" />
          <span>Expo UI Builder</span>
        </div>
        <div className="divider-v" />
        <div className="pp-nav-tabs">
          <button className="pp-tab active">项目</button>
          <button className="pp-tab" disabled>模板</button>
        </div>
        <div className="spacer" />
        <div className="pp-nav-right">
          <button className="tb-btn" title="帮助" disabled>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            帮助
          </button>
          <button className="tb-btn" title="设置" disabled>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
            设置
          </button>
        </div>
      </nav>

      {/* 标题区 */}
      <div className="pp-hero">
        <div className="pp-hero-left">
          <h1 className="pp-title">我的项目</h1>
          <p className="pp-subtitle">创建、管理并导出你的 Expo React Native 可视化页面</p>
        </div>
        <div className="pp-stats">
          <div className="pp-stat">
            <span className="stat-num">{total}</span>
            <span className="stat-label">个项目</span>
          </div>
          <div className="pp-stat">
            <span className="stat-dot" />
            <span className="stat-label">本地存储</span>
          </div>
        </div>
      </div>

      {/* 操作栏 */}
      <div className="pp-toolbar">
        <div className="pp-tb-left">
          <button className="btn-primary" onClick={onNew}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            新建项目
          </button>
          <button className="btn-ghost" onClick={onImport}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            导入项目
          </button>
          <button className="btn-ghost" onClick={onRuntimeImport} title="粘贴 TSX 源码：浏览器真实渲染，点选元素调素材大小，写回源码">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            预览代码（运行时）
          </button>
        </div>
        <div className="pp-tb-right">
          <div className="pp-search">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input
              type="text"
              placeholder="搜索项目…"
              value={searchQuery}
              onChange={(e) => onSearch(e.target.value)}
            />
            {searchQuery && (
              <button className="pp-search-clear" onClick={() => onSearch('')}>
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            )}
          </div>
          <div className="pp-sort">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="9" y1="18" x2="15" y2="18"/></svg>
            <select value={sortMode} onChange={(e) => onSort(e.target.value as SortMode)}>
              <option value="updated">最近修改</option>
              <option value="created">创建时间</option>
              <option value="name">名称排序</option>
            </select>
          </div>
        </div>
      </div>
    </>
  );
}

import { useState } from 'react';
import { useProjectStore } from '../../store/projectStore';
import { useEditorStore } from '../../store/editorStore';
import { readAssetFile } from '../../utils/assetMatching';
import { showToast } from '../common/Toast';

export default function ProjectAssetLibrary({ assetMap, onChoose }: { assetMap: Record<string, string>; onChoose: (path: string, data: string) => void }) {
  const projectId = useEditorStore(state => state.currentProjectId);
  const project = useProjectStore(state => state.projects.find(p => p.id === projectId));
  const [busy, setBusy] = useState(false);
  const library = project?.assetLibrary ?? [];
  const legacy = Object.entries(assetMap).filter(([, data]) => !library.some(asset => asset.data === data));
  const items = [...library, ...legacy.map(([id, data]) => ({ id, name: id.replace(/^.*[\\/]/, ''), data }))];
  const choose = (asset: typeof items[number]) => {
    if (projectId) {
      const store = useProjectStore.getState();
      const saved = store.getProject(projectId)?.assetLibrary ?? [];
      if (!saved.some(item => item.id === asset.id)) store.updateProject(projectId, { assetLibrary: [...saved, asset] });
    }
    onChoose(asset.id, asset.data);
  };
  return <div className="panel-section">
    <div className="section-title">项目素材库（{items.length}）</div>
    <div style={{ padding: 12, fontSize: 12 }}>
      <label>批量添加素材<input aria-label="批量添加素材" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.gif" disabled={busy} onChange={async event => {
        const files = Array.from(event.target.files ?? []); event.target.value = ''; if (!projectId || !files.length) return;
        setBusy(true);
        const results = await Promise.allSettled(files.map(async file => ({ id: `./assets/library/${crypto.randomUUID()}/${file.name}`, name: file.name, data: await readAssetFile(file) })));
        const added = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
        const store = useProjectStore.getState();
        store.updateProject(projectId, { assetLibrary: [...(store.getProject(projectId)?.assetLibrary ?? []), ...added] });
        setBusy(false); showToast(`已添加 ${added.length} 张素材${added.length < files.length ? '，部分文件读取失败，请重试' : ''}`);
      }} style={{ width: '100%' }} /></label>
      <p>文件名不限。拖到下方素材槽位完成匹配，也可拖进页面新增图片。</p>
      {busy && <span role="status">正在读取素材…</span>}
    </div>
    <div style={{ maxHeight: '25vh', overflow: 'auto' }}>
      {items.map(asset => <div key={asset.id} className="layer-item" data-library-asset={asset.id} draggable title={asset.name}
        onClick={() => choose(asset)}
        onDragStart={event => { event.dataTransfer.setData('application/x-builder-asset', asset.id); choose(asset); }}>
        <img src={asset.data} alt={asset.name} draggable={false} style={{ width: 44, height: 44, objectFit: 'contain' }} />
        <span className="layer-name">{asset.name}</span>
      </div>)}
    </div>
  </div>;
}

import { useEffect } from 'react';
import { useViewStore } from './store/viewStore';
import { useEditorStore } from './store/editorStore';
import ProjectsPage from './components/projects/ProjectsPage';
import EditorLayout from './components/editor/EditorLayout';
import RuntimeLayout from './components/runtime/RuntimeLayout';

function App() {
  const { view, currentProjectId } = useViewStore();
  const { loadProjectById } = useEditorStore();

  // 当进入编辑器时，加载对应项目
  useEffect(() => {
    if (view === 'editor' && currentProjectId) {
      loadProjectById(currentProjectId);
    }
  }, [view, currentProjectId, loadProjectById]);

  if (view === 'editor' && currentProjectId) {
    return <EditorLayout />;
  }

  if (view === 'runtime') {
    return <RuntimeLayout />;
  }

  return <ProjectsPage />;
}

export default App;
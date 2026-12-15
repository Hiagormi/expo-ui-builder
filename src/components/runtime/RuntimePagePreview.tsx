import { useMemo } from 'react';
import type { RuntimePage } from '../../types/editor';
import { compileRuntime } from '../../utils/runtimeCompile';
import { executeRuntime, RuntimeErrorBoundary } from '../../utils/runtimeExec';

export default function RuntimePagePreview({ page, width, height, baseWidth, proportionalScaling, safeInsets }: { page: RuntimePage; width: number; height: number; baseWidth: number; proportionalScaling: boolean; safeInsets?: { top: number; bottom: number; left: number; right: number } }) {
  const scale = proportionalScaling && baseWidth > 0 ? width / baseWidth : 1;
  const layoutWidth = width / scale;
  const layoutHeight = height / scale;
  const result = useMemo(() => {
    try { return { App: executeRuntime(compileRuntime(page.source).code, { assetMap: page.assetMap, containerWidth: layoutWidth, containerHeight: layoutHeight, safeInsets }), error: '' }; }
    catch (error) { return { App: null, error: (error as Error).message }; }
  }, [page.source, page.assetMap, layoutWidth, layoutHeight, safeInsets]);
  const App = result.App;
  return <div className="runtime-page-preview" onClick={event => event.stopPropagation()} style={{ width: layoutWidth, height: layoutHeight, display: 'flex', flexDirection: 'column', overflow: 'hidden', transform: `scale(${scale})`, transformOrigin: 'top left' }}>
    {App ? <RuntimeErrorBoundary key={page.source}><App /></RuntimeErrorBoundary> : <p>{result.error}</p>}
  </div>;
}

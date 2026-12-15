import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { toCanvas } from 'html-to-image';
import type { ProjectData, ProjectPage } from '../types/editor';
import DeviceFrame from '../components/canvas/DeviceFrame';
import CanvasElementView from '../components/canvas/CanvasElement';
import RuntimePagePreview from '../components/runtime/RuntimePagePreview';
import ResponsivePreview from '../components/canvas/ResponsivePreview';
import { backgroundFirst, displayElement } from './pageBackground';
import { compileRuntime } from './runtimeCompile';

const SCREEN_WIDTH = 390;
const GAP = 40;

function PageImage({ page, previewMode }: { page: ProjectPage; previewMode: boolean }) {
  const { canvas, elements } = page;
  const scale = SCREEN_WIDTH / canvas.width;
  const previewScale = canvas.proportionalScaling && canvas.baseWidth > 0 ? canvas.width / canvas.baseWidth : 1;
  return <div style={{ width: SCREEN_WIDTH }}>
    <div style={{ paddingBottom: 20, fontSize: 18, fontWeight: 600, overflowWrap: 'anywhere' }}>{page.name}</div>
    <div style={{ width: SCREEN_WIDTH, height: canvas.height * scale }}>
      <div style={{ width: canvas.width, height: canvas.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <DeviceFrame width={canvas.width} height={canvas.height} backgroundColor={canvas.backgroundColor} showGrid={false}>
          {previewMode && canvas.responsiveLayout ? <ResponsivePreview elements={elements} canvas={canvas} />
            : page.runtime ? <RuntimePagePreview page={page.runtime} width={canvas.width} height={canvas.height} baseWidth={canvas.baseWidth} proportionalScaling={canvas.proportionalScaling} />
            : [...elements].filter(element => !element.hidden).sort(backgroundFirst).map(element => <CanvasElementView key={element.id} element={displayElement(element, canvas)} isSelected={false} previewScale={previewScale} />)}
        </DeviceFrame>
      </div>
    </div>
  </div>;
}

/** Render a fresh first-screen snapshot without touching editor selection, scroll or saved pages. */
export async function buildProjectImage(project: ProjectData, previewMode = false): Promise<Blob> {
  const pages: ProjectPage[] = structuredClone(project.pages?.length ? project.pages : [{ id: 'page-1', name: project.name, canvas: project.canvas, elements: project.elements }]);
  for (const page of pages) {
    if (page.runtime) {
      const missing = compileRuntime(page.runtime.source).assets.filter(path => !page.runtime!.assetMap[path]);
      if (missing.length) throw new Error(`「${page.name}」有 ${missing.length} 张素材未匹配，请补齐后导出。`);
    }
    for (const element of page.elements.filter(element => !element.hidden)) {
      if (element.type === 'image' && !element.previewUrl) throw new Error(`「${page.name}」有图片未上传，请补齐后导出。`);
      if (element.type === 'button' && element.backgroundType === 'image' && !element.backgroundImageUrl) throw new Error(`「${page.name}」有按钮背景图未上传，请补齐后导出。`);
    }
  }
  const columns = Math.min(pages.length, pages.length <= 4 ? 2 : 3);
  const width = columns * SCREEN_WIDTH + (columns + 1) * GAP;
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none';
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<div data-project-image style={{ width, boxSizing: 'border-box', padding: GAP, background: '#f5f3ef', color: '#302d29', fontFamily: 'Arial, "Microsoft YaHei", sans-serif' }}>
      <div style={{ fontSize: 28, fontWeight: 700, paddingBottom: GAP, overflowWrap: 'anywhere' }}>{project.name}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, ${SCREEN_WIDTH}px)`, gap: GAP, alignItems: 'start' }}>
        {pages.map(page => <PageImage key={page.id} page={page} previewMode={previewMode} />)}
      </div>
    </div>));
    await document.fonts.ready;
    await Promise.all([...host.querySelectorAll('img')].map(async image => {
      try { await image.decode(); }
      catch { throw new Error('图片加载失败，请检查素材后重试。'); }
    }));
    // Let image-backed RN components finish their load-driven render before capture.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const content = host.firstElementChild as HTMLElement;
    if (content.textContent?.includes('渲染出错：')) throw new Error('有页面渲染出错，请修复预览后再导出。');
    const height = content.scrollHeight;
    if (width * height * 4 > 64_000_000 || height * 2 > 16000) throw new Error('合集图片过大，请减少项目页面数量后导出。');
    const canvas = await toCanvas(content, { width, height, pixelRatio: 2, skipAutoScale: true });
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('图片生成失败，请重试。')), 'image/png'));
  } finally { root.unmount(); host.remove(); }
}

export async function downloadProjectImage(project: ProjectData, previewMode = false) {
  const blob = await buildProjectImage(project, previewMode);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${project.name.replace(/[\\/:*?"<>|]/g, '_') || '项目'}-页面合集.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

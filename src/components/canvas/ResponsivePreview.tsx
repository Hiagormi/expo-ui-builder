import { useMemo } from 'react';
import type { CanvasElement, CanvasSettings } from '../../types/editor';
import { generateTsx } from '../../generators/generateTsx';
import RuntimePagePreview from '../runtime/RuntimePagePreview';

export default function ResponsivePreview({ elements, canvas }: { elements: CanvasElement[]; canvas: CanvasSettings }) {
  const page = useMemo(() => {
    const assetMap: Record<string, string> = {};
    for (const el of elements) {
      if (el.hidden) continue;
      if (el.type === 'image') assetMap[el.requirePath] ??= el.previewUrl;
      if (el.type === 'button' && el.backgroundType === 'image' && el.backgroundRequirePath && el.backgroundImageUrl) {
        assetMap[el.backgroundRequirePath] ??= el.backgroundImageUrl;
      }
    }
    try {
      return { source: generateTsx(elements, {
        mode: 'adaptive', baseWidth: canvas.baseWidth || canvas.width,
        backgroundColor: canvas.backgroundColor, responsiveLayout: canvas.responsiveLayout,
      }), filename: 'ResponsivePreview.tsx', assetMap };
    } catch (error) {
      return error instanceof Error ? error.message : '当前页面无法预览';
    }
  }, [elements, canvas]);
  if (typeof page === 'string') return <p role="alert">{page}</p>;
  return <RuntimePagePreview page={page} width={canvas.width} height={canvas.height} baseWidth={canvas.width} proportionalScaling={false} safeInsets={canvas.previewInsets} />;
}

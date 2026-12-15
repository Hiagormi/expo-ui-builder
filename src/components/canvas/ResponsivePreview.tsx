import { useMemo } from 'react';
import type { CanvasElement, CanvasSettings } from '../../types/editor';
import { generateTsx } from '../../generators/generateTsx';
import RuntimePagePreview from '../runtime/RuntimePagePreview';

export default function ResponsivePreview({ elements, canvas }: { elements: CanvasElement[]; canvas: CanvasSettings }) {
  const page = useMemo(() => {
    const assetMap: Record<string, string> = {};
    for (const el of elements) {
      if (el.type === 'image') assetMap[el.requirePath] = el.previewUrl;
      if (el.type === 'button' && el.backgroundRequirePath && el.backgroundImageUrl) assetMap[el.backgroundRequirePath] = el.backgroundImageUrl;
    }
    return { source: generateTsx(elements.filter(el => !el.hidden), {
      mode: 'adaptive', baseWidth: canvas.baseWidth,
      backgroundColor: canvas.backgroundColor, responsiveLayout: canvas.responsiveLayout,
    }), filename: 'ResponsivePreview.tsx', assetMap };
  }, [elements, canvas]);
  return <RuntimePagePreview page={page} width={canvas.width} height={canvas.height} baseWidth={canvas.width} proportionalScaling={false} safeInsets={canvas.previewInsets} />;
}

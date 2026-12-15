import { Image } from 'react-native-web';
import type { ImageCanvasElement } from '../../types/editor';

// 使用与导出代码相同的 Image resizeMode，平铺尺寸也随编辑器预览比例缩放。
export default function ImagePreview({ element, scale = 1 }: { element: ImageCanvasElement; scale?: number }) {
  return <div style={{ width: `${100 / scale}%`, height: `${100 / scale}%`, transform: `scale(${scale})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
    <Image source={{ uri: element.previewUrl }} resizeMode={element.resizeMode}
      style={{ width: '100%', height: '100%', borderRadius: element.borderRadius }} />
  </div>;
}

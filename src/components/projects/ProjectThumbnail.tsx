import { displayElement, backgroundFirst } from '../../utils/pageBackground';
import ImagePreview from '../common/ImagePreview';
import type { BuilderProject, CanvasElement, ButtonCanvasElement, TextCanvasElement, ImageCanvasElement, BubbleCanvasElement } from '../../types/editor';

interface Props {
  project: BuilderProject;
  width: number;
  height: number;
}

/**
 * 项目缩略图：将画布和元素按比例缩放渲染为迷你预览
 */
export default function ProjectThumbnail({ project, width, height }: Props) {
  const { canvas, elements } = project;
  const scaleX = width / canvas.width;
  const scaleY = height / canvas.height;
  const scale = Math.min(scaleX, scaleY);

  const displayW = canvas.width * scale;
  const displayH = canvas.height * scale;
  const offsetX = (width - displayW) / 2;
  const offsetY = (height - displayH) / 2;

  const sorted = [...elements].sort(backgroundFirst);

  return (
    <div
      style={{
        width,
        height,
        position: 'relative',
        overflow: 'hidden',
        background: 'var(--bg-2)',
        borderRadius: 'inherit',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: offsetX,
          top: offsetY,
          width: displayW,
          height: displayH,
          background: canvas.backgroundColor,
          overflow: 'hidden',
          borderRadius: Math.max(2, 8 * scale),
        }}
      >
        {sorted.map((el) => (
          <MiniElement key={el.id} element={displayElement(el, canvas)} scale={scale * (canvas.proportionalScaling && canvas.baseWidth > 0 ? canvas.width / canvas.baseWidth : 1)} />
        ))}
      </div>
    </div>
  );
}

function MiniElement({ element: el, scale }: { element: CanvasElement; scale: number }) {
  if (el.hidden) return null;

  const baseStyle: React.CSSProperties = {
    position: 'absolute',
    left: el.x * scale,
    top: el.y * scale,
    width: el.width * scale,
    height: el.height * scale,
    opacity: el.opacity,
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
    pointerEvents: 'none',
  };

  if (el.type === 'image') {
    return <MiniImage element={el as ImageCanvasElement} baseStyle={baseStyle} scale={scale} />;
  }
  if (el.type === 'button') {
    return <MiniButton element={el as ButtonCanvasElement} baseStyle={baseStyle} scale={scale} />;
  }
  if (el.type === 'bubble') {
    return <MiniBubble element={el as BubbleCanvasElement} baseStyle={baseStyle} scale={scale} />;
  }
  return <MiniText element={el as TextCanvasElement} baseStyle={baseStyle} scale={scale} />;
}

function MiniBubble({ element: el, baseStyle, scale }: { element: BubbleCanvasElement; baseStyle: React.CSSProperties; scale: number }) {
  return (
    <div
      style={{
        ...baseStyle,
        background: el.backgroundColor,
        borderRadius: el.borderRadius * scale,
        border: el.borderWidth > 0 ? `${el.borderWidth * scale}px solid ${el.borderColor}` : undefined,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: el.textColor,
        fontSize: el.fontSize * scale,
        fontWeight: el.fontWeight as React.CSSProperties['fontWeight'],
        overflow: 'hidden',
      }}
    >
      {el.text}
    </div>
  );
}

function MiniImage({ element: el, baseStyle, scale }: { element: ImageCanvasElement; baseStyle: React.CSSProperties; scale: number }) {
  if (el.previewUrl && el.previewUrl.startsWith('data:')) {
    return <div style={baseStyle}><ImagePreview element={el} scale={scale} /></div>;
  }
  // 占位图
  return (
    <div
      style={{
        ...baseStyle,
        background: 'linear-gradient(135deg, #FFD6A5, #FF8FA3 60%, #C77DBE 100%)',
        borderRadius: 24 * scale,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 32 * scale,
      }}
    >
      🎁
    </div>
  );
}

function MiniButton({ element: el, baseStyle, scale }: { element: ButtonCanvasElement; baseStyle: React.CSSProperties; scale: number }) {
  const bg =
    el.backgroundType === 'gradient'
      ? `linear-gradient(135deg, ${el.gradientColors[0] || '#B881F5'}, ${el.gradientColors[1] || '#ED87ED'})`
      : el.backgroundColor;

  const radius = el.borderTopLeftRadius * scale;

  return (
    <div
      style={{
        ...baseStyle,
        background: bg,
        borderRadius: radius,
        border: el.borderWidth > 0 ? `${el.borderWidth * scale}px solid ${el.borderColor}` : undefined,
        display: 'flex',
        alignItems: 'center',
        justifyContent: el.textAlign === 'left' ? 'flex-start' : el.textAlign === 'right' ? 'flex-end' : 'center',
        paddingLeft: el.textAlign === 'left' ? 12 * scale : undefined,
        paddingRight: el.textAlign === 'right' ? 12 * scale : undefined,
        color: el.textColor,
        fontSize: el.fontSize * scale,
        fontWeight: el.fontWeight as React.CSSProperties['fontWeight'],
        letterSpacing: el.letterSpacing * scale,
        lineHeight: 1.2,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
      }}
    >
      {el.text}
    </div>
  );
}

function MiniText({ element: el, baseStyle, scale }: { element: TextCanvasElement; baseStyle: React.CSSProperties; scale: number }) {
  return (
    <div
      style={{
        ...baseStyle,
        color: el.color,
        fontSize: el.fontSize * scale,
        fontWeight: el.fontWeight as React.CSSProperties['fontWeight'],
        lineHeight: el.lineHeight * scale,
        letterSpacing: el.letterSpacing * scale,
        textAlign: el.textAlign,
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      {el.text}
    </div>
  );
}
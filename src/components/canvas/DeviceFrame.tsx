import React from 'react';

interface Props {
  width: number;
  height: number;
  backgroundColor: string;
  showGrid: boolean;
  children: React.ReactNode;
}

export default function DeviceFrame({ width, height, backgroundColor, showGrid, children }: Props) {
  return (
    <div
      className={'device' + (showGrid ? ' grid-on' : '')}
      style={{ width, height }}
    >
      <div
        className="device-bg"
        style={{
          width, height,
          background: backgroundColor,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  );
}

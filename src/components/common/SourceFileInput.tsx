import { useState } from 'react';

export default function SourceFileInput({ onLoad }: { onLoad: (source: string, filename: string) => void }) {
  const [error, setError] = useState('');
  return (
    <div style={{ marginTop: 12, fontSize: 12 }}>
      <label>
        选择源码文件（JS / JSX / TS / TSX）
        <input type="file" accept=".js,.jsx,.ts,.tsx" style={{ display: 'block', marginTop: 8 }}
          onChange={async (event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            if (!file) return;
            try {
              if (!/\.(jsx?|tsx?)$/i.test(file.name)) throw new Error('请选择 JS / JSX / TS / TSX 文件');
              const source = await file.text();
              if (!source.trim()) throw new Error('源码文件为空');
              onLoad(source, file.name);
              setError('');
            } catch (e) {
              setError(e instanceof Error ? e.message : '文件读取失败');
            } finally {
              input.value = '';
            }
          }} />
      </label>
      {error && <div role="alert" style={{ color: 'var(--warn)', marginTop: 8 }}>{error}</div>}
    </div>
  );
}

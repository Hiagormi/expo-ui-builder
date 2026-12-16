/** Plain JavaScript pages must not acquire TypeScript's noImplicitAny checks on export. */
export function screenExtension(filename = '') {
  return /\.jsx?$/i.test(filename) ? 'jsx' : 'tsx';
}

/**
 * 读取 File 对象为 DataURL
 */
export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 文件名 → 驼峰变量名
 * gift-illustration.png → giftIllustration
 */
export function fileNameToAssetName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  return base
    .replace(/[-\s]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^(.)/, (c) => c.toLowerCase());
}

/**
 * 生成 require 路径
 */
export function generateRequirePath(fileName: string): string {
  return `../assets/${fileName}`;
}

/**
 * 检查文件名后缀是否在允许列表中
 */
const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

export function isAllowedImageType(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase();
  return ext ? ALLOWED_EXTENSIONS.has(ext) : false;
}

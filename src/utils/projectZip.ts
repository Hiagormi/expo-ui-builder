import { strToU8, zipSync } from 'fflate';
import type { ProjectData } from '../types/editor';
import { generateTsx } from '../generators/generateTsx';
import { parse } from '@babel/parser';
import { screenExtension } from './file';
import type * as T from '@babel/types';

function imageReferences(source: string, imports: Set<string>): T.StringLiteral[] {
  const references: T.StringLiteral[] = [];
  const walk = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(walk); return; }
    const node = value as T.Node;
    const literal = node.type === 'ImportDeclaration' ? node.source
      : node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'require' && node.arguments[0]?.type === 'StringLiteral' ? node.arguments[0] : null;
    if (literal && /\.(png|jpe?g|webp|gif)$/i.test(literal.value)) {
      references.push(literal);
      if (node.type === 'ImportDeclaration') imports.add(literal.value.split('.').at(-1)!);
    }
    for (const [key, child] of Object.entries(value)) if (!['loc', 'extra', 'comments'].includes(key)) walk(child);
  };
  walk(parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program);
  return references;
}

function safeName(name: string): string {
  return Array.from(name, char => char.charCodeAt(0) < 32 || /[\\/:*?'"<>|]/.test(char) ? '_' : char).join('').replace(/^\.+|[. ]+$/g, '').trim() || '未命名';
}

/** Export a snapshot of the editable canvases; never mutate the saved project. */
export async function buildProjectZip(project: ProjectData): Promise<Uint8Array> {
  const pages = structuredClone(project.pages?.length ? project.pages : [{
    id: 'page-1', name: project.name, canvas: project.canvas, elements: project.elements,
    imported: project.imported,
  }]);
  const root = safeName(project.name);
  const files: Record<string, Uint8Array> = {};
  const manifest = [];
  const imageImports = new Set<string>();
  for (const [index, page] of pages.entries()) {
    const pageFile = `${String(index + 1).padStart(2, '0')}_${safeName(page.name)}`;
    const assets: { original: string; path: string }[] = [];
    const addAsset = async (url: string | undefined, original: string, keepName = false) => {
      if (!url || !/^(data:image\/|blob:|https?:\/\/)/i.test(url)) {
        throw new Error(`「${page.name}」图片「${original}」尚未上传，请补齐图片后再导出合集。`);
      }
      let response: Response;
      try { response = await fetch(url); }
      catch { throw new Error(`「${page.name}」图片「${original}」读取失败，请重新上传。`); }
      if (!response.ok) throw new Error(`「${page.name}」图片「${original}」读取失败（${response.status}）。`);
      let blob = await response.blob();
      const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif' };
      const ext = extensions[blob.type.split(';')[0]];
      if (!ext || !blob.size) throw new Error(`「${page.name}」图片「${original}」格式无效，请重新上传 PNG、JPG 或 WebP 图片。`);
      const desired = original.split('.').at(-1)!.toLowerCase();
      const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' } as Record<string, string>)[desired];
      if (keepName && mime && mime !== blob.type.split(';')[0]) {
        if (mime === 'image/gif' || typeof document === 'undefined') throw new Error(`「${original}」需要 ${desired} 格式，请匹配同格式图片后导出。`);
        const bitmap = await createImageBitmap(blob);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width; canvas.height = bitmap.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('无法转换图片格式');
          if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
          ctx.drawImage(bitmap, 0, 0);
          blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value && value.type === mime ? resolve(value) : reject(new Error(`无法转换为 ${desired}，请上传同格式图片`)), mime, 0.95));
        } finally { bitmap.close(); }
      }
      const relative = original.replace(/^@\//, '').split(/[\\/]/).filter(part => part && part !== '.').map(part => part === '..' ? '_parent' : safeName(part)).join('/');
      let path = keepName ? `assets/${pageFile}/${relative}` : `assets/${pageFile}/image_${assets.length + 1}.${ext}`;
      // Sanitized paths may collide; never silently overwrite another binding.
      if (files[`${root}/${path}`]) path = `assets/${pageFile}/binding_${assets.length + 1}/${relative}`;
      files[`${root}/${path}`] = new Uint8Array(await blob.arrayBuffer());
      assets.push({ original, path });
      return `../${path}`;
    };
    let code: string;
    if (page.runtime) {
      code = page.runtime.source;
      const references = imageReferences(code, imageImports);
      const paths = new Map<string, string>();
      for (const ref of references) {
        if (!paths.has(ref.value)) paths.set(ref.value, await addAsset(page.runtime.assetMap[ref.value], ref.value, true));
      }
      for (const ref of references.sort((a, b) => b.start! - a.start!)) {
        code = code.slice(0, ref.start!) + JSON.stringify(paths.get(ref.value)) + code.slice(ref.end!);
      }
    } else {
    for (const [elementIndex, element] of page.elements.entries()) {
      if (element.hidden) continue;
      if (element.type === 'image') {
        element.requirePath = await addAsset(element.previewUrl, element.originalFileName || element.requirePath);
        element.assetName = `imageAsset${elementIndex + 1}`;
      } else if (element.type === 'button' && element.backgroundType === 'image') {
        element.backgroundRequirePath = await addAsset(element.backgroundImageUrl, element.backgroundRequirePath || element.name);
        element.backgroundAssetName = `buttonAsset${elementIndex + 1}`;
      }
    }
    code = generateTsx(page.elements, {
      mode: page.canvas.responsiveLayout || page.canvas.proportionalScaling ? 'adaptive' : 'fixed',
      baseWidth: page.canvas.baseWidth || page.canvas.width,
      backgroundColor: page.canvas.backgroundColor,
      responsiveLayout: page.canvas.responsiveLayout,
    });
    }
    const path = `pages/${pageFile}.${screenExtension(page.runtime?.filename)}`;
    files[`${root}/${path}`] = strToU8(code);
    manifest.push({ name: page.name, path, canvas: page.canvas, assets,
      skippedOnImport: page.imported?.report.skipped ?? [] });
  }
  if (imageImports.size) {
    const types = [...imageImports].map(ext =>
      `declare module '*.${ext}' { const asset: import('react-native').ImageSourcePropType; export default asset; }`);
    files[`${root}/pages/images.d.ts`] = strToU8(types.join('\n') + '\n');
  }
  files[`${root}/manifest.json`] = strToU8(JSON.stringify({ project: project.name, pages: manifest }, null, 2));
  files[`${root}/AI接入说明.md`] = strToU8(`# ${project.name} · 前端接入说明

## 文件内容
- pages/：每页独立的 React Native TSX 或 JSX。若有 images.d.ts，请一起复制到 TypeScript 项目中。源码页面保留编辑后的源码，只改图片路径；静态画布页面由元素生成。
- assets/：已匹配图片。源码页面按代码引用的名称和目录分组导出，必要时转换格式；TSX 已使用包内相对路径。不同页面分开存放，未使用的素材库图片不进入此 UI 包。
- manifest.json：页面名称、尺寸、缩放设置、素材对应关系及导入时跳过的内容。

## 给接入 AI 的要求
这些页面已由用户手动调整。保持 JSX 布局、样式数值、颜色、文案、图片显示方式和缩放规则。
仅在移动文件时修改图片路径。不要为了接业务重写 UI，不要顺手重构其他文件。
在原项目的页面容器或适配文件中连接既有数据、路由和事件；只阅读本次需要接入的页面及相关业务接口，减少无关上下文。
需要动态数据或点击事件时，仅做必要的 props 和回调接口改动；保持默认展示值及所有视觉样式，并明确列出修改。
按钮处理函数中的 TODO 是业务接入口；复用正式项目现有业务实现，不生成新的支付、登录或请求逻辑。
若必须修改设计结构，先说明具体冲突并请用户确认。

## 验收
在 manifest.json 记录的宽高下，用相同展示数据对照编辑器检查位置、大小、字体、颜色、图片裁切和缩放。
运行原项目的类型检查，并逐页验证。交付时列出业务连接点和改动文件。

## 范围与依赖
这是前端 UI 包，不包含业务服务、应用路由配置或自动生成的业务参数接口。
源码页面使用保存的完整前端源码。静态画布导入时被跳过的内容未被还原，请查看 manifest.json。
需要 React 和 React Native。普通渐变按钮用 expo-linear-gradient，票券和切角按钮用 react-native-svg，安全区滚动适配用 react-native-safe-area-context。请按页面 import 安装缺少的依赖，Expo 项目可用 npx expo install 匹配版本。
JSON 工程备份仍通过编辑器的“备份编辑工程（JSON）”单独导出。
`);
  return zipSync(files, { level: 0 });
}

export async function downloadProjectZip(project: ProjectData): Promise<void> {
  const bytes = await buildProjectZip(project);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName(project.name)}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

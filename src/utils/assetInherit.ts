import { compileRuntime } from './runtimeCompile';

// ---------- 素材继承 ----------
/**
 * 重新导�� / 更新代码时，决定已上传素材是否保留。
 *
 * 判定依据是「素材路径重合」，而不是文件名 —— 用户改一部分代码后常会换个文件名
 * （加 v2 / 日期 / 装饰版后缀等），此时素材路径不变，理应保留。
 *
 * - 之前没有素材 → 空
 * - 新代码不需要任何素材 → 原样保留（切回旧代码还能用，也不会丢）
 * - 新旧素材路径有重合 → 保留整份（含新代码暂未引用的，项目素材库里仍可拖回）
 * - 完全不重合且新代码确有素材 → 判定为「换了另一个项目」，清空，避免错配
 * - 源码编译失败 → 保守保留，交由后续流程报错
 */
export function inheritRuntimeAssets(
  previous: Record<string, string> | undefined,
  source: string,
): Record<string, string> {
  const old = previous ?? {};
  if (Object.keys(old).length === 0) return {};
  let required: string[];
  try {
    required = compileRuntime(source).assets;
  } catch {
    return old;
  }
  if (required.length === 0) return old;
  return required.some((path) => old[path]) ? old : {};
}

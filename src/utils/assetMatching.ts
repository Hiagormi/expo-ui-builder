/** Ambiguous basenames must be assigned individually instead of silently using the wrong image. */
export function matchAssetFiles<T extends { name: string }>(paths: string[], files: T[]) {
  const matches: { path: string; file: T }[] = [];
  const unmatched: string[] = [];
  const ambiguous: string[] = [];
  for (const file of files) {
    const candidates = paths.filter(path => path.replace(/^.*[\\/]/, '') === file.name);
    if (!candidates.length) unmatched.push(file.name);
    else if (candidates.length > 1 || files.filter(other => other.name === file.name).length > 1) ambiguous.push(file.name);
    else matches.push({ path: candidates[0], file });
  }
  return { matches, unmatched, ambiguous: [...new Set(ambiguous)] };
}

export function readAssetFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.readAsDataURL(file);
  });
}

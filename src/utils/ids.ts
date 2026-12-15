let counter = 0;

export function createId(): string {
  return `elem_${Date.now()}_${++counter}`;
}

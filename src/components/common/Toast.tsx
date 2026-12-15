let timer: number | undefined;
export function showToast(msg: string) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  window.clearTimeout(timer);
  timer = window.setTimeout(() => t.classList.remove('show'), 1400);
}

export default function Toast() {
  return <div id="toast" />;
}

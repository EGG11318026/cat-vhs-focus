/**
 * 輕量半透明奶油風 Toast 提示系統（支援 success / info / error）
 */
const ICONS = {
  success: '✓',
  info: '✦',
  error: '!',
};

let containerEl = null;

function ensureContainer() {
  if (!containerEl) {
    containerEl = document.querySelector('#toast-container');
    if (!containerEl) {
      containerEl = document.createElement('div');
      containerEl.id = 'toast-container';
      containerEl.className = 'toast-container';
      document.body.appendChild(containerEl);
    }
  }
  return containerEl;
}

export function showToast(message, type = 'info', duration = 3000) {
  const container = ensureContainer();
  const toast = document.createElement('div');
  toast.className = `toast-item toast-${type}`;
  toast.setAttribute('role', 'status');

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.textContent = ICONS[type] || ICONS.info;

  const text = document.createElement('span');
  text.className = 'toast-text';
  text.textContent = message;

  toast.appendChild(icon);
  toast.appendChild(text);
  container.appendChild(toast);

  // 觸發進場過渡動畫
  requestAnimationFrame(() => {
    toast.classList.add('is-visible');
  });

  window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => {
      toast.remove();
    }, 260);
  }, duration);
}

// Small helpers shared by every view.

export const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function ago(time) {
  if (!time) return '';
  const seconds = Math.max(0, (Date.now() - new Date(time).getTime()) / 1000);
  if (seconds < 45) return 'now';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  return `${Math.round(seconds / 86400)} d ago`;
}

export function duration(ms) {
  if (ms == null) return '';
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`;
}

export function bytes(size) {
  if (size == null) return '–';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function clock(time) {
  return time ? new Date(time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}

const ICON_PATHS = {
  play: '<path d="M5 3.5v9l8-4.5z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" stroke="none"/>',
  build: '<path d="M2.5 13.5 9 7M10 2.5l3.5 3.5-2 2L8 4.5z"/>',
  external: '<path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/>',
  folder: '<path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>',
  code: '<path d="m5.5 4.5-3.5 3.5 3.5 3.5M10.5 4.5l3.5 3.5-3.5 3.5"/>',
  fork: '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="11.5" cy="3.5" r="1.5"/><circle cx="8" cy="12.5" r="1.5"/><path d="M4.5 5v1.5a2 2 0 0 0 2 2h3a2 2 0 0 0 2-2V5M8 8.5V11"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',
  refresh: '<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  check: '<path d="m3 8.5 3 3 7-7"/>',
  logo: '<path d="M3 4.5h10M3 8h6.5M3 11.5h10"/><circle cx="12" cy="8" r="1.4" fill="currentColor" stroke="none"/>',
};

export const icon = name =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;

export async function api(route, body) {
  const options = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-sandbox': '1' }, body: JSON.stringify(body) };
  const res = await fetch(`/api/${route}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${route}: ${res.status}`);
  return data;
}

export function toast(text, kind = '') {
  const box = document.querySelector('.toasts');
  const item = document.createElement('div');
  item.className = `toast ${kind ? `toast--${kind}` : ''}`;
  item.textContent = text;
  box.append(item);
  setTimeout(() => item.remove(), kind === 'fail' ? 8000 : 4000);
}

// Opens a dialog. Resolves to the input value (or true) on confirm, null on cancel.
export function ask({ title, text = '', input = null, confirm = 'OK', danger = false }) {
  const dialog = document.querySelector('#dialog');
  dialog.innerHTML = `
    <form method="dialog">
      <div class="dialog__body">
        <h2 class="dialog__title">${esc(title)}</h2>
        ${text ? `<p class="dialog__text">${esc(text)}</p>` : ''}
        ${input ? `<input class="input" name="value" value="${esc(input.value || '')}" placeholder="${esc(input.placeholder || '')}" pattern="${esc(input.pattern || '.*')}" required autocomplete="off" spellcheck="false">` : ''}
        ${input?.help ? `<p class="dialog__text faint" style="margin-top:8px">${esc(input.help)}</p>` : ''}
      </div>
      <div class="dialog__actions">
        <button class="btn" value="cancel" formnovalidate>Cancel</button>
        <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" value="ok">${esc(confirm)}</button>
      </div>
    </form>`;

  return new Promise(resolve => {
    dialog.onclose = () => {
      if (dialog.returnValue !== 'ok') return resolve(null);
      resolve(input ? dialog.querySelector('[name=value]').value.trim() : true);
    };
    dialog.showModal();
    dialog.querySelector(input ? '[name=value]' : '.btn--primary, .btn--danger')?.focus();
  });
}

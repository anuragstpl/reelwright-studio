// Small DOM helpers. Text is always inserted as text nodes, so names and descriptions
// that come from third-party skills can never be interpreted as markup.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  add(el, children);
  return el;
}

function add(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) add(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const swap = (el, ...children) => { clear(el); add(el, children); return el; };

// Icons: 24x24, 1.75 stroke, drawn for this app.
const ICONS = {
  studio: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M10.5 9.2v5.6l4.6-2.8-4.6-2.8Z',
  projects: 'M4 7h16 M4 12h16 M4 17h10',
  skills: 'M14.5 4.5a4 4 0 0 0-5.2 5.2L3.5 15.5l2 3 3 2 5.8-5.8a4 4 0 0 0 5.2-5.2l-2.7 2.7-2.6-.7-.7-2.6 2.7-2.7a4 4 0 0 0-1.7-.7Z',
  connections: 'M9.5 14.5 14.5 9.5 M7.5 12 5.6 13.9a3.2 3.2 0 0 0 4.5 4.5L12 16.5 M16.5 12l1.9-1.9a3.2 3.2 0 0 0-4.5-4.5L12 7.5',
  settings: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4',
  play: 'M8 5.5v13l11-6.5-11-6.5Z',
  pause: 'M8 5v14 M16 5v14',
  loop: 'M17 3.5 20 6.5 17 9.5 M4 11.5v-1a4 4 0 0 1 4-4h12 M7 20.5 4 17.5 7 14.5 M20 12.5v1a4 4 0 0 1-4 4H4',
  guides: 'M4 8V5a1 1 0 0 1 1-1h3 M16 4h3a1 1 0 0 1 1 1v3 M20 16v3a1 1 0 0 1-1 1h-3 M8 20H5a1 1 0 0 1-1-1v-3 M9 9h6v6H9Z',
  plus: 'M12 5v14 M5 12h14',
  x: 'M6 6l12 12 M18 6 6 18',
  trash: 'M5 7h14 M10 7V4.5h4V7 M7 7l.8 12a1 1 0 0 0 1 .9h6.4a1 1 0 0 0 1-.9L17 7 M10 11v5.5 M14 11v5.5',
  check: 'M5 12.5 10 17.5 19 7',
  chev: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  undo: 'M9 7 4.5 11.5 9 16 M5 11.5h9.5a5 5 0 0 1 0 10H11',
  folder: 'M3.5 7.5v10a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7Z',
  copy: 'M9 9h10v11H9Z M5 15V4h10',
  search: 'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z M15.5 15.5 20 20',
  pen: 'M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19 4 20Z M14 6.5l3.5 3.5',
  note: 'M9 18V6l10-2v12 M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  image: 'M4 5h16v14H4Z M4 15.5l4.5-4.5 4 4 3-3 4.5 4.5 M15.5 9.5h.01',
  link: 'M14 5h5v5 M19 5l-8 8 M11 7H6a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-5',
  github: 'M9 19c-4 1.2-4-2-5.5-2.5 M15 21v-3.2a2.8 2.8 0 0 0-.8-2.2c2.6-.3 5.3-1.3 5.3-5.8a4.5 4.5 0 0 0-1.2-3.1 4.2 4.2 0 0 0-.1-3.1s-1-.3-3.2 1.2a11 11 0 0 0-5.8 0C7 3.300 6 3.600 6 3.600a4.200 4.200 0 0 0-.1 3.100A4.500 4.500 0 0 0 4.700 9.800c0 4.500 2.700 5.500 5.300 5.800a2.800 2.800 0 0 0-.8 2.200V21',
  stop: 'M7 7h10v10H7Z',
};

export function icon(name, cls) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', name === 'play' || name === 'stop' ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', name === 'play' || name === 'stop' ? '0' : '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (cls) svg.setAttribute('class', cls);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name] || '');
  svg.append(p);
  return svg;
}

// The mark: a vertical frame with a notch cut out of its corner, like a splice.
export function logo() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-label', 'Reelwright');
  const a = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  a.setAttribute('d', 'M9 2h9l6 6v20a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z');
  a.setAttribute('fill', '#ffcf33');
  const b = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  b.setAttribute('d', 'M13 12.5v9l7.5-4.5-7.5-4.500Z');
  b.setAttribute('fill', '#0e0f11');
  svg.append(a, b);
  return svg;
}

// ---------------------------------------------------------------- formatting
export const fmtTime = (t, tenths = true) => {
  t = Math.max(0, Number(t) || 0);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return tenths ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(s)).padStart(2, '0')}`;
};
export const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
export const fmtAgo = (secs) => {
  const d = Math.max(0, Date.now() / 1000 - secs);
  if (d < 90) return 'just now';
  if (d < 3600) return `${Math.round(d / 60)} min ago`;
  if (d < 86400) return `${Math.round(d / 3600)} h ago`;
  if (d < 86400 * 14) return `${Math.round(d / 86400)} days ago`;
  return new Date(secs * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
export const errText = (e) => (typeof e === 'string' ? e : (e && e.message) || String(e));
export const debounce = (fn, ms) => {
  let id = 0;
  const run = (...args) => { clearTimeout(id); id = setTimeout(() => fn(...args), ms); };
  run.flush = (...args) => { clearTimeout(id); return fn(...args); };
  return run;
};
export const jobId = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

// ---------------------------------------------------------------- feedback
export function toast(message, bad = false) {
  const el = h('div', { class: bad ? 'toast bad' : 'toast' }, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), bad ? 9000 : 4200);
  if (bad) el.addEventListener('click', () => el.remove());
}
export const fail = (e) => { if (errText(e) !== 'cancelled') toast(errText(e), true); };

// Popover menu anchored under a button. `build(close)` returns the menu's children.
export function openMenu(anchor, build) {
  closeMenu();
  const menu = h('div', { class: 'menu', role: 'menu' });
  const close = () => closeMenu();
  add(menu, [build(close)]);
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  const w = menu.offsetWidth, hgt = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
  menu.style.top = `${r.bottom + 6 + hgt > window.innerHeight ? Math.max(8, r.top - hgt - 6) : r.bottom + 6}px`;
  const away = (ev) => { if (!menu.contains(ev.target) && ev.target !== anchor && !anchor.contains(ev.target)) closeMenu(); };
  const esc = (ev) => { if (ev.key === 'Escape') { closeMenu(); anchor.focus(); } };
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); });
  openMenu.cleanup = () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); menu.remove(); };
  const first = menu.querySelector('button, input');
  if (first) first.focus();
  return menu;
}
export function closeMenu() {
  if (openMenu.cleanup) { openMenu.cleanup(); openMenu.cleanup = null; }
}

// Side drawer for reading a skill, etc.
export function openDrawer({ title, sub, body, footer }) {
  const root = document.getElementById('drawer-root');
  const close = () => { clear(root); document.removeEventListener('keydown', esc, true); };
  const esc = (ev) => { if (ev.key === 'Escape') close(); };
  swap(root,
    h('div', { class: 'scrim', onClick: close }),
    h('aside', { class: 'drawer', role: 'dialog', 'aria-label': title },
      h('header', null, h('div', { class: 'grow' }, h('h2', null, title), sub ? h('div', { class: 'muted', style: { marginTop: '6px' } }, sub) : null),
        h('button', { class: 'iconbtn', onClick: close, 'aria-label': 'Close' }, icon('x'))),
      h('div', { class: 'dbody' }, body),
      footer ? h('footer', null, footer(close)) : null));
  document.addEventListener('keydown', esc, true);
  return close;
}

// Confirmation for things that cannot be undone.
export function confirmDialog({ title, message, action, danger = true }) {
  return new Promise((resolve) => {
    const root = document.getElementById('drawer-root');
    const done = (v) => { clear(root); resolve(v); };
    const ok = h('button', { class: danger ? 'btn onair' : 'btn primary', onClick: () => done(true) }, action);
    swap(root,
      h('div', { class: 'scrim', onClick: () => done(false) }),
      h('div', { class: 'dialog', role: 'alertdialog', 'aria-label': title },
        h('h2', null, title), h('p', { class: 'muted' }, message),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => done(false) }, 'Keep it'), ok)));
    ok.focus();
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch (_) {
    toast('Copy failed. Select the text and copy it by hand.', true);
  }
}

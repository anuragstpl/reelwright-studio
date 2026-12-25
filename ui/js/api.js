// One door to the backend. In the desktop app it calls Rust commands; opened in a plain
// browser (no Tauri) it falls back to demo data so the interface can be looked at.

import * as mock from './mock.js';

const T = window.__TAURI__;
export const isDesktop = !!(T && T.core && T.core.invoke);

let session = null;
const headers = (extra) => ({ headers: { 'x-rw-session': session, ...(extra || {}) } });

/** Start the session. Must be the first backend call after the page loads. */
export async function boot() {
  if (!isDesktop) return mock.boot();
  const info = await T.core.invoke('boot');
  session = info.token;
  return info;
}

/** Call a backend command. Argument keys are camelCase. */
export function call(cmd, args = {}) {
  if (!isDesktop) return mock.call(cmd, args);
  return T.core.invoke(cmd, args, headers());
}

/** Send raw bytes (export frames) without JSON encoding. */
export function callRaw(cmd, bytes, extraHeaders) {
  if (!isDesktop) return mock.callRaw(cmd, bytes, extraHeaders);
  return T.core.invoke(cmd, bytes, headers(extraHeaders));
}

/** Subscribe to a backend event. Returns a function that unsubscribes. */
export function listen(event, cb) {
  if (!isDesktop) return mock.listen(event, cb);
  let off = null, dead = false;
  T.event.listen(event, (e) => cb(e.payload)).then((un) => { if (dead) un(); else off = un; });
  return () => { dead = true; if (off) off(); };
}

/** Open an https link in the system browser. */
export function openUrl(url) {
  if (!isDesktop) { window.open(url, '_blank', 'noopener'); return Promise.resolve(); }
  return call('open_url', { url });
}

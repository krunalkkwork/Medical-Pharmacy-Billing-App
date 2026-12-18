// Browser storage can be missing or throw (private mode, sandboxed frames).
// These helpers fail quietly so the app still works, just without saving.
const pick = (kind) => {
  try { return kind === 'session' ? window.sessionStorage : window.localStorage; } catch { return null; }
};
export function readStore(key, kind = 'local') {
  try { return pick(kind)?.getItem(key) ?? null; } catch { return null; }
}
export function writeStore(key, value, kind = 'local') {
  try { pick(kind)?.setItem(key, value); return true; } catch { return false; }
}
export function removeStore(key, kind = 'local') {
  try { pick(kind)?.removeItem(key); } catch { /* ignore */ }
}

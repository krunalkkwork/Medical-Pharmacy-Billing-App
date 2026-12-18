import { useEffect, useRef } from 'react';

const isTyping = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/**
 * Register keyboard shortcuts. Keys look like 'mod+k', 'f2', 'alt+n', 'escape'.
 * `allowInInputs` lets function keys and mod-combos fire while a field has focus.
 */
export function useHotkeys(map, deps = [], { allowInInputs = true, enabled = true } = {}) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return undefined;
    const handler = (e) => {
      const parts = [];
      if (e.metaKey || e.ctrlKey) parts.push('mod');
      if (e.altKey) parts.push('alt');
      if (e.shiftKey) parts.push('shift');
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
      parts.push(k === ' ' ? 'space' : k);
      const combo = parts.join('+');
      const fn = ref.current[combo];
      if (!fn) return;
      const typing = isTyping(e.target);
      const isFn = /^f\d+$/.test(k) || parts.includes('mod') || parts.includes('alt') || k === 'escape';
      if (typing && !(allowInInputs && isFn)) return;
      const res = fn(e);
      if (res !== false) e.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}

export const modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

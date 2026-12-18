import { useCallback, useEffect, useState } from 'react';
import { readStore, writeStore } from '../utils/storage';

const KEY = 'medora:theme';

function initial() {
  const saved = readStore(KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

export function useTheme() {
  const [mode, setMode] = useState(initial);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', on);
    const sync = (e) => setMode(e.detail);
    window.addEventListener('medora-theme', sync);
    return () => {
      mq.removeEventListener('change', on);
      window.removeEventListener('medora-theme', sync);
    };
  }, []);

  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0c0d0d' : '#f6f6f4');
  }, [resolved]);

  const set = useCallback((m) => {
    setMode(m);
    writeStore(KEY, m);
    window.dispatchEvent(new CustomEvent('medora-theme', { detail: m }));
  }, []);
  const toggle = useCallback(() => set(resolved === 'dark' ? 'light' : 'dark'), [resolved, set]);

  return { mode, resolved, setMode: set, toggle };
}

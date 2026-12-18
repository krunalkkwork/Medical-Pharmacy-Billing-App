import { useCallback, useEffect, useState } from 'react';

// Hash routing keeps the app working when opened from any static host or a
// published page, with no server rewrites. Routes look like #/inventory/med_3
function parse() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  return { page: parts[0] || 'dashboard', id: parts[1] || null, sub: parts[2] || null, query: new URLSearchParams(query) };
}

export function navigate(to) {
  const target = to.startsWith('#') ? to : `#/${to.replace(/^\//, '')}`;
  if (window.location.hash !== target) window.location.hash = target;
}

export function useHashRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((to) => navigate(to), []);
  return [route, go];
}

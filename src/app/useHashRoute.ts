import { useEffect, useState } from 'react';

const read = () => window.location.hash.replace(/^#\/?/, '') || 'hoy';

export function useHashRoute(): string {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

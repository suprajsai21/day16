import { useEffect, useState } from 'react';

export type Theme = 'white' | 'black';
const KEY = 'day16.theme';
const saved = (): Theme => { try { return localStorage.getItem(KEY) === 'black' ? 'black' : 'white'; } catch { return 'white'; } };
export const applyTheme = (t: Theme) => {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'black' ? '#111210' : '#eaeae7');
};
applyTheme(saved());

export function useTheme() {
  const [theme, setTheme] = useState(saved);
  useEffect(() => { applyTheme(theme); try { localStorage.setItem(KEY, theme); } catch { /* private windows may refuse */ } }, [theme]);
  return [theme, setTheme] as const;
}

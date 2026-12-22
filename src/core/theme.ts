/** Light, dark or "like the phone". The choice stays on the device; CSS reads <html data-theme>. */
export type ThemePref = 'auto' | 'light' | 'dark';
export const THEME_EVENT = 'sportmaps-theme';
const KEY = 'sportmaps.theme';
const query = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export function themePref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}
export const theme = (): 'light' | 'dark' => {
  const p = themePref();
  return p === 'auto' ? (query()?.matches ? 'dark' : 'light') : p;
};

function apply() {
  const now = theme();
  if (document.documentElement.dataset.theme === now) return;
  document.documentElement.dataset.theme = now;
  // The browser's own bar takes the colour of the page.
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', now === 'dark' ? '#0a1310' : '#f1f4f1');
  window.dispatchEvent(new Event(THEME_EVENT));
}
export function setThemePref(p: ThemePref) {
  if (p === 'auto') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, p);
  apply();
}
/** Before the first paint, and whenever the phone switches between day and night. */
export function startTheme() {
  apply();
  query()?.addEventListener?.('change', apply);
}

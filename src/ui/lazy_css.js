const loadedCss = new Map();

export function ensureCss(href) {
  if (typeof document === 'undefined') return Promise.resolve();
  if (loadedCss.has(href)) return loadedCss.get(href);
  const existing = document.querySelector(`link[rel="stylesheet"][href="${href}"]`);
  if (existing) {
    const p = Promise.resolve();
    loadedCss.set(href, p);
    return p;
  }
  const p = new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.appendChild(link);
  });
  loadedCss.set(href, p);
  return p;
}

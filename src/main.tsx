import {createRoot} from 'react-dom/client';
import { watchServiceWorker } from './utils/swUpdate';
import App from './App.tsx';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import './index.css';
import { isLowPowerDevice } from './utils/fireBgMode';

// Blur-free glass on weak devices (decided once, before first paint of the app).
if (isLowPowerDevice()) document.documentElement.classList.add('fw-lowpower');

if (typeof window !== 'undefined') {
  const currentUrl = window.location.origin + window.location.pathname;
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', currentUrl);

  let ogUrl = document.querySelector('meta[property="og:url"]');
  if (!ogUrl) {
    ogUrl = document.createElement('meta');
    ogUrl.setAttribute('property', 'og:url');
    document.head.appendChild(ogUrl);
  }
  ogUrl.setAttribute('content', currentUrl);

  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('/sw.js')
          .then((reg) => watchServiceWorker(reg))
          .catch(() => undefined);
      });
    } else if (!import.meta.env.PROD) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(keys.filter((k) => k.startsWith('firewatch-ub-')).map((k) => caches.delete(k)))
          )
          .catch(() => undefined);
      }
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

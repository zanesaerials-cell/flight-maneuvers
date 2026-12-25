import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// The page opens from the copy saved on the device, then a newer version downloads behind it.
// Switch to that version as soon as it is ready, instead of on some later visit, and look for
// one whenever the app comes back to the screen. (On the very first visit there is nothing to replace.)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const sw = navigator.serviceWorker;
  let replacing = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (replacing) window.location.reload(); replacing = true; });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sw.getRegistration().then((r) => r?.update()).catch(() => { /* offline */ });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

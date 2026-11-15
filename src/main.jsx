import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// A tab opened before a deploy still points at the previous build's page files. When one of them can no
// longer be loaded, reload once to pick up the new build instead of showing "Something went wrong".
// The timestamp guard stops a reload loop if the file is missing for another reason.
window.addEventListener('vite:preloadError', (event) => {
  const KEY = 'ks-chunk-reload-at';
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(KEY)) || 0;
  } catch {
    /* storage blocked: reload anyway, once per page view */
  }
  if (Date.now() - last < 30000) return;
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './index.tsx';
import './index.css';
import './src/animations.css';
import { attachPwaRegistration, triggerAppUpdateReload } from './src/logic/pwaUpdates.ts';

registerSW({
  immediate: true,
  onRegisteredSW(swUrl, registration) {
    attachPwaRegistration(registration, swUrl, { checkImmediately: true });
  },
  onNeedReload() {
    triggerAppUpdateReload();
  }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

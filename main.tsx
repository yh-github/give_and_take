import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './index.tsx';
import './index.css';
import './src/animations.css';
import { attachPwaRegistration, triggerAppUpdateReload } from './src/logic/pwaUpdates.ts';
import { createRootIgnoringAnimationEvents } from './src/logic/reactRoot.ts';

registerSW({
  immediate: true,
  onRegisteredSW(swUrl, registration) {
    attachPwaRegistration(registration, swUrl, { checkImmediately: true });
  },
  onNeedReload() {
    triggerAppUpdateReload();
  }
});

createRootIgnoringAnimationEvents(document.getElementById('root')!, ReactDOM.createRoot).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

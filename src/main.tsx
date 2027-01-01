import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
      };
    };
  }
}

// Telegram must be notified as soon as the Mini App document is ready.
const telegramWebApp = window.Telegram?.WebApp;
if (telegramWebApp) {
  telegramWebApp.ready();
  telegramWebApp.expand();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);

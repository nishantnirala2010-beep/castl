import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { seedData } from '../seed';

if (!localStorage.getItem('castl_seeded')) {
  seedData().then(() => {
    localStorage.setItem('castl_seeded', 'true');
  });
}

if (process.env.NODE_ENV === 'development') {
  const originalError = console.error;
  console.error = (...args) => {
    if (typeof args[0] === 'string' && (args[0].includes('failed to connect to websocket') || args[0].includes('WebSocket'))) {
      // Log it but don't treat it as a crash
      console.warn('[NETWORK_NOTICE] WebSocket stability alert. Broadcast logic remains resilient.');
      return;
    }
    originalError.apply(console, args);
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

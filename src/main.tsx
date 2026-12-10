import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthContext';
import { App } from './App';
import { ToastProvider } from './components/Toast';
import { ConfirmProvider } from './components/Confirm';
// Self-hosted font (no Google Fonts request): Mukta, which also covers Devanagari (Marathi/Hindi) names.
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/500.css';
import '@fontsource/mukta/600.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AuthProvider><ToastProvider><ConfirmProvider><App /></ConfirmProvider></ToastProvider></AuthProvider></BrowserRouter></StrictMode>,
);

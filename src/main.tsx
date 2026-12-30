import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { hydrateInitialTheme } from './hooks/useAppSettings';
import './index.css';
import App from './App.tsx';

hydrateInitialTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

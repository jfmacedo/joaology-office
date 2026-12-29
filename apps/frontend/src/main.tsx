import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { DISPLAY_NAME } from './config/brand.ts';
import './styles.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing #root element');
}

document.title = DISPLAY_NAME;
createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

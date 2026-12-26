import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist/index.css';
import '@fontsource-variable/geist-mono/index.css';
import '@fontsource-variable/anek-devanagari/index.css';
import '@fontsource-variable/anek-tamil/index.css';
import '@fontsource-variable/anek-telugu/index.css';
import '@fontsource-variable/anek-bangla/index.css';
import './styles.css';
import './landing/landing.css';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

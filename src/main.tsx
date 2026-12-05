import { createRoot } from 'react-dom/client';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/special-elite/latin-400.css';
import './style.css';
import { App } from './App';
import { useGame } from './game/store';

// Canvas text needs its fonts asked for explicitly.
for (const font of ['700 20px "Courier Prime"', '20px "Special Elite"']) document.fonts.load(font).catch(() => {});

if (import.meta.env.MODE === 'e2e') Object.assign(window, { deadKeys: useGame });

createRoot(document.getElementById('root')!).render(<App />);

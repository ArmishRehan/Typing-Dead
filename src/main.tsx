import { createRoot } from 'react-dom/client';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/special-elite/latin-400.css';
import './style.css';
import { App } from './App';
import { useGame } from './game/store';
import { SCENES } from './story';

// Canvas text needs its fonts asked for explicitly.
for (const font of ['700 20px "Courier Prime"', '20px "Special Elite"']) document.fonts.load(font).catch(() => {});

if (import.meta.env.MODE === 'e2e') {
  // Every scene and when each of its shots starts, so tests can look at all of them.
  const storyScenes = SCENES.map(s => ({ id: s.id, starts: s.shots.map((_, i) => s.shots.slice(0, i).reduce((t, x) => t + x.length, 0)) }));
  Object.assign(window, { deadKeys: useGame, storyScenes });
}

createRoot(document.getElementById('root')!).render(<App />);

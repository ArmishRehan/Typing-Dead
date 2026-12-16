import { Analytics } from '@vercel/analytics/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { Hud } from './components/Hud';
import { Practice } from './components/Practice';
import { Radio } from './components/Radio';
import { Script } from './components/Script';
import { Reward } from './components/Reward';
import { Screens } from './components/Screens';
import { StartCard } from './components/StartCard';
import { TouchKeyboard } from './components/TouchKeyboard';
import { attachInput } from './game/input';
import { useGame } from './game/store';

const Game3D = lazy(() => import('./render3d/Game3D'));

function canRun3D(): boolean {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

export function App() {
  const [flat, setFlat] = useState(() => !canRun3D());
  const touch = useGame(s => s.touch), phase = useGame(s => s.phase), typing = useGame(s => s.phase === 'playing' || (s.phase === 'scene' && s.typed !== null));
  const practice = useGame(s => !!s.engine.plan.practice);
  useEffect(attachInput, []);
  return (
    <div id="app" className={(touch ? 'touch ' : '') + (typing ? 'playing ' : '') + (practice ? 'practising ' : '') + 'phase-' + phase}>
      <Hud />
      <main id="stage">
        <Radio />
        {flat ? <GameCanvas /> : <Suspense fallback={null}><Game3D onFail={() => setFlat(true)} /></Suspense>}
        <Script />
        <StartCard />
        <Reward />
        <Practice />
        <Screens />
      </main>
      <TouchKeyboard />
      {/* Vercel's visitor counts. Left out of test builds, where there is no Vercel to report to. */}
      {import.meta.env.MODE !== 'e2e' && <Analytics />}
    </div>
  );
}

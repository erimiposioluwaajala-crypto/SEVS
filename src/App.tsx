import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { EmberwatchEngine } from './game/engine';
import { type HudSnapshot, TOTAL_WAVES } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE_MENU',
  hp: 5,
  maxHp: 5,
  score: 0,
  bestScore: 0,
  combo: 0,
  comboTimerRatio: 0,
  wave: 1,
  totalWaves: TOTAL_WAVES,
  waveTitle: 'Perimeter Breach',
  enemiesRemaining: 0,
  bossHp: 0,
  bossMaxHp: 0,
  bossName: 'The Forge Warden',
  dashReadyRatio: 1,
  pulseReadyRatio: 1,
  overchargeActive: false,
  overchargeRatio: 0,
  elapsedSeconds: 0,
  kills: 0,
  damageTaken: 0,
  waveBannerText: '',
  muted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EmberwatchEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new EmberwatchEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame();
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#14171d]">
      {/* Isolated Canvas Mount so HUD updates never tear down or re-render the game loop */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {hud.phase === 'TITLE_MENU' && (
        <TitleScreen
          bestScore={hud.bestScore}
          muted={hud.muted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud.phase !== 'TITLE_MENU' && (
        <GameHud
          hud={hud}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleStart}
        />
      )}

      <StatusModal
        hud={hud}
        onResume={handleTogglePause}
        onRestart={handleStart}
        onReturnTitle={handleReturnTitle}
      />
    </main>
  );
}

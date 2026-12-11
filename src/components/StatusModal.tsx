import React from 'react';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (hud.phase === 'TITLE_MENU' || hud.phase === 'PLAYING') {
    return null;
  }

  const isPaused = hud.phase === 'PAUSED';
  const isVictory = hud.phase === 'VICTORY';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(13, 16, 21, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-heading"
    >
      <div
        className="w-full max-w-md rounded-lg border border-[#d4a359]/40 p-6 sm:p-8 text-[#f4efe6]"
        style={{
          backgroundColor: '#1a1f27',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
        }}
      >
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#d4a359] mb-1">
            {isPaused ? 'Run Paused' : isVictory ? 'Arena Secured' : 'Foundry Fallen'}
          </p>
          <h2 id="status-modal-heading" className="font-display text-3xl font-extrabold tracking-tight">
            {isPaused ? 'Paused' : isVictory ? 'Victory' : 'Game Over'}
          </h2>
        </div>

        {/* 3 Tabular-Nums Stat Tiles */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {isVictory ? (
            <>
              <div className="p-3 rounded-md bg-[#13171d] border border-[#2c333f]">
                <div className="text-[11px] uppercase tracking-wider text-[#9ea6b2]">Clear Time</div>
                <div className="font-mono-tabular text-lg font-bold mt-1 text-[#2ec4b6]">
                  {formatDuration(hud.elapsedSeconds)}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#13171d] border border-[#2c333f]">
                <div className="text-[11px] uppercase tracking-wider text-[#9ea6b2]">Final Score</div>
                <div className="font-mono-tabular text-lg font-bold mt-1 text-[#f4a261]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#13171d] border border-[#2c333f]">
                <div className="text-[11px] uppercase tracking-wider text-[#9ea6b2]">Hits Taken</div>
                <div className="font-mono-tabular text-lg font-bold mt-1 text-[#f4efe6]">
                  {hud.damageTaken}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="p-3 rounded-md bg-[#13171d] border border-[#2c333f]">
                <div className="text-[11px] uppercase tracking-wider text-[#9ea6b2]">Wave</div>
                <div className="font-mono-tabular text-lg font-bold mt-1 text-[#f4efe6]">
                  {hud.wave}/{hud.totalWaves}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#13171d] border border-[#2c333f]">
                <div className="text-[11px] uppercase tracking-wider text-[#9ea6b2]">Score</div>
                <div className="font-mono-tabular text-lg font-bold mt-1 text-[#f4a261]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#13171d] border border-[#2c333f]">
                <div className="text-[11px] uppercase tracking-wider text-[#9ea6b2]">Best</div>
                <div className="font-mono-tabular text-lg font-bold mt-1 text-[#2ec4b6]">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded-md bg-[#d4a359] text-[#14171d] font-display font-bold text-base hover:bg-[#e5b66c] transition-colors duration-150 cursor-pointer"
            >
              Resume
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 rounded-md bg-[#d4a359] text-[#14171d] font-display font-bold text-base hover:bg-[#e5b66c] transition-colors duration-150 cursor-pointer"
            >
              {isVictory ? 'Play Again' : 'Try Again'}
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 rounded-md border border-[#d4a359]/35 bg-[#222832] text-[#f4efe6] font-medium text-sm hover:border-[#d4a359] transition-colors duration-150 cursor-pointer"
            >
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-md border border-[#363e4b] bg-transparent text-[#c2b9aa] font-medium text-sm hover:text-[#f4efe6] hover:border-[#556072] transition-colors duration-150 cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};

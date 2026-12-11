import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMute,
  onTogglePause,
  onRestart,
}) => {
  const hpSockets = Array.from({ length: hud.maxHp }, (_, idx) => idx < hud.hp);
  const lowHp = hud.hp <= 2;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Perimeter Row */}
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Vitality Sockets & HP Readout */}
        <div
          className="px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-md border border-[#d4a359]/30 flex flex-col gap-1"
          style={{ backgroundColor: 'rgba(20, 24, 30, 0.84)' }}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1 sm:gap-1.5" aria-label={`Health ${hud.hp} of ${hud.maxHp}`}>
              {hpSockets.map((filled, i) => (
                <svg key={i} viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true">
                  <polygon
                    points="12,2 21,7 21,17 12,22 3,17 3,7"
                    fill={filled ? (lowHp ? '#e85d3f' : '#2ec4b6') : '#161a20'}
                    stroke="#0d1014"
                    strokeWidth="2"
                  />
                  {filled ? (
                    <polygon
                      points="12,5 17,8 17,14 12,17 7,14 7,8"
                      fill="rgba(255,255,255,0.22)"
                    />
                  ) : (
                    <line x1="8" y1="8" x2="16" y2="16" stroke="#3c4450" strokeWidth="1.5" />
                  )}
                </svg>
              ))}
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#9ea6b2]">
                HP
              </span>
              <span
                className={`font-mono-tabular text-sm sm:text-lg font-bold leading-none ${
                  lowHp ? 'text-[#e85d3f]' : 'text-[#f4efe6]'
                }`}
              >
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
          </div>

          {hud.overchargeActive && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#f4a261]">
                Overcharge
              </span>
              <div className="w-20 sm:w-24 h-1.5 rounded-full bg-[#111419] overflow-hidden">
                <div
                  className="h-full bg-[#f4a261] origin-left transition-transform duration-75"
                  style={{ transform: `scaleX(${hud.overchargeRatio})` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Wave & Boss Progress */}
        <div className="order-3 sm:order-2 w-full sm:w-auto flex flex-col items-center gap-1.5">
          <div
            className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-md border border-[#d4a359]/30 flex items-center gap-2.5 sm:gap-4"
            style={{ backgroundColor: 'rgba(20, 24, 30, 0.84)' }}
          >
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#d4a359]">
                Wave
              </span>
              <span className="font-mono-tabular text-sm sm:text-lg font-bold text-[#f4efe6] leading-none">
                {hud.wave}/{hud.totalWaves}
              </span>
            </div>
            <span className="text-[#4a525e]" aria-hidden="true">·</span>
            <div className="flex items-baseline gap-2">
              <span className="hidden md:inline text-xs font-medium text-[#d5cec2]">{hud.waveTitle}</span>
              <span className="hidden md:inline text-[#4a525e]" aria-hidden="true">·</span>
              <span className="font-mono-tabular text-xs font-semibold text-[#e85d3f] whitespace-nowrap">
                {hud.enemiesRemaining} Left
              </span>
            </div>
          </div>

          {hud.bossMaxHp > 0 && (
            <div
              className="px-3.5 py-2 rounded-md border border-[#e85d3f]/45 w-64 sm:w-80"
              style={{ backgroundColor: 'rgba(20, 24, 30, 0.88)' }}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-[#f4efe6]">{hud.bossName}</span>
                <span className="font-mono-tabular text-[#e85d3f]">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="w-full h-2 rounded-sm bg-[#111419] overflow-hidden">
                <div
                  className="h-full bg-[#e85d3f] origin-left transition-transform duration-100"
                  style={{ transform: `scaleX(${Math.max(0, hud.bossHp / hud.bossMaxHp)})` }}
                />
              </div>
            </div>
          )}

          {hud.waveBannerText && (
            <div className="mt-1 px-4 py-1 text-center">
              <p className="font-display text-lg sm:text-2xl font-bold text-[#f4a261] hud-text-stroke">
                {hud.waveBannerText}
              </p>
            </div>
          )}
        </div>

        {/* Top-Right: Score + Utility Buttons */}
        <div className="order-2 sm:order-3 flex items-start gap-1.5 sm:gap-2.5 ml-auto sm:ml-0">
          <div
            className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-md border border-[#d4a359]/30 text-right"
            style={{ backgroundColor: 'rgba(20, 24, 30, 0.84)' }}
          >
            <div className="flex items-baseline justify-end gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#9ea6b2]">
                Score
              </span>
              <span
                data-testid="hud-score"
                className="font-mono-tabular text-base sm:text-xl font-bold text-[#f4efe6] leading-none"
              >
                {hud.score.toLocaleString()}
              </span>
            </div>
            {hud.combo > 1 && (
              <div className="mt-1 flex items-center justify-end gap-1.5">
                <span className="font-mono-tabular text-[11px] sm:text-xs font-bold text-[#f4a261] whitespace-nowrap">
                  {hud.combo}x Combo
                </span>
                <div className="w-10 sm:w-12 h-1 rounded-full bg-[#111419] overflow-hidden">
                  <div
                    className="h-full bg-[#f4a261] origin-left"
                    style={{ transform: `scaleX(${hud.comboTimerRatio})` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-md border border-[#d4a359]/35 bg-[#161a20]/90 text-[#f4efe6] hover:border-[#d4a359] hover:text-[#f4a261] transition-colors duration-150 cursor-pointer"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game (P)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-md border border-[#d4a359]/35 bg-[#161a20]/90 text-[#f4efe6] hover:border-[#d4a359] hover:text-[#f4a261] transition-colors duration-150 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart run (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-md border border-[#d4a359]/35 bg-[#161a20]/90 text-[#f4efe6] hover:border-[#d4a359] hover:text-[#f4a261] transition-colors duration-150 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Left Compact Equipment / Cooldown Dock */}
      <div className="flex items-end justify-between">
        <div
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-md border border-[#d4a359]/28 flex items-center gap-2.5 sm:gap-4 max-w-full"
          style={{ backgroundColor: 'rgba(20, 24, 30, 0.82)' }}
        >
          {/* Bolt Carbine */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#272d37] text-[#d4a359]">
              LMB
            </span>
            <div className="leading-tight">
              <div className="text-[11px] sm:text-xs font-semibold text-[#f4efe6] whitespace-nowrap">
                <span className="sm:hidden">Carbine</span>
                <span className="hidden sm:inline">Bolt Carbine</span>
              </div>
              <div className="hidden sm:block text-[11px] text-[#9ea6b2] whitespace-nowrap">Rapid Brass Shot</div>
            </div>
          </div>

          <span className="text-[#3a414d]" aria-hidden="true">|</span>

          {/* Kinetic Dash */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#272d37] text-[#2ec4b6]">
              Space
            </span>
            <div className="leading-tight">
              <div className="text-[11px] sm:text-xs font-semibold text-[#f4efe6] whitespace-nowrap">
                <span className="sm:hidden">Dash</span>
                <span className="hidden sm:inline">Kinetic Dash</span>
              </div>
              <div className="w-12 sm:w-20 h-1.5 mt-1 rounded-full bg-[#111419] overflow-hidden">
                <div
                  className="h-full bg-[#2ec4b6] origin-left"
                  style={{ transform: `scaleX(${hud.dashReadyRatio})` }}
                />
              </div>
            </div>
          </div>

          <span className="text-[#3a414d]" aria-hidden="true">|</span>

          {/* Aether Pulse */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#272d37] text-[#f4a261]">
              E
            </span>
            <div className="leading-tight">
              <div className="text-[11px] sm:text-xs font-semibold text-[#f4efe6] whitespace-nowrap">
                <span className="sm:hidden">Pulse</span>
                <span className="hidden sm:inline">Aether Pulse</span>
              </div>
              <div className="w-12 sm:w-20 h-1.5 mt-1 rounded-full bg-[#111419] overflow-hidden">
                <div
                  className="h-full bg-[#f4a261] origin-left"
                  style={{ transform: `scaleX(${hud.pulseReadyRatio})` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

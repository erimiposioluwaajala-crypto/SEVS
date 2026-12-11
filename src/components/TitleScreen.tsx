import React from 'react';

interface TitleScreenProps {
  bestScore: number;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  bestScore,
  muted,
  onStart,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 md:p-14">
      {/* Top-right mute utility button */}
      <div className="flex justify-end">
        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="pointer-events-auto w-11 h-11 flex items-center justify-center rounded-md border border-[#d4a359]/40 bg-[#161a20]/90 text-[#f4efe6] hover:border-[#d4a359] hover:text-[#f4a261] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#f4a261]"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>
      </div>

      {/* Left-third negative space composition over live arena */}
      <div className="max-w-md my-auto pointer-events-auto">
        <div
          className="p-6 sm:p-7 rounded-lg border border-[#d4a359]/30"
          style={{
            backgroundColor: 'rgba(20, 24, 30, 0.86)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
          }}
        >
          {/* Bespoke inline SVG crest & title lockup */}
          <div className="flex items-center gap-4 mb-5">
            <svg
              viewBox="0 0 56 56"
              className="w-12 h-12 shrink-0"
              aria-hidden="true"
            >
              <polygon
                points="28,3 50,15.5 50,40.5 28,53 6,40.5 6,15.5"
                fill="#1f252e"
                stroke="#d4a359"
                strokeWidth="2.5"
              />
              <polygon
                points="28,11 42,19 42,37 28,45 14,37 14,19"
                fill="none"
                stroke="#2ec4b6"
                strokeWidth="1.75"
              />
              <circle cx="28" cy="28" r="6" fill="#e85d3f" stroke="#14181e" strokeWidth="2" />
            </svg>
            <div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#f4efe6] leading-none">
                Emberwatch
              </h1>
              <p className="text-sm text-[#c2b9aa] mt-1.5">
                Tactical Foundry Arena · 5 Construct Waves
              </p>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#d5cec2] leading-relaxed mb-6">
            Hold the central astrolabe against waves of clockwork constructs. Flank shielded Rammers, dash through crossfire, and deflect ember volleys with your Aether Pulse.
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-7 py-3.5 rounded-md bg-[#d4a359] text-[#14171d] font-display font-bold text-base tracking-wide hover:bg-[#e5b66c] active:translate-y-px transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#f4efe6] cursor-pointer whitespace-nowrap"
            >
              Start Game
            </button>

            {bestScore > 0 && (
              <div className="text-sm text-[#c2b9aa]">
                <span>Best Score </span>
                <span className="font-mono-tabular font-bold text-[#f4a261]">
                  {bestScore.toLocaleString()}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Flat borderless control-hint line in bottom safe margin */}
      <div className="text-center">
        <p className="text-xs sm:text-sm text-[#c8c0b4] tracking-wide hud-text-stroke">
          WASD Move · Mouse Aim &amp; Fire · Space Dash · E Shockwave · Esc Pause
        </p>
      </div>
    </div>
  );
};

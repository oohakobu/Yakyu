import React from 'react';
import { Volume2, VolumeX, RotateCcw } from 'lucide-react';
import type { HalfInning, ScoreCelebration } from '../types/game';
import { TEAM_PLAYER, TEAM_RIVAL } from '../data/gameData';

interface ScoreboardHudProps {
  inning: number;
  halfInning: HalfInning;
  playerScore: number;
  rivalScore: number;
  spirit: number;
  scoreCelebration: ScoreCelebration | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetGame: () => void;
}

export const ScoreboardHud: React.FC<ScoreboardHudProps> = ({
  inning,
  halfInning,
  playerScore,
  rivalScore,
  spirit,
  scoreCelebration,
  isMuted,
  onToggleMute,
  onResetGame,
}) => {
  const halfLabel = halfInning === 'TOP' ? '表' : '裏';

  return (
    <header className="w-full bg-[#151821] border-b border-zinc-800 px-3 py-1.5 sm:px-5 sm:py-2 shrink-0">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-6">
        {/* Compact Scoreboard */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <div className="flex items-baseline gap-1.5 font-mono-tabular">
            <span className="text-xs sm:text-sm font-bold text-amber-400 whitespace-nowrap">
              {inning}回{halfLabel}
            </span>
            <span className="text-zinc-600" aria-hidden="true">
              ·
            </span>
            <span className="text-xs sm:text-sm font-bold text-zinc-300 whitespace-nowrap">
              {TEAM_RIVAL.short}
            </span>
            <span
              className={`text-lg sm:text-xl font-extrabold transition-transform ${
                scoreCelebration?.team === 'RIVAL'
                  ? 'text-amber-300 scale-125'
                  : 'text-white'
              }`}
            >
              {rivalScore}
            </span>
            <span className="text-zinc-600 font-bold">-</span>
            <span
              className={`text-lg sm:text-xl font-extrabold transition-transform ${
                scoreCelebration?.team === 'PLAYER'
                  ? 'text-amber-300 scale-125'
                  : 'text-red-500'
              }`}
            >
              {playerScore}
            </span>
            <span className="text-xs sm:text-sm font-bold text-red-400 whitespace-nowrap">
              {TEAM_PLAYER.short}
            </span>
          </div>

          {scoreCelebration && (
            <span
              key={scoreCelebration.id}
              className="animate-banner-slam font-display text-xs sm:text-sm text-amber-300 whitespace-nowrap"
            >
              +{scoreCelebration.runs}点!!
            </span>
          )}
        </div>

        {/* Spirit + Utility Actions */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 font-mono-tabular text-xs">
            <span className="text-zinc-400 font-bold">気合</span>
            <div className="w-12 sm:w-16 h-2 bg-zinc-800 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  spirit >= 100 ? 'bg-amber-400' : 'bg-red-600'
                }`}
                style={{ width: `${Math.min(100, spirit)}%` }}
              />
            </div>
            <span className="text-amber-400 font-bold w-8 text-right">
              {spirit}%
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? '音をオンにする' : '音をミュートする'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onResetGame}
              aria-label="試合をやり直す"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

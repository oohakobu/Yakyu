import React, { useEffect, useState } from 'react';
import { Minus, Plus, Shuffle } from 'lucide-react';
import type { PlayerStats } from '../types/game';
import { TOTAL_STAT_POINTS, getFaceImage } from '../data/gameData';

interface StatSetupScreenProps {
  stats: PlayerStats;
  onChangeStats: (next: PlayerStats) => void;
  onConfirm: () => void;
}

export const StatSetupScreen: React.FC<StatSetupScreenProps> = ({
  stats,
  onChangeStats,
  onConfirm,
}) => {
  const [imgErr, setImgErr] = useState(false);

  const usedPoints = stats.power + stats.speed + stats.face;
  const remaining = TOTAL_STAT_POINTS - usedPoints;
  const faceImg = getFaceImage(stats.face);

  useEffect(() => {
    setImgErr(false);
  }, [faceImg]);

  const adjustStat = (key: keyof PlayerStats, delta: number) => {
    const current = stats[key];
    const nextVal = current + delta;
    if (nextVal < 0 || nextVal > TOTAL_STAT_POINTS) return;
    if (delta > 0 && remaining <= 0) return;
    onChangeStats({
      ...stats,
      [key]: nextVal,
    });
  };

  const handleRandomize = () => {
    const p = Math.floor(Math.random() * (TOTAL_STAT_POINTS + 1));
    const rem1 = TOTAL_STAT_POINTS - p;
    const s = Math.floor(Math.random() * (rem1 + 1));
    const f = TOTAL_STAT_POINTS - p - s;
    onChangeStats({ power: p, speed: s, face: f });
  };

  const statRows: {
    key: keyof PlayerStats;
    label: string;
    accent: string;
  }[] = [
    { key: 'power', label: '攻撃力', accent: 'bg-red-600' },
    { key: 'speed', label: 'スピード', accent: 'bg-sky-500' },
    { key: 'face', label: '顔', accent: 'bg-amber-400' },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#0e1015] text-slate-100 flex flex-col">
      <header className="w-full border-b border-zinc-800 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-4">
          <h1 className="font-display text-lg sm:text-xl text-white whitespace-nowrap">
            能力振り分け
          </h1>
          <div className="font-mono-tabular text-sm sm:text-base font-extrabold whitespace-nowrap">
            残り{' '}
            <span className={remaining === 0 ? 'text-emerald-400' : 'text-amber-400'}>
              {remaining}
            </span>{' '}
            / {TOTAL_STAT_POINTS}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-4 sm:py-6 flex flex-col justify-between gap-5">
        {/* TOP: Stat Allocation Gauges */}
        <section className="rounded-2xl border border-zinc-800 bg-[#151821] p-4 sm:p-5 space-y-4">
          {statRows.map((row) => {
            const val = stats[row.key];
            return (
              <div key={row.key} className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-base sm:text-lg text-white">
                    {row.label}
                  </span>
                  <span className="font-mono-tabular text-xl font-extrabold text-white">
                    {val}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={val <= 0}
                    onClick={() => adjustStat(row.key, -1)}
                    aria-label={`${row.label}を減らす`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-white transition-colors cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  <div className="flex-1 grid grid-cols-10 gap-1 h-4">
                    {Array.from({ length: TOTAL_STAT_POINTS }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`rounded-sm transition-colors ${
                          idx < val ? row.accent : 'bg-zinc-800'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={remaining <= 0}
                    onClick={() => adjustStat(row.key, 1)}
                    aria-label={`${row.label}を増やす`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="flex gap-2.5 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={handleRandomize}
              className="min-h-[48px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-[0.98] text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" />
              おまかせ
            </button>

            <button
              type="button"
              disabled={remaining !== 0}
              onClick={onConfirm}
              className={`flex-1 min-h-[48px] px-5 rounded-xl font-display text-base sm:text-lg tracking-wide transition-all whitespace-nowrap ${
                remaining === 0
                  ? 'bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white cursor-pointer shadow-lg shadow-red-950/50'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              {remaining === 0 ? '試合開始!!' : `あと${remaining}P`}
            </button>
          </div>
        </section>

        {/* BOTTOM: Small Face Portrait Only (pure black background, NO face explanation text) */}
        <section className="flex items-center justify-center pb-3">
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border border-zinc-800 bg-black shadow-lg">
            {!imgErr ? (
              <img
                key={faceImg}
                src={faceImg}
                alt="主人公の顔"
                referrerPolicy="no-referrer"
                onError={() => setImgErr(true)}
                className="w-full h-full object-cover object-top bg-black"
              />
            ) : (
              <div className="w-full h-full bg-black" />
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

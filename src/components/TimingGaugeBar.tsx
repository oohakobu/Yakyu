import React, { useEffect, useRef } from 'react';
import type { TimingActionState } from '../types/game';

interface TimingGaugeBarProps {
  timing: TimingActionState;
  onTapSwing: () => void;
}

export const TimingGaugeBar: React.FC<TimingGaugeBarProps> = ({
  timing,
  onTapSwing,
}) => {
  const needleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = needleRef.current;
    if (!el) return;

    if (timing.phase === 'READY') {
      el.style.top = '0%';
      return;
    }

    if (timing.phase === 'LOCKED' && timing.lockedResult) {
      el.style.top = `${timing.lockedResult.pct}%`;
      return;
    }

    let rafId = 0;
    const tick = () => {
      const elapsed = Math.max(0, performance.now() - timing.sweepStartTime);
      const pct = Math.min(100, (elapsed / timing.sweepDurationMs) * 100);
      if (needleRef.current) {
        needleRef.current.style.top = `${pct}%`;
      }
      if (pct < 100 && timing.phase === 'ACTIVE') {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [timing]);

  const grade = timing.lockedResult?.grade ?? null;
  const cmdLabel = timing.command === 'POWER_SWING' ? '強振' : 'ミート';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="タイミングに合わせてタップしてスイング"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (timing.phase !== 'ACTIVE') return;
        e.preventDefault();
        onTapSwing();
      }}
      onKeyDown={(e) => {
        if (timing.phase !== 'ACTIVE') return;
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          onTapSwing();
        }
      }}
      className={`pointer-events-auto flex flex-col items-center gap-1.5 w-16 sm:w-20 h-full rounded-xl border-2 p-2 select-none transition-colors ${
        timing.phase === 'ACTIVE'
          ? 'bg-[#141822]/95 border-amber-400 cursor-pointer shadow-[0_0_24px_rgba(251,191,36,0.28)]'
          : timing.phase === 'LOCKED'
          ? grade === 'JUST'
            ? 'bg-amber-950/90 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.5)]'
            : grade === 'GOOD'
            ? 'bg-sky-950/85 border-sky-400'
            : 'bg-zinc-900/95 border-red-500/80'
          : 'bg-[#13161f]/90 border-zinc-700'
      }`}
    >
      <div className="w-full text-center px-1 py-0.5 rounded bg-[#1b202c] border border-zinc-600 text-[11px] font-display text-white">
        {cmdLabel}
      </div>

      {/* Vertical Timing Track */}
      <div className="relative flex-1 w-full rounded-lg bg-[#080a0f] border border-zinc-700 overflow-hidden">
        {/* GOOD Zone */}
        <div
          className="absolute inset-x-0 bg-sky-500/20 border-y border-sky-400/35"
          style={{
            top: `${50 - timing.goodHalfWidthPct}%`,
            height: `${timing.goodHalfWidthPct * 2}%`,
          }}
        />

        {/* JUST Center Zone */}
        <div
          className={`absolute inset-x-0 border-y-2 flex items-center justify-center transition-colors ${
            grade === 'JUST'
              ? 'bg-amber-400/60 border-amber-200'
              : 'bg-amber-500/35 border-amber-400/90'
          }`}
          style={{
            top: `${50 - timing.justHalfWidthPct}%`,
            height: `${timing.justHalfWidthPct * 2}%`,
          }}
        >
          <span className="font-mono-tabular text-[9px] sm:text-[10px] font-black tracking-wider text-amber-200 drop-shadow-[0_1px_2px_#000]">
            JUST
          </span>
        </div>

        {/* Exact Center Line */}
        <div className="absolute inset-x-0 top-1/2 -translate-y-px h-0.5 bg-amber-200/85 pointer-events-none" />

        {/* 25% and 75% subtle tick marks */}
        <div className="absolute inset-x-0 top-1/4 h-px bg-zinc-700/70 pointer-events-none" />
        <div className="absolute inset-x-0 top-3/4 h-px bg-zinc-700/70 pointer-events-none" />

        {/* Moving Horizontal Needle (Vertical Sweep Top -> Bottom) */}
        <div
          ref={needleRef}
          className={`absolute inset-x-0 -translate-y-1/2 h-2 sm:h-2.5 pointer-events-none ${
            grade === 'JUST'
              ? 'bg-amber-300 shadow-[0_0_16px_#fde047]'
              : grade === 'MISS'
              ? 'bg-red-500 shadow-[0_0_12px_#ef4444]'
              : 'bg-white shadow-[0_0_14px_rgba(255,255,255,0.95)]'
          }`}
          style={{ top: '0%' }}
        />
      </div>

      {/* Bottom Status */}
      <div
        className={`text-center font-display text-[11px] sm:text-xs leading-tight ${
          timing.phase === 'LOCKED'
            ? grade === 'JUST'
              ? 'text-amber-300'
              : grade === 'GOOD'
              ? 'text-sky-300'
              : 'text-red-400'
            : 'text-amber-300'
        }`}
      >
        {timing.phase === 'LOCKED' && timing.lockedResult
          ? timing.lockedResult.label
          : timing.phase === 'READY'
          ? '構えろ'
          : '今だ!!'}
      </div>
    </div>
  );
};

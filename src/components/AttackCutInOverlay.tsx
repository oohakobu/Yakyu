import React, { useEffect, useState } from 'react';
import type { AttackCutInState } from '../types/game';
import { MANGA_ASSETS } from '../data/gameData';
import {
  getCachedTransparentDataUrl,
  loadTransparentDataUrl,
} from '../utils/spriteLoader';

interface AttackCutInOverlayProps {
  cutIn: AttackCutInState;
  onDismiss: () => void;
}

export const AttackCutInOverlay: React.FC<AttackCutInOverlayProps> = ({
  cutIn,
  onDismiss,
}) => {
  const isUmpire = cutIn.kind === 'UMPIRE_PUNCH';
  const rawActionSrc = isUmpire
    ? MANGA_ASSETS.umpirePunchCutIn
    : MANGA_ASSETS.glareEyesCutIn;
  const removeEnclosed = isUmpire;

  const [imgUrl, setImgUrl] = useState<string>(
    () => getCachedTransparentDataUrl(rawActionSrc, removeEnclosed) ?? ''
  );

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedTransparentDataUrl(rawActionSrc, removeEnclosed);
    if (cached) {
      setImgUrl(cached);
      return;
    }
    loadTransparentDataUrl(rawActionSrc, removeEnclosed).then((url) => {
      if (!cancelled) setImgUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [rawActionSrc, removeEnclosed]);

  return (
    <div
      key={cutIn.id}
      onClick={onDismiss}
      role="button"
      tabIndex={0}
      aria-label={`${cutIn.shout} タップして進む`}
      onKeyDown={(e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          onDismiss();
        }
      }}
      className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center px-3 sm:px-6 cursor-pointer select-none"
    >
      <div className="animate-banner-slam w-full max-w-lg rounded-2xl border-2 border-amber-400 bg-black shadow-[0_16px_44px_rgba(0,0,0,0.95)] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-1">
          <div
            className={`font-display text-2xl sm:text-3xl drop-shadow-[0_3px_0_#09090b] ${
              cutIn.isHomeRun ? 'text-amber-300' : 'text-red-400'
            }`}
          >
            {cutIn.shout}
          </div>
          <div className="text-xs sm:text-sm font-extrabold text-amber-300 animate-pulse shrink-0">
            ▶ タップして次へ
          </div>
        </div>

        <div
          className={`bg-black flex items-center justify-center px-3 pb-3 ${
            isUmpire ? 'h-52 sm:h-64' : 'h-36 sm:h-44'
          }`}
        >
          {imgUrl && (
            <img
              src={imgUrl}
              alt={isUmpire ? '審判を殴るイラスト' : '睨みつける目'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain pointer-events-none"
            />
          )}
        </div>
      </div>
    </div>
  );
};

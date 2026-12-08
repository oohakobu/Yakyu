import React, { useState } from 'react';
import { MANGA_ASSETS } from '../data/gameData';

interface TitleScreenProps {
  onStartGame: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onStartGame }) => {
  const [imgErr, setImgErr] = useState(false);

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#0b0d12] overflow-hidden flex flex-col items-center justify-between px-4 py-8 sm:py-12">
      {/* Full-bleed Heisei delinquent manga brawl scene */}
      {!imgErr ? (
        <img
          src={MANGA_ASSETS.titleBrawl}
          alt="高校球児の乱闘シーン"
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-zinc-900 via-red-950/60 to-zinc-950" />
      )}

      {/* High-contrast scrim for crisp title & button legibility */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/30 to-black/85" />

      {/* Title Only (No extra explanations) */}
      <div className="relative z-10 w-full max-w-4xl text-center pt-4 sm:pt-6">
        <h1
          className="font-display text-4xl sm:text-6xl md:text-7xl text-white tracking-tight leading-none text-balance drop-shadow-[0_6px_0_rgba(0,0,0,0.95)]"
          style={{
            WebkitTextStroke: '2px #09090b',
          }}
        >
          激闘甲子園
        </h1>
      </div>

      {/* Bottom Ergonomic Start Button */}
      <div className="relative z-10 w-full max-w-xs sm:max-w-sm pb-4 sm:pb-6">
        <button
          type="button"
          onClick={onStartGame}
          className="w-full min-h-[60px] px-8 py-4 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.97] border-2 border-amber-300 text-white font-display text-2xl tracking-wider shadow-[0_8px_0_#7f1d1d] transition-all cursor-pointer whitespace-nowrap"
        >
          プレイボール!!
        </button>
      </div>
    </div>
  );
};

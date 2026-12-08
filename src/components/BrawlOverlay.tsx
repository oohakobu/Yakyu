import React, { useEffect, useState } from 'react';
import type { BrawlCommandId, BrawlState } from '../types/game';
import { MANGA_ASSETS } from '../data/gameData';
import {
  getCachedTransparentDataUrl,
  loadTransparentDataUrl,
} from '../utils/spriteLoader';

interface BrawlOverlayProps {
  brawl: BrawlState;
  onChooseCommand: (cmd: BrawlCommandId) => void;
  onAdvanceCutIn: () => void;
  onFinishBrawl: () => void;
}

const BRAWL_COMMANDS: {
  id: BrawlCommandId;
  title: string;
  image: string;
}[] = [
  {
    id: 'RIGHT_STRAIGHT',
    title: '右ストレート',
    image: MANGA_ASSETS.brawlRightStraight,
  },
  {
    id: 'FLYING_SPIKE',
    title: '飛び蹴りスパイク',
    image: MANGA_ASSETS.brawlFlyingSpike,
  },
  {
    id: 'KAMIKAZE_METEOR',
    title: '特攻メテオ',
    image: MANGA_ASSETS.brawlKamikazeMeteor,
  },
  {
    id: 'SECRET_JACKKNIFE',
    title: '秘密のジャックナイフ',
    image: MANGA_ASSETS.brawlSecretJackknife,
  },
];

export const BrawlOverlay: React.FC<BrawlOverlayProps> = ({
  brawl,
  onChooseCommand,
  onAdvanceCutIn,
  onFinishBrawl,
}) => {
  const activeCmdMeta = BRAWL_COMMANDS.find((c) => c.id === brawl.chosenCommand);
  const rawSrc = activeCmdMeta ? activeCmdMeta.image : MANGA_ASSETS.brawlMelee;
  const removeEnclosed = brawl.chosenCommand !== 'SECRET_JACKKNIFE';
  const flipHorizontal = brawl.chosenCommand === 'RIGHT_STRAIGHT';

  const [imgUrl, setImgUrl] = useState<string>(() =>
    rawSrc ? getCachedTransparentDataUrl(rawSrc, removeEnclosed) ?? '' : ''
  );

  useEffect(() => {
    if (!rawSrc) {
      setImgUrl('');
      return;
    }
    let cancelled = false;
    const cached = getCachedTransparentDataUrl(rawSrc, removeEnclosed);
    if (cached) {
      setImgUrl(cached);
      return;
    }
    loadTransparentDataUrl(rawSrc, removeEnclosed).then((url) => {
      if (!cancelled) setImgUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [rawSrc, removeEnclosed]);

  if (brawl.stage === 'CUT_IN') {
    return (
      <div
        onClick={onAdvanceCutIn}
        role="button"
        tabIndex={0}
        aria-label={`${brawl.cutInShout} タップして結果を見る`}
        onKeyDown={(e) => {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            onAdvanceCutIn();
          }
        }}
        className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6 cursor-pointer select-none"
      >
        <div className="animate-banner-slam w-full max-w-lg rounded-2xl border-2 border-amber-400 bg-black shadow-[0_16px_48px_rgba(0,0,0,0.95)] overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-1">
            <div className="font-display text-2xl sm:text-3xl text-amber-300 drop-shadow-[0_3px_0_#000]">
              {brawl.cutInShout}
            </div>
            <div className="text-xs sm:text-sm font-extrabold text-amber-300 animate-pulse shrink-0">
              ▶ タップして次へ
            </div>
          </div>

          <div className="h-56 sm:h-68 bg-black flex items-center justify-center px-3 pb-3">
            {imgUrl && (
              <img
                src={imgUrl}
                alt={brawl.cutInShout}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-contain pointer-events-none ${
                  flipHorizontal ? 'scale-x-[-1]' : ''
                }`}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="乱闘発生"
    >
      <div className="w-full max-w-lg rounded-2xl border-2 border-red-500 bg-[#151821] overflow-hidden shadow-2xl">
        {brawl.stage === 'RESULT' ? (
          <div className="relative h-48 sm:h-56 bg-black overflow-hidden flex items-end justify-center px-3 pt-10 pb-1">
            {imgUrl && (
              <img
                src={imgUrl}
                alt={brawl.cutInShout}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-contain ${
                  flipHorizontal ? 'scale-x-[-1]' : ''
                }`}
              />
            )}

            <div className="absolute top-3 left-4 right-4">
              <div className="font-display text-lg sm:text-2xl text-amber-300 drop-shadow-[0_2px_0_#000]">
                {brawl.cutInShout}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-black border-b border-zinc-800">
            <div className="px-4 pt-3.5 pb-1">
              <div className="font-display text-xl sm:text-2xl text-amber-300 drop-shadow-[0_2px_0_#000]">
                乱闘発生！
              </div>
            </div>
            <div className="h-44 sm:h-52 flex items-center justify-center px-3 pb-2">
              {imgUrl && (
                <img
                  src={imgUrl}
                  alt="乱闘シーン"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain pointer-events-none"
                />
              )}
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6 space-y-4">
          {brawl.stage === 'CHOOSE' ? (
            <>
              <div className="text-sm sm:text-base font-bold text-white">
                技を選べ！
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {BRAWL_COMMANDS.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => onChooseCommand(cmd.id)}
                    className="min-h-[56px] px-3 py-3 rounded-xl bg-[#1b202c] hover:bg-zinc-700 active:scale-[0.97] border border-zinc-600 text-center flex items-center justify-center transition-all cursor-pointer"
                  >
                    <span className="font-display text-sm sm:text-base text-white">
                      {cmd.title}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <div
                  className={`font-display text-2xl sm:text-3xl ${
                    brawl.outcomeKind === 'POINT'
                      ? 'text-amber-300'
                      : brawl.outcomeKind === 'FIRST_BASE'
                      ? 'text-sky-300'
                      : 'text-red-400'
                  }`}
                >
                  {brawl.headline}
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {brawl.detailLine}
                </p>
                <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs sm:text-sm font-bold text-amber-400">
                  {brawl.effectLine}
                </div>
              </div>

              <button
                type="button"
                onClick={onFinishBrawl}
                className="w-full min-h-[54px] px-6 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-display text-lg tracking-wide transition-all cursor-pointer"
              >
                試合に戻る
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

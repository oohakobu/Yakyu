import React, { useState } from 'react';
import { RotateCcw, Home } from 'lucide-react';
import {
  MANGA_ASSETS,
  MERCY_RULE_SCORE,
  TEAM_PLAYER,
  TEAM_RIVAL,
} from '../data/gameData';

interface ResultModalProps {
  playerScore: number;
  rivalScore: number;
  maxHrDistance: number;
  magicHits: number;
  chaosEvents: number;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  playerScore,
  rivalScore,
  maxHrDistance,
  magicHits,
  chaosEvents,
  onPlayAgain,
  onBackToTitle,
}) => {
  const [imgErr, setImgErr] = useState(false);

  const isWin = playerScore > rivalScore;
  const isDraw = playerScore === rivalScore;
  const isMercyWin = isWin && playerScore >= MERCY_RULE_SCORE;
  const isMercyLoss = !isWin && !isDraw && rivalScore >= MERCY_RULE_SCORE;

  const badgeText = isMercyWin
    ? '10点コールド勝ち · ゲームクリア!!'
    : isWin
    ? '試合終了 · ゲームクリア!!'
    : isMercyLoss
    ? '10点コールド負け'
    : '試合終了 · 3回決着';

  const headline = isMercyWin
    ? 'ゲームクリア!! 10点コールド勝ち!!'
    : isWin
    ? 'ゲームクリア!! 聖衆高校勝利!!'
    : isDraw
    ? '痛み分け・延長乱闘ドロー!'
    : '無念…覇王商業に惜敗!';

  const subline = isMercyWin
    ? '先に10点を奪い取り、圧倒的コールド勝ちで日本中に凱旋だ！'
    : isWin
    ? 'むちゃくちゃ野球で頂点に立った！'
    : isDraw
    ? '決着つかず！次は場外ホームランで黙らせろ。'
    : '気合はまだ消えていない！もう一度勝負だ！';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="試合結果"
    >
      <div className="w-full max-w-lg max-h-[94dvh] overflow-y-auto rounded-2xl border border-zinc-700 bg-[#151821] shadow-2xl">
        {isWin ? (
          <div className="bg-black border-b border-zinc-800">
            {!imgErr && (
              <div className="w-full aspect-video bg-black overflow-hidden">
                <img
                  src={MANGA_ASSETS.clearSfcPmAirplane}
                  alt="飛行機から降りてくる女性総理大臣"
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                  className="w-full h-full object-cover [image-rendering:pixelated]"
                />
              </div>
            )}
            <div className="px-5 py-3.5 bg-[#11141c]">
              <div className="text-xs font-bold tracking-wide text-amber-400">
                {badgeText}
              </div>
              <h2 className="font-display text-xl sm:text-2xl text-white mt-0.5">
                {headline}
              </h2>
            </div>
          </div>
        ) : (
          <div className="relative h-36 bg-zinc-900 overflow-hidden">
            {!imgErr ? (
              <img
                src={MANGA_ASSETS.titleBrawl}
                alt="激闘甲子園 試合結果"
                referrerPolicy="no-referrer"
                onError={() => setImgErr(true)}
                className="w-full h-full object-cover opacity-55"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-[#151821] via-[#151821]/60 to-transparent" />
            <div className="absolute inset-x-5 bottom-4">
              <div
                className={`text-xs font-bold tracking-wide ${
                  isDraw ? 'text-zinc-300' : 'text-red-400'
                }`}
              >
                {badgeText}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl text-white mt-0.5">
                {headline}
              </h2>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">
          <p className="text-sm text-zinc-300">{subline}</p>

          <div className="grid grid-cols-2 gap-3 border-y border-zinc-800 py-3.5 font-mono-tabular">
            <div className="text-center">
              <div className="text-xs text-zinc-400">{TEAM_RIVAL.name}</div>
              <div className="text-3xl font-extrabold text-white mt-1">
                {rivalScore}
              </div>
            </div>
            <div className="text-center border-l border-zinc-800">
              <div className="text-xs text-red-400 font-bold">{TEAM_PLAYER.name}</div>
              <div className="text-3xl font-extrabold text-red-500 mt-1">
                {playerScore}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular">
            <div>
              <div className="text-xs text-zinc-400">最長HR</div>
              <div className="text-base font-bold text-amber-400 mt-0.5">
                {maxHrDistance}m
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">魔球撃破</div>
              <div className="text-base font-bold text-white mt-0.5">
                {magicHits}本
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">むちゃくちゃ</div>
              <div className="text-base font-bold text-white mt-0.5">
                {chaosEvents}回
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              もう一度戦う
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-[0.98] text-zinc-200 font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4" />
              タイトルへ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

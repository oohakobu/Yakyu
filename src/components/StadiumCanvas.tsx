import React, { useEffect, useRef, useState } from 'react';
import type {
  ActivePitch,
  ActivePitchPhase,
  BallFlightOutcome,
  ScoreCelebration,
} from '../types/game';
import { MANGA_ASSETS, PITCH_CATALOG } from '../data/gameData';
import {
  getCachedTransparentDataUrl,
  loadTransparentDataUrl,
  loadTransparentSprite,
} from '../utils/spriteLoader';

interface StadiumCanvasProps {
  isPlayerBatting: boolean;
  pitchPhase: ActivePitchPhase;
  activePitch: ActivePitch | null;
  lastOutcome: BallFlightOutcome | null;
  scoreCelebration: ScoreCelebration | null;
  balls: number;
  strikes: number;
  outs: number;
  bases: [boolean, boolean, boolean];
  swingTimestamp: number;
  windupTimestamp: number;
  stadiumCracks: number;
  onPitchProgress?: (progress: number) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface HumanSprites {
  batter: (HTMLCanvasElement | null)[];
  pitcher: (HTMLCanvasElement | null)[];
}

function drawGroundedFrame(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement | null,
  dx: number,
  dy: number,
  frameW: number,
  frameH: number,
  alpha: number
) {
  if (!sprite || sprite.width === 0 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, dx, dy, frameW, frameH);
  ctx.restore();
}

function drawBaseball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spinRad: number,
  opts?: {
    tint?: string;
    seamColor?: string;
    glowColor?: string;
    alpha?: number;
  }
) {
  if (r <= 0.5) return;
  const seamColor = opts?.seamColor ?? '#dc2626';
  const alpha = opts?.alpha ?? 1;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (opts?.glowColor) {
    ctx.shadowColor = opts.glowColor;
    ctx.shadowBlur = Math.max(8, r * 1.15);
  }

  const grad = ctx.createRadialGradient(
    x - r * 0.32,
    y - r * 0.32,
    r * 0.1,
    x,
    y,
    r
  );
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.68, opts?.tint ?? '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = Math.max(1.2, r * 0.13);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r - ctx.lineWidth * 0.5), 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(x, y);
  ctx.rotate(spinRad);

  const seamWidth = Math.max(1.0, r * 0.13);
  ctx.strokeStyle = seamColor;
  ctx.lineWidth = seamWidth;
  ctx.lineCap = 'round';

  const offset = r * 0.88;
  const seamR = r * 0.82;
  ctx.beginPath();
  ctx.arc(-offset, 0, seamR, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(offset, 0, seamR, Math.PI * 0.58, Math.PI * 1.42);
  ctx.stroke();

  if (r >= 5.2) {
    ctx.lineWidth = Math.max(0.8, r * 0.08);
    const tickAngles = [-0.85, -0.42, 0, 0.42, 0.85];
    for (const a of tickAngles) {
      const sx = -offset + Math.cos(a) * seamR;
      const sy = Math.sin(a) * seamR;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(sx - nx * r * 0.13, sy - ny * r * 0.13);
      ctx.lineTo(sx + nx * r * 0.13, sy + ny * r * 0.13);
      ctx.stroke();

      const rx = offset - Math.cos(a) * seamR;
      ctx.beginPath();
      ctx.moveTo(rx - nx * r * 0.13, sy - ny * r * 0.13);
      ctx.lineTo(rx + nx * r * 0.13, sy + ny * r * 0.13);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export const StadiumCanvas: React.FC<StadiumCanvasProps> = ({
  isPlayerBatting,
  pitchPhase,
  activePitch,
  lastOutcome,
  scoreCelebration,
  balls,
  strikes,
  outs,
  bases,
  swingTimestamp,
  windupTimestamp,
  stadiumCracks,
  onPitchProgress,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frozenProgressRef = useRef<number>(0.5);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const [umpireKoUrl, setUmpireKoUrl] = useState<string>(
    () => getCachedTransparentDataUrl(MANGA_ASSETS.umpireKoCutIn, true) ?? ''
  );
  const [umpireAngryUrl, setUmpireAngryUrl] = useState<string>(
    () => getCachedTransparentDataUrl(MANGA_ASSETS.umpireAngryCutIn, false) ?? ''
  );
  const spritesRef = useRef<HumanSprites>({
    batter: [null, null, null, null],
    pitcher: [null, null, null],
  });

  const stateRef = useRef({
    isPlayerBatting,
    pitchPhase,
    activePitch,
    lastOutcome,
    scoreCelebration,
    balls,
    strikes,
    outs,
    bases,
    swingTimestamp,
    windupTimestamp,
    stadiumCracks,
    onPitchProgress,
  });

  stateRef.current = {
    isPlayerBatting,
    pitchPhase,
    activePitch,
    lastOutcome,
    scoreCelebration,
    balls,
    strikes,
    outs,
    bases,
    swingTimestamp,
    windupTimestamp,
    stadiumCracks,
    onPitchProgress,
  };

  const particlesRef = useRef<Particle[]>([]);
  const lastOutcomeIdRef = useRef<number>(0);
  const lastScoreIdRef = useRef<number>(0);

  useEffect(() => {
    const bgImg = new Image();
    bgImg.crossOrigin = 'anonymous';
    bgImg.referrerPolicy = 'no-referrer';
    bgImg.onload = () => {
      bgImgRef.current = bgImg;
    };
    bgImg.src = MANGA_ASSETS.stadiumBg;

    let cancelled = false;
    const batterSrcs = [
      MANGA_ASSETS.batterF1,
      MANGA_ASSETS.batterF2,
      MANGA_ASSETS.batterF3,
      MANGA_ASSETS.batterF4,
    ];
    const pitcherSrcs = [
      MANGA_ASSETS.pitcherF1,
      MANGA_ASSETS.pitcherF2,
      MANGA_ASSETS.pitcherF3,
    ];

    batterSrcs.forEach((src, i) => {
      loadTransparentSprite(src, 0, true).then((c) => {
        if (!cancelled) spritesRef.current.batter[i] = c;
      });
    });

    pitcherSrcs.forEach((src, i) => {
      loadTransparentSprite(src, 0, true).then((c) => {
        if (!cancelled) spritesRef.current.pitcher[i] = c;
      });
    });

    loadTransparentDataUrl(MANGA_ASSETS.umpireKoCutIn, true).then((url) => {
      if (!cancelled) setUmpireKoUrl(url);
    });
    loadTransparentDataUrl(MANGA_ASSETS.umpireAngryCutIn, false).then((url) => {
      if (!cancelled) setUmpireAngryUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!lastOutcome || lastOutcome.timestamp === lastOutcomeIdRef.current) {
      return;
    }
    lastOutcomeIdRef.current = lastOutcome.timestamp;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || 380;
    const h = canvas.clientHeight || 420;
    const cx = w * 0.5;
    const cy = h * 0.67;

    const count = lastOutcome.isHomeRun ? 54 : lastOutcome.isChaosEvent ? 36 : 14;
    const palette = lastOutcome.isHomeRun
      ? ['#ef4444', '#f59e0b', '#fde047', '#ffffff']
      : lastOutcome.isChaosEvent
      ? ['#f97316', '#facc15', '#ef4444']
      : ['#f8fafc', '#fbbf24'];

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (lastOutcome.isHomeRun ? 4.0 : 2.2) + Math.random() * 6.5;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        life: 1,
        maxLife: 0.55 + Math.random() * 0.45,
        size: 3 + Math.random() * (lastOutcome.isHomeRun ? 6 : 4),
        color: palette[i % palette.length],
      });
    }

    if (lastOutcome.isHomeRun) {
      const standX =
        w * 0.5 +
        Math.sin((lastOutcome.targetAngleDeg * Math.PI) / 180) * w * 0.36;
      const standY = h * 0.22;
      const blastPalette = ['#fde047', '#f97316', '#dc2626', '#27272a', '#ffffff'];
      for (let i = 0; i < 64; i++) {
        const angle = -Math.PI * 0.12 - Math.random() * Math.PI * 0.76;
        const speed = 2.8 + Math.random() * 8.2;
        particlesRef.current.push({
          x: standX + (Math.random() - 0.5) * w * 0.32,
          y: standY + (Math.random() - 0.5) * 26,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.4,
          life: 1.35,
          maxLife: 0.95 + Math.random() * 0.7,
          size: 4 + Math.random() * 8,
          color: blastPalette[i % blastPalette.length],
        });
      }
    }
  }, [lastOutcome]);

  useEffect(() => {
    if (!scoreCelebration || scoreCelebration.id === lastScoreIdRef.current) {
      return;
    }
    lastScoreIdRef.current = scoreCelebration.id;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || 380;
    const h = canvas.clientHeight || 420;
    const palette = ['#fde047', '#f59e0b', '#ef4444', '#ffffff'];

    for (let i = 0; i < 65; i++) {
      const x = w * (0.15 + Math.random() * 0.7);
      const y = h * (0.25 + Math.random() * 0.25);
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 7.5;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.6,
        life: 1,
        maxLife: 0.75 + Math.random() * 0.5,
        size: 4 + Math.random() * 6,
        color: palette[i % palette.length],
      });
    }
  }, [scoreCelebration]);

  const computeBgLayout = (w: number, h: number) => {
    const bg = bgImgRef.current;
    const imgW = bg?.naturalWidth || 900;
    const imgH = bg?.naturalHeight || 1200;
    const scale = Math.max(w / imgW, (h * 1.65) / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = (w - drawW) * 0.5;
    const drawY = h - 0.885 * drawH;
    return { drawX, drawY, drawW, drawH };
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 380;
    let height = 420;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(280, rect.width);
      height = Math.max(240, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    const drawMangaSpeedLines = (
      cx: number,
      cy: number,
      alpha: number,
      color: string,
      now: number
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      const lines = 34;
      const outerR = Math.max(width, height) * 0.9;
      for (let i = 0; i < lines; i++) {
        const angle = (i / lines) * Math.PI * 2 + ((now * 0.004) % (Math.PI * 2));
        const innerR = 65 + ((i * 37) % 50);
        ctx.lineWidth = i % 3 === 0 ? 3.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
        ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    };

    const render = (now: number) => {
      const s = stateRef.current;
      const bg = bgImgRef.current;
      ctx.clearRect(0, 0, width, height);

      // 1. Stadium Background Image
      const { drawX, drawY, drawW, drawH } = computeBgLayout(width, height);
      const mapX = (u: number) => drawX + u * drawW;
      const mapY = (v: number) => drawY + v * drawH;

      if (bg && bg.complete) {
        ctx.drawImage(bg, drawX, drawY, drawW, drawH);
      } else {
        ctx.fillStyle = '#14532d';
        ctx.fillRect(0, 0, width, height);
      }

      if (s.stadiumCracks > 0) {
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < Math.min(s.stadiumCracks, 6); i++) {
          const cx = mapX(0.24 + ((i * 0.14) % 0.54));
          const cy = Math.max(height * 0.15, mapY(0.29 + (i % 2) * 0.04));
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - 12, cy - 10);
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + 14, cy - 7);
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - 5, cy + 12);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Ground coordinates aligned to zoomed stadium view
      const moundX = mapX(0.5);
      const moundY = mapY(0.608);
      const homeX = mapX(0.5);
      const homeY = Math.min(height - 34, mapY(0.825));

      // Batter dimensions computed early so the chalk batter's boxes strictly contain all swing frames
      const bFrames = spritesRef.current.batter;
      const bSample = bFrames[0] || bFrames[1] || bFrames[2] || bFrames[3];
      const bAspect = bSample && bSample.height > 0 ? bSample.width / bSample.height : 0.75;
      const bFrameH = Math.min(height * 0.58, width * 0.7);
      const bFrameW = bFrameH * bAspect;

      // Clean dirt patch over tiny original chalk lines, then draw wide crisp perspective batter's boxes
      ctx.save();
      const dirtPatch = ctx.createRadialGradient(
        homeX,
        homeY - bFrameH * 0.02,
        bFrameW * 0.25,
        homeX,
        homeY - bFrameH * 0.02,
        bFrameW * 1.15
      );
      dirtPatch.addColorStop(0, '#6a4932');
      dirtPatch.addColorStop(0.62, '#5e402b');
      dirtPatch.addColorStop(1, 'rgba(94, 64, 43, 0)');
      ctx.fillStyle = dirtPatch;
      ctx.beginPath();
      ctx.ellipse(
        homeX,
        homeY - bFrameH * 0.02,
        bFrameW * 1.15,
        bFrameH * 0.23,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      const plateHalfW = Math.max(13, bFrameW * 0.075);
      const plateGap = Math.max(9, bFrameW * 0.055);
      const innerDist = plateHalfW + plateGap;
      const outerDist = innerDist + bFrameW * 0.7;
      const boxTopY = homeY - bFrameH * 0.145;
      const boxBotY = homeY + bFrameH * 0.072;
      const slantTop = bFrameW * 0.045;
      const slantBot = bFrameW * 0.025;

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = Math.max(2.6, bFrameW * 0.014);
      ctx.lineJoin = 'round';

      // Left Batter's Box
      ctx.beginPath();
      ctx.moveTo(homeX - outerDist + slantTop, boxTopY);
      ctx.lineTo(homeX - innerDist + slantTop * 0.25, boxTopY);
      ctx.lineTo(homeX - innerDist - slantBot * 0.25, boxBotY);
      ctx.lineTo(homeX - outerDist - slantBot, boxBotY);
      ctx.closePath();
      ctx.stroke();

      // Right Batter's Box
      ctx.beginPath();
      ctx.moveTo(homeX + innerDist - slantTop * 0.25, boxTopY);
      ctx.lineTo(homeX + outerDist - slantTop, boxTopY);
      ctx.lineTo(homeX + outerDist + slantBot, boxBotY);
      ctx.lineTo(homeX + innerDist + slantBot * 0.25, boxBotY);
      ctx.closePath();
      ctx.stroke();

      // Catcher's Box lines behind home plate
      ctx.beginPath();
      ctx.moveTo(homeX - innerDist - slantBot * 0.25, boxBotY);
      ctx.lineTo(homeX - innerDist - slantBot * 0.5, height + 6);
      ctx.moveTo(homeX + innerDist + slantBot * 0.25, boxBotY);
      ctx.lineTo(homeX + innerDist + slantBot * 0.5, height + 6);
      ctx.stroke();

      // Home Plate Pentagon
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(homeX - plateHalfW, homeY - plateHalfW * 0.55);
      ctx.lineTo(homeX + plateHalfW, homeY - plateHalfW * 0.55);
      ctx.lineTo(homeX + plateHalfW * 0.92, homeY + plateHalfW * 0.12);
      ctx.lineTo(homeX, homeY + plateHalfW * 0.65);
      ctx.lineTo(homeX - plateHalfW * 0.92, homeY + plateHalfW * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const zoneW = Math.min(116, Math.max(78, width * 0.24));
      const zoneH = Math.min(116, Math.max(82, height * 0.21));
      const zoneCX = homeX;
      const zoneCY = homeY - bFrameH * 0.54;
      const zoneLeft = zoneCX - zoneW * 0.5;
      const zoneTop = zoneCY - zoneH * 0.5;

      // 2. Bottom-Right Combined B/S/O Numbers + Dots & Base Runner Diamond
      const panelW = 178;
      const panelH = 78;
      const panelX = width - panelW - 10;
      const panelY = height - panelH - 10;

      ctx.save();
      ctx.fillStyle = 'rgba(12, 16, 26, 0.88)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(panelX, panelY, panelW, panelH, 10);
      ctx.fill();
      ctx.stroke();

      // B / S / O numeric counts + indicator dots on the left of the diamond
      const bsoRows: {
        label: string;
        count: number;
        maxDots: number;
        activeColor: string;
      }[] = [
        { label: 'B', count: s.balls, maxDots: 3, activeColor: '#22c55e' },
        { label: 'S', count: s.strikes, maxDots: 2, activeColor: '#facc15' },
        { label: 'O', count: s.outs, maxDots: 2, activeColor: '#ef4444' },
      ];

      bsoRows.forEach((row, idx) => {
        const ry = panelY + 17 + idx * 22;
        const labelX = panelX + 12;
        const numX = panelX + 27;
        const dotsStartX = panelX + 43;

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '800 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(row.label, labelX, ry);

        ctx.fillStyle = row.count > 0 ? row.activeColor : '#94a3b8';
        ctx.font = '800 13px "JetBrains Mono", monospace';
        ctx.fillText(String(row.count), numX, ry);

        for (let d = 0; d < row.maxDots; d++) {
          const dotX = dotsStartX + d * 13;
          const isOn = d < row.count;
          ctx.beginPath();
          ctx.arc(dotX, ry - 0.5, 4.3, 0, Math.PI * 2);
          ctx.fillStyle = isOn ? row.activeColor : '#1e293b';
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = isOn ? 'rgba(255,255,255,0.65)' : '#475569';
          ctx.stroke();
        }
      });

      // Vertical divider
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(panelX + 96, panelY + 10);
      ctx.lineTo(panelX + 96, panelY + panelH - 10);
      ctx.stroke();

      // Base runner diamond directly to the right of B/S/O
      const miniX = panelX + 137;
      const miniY = panelY + panelH * 0.52;
      const diamondR = 20;

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(miniX, miniY + diamondR);
      ctx.lineTo(miniX + diamondR, miniY);
      ctx.lineTo(miniX, miniY - diamondR);
      ctx.lineTo(miniX - diamondR, miniY);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(miniX, miniY + diamondR, 3.1, 0, Math.PI * 2);
      ctx.fill();

      const miniBases: { pos: [number, number]; label: string }[] = [
        { pos: [miniX + diamondR, miniY], label: '1' },
        { pos: [miniX, miniY - diamondR], label: '2' },
        { pos: [miniX - diamondR, miniY], label: '3' },
      ];

      miniBases.forEach(({ pos: [bx, by], label }, i) => {
        const occupied = s.bases[i];
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = occupied ? '#f59e0b' : '#1e293b';
        ctx.strokeStyle = occupied ? '#fef08a' : '#64748b';
        ctx.lineWidth = occupied ? 2 : 1.2;
        const size = occupied ? 13 : 10;
        ctx.fillRect(-size * 0.5, -size * 0.5, size, size);
        ctx.strokeRect(-size * 0.5, -size * 0.5, size, size);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = occupied ? '#09090b' : '#94a3b8';
        ctx.font = '800 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx, by + 0.5);
        ctx.restore();
      });
      ctx.restore();

      // 3. Normal Human Pitcher Planted on Mound Dirt
      const pFrames = spritesRef.current.pitcher;
      const pSample = pFrames[0] || pFrames[1] || pFrames[2];
      const pAspect = pSample && pSample.height > 0 ? pSample.width / pSample.height : 0.75;
      const pFrameH = drawH * 0.155;
      const pFrameW = pFrameH * pAspect;
      const pDrawX = moundX - pFrameW * 0.5;
      const pDrawY = moundY - pFrameH * 0.965;

      // Grounded mound shadow under pitcher's cleats
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(moundX, moundY, pFrameW * 0.25, pFrameH * 0.032, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const windupTotalMs = 920;
      const windupAge = now - s.windupTimestamp;
      const windupProgress =
        s.pitchPhase !== 'CUT_IN_PAUSE' && windupAge >= 0 && windupAge < windupTotalMs
          ? windupAge / windupTotalMs
          : null;

      if (windupProgress === null) {
        drawGroundedFrame(ctx, pFrames[0], pDrawX, pDrawY, pFrameW, pFrameH, 1);
      } else if (windupProgress < 0.34) {
        const k = windupProgress / 0.34;
        drawGroundedFrame(ctx, pFrames[0], pDrawX, pDrawY, pFrameW, pFrameH, 1 - k);
        drawGroundedFrame(ctx, pFrames[1], pDrawX, pDrawY, pFrameW, pFrameH, k);
      } else if (windupProgress < 0.66) {
        const k = (windupProgress - 0.34) / 0.32;
        drawGroundedFrame(ctx, pFrames[1], pDrawX, pDrawY, pFrameW, pFrameH, 1 - k);
        drawGroundedFrame(ctx, pFrames[2], pDrawX, pDrawY, pFrameW, pFrameH, k);
      } else if (windupProgress < 0.84) {
        drawGroundedFrame(ctx, pFrames[2], pDrawX, pDrawY, pFrameW, pFrameH, 1);
      } else {
        const k = (windupProgress - 0.84) / 0.16;
        drawGroundedFrame(ctx, pFrames[2], pDrawX, pDrawY, pFrameW, pFrameH, 1 - k);
        drawGroundedFrame(ctx, pFrames[0], pDrawX, pDrawY, pFrameW, pFrameH, k);
      }

      // 4. Translucent Strike Zone Box
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(zoneLeft, zoneTop, zoneW, zoneH);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(zoneLeft, zoneTop, zoneW, zoneH);
      ctx.restore();

      // 5. Active Pitch Ball Physics
      const activePitch = s.activePitch;
      let pitchProgress = 0;

      if (
        (s.pitchPhase === 'IN_FLIGHT' || s.pitchPhase === 'CUT_IN_PAUSE') &&
        activePitch
      ) {
        if (s.pitchPhase === 'IN_FLIGHT') {
          pitchProgress = Math.min(
            1.15,
            (now - activePitch.startTime) / activePitch.durationMs
          );
          frozenProgressRef.current = pitchProgress;
          if (s.onPitchProgress) {
            s.onPitchProgress(pitchProgress);
          }
        } else {
          pitchProgress = frozenProgressRef.current;
        }

        const pitchDef = PITCH_CATALOG[activePitch.type];
        const t = Math.max(0, Math.min(1.05, pitchProgress));

        if (pitchDef.isMagic && s.pitchPhase === 'IN_FLIGHT') {
          drawMangaSpeedLines(
            moundX,
            moundY - pFrameH * 0.5,
            0.18,
            pitchDef.accentColor,
            now
          );
        }

        const destX = zoneCX + activePitch.targetX * (zoneW * 0.44);
        const destY = zoneCY + activePitch.targetY * (zoneH * 0.44);

        ctx.save();
        ctx.strokeStyle = activePitch.isDeadBallPitch ? '#ef4444' : '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(destX, destY, 11, 0, Math.PI * 2);
        ctx.stroke();

        if (activePitch.isDeadBallPitch) {
          ctx.fillStyle = '#ef4444';
          ctx.font = '900 11px "Noto Sans JP", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('危険球!!', destX, destY - 15);
        }
        ctx.restore();

        const startX = moundX - pFrameW * 0.1;
        const startY = moundY - pFrameH * 0.62;
        const baseBallX = startX + (destX - startX) * t;
        const baseBallY =
          startY + (destY - startY) * t - Math.sin(Math.min(1, t) * Math.PI) * 16;
        const baseRadius = 4.5 + t * 11;
        const ballSpin = (now * 0.018) % (Math.PI * 2);

        if (activePitch.type === 'CLONE_5') {
          const spread = Math.sin(Math.min(1, t) * Math.PI) * 60;
          for (let i = 0; i < 5; i++) {
            const offsetIdx = i - 2;
            const cx =
              baseBallX + offsetIdx * (spread * 0.45) * (1 - Math.max(0, t - 0.85) * 3);
            const cy = baseBallY + Math.abs(offsetIdx) * 6;
            const isReal = i === activePitch.realCloneIndex;

            drawBaseball(ctx, cx, cy, baseRadius * (isReal ? 1.05 : 0.92), ballSpin + i * 0.6, {
              glowColor: isReal ? '#fde047' : '#f59e0b',
              alpha: isReal ? 0.98 : 0.58,
            });
          }
        } else if (activePitch.type === 'WARP_THUNDER') {
          const isWarping = t > 0.36 && t < 0.72;
          if (isWarping) {
            ctx.save();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(startX + (destX - startX) * 0.36, startY + (destY - startY) * 0.36);
            ctx.lineTo(destX + (Math.random() - 0.5) * 36, (startY + destY) * 0.55);
            ctx.lineTo(destX + (Math.random() - 0.5) * 18, destY - 24);
            ctx.stroke();
            ctx.restore();
          } else {
            drawBaseball(ctx, baseBallX, baseBallY, baseRadius * 1.12, ballSpin, {
              glowColor: '#fde047',
            });
          }
        } else if (activePitch.type === 'MOLE_DIG') {
          const isUnderground = t > 0.22 && t < 0.78;
          if (isUnderground) {
            const moleX =
              baseBallX + Math.sin(t * 28) * 18 * activePitch.breakDirection;
            const moleY = startY + (destY - startY) * t + 8;
            ctx.save();
            ctx.fillStyle = '#9a3412';
            for (let k = 0; k < 5; k++) {
              ctx.beginPath();
              ctx.arc(
                moleX + (Math.random() - 0.5) * 18,
                moleY - Math.random() * 12,
                2.5 + Math.random() * 3.5,
                0,
                Math.PI * 2
              );
              ctx.fill();
            }
            ctx.restore();
            drawBaseball(ctx, moleX, moleY - 3, baseRadius * 0.85, ballSpin, {
              tint: '#fde68a',
              alpha: 0.75,
            });
          } else {
            drawBaseball(ctx, baseBallX, baseBallY, baseRadius * 1.08, ballSpin, {
              glowColor: '#fb923c',
            });
          }
        } else if (activePitch.type === 'METEOR_IRON') {
          const giantRadius = baseRadius * (1.3 + t * 1.35);
          ctx.save();
          const fireGrad = ctx.createRadialGradient(
            baseBallX,
            baseBallY,
            giantRadius * 0.4,
            baseBallX,
            baseBallY,
            giantRadius * 1.65
          );
          fireGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
          fireGrad.addColorStop(0.5, 'rgba(220, 38, 38, 0.85)');
          fireGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          ctx.fillStyle = fireGrad;
          ctx.beginPath();
          ctx.arc(baseBallX, baseBallY, giantRadius * 1.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          drawBaseball(ctx, baseBallX, baseBallY, giantRadius, ballSpin, {
            tint: '#fed7aa',
            seamColor: '#b91c1c',
            glowColor: '#f59e0b',
          });
        } else {
          const curveOffset =
            activePitch.type === 'SLIDER'
              ? Math.pow(t, 2.1) *
                42 *
                activePitch.breakDirection *
                (1 - Math.max(0, t - 0.88) * 5)
              : 0;
          const bx = baseBallX + curveOffset;
          drawBaseball(ctx, bx, baseBallY, baseRadius, ballSpin, {
            glowColor: activePitch.isDeadBallPitch
              ? '#ef4444'
              : activePitch.type === 'SLIDER'
              ? '#38bdf8'
              : undefined,
          });
        }
      }

      // 6. Normal Human Batter Planted 100% Inside the Left Batter's Box
      const bDrawX = homeX - 0.9 * bFrameW;
      const bDrawY = homeY - 0.945 * bFrameH;

      // Grounded cleat shadows inside the batter's box dirt
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(
        bDrawX + bFrameW * 0.26,
        bDrawY + bFrameH * 0.91,
        bFrameW * 0.1,
        bFrameH * 0.02,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        bDrawX + bFrameW * 0.56,
        bDrawY + bFrameH * 0.97,
        bFrameW * 0.11,
        bFrameH * 0.022,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      const swingTotalMs = 1120;
      const swingAge = now - s.swingTimestamp;
      const swingProgress =
        s.pitchPhase !== 'CUT_IN_PAUSE' && swingAge >= 0 && swingAge < swingTotalMs
          ? swingAge / swingTotalMs
          : null;

      if (swingProgress === null) {
        const breathe =
          s.pitchPhase === 'CUT_IN_PAUSE' ? 0 : Math.sin(now * 0.0038) * 0.006;
        const idleH = bFrameH * (1 + breathe);
        const idleW = bFrameW * (1 + breathe * 0.5);
        const idleX = homeX - 0.9 * idleW;
        const idleY = homeY - 0.945 * idleH;
        drawGroundedFrame(ctx, bFrames[0], idleX, idleY, idleW, idleH, 1);
      } else {
        if (swingProgress < 0.22) {
          const k = swingProgress / 0.22;
          drawGroundedFrame(ctx, bFrames[0], bDrawX, bDrawY, bFrameW, bFrameH, 1 - k);
          drawGroundedFrame(ctx, bFrames[1], bDrawX, bDrawY, bFrameW, bFrameH, k);
        } else if (swingProgress < 0.45) {
          const k = (swingProgress - 0.22) / 0.23;
          drawGroundedFrame(ctx, bFrames[1], bDrawX, bDrawY, bFrameW, bFrameH, 1 - k);
          drawGroundedFrame(ctx, bFrames[2], bDrawX, bDrawY, bFrameW, bFrameH, k);
        } else if (swingProgress < 0.68) {
          const k = (swingProgress - 0.45) / 0.23;
          drawGroundedFrame(ctx, bFrames[2], bDrawX, bDrawY, bFrameW, bFrameH, 1 - k);
          drawGroundedFrame(ctx, bFrames[3], bDrawX, bDrawY, bFrameW, bFrameH, k);
        } else if (swingProgress < 0.84) {
          drawGroundedFrame(ctx, bFrames[3], bDrawX, bDrawY, bFrameW, bFrameH, 1);
        } else {
          const k = (swingProgress - 0.84) / 0.16;
          drawGroundedFrame(ctx, bFrames[3], bDrawX, bDrawY, bFrameW, bFrameH, 1 - k);
          drawGroundedFrame(ctx, bFrames[0], bDrawX, bDrawY, bFrameW, bFrameH, k);
        }

        // Crisp bat-whip motion trail across the strike zone at peak contact
        if (swingProgress >= 0.25 && swingProgress <= 0.58) {
          const arcAlpha =
            Math.sin(((swingProgress - 0.25) / 0.33) * Math.PI) * 0.62;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.globalAlpha = arcAlpha;
          ctx.beginPath();
          ctx.arc(
            zoneCX - zoneW * 0.12,
            zoneCY + zoneH * 0.05,
            zoneW * 0.86,
            -0.75,
            0.55
          );
          ctx.stroke();

          ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(
            zoneCX - zoneW * 0.12,
            zoneCY + zoneH * 0.05,
            zoneW * 0.72,
            -0.65,
            0.45
          );
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. Ball In Play & Katakana SFX
      if (s.pitchPhase === 'BALL_IN_PLAY' && s.lastOutcome) {
        const elapsed = Math.max(0, now - s.lastOutcome.timestamp);
        const progress = Math.min(1, elapsed / 1050);

        if (s.lastOutcome.isHomeRun || s.lastOutcome.isChaosEvent) {
          drawMangaSpeedLines(
            zoneCX,
            zoneCY,
            0.32 * (1 - progress * 0.5),
            s.lastOutcome.isHomeRun ? '#f59e0b' : '#ef4444',
            now
          );
        }

        if (
          s.lastOutcome.result !== 'STRIKE_SWING' &&
          s.lastOutcome.result !== 'STRIKE_LOOK' &&
          s.lastOutcome.result !== 'BALL' &&
          s.lastOutcome.result !== 'WALK' &&
          s.lastOutcome.result !== 'UMP_POINT' &&
          s.lastOutcome.result !== 'UMP_EJECTED' &&
          s.lastOutcome.result !== 'DEAD_BALL'
        ) {
          const hrStandY = Math.max(height * 0.16, Math.min(height * 0.32, mapY(0.31)));
          const hrStandX =
            width * 0.5 +
            Math.sin((s.lastOutcome.targetAngleDeg * Math.PI) / 180) * width * 0.38;

          if (s.lastOutcome.isHomeRun) {
            const flyT = Math.min(1, elapsed / 380);
            if (flyT < 1) {
              const hitX = zoneCX + (hrStandX - zoneCX) * flyT;
              const hitY =
                zoneCY +
                (hrStandY - zoneCY) * flyT -
                Math.sin(flyT * Math.PI) * 75;
              const ballR = Math.max(4, 12 * (1 - flyT * 0.65));

              ctx.save();
              ctx.strokeStyle = '#f59e0b';
              ctx.lineWidth = ballR * 0.95;
              ctx.globalAlpha = 0.65;
              ctx.beginPath();
              ctx.moveTo(zoneCX, zoneCY);
              ctx.lineTo(hitX, hitY);
              ctx.stroke();
              ctx.restore();

              drawBaseball(ctx, hitX, hitY, ballR, (now * 0.028) % (Math.PI * 2), {
                glowColor: '#f59e0b',
              });
            }

            // Outfield Bleachers Explosion!
            if (elapsed >= 320) {
              const expElapsed = elapsed - 320;
              const blasts = [
                { x: hrStandX, y: hrStandY, delay: 0, maxR: Math.min(width, height) * 0.22 },
                {
                  x: Math.max(width * 0.14, hrStandX - width * 0.19),
                  y: hrStandY + 8,
                  delay: 140,
                  maxR: Math.min(width, height) * 0.16,
                },
                {
                  x: Math.min(width * 0.86, hrStandX + width * 0.19),
                  y: hrStandY + 6,
                  delay: 260,
                  maxR: Math.min(width, height) * 0.17,
                },
              ];

              // Impact flash across the outfield stands
              if (expElapsed < 210) {
                const flashA = (1 - expElapsed / 210) * 0.48;
                ctx.save();
                ctx.fillStyle = `rgba(254, 240, 138, ${flashA})`;
                ctx.fillRect(0, 0, width, hrStandY + 75);
                ctx.restore();
              }

              blasts.forEach((b, bIdx) => {
                const localT = expElapsed - b.delay;
                if (localT < 0 || localT > 1950) return;
                const p = localT / 1950;
                const burstScale = Math.min(1, localT / 220);
                const fadeAlpha = p > 0.62 ? Math.max(0, 1 - (p - 0.62) / 0.38) : 1;
                const curR = b.maxR * (0.45 + burstScale * 0.65);

                ctx.save();
                ctx.globalAlpha = fadeAlpha;

                // Expanding shockwave ring
                if (localT < 680) {
                  const ringP = localT / 680;
                  ctx.strokeStyle = '#fde047';
                  ctx.lineWidth = Math.max(1.5, 6 * (1 - ringP));
                  ctx.globalAlpha = fadeAlpha * (1 - ringP) * 0.9;
                  ctx.beginPath();
                  ctx.arc(b.x, b.y, b.maxR * (0.4 + ringP * 1.45), 0, Math.PI * 2);
                  ctx.stroke();
                  ctx.globalAlpha = fadeAlpha;
                }

                // Jagged manga blast starburst
                const spikes = 14;
                ctx.beginPath();
                for (let k = 0; k < spikes * 2; k++) {
                  const ang = (k / (spikes * 2)) * Math.PI * 2 + bIdx * 0.4;
                  const rad = k % 2 === 0 ? curR * 1.25 : curR * 0.58;
                  const px = b.x + Math.cos(ang) * rad;
                  const py = b.y + Math.sin(ang) * rad * 0.85;
                  if (k === 0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fillStyle = '#dc2626';
                ctx.fill();
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = '#09090b';
                ctx.stroke();

                // Billowing dark smoke & roaring inner fireball
                const smokeLift = p * 38;
                const smokeClusters = [
                  { dx: -curR * 0.42, dy: -smokeLift - curR * 0.2, r: curR * 0.48, c: '#27272a' },
                  { dx: curR * 0.38, dy: -smokeLift - curR * 0.16, r: curR * 0.44, c: '#3f3f46' },
                  { dx: 0, dy: -smokeLift * 1.15 - curR * 0.36, r: curR * 0.54, c: '#18181b' },
                  { dx: -curR * 0.18, dy: -curR * 0.08, r: curR * 0.56, c: '#f97316' },
                  { dx: curR * 0.2, dy: -curR * 0.05, r: curR * 0.5, c: '#fb923c' },
                  { dx: 0, dy: 0, r: curR * 0.42, c: '#fde047' },
                ];
                smokeClusters.forEach((sc) => {
                  ctx.fillStyle = sc.c;
                  ctx.beginPath();
                  ctx.arc(b.x + sc.dx, b.y + sc.dy, sc.r, 0, Math.PI * 2);
                  ctx.fill();
                });

                ctx.restore();
              });
            }
          } else {
            const rad = ((s.lastOutcome.targetAngleDeg - 90) * Math.PI) / 180;
            const travel = height * 0.48 * progress;
            const hitX = zoneCX + Math.cos(rad) * travel;
            const hitY =
              zoneCY +
              Math.sin(rad) * travel -
              Math.sin(progress * Math.PI) * 42;
            const ballR = Math.max(3, 12 * (1 - progress * 0.72));

            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = ballR * 0.95;
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.moveTo(zoneCX, zoneCY);
            ctx.lineTo(hitX, hitY);
            ctx.stroke();
            ctx.restore();

            drawBaseball(ctx, hitX, hitY, ballR, (now * 0.024) % (Math.PI * 2));
          }
        }

        if (elapsed < 2000) {
          const popScale = elapsed < 160 ? 1.45 - (elapsed / 160) * 0.45 : 1;
          const alpha = elapsed > 1650 ? Math.max(0, 1 - (elapsed - 1650) / 350) : 1;
          ctx.save();
          ctx.translate(width * 0.5, height * 0.36);
          ctx.rotate(-0.08);
          ctx.scale(popScale, popScale);
          ctx.globalAlpha = alpha;
          ctx.font = `900 ${Math.min(38, Math.floor(width * 0.095))}px "Dela Gothic One", "Noto Sans JP", sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#09090b';
          ctx.strokeText(s.lastOutcome.sfxText, 0, 0);
          ctx.fillStyle = s.lastOutcome.isHomeRun
            ? '#fde047'
            : s.lastOutcome.isChaosEvent
            ? '#fb923c'
            : '#f8fafc';
          ctx.fillText(s.lastOutcome.sfxText, 0, 0);
          ctx.restore();
        }
      }

      // 8. Speed lines when a point is scored
      if (s.scoreCelebration) {
        drawMangaSpeedLines(width * 0.5, height * 0.42, 0.28, '#fde047', now);
      }

      // 9. Particles
      const activeParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.life -= 0.022 / p.maxLife;
        if (p.life > 0) {
          activeParticles.push(p);
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          ctx.restore();
        }
      }
      particlesRef.current = activeParticles;

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d0f14] select-none ${
        (lastOutcome && (lastOutcome.isHomeRun || lastOutcome.isChaosEvent)) || scoreCelebration
          ? 'animate-impact-shake'
          : ''
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Play Result Banner (Larger & Longer Readability) */}
      {pitchPhase === 'BALL_IN_PLAY' && lastOutcome && (
        <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-center">
          <div
            key={lastOutcome.timestamp}
            className={`animate-banner-slam px-5 py-3 rounded-2xl border-2 text-center shadow-2xl max-w-md ${
              lastOutcome.isHomeRun
                ? 'bg-red-600/95 border-amber-300 text-white'
                : lastOutcome.isChaosEvent
                ? 'bg-amber-500/95 border-zinc-950 text-zinc-950'
                : 'bg-zinc-950/95 border-zinc-600 text-slate-100'
            }`}
          >
            <div className="font-display text-xl sm:text-2xl tracking-tight leading-tight">
              {lastOutcome.bannerTitle}
            </div>
            {lastOutcome.bannerSub && (
              <div className="text-xs sm:text-sm font-bold opacity-95 mt-1">
                {lastOutcome.bannerSub}
              </div>
            )}
            {lastOutcome.result === 'UMP_POINT' && umpireKoUrl && (
              <div className="mt-2 flex justify-center">
                <img
                  src={umpireKoUrl}
                  alt="倒れた審判"
                  referrerPolicy="no-referrer"
                  className="h-32 sm:h-40 object-contain"
                />
              </div>
            )}
            {lastOutcome.result === 'UMP_EJECTED' && umpireAngryUrl && (
              <div className="mt-2 flex justify-center">
                <img
                  src={umpireAngryUrl}
                  alt="怒っている審判"
                  referrerPolicy="no-referrer"
                  className="h-32 sm:h-40 object-contain"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unmistakable Score Celebration Effect */}
      {scoreCelebration && (
        <div
          key={scoreCelebration.id}
          className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 flex justify-center z-20"
        >
          <div
            className={`animate-banner-slam px-6 py-3 rounded-2xl border-2 text-center shadow-[0_10px_35px_rgba(0,0,0,0.85)] ${
              scoreCelebration.team === 'PLAYER'
                ? 'bg-gradient-to-r from-red-600 via-amber-500 to-red-600 border-amber-200 text-white'
                : 'bg-zinc-900/95 border-red-500 text-red-200'
            }`}
          >
            <div className="font-display text-3xl sm:text-5xl tracking-wider drop-shadow-[0_3px_0_#000]">
              +{scoreCelebration.runs}点!!
            </div>
            <div className="font-display text-sm sm:text-base text-amber-100 drop-shadow-[0_2px_0_#000] mt-0.5">
              {scoreCelebration.label}
            </div>
          </div>
        </div>
      )}

      {(pitchPhase === 'IN_FLIGHT' || pitchPhase === 'CUT_IN_PAUSE') && activePitch && (
        <div className="pointer-events-none absolute top-3 right-3 text-right">
          <div className="font-mono-tabular text-xl sm:text-2xl font-extrabold text-amber-400 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            {activePitch.speedKmh} <span className="text-xs">km/h</span>
          </div>
          <div className="text-xs font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
            {PITCH_CATALOG[activePitch.type].name}
          </div>
        </div>
      )}
    </div>
  );
};

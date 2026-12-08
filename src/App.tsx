import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Gavel, Swords, Target } from 'lucide-react';
import type {
  ActivePitch,
  ActivePitchPhase,
  AttackCutInState,
  BallFlightOutcome,
  BatCommandId,
  BrawlCommandId,
  BrawlOutcomeKind,
  BrawlState,
  GameScreen,
  HalfInning,
  PitchTypeId,
  PlayerStats,
  ScoreCelebration,
  TimingActionState,
  TimingGrade,
} from './types/game';
import {
  DEFAULT_PLAYER_STATS,
  getDestructionPlace,
  getFaceImage,
  MAGIC_PITCH_IDS,
  MANGA_ASSETS,
  MAX_INNINGS,
  MERCY_RULE_SCORE,
  PITCH_CATALOG,
  TEAM_PLAYER,
  TEAM_RIVAL,
} from './data/gameData';
import { soundEngine } from './utils/sound';
import { preloadTransparentDataUrls } from './utils/spriteLoader';
import { StadiumCanvas } from './components/StadiumCanvas';
import { ScoreboardHud } from './components/ScoreboardHud';
import { TitleScreen } from './components/TitleScreen';
import { StatSetupScreen } from './components/StatSetupScreen';
import { AttackCutInOverlay } from './components/AttackCutInOverlay';
import { BrawlOverlay } from './components/BrawlOverlay';
import { ResultModal } from './components/ResultModal';
import { TimingGaugeBar } from './components/TimingGaugeBar';

const PITCH_LIST: PitchTypeId[] = [
  'FASTBALL',
  'SLIDER',
  'CLONE_5',
  'WARP_THUNDER',
  'MOLE_DIG',
  'METEOR_IRON',
  'BEANBALL',
];

function advanceRunners(
  bases: [boolean, boolean, boolean],
  advanceCount: number
): { nextBases: [boolean, boolean, boolean]; runs: number } {
  if (advanceCount >= 4) {
    const runnersOn = bases.filter(Boolean).length;
    return { nextBases: [false, false, false], runs: runnersOn + 1 };
  }

  let runs = 0;
  const next: [boolean, boolean, boolean] = [false, false, false];

  for (let i = 2; i >= 0; i--) {
    if (bases[i]) {
      const dest = i + advanceCount;
      if (dest >= 3) {
        runs += 1;
      } else {
        next[dest] = true;
      }
    }
  }

  if (advanceCount >= 1 && advanceCount <= 3) {
    next[advanceCount - 1] = true;
  }

  return { nextBases: next, runs };
}

function advanceRunnersOnWalk(bases: [boolean, boolean, boolean]): {
  nextBases: [boolean, boolean, boolean];
  runs: number;
} {
  if (!bases[0]) {
    return { nextBases: [true, bases[1], bases[2]], runs: 0 };
  }
  if (!bases[1]) {
    return { nextBases: [true, true, bases[2]], runs: 0 };
  }
  if (!bases[2]) {
    return { nextBases: [true, true, true], runs: 0 };
  }
  return { nextBases: [true, true, true], runs: 1 };
}

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('TITLE_MENU');
  const [playerStats, setPlayerStats] = useState<PlayerStats>(DEFAULT_PLAYER_STATS);

  // Match State (in-memory only, no saving)
  const [inning, setInning] = useState(1);
  const [halfInning, setHalfInning] = useState<HalfInning>('TOP'); // TOP = Player Bats, BOTTOM = Rival Bats
  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [balls, setBalls] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [outs, setOuts] = useState(0);
  const [bases, setBases] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [spirit, setSpirit] = useState(60);

  // Command / Pitch Active State
  const [pitchPhase, setPitchPhase] = useState<ActivePitchPhase>('IDLE');
  const [activePitch, setActivePitch] = useState<ActivePitch | null>(null);
  const [swingTimestamp, setSwingTimestamp] = useState(0);
  const [windupTimestamp, setWindupTimestamp] = useState(0);
  const [lastOutcome, setLastOutcome] = useState<BallFlightOutcome | null>(null);
  const [scoreCelebration, setScoreCelebration] = useState<ScoreCelebration | null>(null);
  const [pitchAnnouncement, setPitchAnnouncement] = useState<string>('');
  const [stadiumCracks, setStadiumCracks] = useState(0);

  // Attack Cut-In & Dead-Ball Brawl State
  const [attackCutIn, setAttackCutIn] = useState<AttackCutInState | null>(null);
  const [brawl, setBrawl] = useState<BrawlState | null>(null);
  const [timingAction, setTimingAction] = useState<TimingActionState | null>(null);

  // Match Stats (for Game Over summary only)
  const [maxHrDistance, setMaxHrDistance] = useState(0);
  const [magicHits, setMagicHits] = useState(0);
  const [chaosEvents, setChaosEvents] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const timersRef = useRef<number[]>([]);
  const scoreTimerRef = useRef<number | null>(null);
  const pendingCutInActionRef = useRef<(() => void) | null>(null);
  const pendingSwingRef = useRef<{
    cmd: 'POWER_SWING' | 'MEET_SWING';
    pitch: ActivePitch;
    justHalfWidthPct: number;
    goodHalfWidthPct: number;
    sweepStartTime: number;
    sweepDurationMs: number;
    resolved: boolean;
  } | null>(null);

  const stateSnapshotRef = useRef({
    screen,
    playerStats,
    inning,
    halfInning,
    playerScore,
    rivalScore,
    balls,
    strikes,
    outs,
    bases,
    spirit,
    pitchPhase,
  });

  stateSnapshotRef.current = {
    screen,
    playerStats,
    inning,
    halfInning,
    playerScore,
    rivalScore,
    balls,
    strikes,
    outs,
    bases,
    spirit,
    pitchPhase,
  };

  const isPlayerBatting = halfInning === 'TOP';

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const clearScoreTimer = useCallback(() => {
    if (scoreTimerRef.current !== null) {
      window.clearTimeout(scoreTimerRef.current);
      scoreTimerRef.current = null;
    }
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const triggerScoreCelebration = useCallback(
    (team: 'PLAYER' | 'RIVAL', runs: number, label: string) => {
      if (runs <= 0) return;
      clearScoreTimer();
      soundEngine.playScorePoint(runs);
      setScoreCelebration({
        id: Date.now() + Math.random(),
        team,
        runs,
        label,
      });
      scoreTimerRef.current = window.setTimeout(() => {
        setScoreCelebration(null);
        scoreTimerRef.current = null;
      }, 1750);
    },
    [clearScoreTimer]
  );

  const finishMatch = useCallback(
    (overridePlayerScore?: number, overrideRivalScore?: number) => {
      clearAllTimers();
      clearScoreTimer();
      pendingCutInActionRef.current = null;
      pendingSwingRef.current = null;
      setTimingAction(null);
      setPitchPhase('IDLE');
      setActivePitch(null);
      setBrawl(null);
      setAttackCutIn(null);
      setScoreCelebration(null);
      setScreen('GAME_OVER');

      const cur = stateSnapshotRef.current;
      const finalPlayer = overridePlayerScore ?? cur.playerScore;
      const finalRival = overrideRivalScore ?? cur.rivalScore;
      soundEngine.playFanfare(finalPlayer > finalRival);
    },
    [clearAllTimers, clearScoreTimer]
  );

  const continueAfterPlay = useCallback(
    (nextOuts: number, nextPlayerScore: number, nextRivalScore: number) => {
      const cur = stateSnapshotRef.current;
      if (cur.screen !== 'PLAYING') return;

      setActivePitch(null);
      setPitchPhase('IDLE');

      if (
        nextPlayerScore >= MERCY_RULE_SCORE ||
        nextRivalScore >= MERCY_RULE_SCORE
      ) {
        finishMatch(nextPlayerScore, nextRivalScore);
        return;
      }

      if (
        cur.inning >= MAX_INNINGS &&
        cur.halfInning === 'BOTTOM' &&
        nextRivalScore > nextPlayerScore
      ) {
        finishMatch(nextPlayerScore, nextRivalScore);
        return;
      }

      if (nextOuts >= 3) {
        setOuts(0);
        setBalls(0);
        setStrikes(0);
        setBases([false, false, false]);

        if (cur.halfInning === 'TOP') {
          if (cur.inning >= MAX_INNINGS && nextRivalScore > nextPlayerScore) {
            finishMatch(nextPlayerScore, nextRivalScore);
            return;
          }
          setHalfInning('BOTTOM');
          setPitchAnnouncement(`攻守交代!! ${TEAM_PLAYER.name}の投球`);
          scheduleTimer(() => setPitchAnnouncement(''), 1300);
        } else {
          if (cur.inning >= MAX_INNINGS) {
            finishMatch(nextPlayerScore, nextRivalScore);
            return;
          }
          const nextInning = cur.inning + 1;
          setInning(nextInning);
          setHalfInning('TOP');
          setPitchAnnouncement(`${nextInning}回表 · ${TEAM_PLAYER.name}の攻撃`);
          scheduleTimer(() => setPitchAnnouncement(''), 1200);
        }
      }
    },
    [finishMatch, scheduleTimer]
  );

  // Slow, Step-by-Step Readable Dead-Ball Brawl
  const startDeadBallBrawl = useCallback(
    (attackerSide: 'PLAYER_HIT' | 'RIVAL_HIT') => {
      clearAllTimers();
      pendingSwingRef.current = null;
      setTimingAction(null);
      soundEngine.playExplosion();
      setActivePitch(null);
      setPitchPhase('BRAWL');
      setChaosEvents((c) => c + 1);

      setBrawl({
        active: true,
        attackerSide,
        stage: 'CHOOSE',
        chosenCommand: null,
        cutInShout: '',
        outcomeKind: null,
        won: false,
        headline: '',
        detailLine: '',
        effectLine: '',
      });
    },
    [clearAllTimers]
  );

  const handleChooseBrawlCommand = useCallback((cmd: BrawlCommandId) => {
    const shoutMap: Record<BrawlCommandId, string> = {
      RIGHT_STRAIGHT: '右ストレート!!',
      FLYING_SPIKE: '飛び蹴りスパイク!!',
      KAMIKAZE_METEOR: '特攻メテオ!!',
      SECRET_JACKKNIFE: '秘密のジャックナイフ!!',
    };

    const outcomes: BrawlOutcomeKind[] = ['POINT', 'FIRST_BASE', 'OUT'];
    const outcomeKind = outcomes[Math.floor(Math.random() * outcomes.length)];

    soundEngine.playBatHit(outcomeKind === 'POINT' ? 'homerun' : 'solid');

    let headline = '';
    let detailLine = '';
    let effectLine = '';

    if (outcomeKind === 'POINT') {
      headline = '1点奪取!!';
      detailLine = `${shoutMap[cmd]}が炸裂！どさくさに紛れて強引に1点を奪い取った！`;
      effectLine = `結果：${TEAM_PLAYER.name} +1点!!`;
    } else if (outcomeKind === 'FIRST_BASE') {
      headline = '一塁出塁!!';
      detailLine = `${shoutMap[cmd]}の後、審判の裁定で一塁への出塁が認められた！`;
      effectLine = '結果：打者が一塁へ出塁！';
    } else {
      headline = '1アウト!!';
      detailLine = `${shoutMap[cmd]}が大暴れしすぎて判定は1アウト！`;
      effectLine = '結果：1アウト！';
    }

    setBrawl((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        stage: 'CUT_IN',
        chosenCommand: cmd,
        cutInShout: shoutMap[cmd],
        outcomeKind,
        won: outcomeKind === 'POINT',
        headline,
        detailLine,
        effectLine,
      };
    });
  }, []);

  const handleAdvanceBrawlCutIn = useCallback(() => {
    setBrawl((prev) => {
      if (!prev || prev.stage !== 'CUT_IN') return prev;
      soundEngine.playFanfare(prev.outcomeKind !== 'OUT');
      return {
        ...prev,
        stage: 'RESULT',
      };
    });
  }, []);

  const handleFinishBrawl = useCallback(() => {
    if (!brawl) return;
    const snap = stateSnapshotRef.current;

    let nextOuts = snap.outs;
    let nextBases: [boolean, boolean, boolean] = [...snap.bases] as [
      boolean,
      boolean,
      boolean,
    ];
    let nextPlayerScore = snap.playerScore;
    let nextRivalScore = snap.rivalScore;
    let nextSpirit = snap.spirit;

    if (brawl.outcomeKind === 'POINT') {
      nextPlayerScore += 1;
      nextSpirit = Math.min(100, nextSpirit + 40);
      triggerScoreCelebration('PLAYER', 1, `${TEAM_PLAYER.name} 1点奪取!!`);
    } else if (brawl.outcomeKind === 'FIRST_BASE') {
      const res = advanceRunnersOnWalk(nextBases);
      nextBases = res.nextBases;
      if (brawl.attackerSide === 'PLAYER_HIT') {
        nextPlayerScore += res.runs;
        if (res.runs > 0) {
          triggerScoreCelebration('PLAYER', res.runs, `${TEAM_PLAYER.name} 押し出し!!`);
        }
      } else {
        nextRivalScore += res.runs;
        if (res.runs > 0) {
          triggerScoreCelebration('RIVAL', res.runs, `${TEAM_RIVAL.name} 押し出し`);
        }
      }
      nextSpirit = Math.min(100, nextSpirit + 25);
    } else {
      nextOuts += 1;
    }

    setBalls(0);
    setStrikes(0);
    setOuts(nextOuts);
    setBases(nextBases);
    setPlayerScore(nextPlayerScore);
    setRivalScore(nextRivalScore);
    setSpirit(nextSpirit);
    setBrawl(null);

    continueAfterPlay(nextOuts, nextPlayerScore, nextRivalScore);
  }, [brawl, continueAfterPlay, triggerScoreCelebration]);

  const applyOutcomeAndAdvance = useCallback(
    (outcome: BallFlightOutcome, pitch: ActivePitch | null) => {
      const snap = stateSnapshotRef.current;
      const isBatting = snap.halfInning === 'TOP';
      const pitchDef = pitch ? PITCH_CATALOG[pitch.type] : null;

      setLastOutcome(outcome);
      setPitchPhase('BALL_IN_PLAY');

      if (outcome.isChaosEvent) {
        setChaosEvents((c) => c + 1);
      }

      if (outcome.isHomeRun) {
        setStadiumCracks((c) => c + 1);
        setMaxHrDistance((d) => Math.max(d, outcome.distanceM));
        if (isBatting && pitchDef?.isMagic) {
          setMagicHits((m) => m + 1);
        }
      }

      if (outcome.result === 'UMP_POINT') {
        soundEngine.playUmpirePunch(true);
      } else if (outcome.result === 'UMP_EJECTED') {
        soundEngine.playUmpirePunch(false);
      } else if (
        outcome.result === 'STRIKE_SWING' ||
        outcome.result === 'STRIKE_LOOK' ||
        outcome.result === 'OUT_GROUND' ||
        outcome.result === 'OUT_FLY'
      ) {
        soundEngine.playStrikeOrOut(
          outcome.result === 'OUT_GROUND' || outcome.result === 'OUT_FLY'
        );
      } else if (outcome.result === 'BALL' || outcome.result === 'WALK') {
        soundEngine.playPitchThrow(false);
      } else if (outcome.isHomeRun) {
        soundEngine.playBatHit('homerun');
      } else if (
        outcome.result === 'SINGLE' ||
        outcome.result === 'DOUBLE' ||
        outcome.result === 'TRIPLE' ||
        outcome.result === 'BIKE_TRIPLE'
      ) {
        soundEngine.playBatHit('solid');
      } else {
        soundEngine.playBatHit('weak');
      }

      let nextBalls = snap.balls;
      let nextStrikes = snap.strikes;
      let nextOuts = snap.outs;
      let nextBases: [boolean, boolean, boolean] = [...snap.bases] as [
        boolean,
        boolean,
        boolean,
      ];
      let nextPlayerScore = snap.playerScore;
      let nextRivalScore = snap.rivalScore;
      let nextSpirit = snap.spirit;
      let scoredRuns = 0;
      let scoreLabel = '';

      const addRun = (r: number, label: string) => {
        if (r <= 0) return;
        scoredRuns += r;
        scoreLabel = label;
        if (isBatting) nextPlayerScore += r;
        else nextRivalScore += r;
      };

      switch (outcome.result) {
        case 'STRIKE_SWING':
        case 'STRIKE_LOOK': {
          nextStrikes += 1;
          if (nextStrikes >= 3) {
            nextStrikes = 0;
            nextBalls = 0;
            nextOuts += 1;
            if (!isBatting) {
              nextSpirit = Math.min(100, nextSpirit + 20);
            }
          }
          break;
        }
        case 'BALL': {
          nextBalls += 1;
          if (nextBalls >= 4) {
            nextBalls = 0;
            nextStrikes = 0;
            const res = advanceRunnersOnWalk(nextBases);
            nextBases = res.nextBases;
            addRun(res.runs, '押し出し得点!!');
            if (isBatting) nextSpirit = Math.min(100, nextSpirit + 20);
          }
          break;
        }
        case 'WALK': {
          nextBalls = 0;
          nextStrikes = 0;
          const res = advanceRunnersOnWalk(nextBases);
          nextBases = res.nextBases;
          addRun(res.runs, '押し出し得点!!');
          if (isBatting) nextSpirit = Math.min(100, nextSpirit + 20);
          break;
        }
        case 'UMP_POINT': {
          addRun(1, '審判を脅して1点奪取!!');
          nextSpirit = Math.min(100, nextSpirit + 35);
          break;
        }
        case 'UMP_EJECTED': {
          nextBalls = 0;
          nextStrikes = 0;
          nextOuts += 1;
          break;
        }
        case 'OUT_GROUND':
        case 'OUT_FLY': {
          nextBalls = 0;
          nextStrikes = 0;
          nextOuts += 1;
          if (!isBatting) {
            nextSpirit = Math.min(100, nextSpirit + 15);
          }
          break;
        }
        case 'SINGLE': {
          const res = advanceRunners(nextBases, 1);
          nextBases = res.nextBases;
          addRun(res.runs, `${TEAM_PLAYER.short} タイムリー!!`);
          nextBalls = 0;
          nextStrikes = 0;
          if (isBatting) nextSpirit = Math.min(100, nextSpirit + 25);
          break;
        }
        case 'DOUBLE': {
          const res = advanceRunners(nextBases, 2);
          nextBases = res.nextBases;
          addRun(res.runs, `${TEAM_PLAYER.short} タイムリー!!`);
          nextBalls = 0;
          nextStrikes = 0;
          if (isBatting) nextSpirit = Math.min(100, nextSpirit + 35);
          break;
        }
        case 'TRIPLE':
        case 'BIKE_TRIPLE': {
          const res = advanceRunners(nextBases, 3);
          nextBases = res.nextBases;
          addRun(res.runs, `${TEAM_PLAYER.short} 得点!!`);
          nextBalls = 0;
          nextStrikes = 0;
          if (isBatting) nextSpirit = Math.min(100, nextSpirit + 45);
          break;
        }
        case 'HOMERUN':
        case 'CHAOS_HOMERUN': {
          const res = advanceRunners(nextBases, 4);
          nextBases = res.nextBases;
          addRun(
            res.runs,
            res.runs >= 4
              ? '満塁ホームラン!!'
              : res.runs >= 2
              ? `${res.runs}ランホームラン!!`
              : 'ソロホームラン!!'
          );
          nextBalls = 0;
          nextStrikes = 0;
          if (isBatting) nextSpirit = Math.min(100, nextSpirit + 55);
          break;
        }
      }

      if (snap.spirit < 100 && nextSpirit >= 100) {
        soundEngine.playSpiritReady();
      }

      setBalls(nextBalls);
      setStrikes(nextStrikes);
      setOuts(nextOuts);
      setBases(nextBases);
      setPlayerScore(nextPlayerScore);
      setRivalScore(nextRivalScore);
      setSpirit(nextSpirit);

      if (scoredRuns > 0) {
        triggerScoreCelebration(isBatting ? 'PLAYER' : 'RIVAL', scoredRuns, scoreLabel);
      }

      const isMercyEnded =
        nextPlayerScore >= MERCY_RULE_SCORE || nextRivalScore >= MERCY_RULE_SCORE;

      scheduleTimer(() => {
        continueAfterPlay(nextOuts, nextPlayerScore, nextRivalScore);
      }, isMercyEnded ? 1850 : scoredRuns > 0 ? 2800 : outcome.isHomeRun ? 2600 : 2200);
    },
    [continueAfterPlay, scheduleTimer, triggerScoreCelebration]
  );

  // Resume from Cut-In Freeze ONLY when tapped / Space pressed
  const resumeFromCutIn = useCallback(() => {
    const fn = pendingCutInActionRef.current;
    if (!fn) return;
    clearAllTimers();
    pendingCutInActionRef.current = null;
    setAttackCutIn(null);
    fn();
  }, [clearAllTimers]);

  // Execute Batting Command AFTER User Taps the Cut-In
  const executeBatCommandAfterCutIn = useCallback(
    (cmd: BatCommandId) => {
      const snap = stateSnapshotRef.current;
      if (snap.screen !== 'PLAYING' || snap.halfInning !== 'TOP') return;

      const { power, speed, face } = snap.playerStats;

      // 「審判を殴る」: 1点取る か 退場
      if (cmd === 'PUNCH_UMP') {
        const successChance = 0.44 + power * 0.025 + face * 0.015;
        const success = Math.random() < successChance;
        const now = performance.now();
        const outcome: BallFlightOutcome = success
          ? {
              result: 'UMP_POINT',
              bannerTitle: '審判に一撃!! 強引に1点奪取!!',
              bannerSub: '気絶した審判が勝手にホームを指差した！',
              sfxText: 'ドゴォッ!!',
              distanceM: 0,
              runsScored: 1,
              isChaosEvent: true,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: 0,
              timestamp: now,
            }
          : {
              result: 'UMP_EJECTED',
              bannerTitle: '退場処分!!',
              bannerSub: '審判が逆ギレしてレッドカード！1アウト！',
              sfxText: '退場ッ!!',
              distanceM: 0,
              runsScored: 0,
              isChaosEvent: true,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: 0,
              timestamp: now,
            };
        applyOutcomeAndAdvance(outcome, null);
        return;
      }

      const deadBallChance = cmd === 'INTIMIDATE' ? 0.34 : 0.18;
      const isDeadBallPitch = Math.random() < deadBallChance;
      const useMagic = !isDeadBallPitch && Math.random() < 0.34;
      const pitchType: PitchTypeId = useMagic
        ? MAGIC_PITCH_IDS[Math.floor(Math.random() * MAGIC_PITCH_IDS.length)]
        : Math.random() < 0.55
        ? 'FASTBALL'
        : 'SLIDER';

      const def = PITCH_CATALOG[pitchType];
      const speedKmh = Math.round(
        def.speedMin + Math.random() * (def.speedMax - def.speedMin)
      );
      const isSwingCmd = cmd === 'POWER_SWING' || cmd === 'MEET_SWING';
      const useTimingGauge = isSwingCmd && !isDeadBallPitch;
      const sweepDurationMs = cmd === 'MEET_SWING' ? 980 : 880;
      const justHalfWidthPct = cmd === 'MEET_SWING' ? 9 : 3.5;
      const goodHalfWidthPct = cmd === 'MEET_SWING' ? 21 : 14;
      const durationMs = useTimingGauge ? Math.round(sweepDurationMs * 0.74) : 1050;

      setPitchPhase('WINDUP');
      setWindupTimestamp(performance.now());
      setPitchAnnouncement(
        isDeadBallPitch
          ? `${TEAM_RIVAL.acePitcher}が危険な内角球…！`
          : def.isMagic
          ? `${TEAM_RIVAL.acePitcher}の魔球「${def.name}」!`
          : `${TEAM_RIVAL.acePitcher}が投げ込んだ！`
      );

      if (useTimingGauge) {
        setTimingAction({
          id: Date.now() + Math.random(),
          command: cmd,
          phase: 'READY',
          sweepStartTime: 0,
          sweepDurationMs,
          justHalfWidthPct,
          goodHalfWidthPct,
          lockedResult: null,
        });
      }

      scheduleTimer(() => {
        if (stateSnapshotRef.current.screen !== 'PLAYING') return;

        const pitchStartNow = performance.now();
        const pitch: ActivePitch = {
          id: `${Date.now()}`,
          type: pitchType,
          speedKmh,
          startTime: pitchStartNow,
          durationMs,
          targetX: isDeadBallPitch
            ? -0.95
            : cmd === 'INTIMIDATE'
            ? Math.random() < 0.5
              ? -0.95
              : 0.95
            : (Math.random() - 0.5) * 0.75,
          targetY: isDeadBallPitch ? -0.1 : (Math.random() - 0.5) * 0.75,
          breakDirection: Math.random() < 0.5 ? -1 : 1,
          realCloneIndex: Math.floor(Math.random() * 5),
          isDeadBallPitch,
        };

        setActivePitch(pitch);
        setPitchPhase('IN_FLIGHT');
        setPitchAnnouncement('');
        soundEngine.playPitchThrow(def.isMagic);

        if (useTimingGauge) {
          pendingSwingRef.current = {
            cmd,
            pitch,
            justHalfWidthPct,
            goodHalfWidthPct,
            sweepStartTime: pitchStartNow,
            sweepDurationMs,
            resolved: false,
          };

          setTimingAction((prev) =>
            prev
              ? {
                  ...prev,
                  phase: 'ACTIVE',
                  sweepStartTime: pitchStartNow,
                }
              : null
          );

          // Auto-miss if the player never taps before the gauge reaches the end
          scheduleTimer(() => {
            const p = pendingSwingRef.current;
            if (!p || p.resolved) return;
            p.resolved = true;
            soundEngine.playTimingTap('MISS');
            setSwingTimestamp(performance.now());
            setTimingAction((prev) =>
              prev
                ? {
                    ...prev,
                    phase: 'LOCKED',
                    lockedResult: { pct: 100, grade: 'MISS', label: '遅すぎ…' },
                  }
                : null
            );

            scheduleTimer(() => {
              const cur = stateSnapshotRef.current;
              pendingSwingRef.current = null;
              setTimingAction(null);
              if (cur.screen !== 'PLAYING') return;
              const now = performance.now();
              applyOutcomeAndAdvance(
                {
                  result: 'STRIKE_SWING',
                  bannerTitle: cur.strikes >= 2 ? '空振り三振!!' : '空振り!!',
                  bannerSub: 'タイミングが遅すぎた！',
                  sfxText: 'ブンッ!!',
                  distanceM: 0,
                  runsScored: 0,
                  isChaosEvent: false,
                  isHomeRun: false,
                  isAttackHit: false,
                  targetAngleDeg: 0,
                  timestamp: now,
                },
                pitch
              );
            }, 340);
          }, sweepDurationMs + 30);

          return;
        }

        scheduleTimer(() => {
          const cur = stateSnapshotRef.current;
          if (cur.screen !== 'PLAYING') return;

          const now = performance.now();

          if (isDeadBallPitch) {
            soundEngine.playExplosion();
            setPitchPhase('BALL_IN_PLAY');
            setLastOutcome({
              result: 'DEAD_BALL',
              bannerTitle: 'デッドボール直撃!!',
              bannerSub: '両軍ベンチから選手が一斉に飛び出した！',
              sfxText: 'ドゴッ!!',
              distanceM: 0,
              runsScored: 0,
              isChaosEvent: true,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: 0,
              timestamp: now,
            });
            scheduleTimer(() => {
              startDeadBallBrawl('PLAYER_HIT');
            }, 1050);
            return;
          }

          // 「威圧」: ボール か ストライク
          const ballChance = 0.52 + face * 0.036;
          const isBall = Math.random() < ballChance;
          const isIkemen = face >= 7;

          const outcome: BallFlightOutcome = isBall
            ? (() => {
                const willWalk = cur.balls >= 3;
                return {
                  result: 'BALL',
                  bannerTitle: willWalk ? 'フォアボール!! 一塁出塁!!' : 'ボール!!',
                  bannerSub: isIkemen
                    ? 'イケメンの視線に相手投手と審判が動揺した！'
                    : '凄まじい威圧感に投手がビビって外れた！',
                  sfxText: willWalk ? '出塁!!' : 'ボール!!',
                  distanceM: 0,
                  runsScored: 0,
                  isChaosEvent: willWalk,
                  isHomeRun: false,
                  isAttackHit: false,
                  targetAngleDeg: 0,
                  timestamp: now,
                };
              })()
            : {
                result: 'STRIKE_LOOK',
                bannerTitle: cur.strikes >= 2 ? '見逃し三振!!' : 'ストライク!!',
                bannerSub: '威圧が効かず堂々とど真ん中に決まった！',
                sfxText: 'ズバァン!!',
                distanceM: 0,
                runsScored: 0,
                isChaosEvent: false,
                isHomeRun: false,
                isAttackHit: false,
                targetAngleDeg: 0,
                timestamp: now,
              };

          applyOutcomeAndAdvance(outcome, pitch);
        }, durationMs);
      }, 420);
    },
    [applyOutcomeAndAdvance, scheduleTimer, startDeadBallBrawl]
  );

  // Lock in Just Timing Action for 強振 / ミート when tapped or Space/Enter pressed
  const handleTapTimingSwing = useCallback(() => {
    const pending = pendingSwingRef.current;
    if (!pending || pending.resolved) return;
    pending.resolved = true;
    clearAllTimers();

    const tapNow = performance.now();
    const pct = Math.max(
      0,
      Math.min(100, ((tapNow - pending.sweepStartTime) / pending.sweepDurationMs) * 100)
    );
    const dist = Math.abs(pct - 50);

    let grade: TimingGrade = 'MISS';
    let label = pct < 50 ? '早すぎ…' : '遅すぎ…';
    if (dist <= pending.justHalfWidthPct) {
      grade = 'JUST';
      label = 'JUST!!';
    } else if (dist <= pending.goodHalfWidthPct) {
      grade = 'GOOD';
      label = 'GOOD!';
    }

    soundEngine.playTimingTap(grade);
    setSwingTimestamp(tapNow - 100);
    setTimingAction((prev) =>
      prev
        ? {
            ...prev,
            phase: 'LOCKED',
            lockedResult: { pct, grade, label },
          }
        : null
    );

    scheduleTimer(() => {
      const cur = stateSnapshotRef.current;
      const { cmd, pitch } = pending;
      pendingSwingRef.current = null;
      setTimingAction(null);
      if (cur.screen !== 'PLAYING') return;

      const { power, speed } = cur.playerStats;
      const def = PITCH_CATALOG[pitch.type];
      const now = performance.now();
      let outcome: BallFlightOutcome;

      if (cmd === 'POWER_SWING') {
        const hitHr =
          grade === 'JUST'
            ? true
            : grade === 'GOOD'
            ? Math.random() < 0.42 + power * 0.04 - (def.isMagic ? 0.06 : 0)
            : false;

        if (hitHr) {
          const distM = Math.round(
            (grade === 'JUST' ? 195 + Math.random() * 295 : 150 + Math.random() * 250) *
              (1 + power * 0.13)
          );
          outcome = {
            result: 'CHAOS_HOMERUN',
            bannerTitle:
              grade === 'JUST' ? 'ジャストミート!! 特大ホームラン!!' : '特大ホームラン!!',
            bannerSub: `推定飛距離 ${distM}m · ${getDestructionPlace(distM)}`,
            sfxText: 'カキィィィン!!',
            distanceM: distM,
            runsScored: cur.bases.filter(Boolean).length + 1,
            isChaosEvent: distM >= 220,
            isHomeRun: true,
            isAttackHit: true,
            targetAngleDeg: (Math.random() - 0.5) * 40,
            timestamp: now,
          };
        } else {
          outcome = {
            result: 'STRIKE_SWING',
            bannerTitle: cur.strikes >= 2 ? '空振り三振!!' : '空振り!!',
            bannerSub:
              grade === 'MISS'
                ? 'タイミングが合わなかった！'
                : `${def.name}にタイミングを外された！`,
            sfxText: 'ブンッ!!',
            distanceM: 0,
            runsScored: 0,
            isChaosEvent: false,
            isHomeRun: false,
            isAttackHit: false,
            targetAngleDeg: 0,
            timestamp: now,
          };
        }
      } else {
        const isHit =
          grade === 'JUST'
            ? true
            : grade === 'GOOD'
            ? Math.random() < 0.64 + speed * 0.03 - (def.isMagic ? 0.08 : 0)
            : false;

        if (isHit) {
          const roll = Math.random();
          if (roll < (grade === 'JUST' ? 0.24 : 0.14) + speed * 0.02) {
            outcome = {
              result: 'BIKE_TRIPLE',
              bannerTitle:
                grade === 'JUST'
                  ? 'ジャストミート!! 原付爆走スリーベース!!'
                  : '原付爆走スリーベース!!',
              bannerSub: '打ってすぐ原付で三塁まで突っ走った！',
              sfxText: 'ブロロロォ!!',
              distanceM: 92,
              runsScored: 0,
              isChaosEvent: true,
              isHomeRun: false,
              isAttackHit: true,
              targetAngleDeg: (Math.random() - 0.5) * 45,
              timestamp: now,
            };
          } else if (roll < (grade === 'JUST' ? 0.64 : 0.48)) {
            outcome = {
              result: 'DOUBLE',
              bannerTitle:
                grade === 'JUST' ? 'ジャストミート!! 痛烈ツーベース!!' : '痛烈ツーベース!!',
              bannerSub: '外野の頭上を破った！（自動走塁）',
              sfxText: 'バキィッ!!',
              distanceM: 86,
              runsScored: 0,
              isChaosEvent: false,
              isHomeRun: false,
              isAttackHit: true,
              targetAngleDeg: (Math.random() - 0.5) * 42,
              timestamp: now,
            };
          } else {
            outcome = {
              result: 'SINGLE',
              bannerTitle:
                grade === 'JUST' ? 'ジャストミート!! クリーンヒット!!' : 'クリーンヒット!!',
              bannerSub: '野手の間を鋭く抜いた！（自動走塁）',
              sfxText: 'カッ!!',
              distanceM: 54,
              runsScored: 0,
              isChaosEvent: false,
              isHomeRun: false,
              isAttackHit: true,
              targetAngleDeg: (Math.random() - 0.5) * 38,
              timestamp: now,
            };
          }
        } else {
          outcome = {
            result: 'STRIKE_SWING',
            bannerTitle: cur.strikes >= 2 ? '空振り三振!!' : '空振り!!',
            bannerSub:
              grade === 'MISS'
                ? 'タイミングが合わなかった！'
                : `${def.name}を捉えきれず！`,
            sfxText: 'ブンッ!!',
            distanceM: 0,
            runsScored: 0,
            isChaosEvent: false,
            isHomeRun: false,
            isAttackHit: false,
            targetAngleDeg: 0,
            timestamp: now,
          };
        }
      }

      applyOutcomeAndAdvance(outcome, pitch);
    }, 360);
  }, [applyOutcomeAndAdvance, clearAllTimers, scheduleTimer]);

  // Player Chooses Batting Command -> Freeze Game on Cut-In until Tapped!
  const handleSelectBatCommand = useCallback(
    (cmd: BatCommandId) => {
      const snap = stateSnapshotRef.current;
      if (snap.screen !== 'PLAYING' || snap.halfInning !== 'TOP' || snap.pitchPhase !== 'IDLE') {
        return;
      }

      // 強振・ミートはカットインなしで投球＆ジャストタイミングアクションへ
      if (cmd === 'POWER_SWING' || cmd === 'MEET_SWING') {
        executeBatCommandAfterCutIn(cmd);
        return;
      }

      soundEngine.playPitchThrow(false);

      // 威圧（睨み目）または審判を殴る時はカットインで停止
      clearAllTimers();
      setPitchPhase('CUT_IN_PAUSE');

      const action = () => executeBatCommandAfterCutIn(cmd);
      pendingCutInActionRef.current = action;

      if (cmd === 'INTIMIDATE') {
        setAttackCutIn({
          id: Date.now() + Math.random(),
          shout: '威圧!!',
          subText: '',
          isHomeRun: false,
          kind: 'GLARE_EYES',
        });
      } else {
        setAttackCutIn({
          id: Date.now() + Math.random(),
          shout: '審判を殴る!!',
          subText: '',
          isHomeRun: true,
          kind: 'UMPIRE_PUNCH',
        });
      }
    },
    [clearAllTimers, executeBatCommandAfterCutIn]
  );

  // Player Chooses Pitch Command (Defense)
  const handleSelectPitchCommand = useCallback(
    (pid: PitchTypeId) => {
      const snap = stateSnapshotRef.current;
      if (
        snap.screen !== 'PLAYING' ||
        snap.halfInning !== 'BOTTOM' ||
        snap.pitchPhase !== 'IDLE'
      ) {
        return;
      }

      const def = PITCH_CATALOG[pid];
      if (def.isMagic && snap.spirit < def.spiritCost) {
        return;
      }

      if (def.isMagic) {
        setSpirit((s) => Math.max(0, s - def.spiritCost));
      }

      const isDeadBallPitch =
        pid === 'BEANBALL' ? Math.random() < 0.85 : Math.random() < 0.22;
      const speedKmh = Math.round(
        def.speedMin + Math.random() * (def.speedMax - def.speedMin)
      );
      const durationMs = def.id === 'WARP_THUNDER' ? 880 : 1050;

      setPitchPhase('WINDUP');
      setWindupTimestamp(performance.now());
      setPitchAnnouncement(
        def.isMagic
          ? `魔球「${def.name}」!!`
          : pid === 'BEANBALL'
          ? '危険球・超インコース!!'
          : `${TEAM_PLAYER.acePitcher}が投じる！`
      );

      scheduleTimer(() => {
        if (stateSnapshotRef.current.screen !== 'PLAYING') return;
        const pitch: ActivePitch = {
          id: `${Date.now()}`,
          type: def.id,
          speedKmh,
          startTime: performance.now(),
          durationMs,
          targetX: isDeadBallPitch ? -0.95 : (Math.random() - 0.5) * 0.85,
          targetY: (Math.random() - 0.5) * 0.85,
          breakDirection: Math.random() < 0.5 ? -1 : 1,
          realCloneIndex: Math.floor(Math.random() * 5),
          isDeadBallPitch,
        };

        setActivePitch(pitch);
        setPitchPhase('IN_FLIGHT');
        setPitchAnnouncement('');
        soundEngine.playPitchThrow(def.isMagic);

        if (!isDeadBallPitch) {
          scheduleTimer(() => {
            setSwingTimestamp(performance.now());
          }, durationMs - 500);
        }

        scheduleTimer(() => {
          const cur = stateSnapshotRef.current;
          if (cur.screen !== 'PLAYING') return;

          const now = performance.now();

          if (isDeadBallPitch) {
            soundEngine.playExplosion();
            setPitchPhase('BALL_IN_PLAY');
            setLastOutcome({
              result: 'DEAD_BALL',
              bannerTitle: 'デッドボール直撃!!',
              bannerSub: '敵打者が激怒してマウンドへ突進!!',
              sfxText: 'ドゴッ!!',
              distanceM: 0,
              runsScored: 0,
              isChaosEvent: true,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: 0,
              timestamp: now,
            });
            scheduleTimer(() => {
              startDeadBallBrawl('RIVAL_HIT');
            }, 1050);
            return;
          }
          let strikeProb = pid === 'BEANBALL' ? 0.55 : 0.44;
          if (def.isMagic) strikeProb += 0.34;

          const roll = Math.random();
          let outcome: BallFlightOutcome;

          if (roll < strikeProb) {
            const isBatShattered = def.id === 'METEOR_IRON' && Math.random() < 0.65;
            outcome = {
              result: 'STRIKE_SWING',
              bannerTitle: isBatShattered
                ? '鉄球でバット粉砕!!'
                : cur.strikes >= 2
                ? '空振り三振!!'
                : '空振りストライク!!',
              bannerSub: isBatShattered
                ? '500kgの鉄球に敵のバットが真っ二つ！'
                : `${def.name}（${speedKmh}km/h）`,
              sfxText: isBatShattered ? 'メキィィッ!!' : def.sfxText,
              distanceM: 0,
              runsScored: 0,
              isChaosEvent: isBatShattered || def.isMagic,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: 0,
              timestamp: now,
            };
          } else if (roll < strikeProb + 0.28) {
            outcome = {
              result: Math.random() < 0.5 ? 'OUT_GROUND' : 'OUT_FLY',
              bannerTitle: '凡打アウト!!',
              bannerSub: '',
              sfxText: 'アウト!!',
              distanceM: 28,
              runsScored: 0,
              isChaosEvent: false,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: (Math.random() - 0.5) * 35,
              timestamp: now,
            };
          } else {
            outcome = {
              result: 'SINGLE',
              bannerTitle: '敵にヒットを許した！',
              bannerSub: '',
              sfxText: 'カキッ!!',
              distanceM: 60,
              runsScored: 0,
              isChaosEvent: false,
              isHomeRun: false,
              isAttackHit: false,
              targetAngleDeg: (Math.random() - 0.5) * 28,
              timestamp: now,
            };
          }

          applyOutcomeAndAdvance(outcome, pitch);
        }, durationMs);
      }, 420);
    },
    [applyOutcomeAndAdvance, scheduleTimer, startDeadBallBrawl]
  );

  const startNewGame = useCallback(() => {
    clearAllTimers();
    clearScoreTimer();
    pendingCutInActionRef.current = null;
    pendingSwingRef.current = null;
    setTimingAction(null);
    setInning(1);
    setHalfInning('TOP');
    setPlayerScore(0);
    setRivalScore(0);
    setBalls(0);
    setStrikes(0);
    setOuts(0);
    setBases([false, false, false]);
    setSpirit(60);
    setPitchPhase('IDLE');
    setActivePitch(null);
    setLastOutcome(null);
    setScoreCelebration(null);
    setAttackCutIn(null);
    setBrawl(null);
    setStadiumCracks(0);
    setMaxHrDistance(0);
    setMagicHits(0);
    setChaosEvents(0);
    setPitchAnnouncement('1回表 · プレイボール!!');
    setScreen('PLAYING');

    scheduleTimer(() => {
      setPitchAnnouncement('');
    }, 1200);
  }, [clearAllTimers, clearScoreTimer, scheduleTimer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateSnapshotRef.current.screen !== 'PLAYING') return;
      if (e.code !== 'Space' && e.code !== 'Enter') return;

      if (stateSnapshotRef.current.pitchPhase === 'CUT_IN_PAUSE') {
        e.preventDefault();
        resumeFromCutIn();
      } else if (pendingSwingRef.current && !pendingSwingRef.current.resolved) {
        e.preventDefault();
        handleTapTimingSwing();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTapTimingSwing, resumeFromCutIn]);

  useEffect(() => {
    preloadTransparentDataUrls([
      { src: MANGA_ASSETS.glareEyesCutIn, removeEnclosedWhite: false },
      MANGA_ASSETS.umpirePunchCutIn,
      MANGA_ASSETS.umpireKoCutIn,
      { src: MANGA_ASSETS.umpireAngryCutIn, removeEnclosedWhite: false },
      MANGA_ASSETS.brawlMelee,
      MANGA_ASSETS.brawlRightStraight,
      MANGA_ASSETS.brawlFlyingSpike,
      MANGA_ASSETS.brawlKamikazeMeteor,
      { src: MANGA_ASSETS.brawlSecretJackknife, removeEnclosedWhite: false },
    ]);
    return () => {
      clearAllTimers();
      clearScoreTimer();
    };
  }, [clearAllTimers, clearScoreTimer]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  if (screen === 'TITLE_MENU') {
    return <TitleScreen onStartGame={() => setScreen('STAT_SETUP')} />;
  }

  if (screen === 'STAT_SETUP') {
    return (
      <StatSetupScreen
        stats={playerStats}
        onChangeStats={setPlayerStats}
        onConfirm={startNewGame}
      />
    );
  }

  const faceImg = getFaceImage(playerStats.face);

  return (
    <div className="h-[100dvh] bg-[#0e1015] text-slate-100 flex flex-col overflow-hidden">
      <ScoreboardHud
        inning={inning}
        halfInning={halfInning}
        playerScore={playerScore}
        rivalScore={rivalScore}
        spirit={spirit}
        scoreCelebration={scoreCelebration}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onResetGame={() => {
          clearAllTimers();
          clearScoreTimer();
          pendingSwingRef.current = null;
          setTimingAction(null);
          setScreen('STAT_SETUP');
        }}
      />

      <main className="flex-1 min-h-0 max-w-6xl w-full mx-auto px-2.5 py-2 sm:px-5 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5">
        <section className="lg:col-span-9 flex flex-col min-h-0 gap-2.5">
          <div
            className={`relative flex-1 min-h-0 ${
              timingAction?.phase === 'ACTIVE' ? 'cursor-pointer' : ''
            }`}
            onPointerDown={(e) => {
              if (timingAction?.phase !== 'ACTIVE') return;
              e.preventDefault();
              handleTapTimingSwing();
            }}
          >
            <StadiumCanvas
              isPlayerBatting={isPlayerBatting}
              pitchPhase={pitchPhase}
              activePitch={activePitch}
              lastOutcome={lastOutcome}
              scoreCelebration={scoreCelebration}
              balls={balls}
              strikes={strikes}
              outs={outs}
              bases={bases}
              swingTimestamp={swingTimestamp}
              windupTimestamp={windupTimestamp}
              stadiumCracks={stadiumCracks}
            />

            {pitchAnnouncement && (
              <div className="pointer-events-none absolute inset-x-4 top-14 flex justify-center">
                <div className="px-4 py-1.5 rounded-lg bg-zinc-950/90 border border-amber-400/70 text-amber-300 text-xs sm:text-sm font-bold text-center shadow-lg">
                  {pitchAnnouncement}
                </div>
              </div>
            )}

            {isPlayerBatting && timingAction && (
              <div className="pointer-events-none absolute top-14 bottom-24 right-3 sm:right-5 z-30 flex items-center">
                <TimingGaugeBar
                  timing={timingAction}
                  onTapSwing={handleTapTimingSwing}
                />
              </div>
            )}
          </div>

          {/* Command Buttons / Just-Timing Tap Trigger (Uniform Color, NO command descriptions) */}
          <div className="shrink-0">
            {isPlayerBatting ? (
              timingAction ? (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (timingAction.phase !== 'ACTIVE') return;
                    e.preventDefault();
                    handleTapTimingSwing();
                  }}
                  disabled={timingAction.phase !== 'ACTIVE'}
                  className={`w-full min-h-[54px] px-4 py-2 rounded-xl border transition-all flex items-center justify-center gap-2 ${
                    timingAction.phase === 'ACTIVE'
                      ? 'bg-[#1b202c] hover:bg-zinc-700 active:scale-[0.98] border-amber-400 text-white cursor-pointer shadow-md'
                      : 'bg-[#1b202c] border-zinc-600 text-zinc-200'
                  }`}
                >
                  <span className="font-display text-base sm:text-lg tracking-wide">
                    {timingAction.phase === 'LOCKED' && timingAction.lockedResult
                      ? timingAction.lockedResult.label
                      : timingAction.phase === 'READY'
                      ? '構えろ… 真ん中でタップ!!'
                      : 'タップでスイング!! (Space)'}
                  </span>
                </button>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={pitchPhase !== 'IDLE'}
                    onClick={() => handleSelectBatCommand('POWER_SWING')}
                    className={`min-h-[54px] px-3 py-2 rounded-xl border transition-all flex items-center justify-center gap-2 ${
                      pitchPhase === 'IDLE'
                        ? 'bg-[#1b202c] hover:bg-zinc-700 active:scale-[0.97] border-zinc-600 text-white cursor-pointer shadow-md'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-600 cursor-not-allowed'
                    }`}
                  >
                    <Swords className="w-4 h-4 shrink-0 text-zinc-200" />
                    <span className="font-display text-base sm:text-lg">強振</span>
                  </button>

                  <button
                    type="button"
                    disabled={pitchPhase !== 'IDLE'}
                    onClick={() => handleSelectBatCommand('MEET_SWING')}
                    className={`min-h-[54px] px-3 py-2 rounded-xl border transition-all flex items-center justify-center gap-2 ${
                      pitchPhase === 'IDLE'
                        ? 'bg-[#1b202c] hover:bg-zinc-700 active:scale-[0.97] border-zinc-600 text-white cursor-pointer shadow-md'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-600 cursor-not-allowed'
                    }`}
                  >
                    <Target className="w-4 h-4 shrink-0 text-zinc-200" />
                    <span className="font-display text-base sm:text-lg">ミート</span>
                  </button>

                  <button
                    type="button"
                    disabled={pitchPhase !== 'IDLE'}
                    onClick={() => handleSelectBatCommand('INTIMIDATE')}
                    className={`min-h-[54px] px-3 py-2 rounded-xl border transition-all flex items-center justify-center gap-2 ${
                      pitchPhase === 'IDLE'
                        ? 'bg-[#1b202c] hover:bg-zinc-700 active:scale-[0.97] border-zinc-600 text-white cursor-pointer shadow-md'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-600 cursor-not-allowed'
                    }`}
                  >
                    <Eye className="w-4 h-4 shrink-0 text-zinc-200" />
                    <span className="font-display text-base sm:text-lg">威圧</span>
                  </button>

                  <button
                    type="button"
                    disabled={pitchPhase !== 'IDLE'}
                    onClick={() => handleSelectBatCommand('PUNCH_UMP')}
                    className={`min-h-[54px] px-3 py-2 rounded-xl border transition-all flex items-center justify-center gap-1.5 ${
                      pitchPhase === 'IDLE'
                        ? 'bg-[#1b202c] hover:bg-zinc-700 active:scale-[0.97] border-zinc-600 text-white cursor-pointer shadow-md'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-600 cursor-not-allowed'
                    }`}
                  >
                    <Gavel className="w-4 h-4 shrink-0 text-zinc-200" />
                    <span className="font-display text-sm sm:text-base whitespace-nowrap">
                      審判を殴る
                    </span>
                  </button>
                </div>
              )
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {PITCH_LIST.map((pid) => {
                  const p = PITCH_CATALOG[pid];
                  const canAfford = !p.isMagic || spirit >= p.spiritCost;
                  const enabled = pitchPhase === 'IDLE' && canAfford;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={!enabled}
                      onClick={() => handleSelectPitchCommand(pid)}
                      className={`min-h-[52px] px-2 py-1.5 rounded-xl text-center transition-all border flex flex-col items-center justify-center ${
                        enabled
                          ? 'bg-[#1b202c] hover:bg-zinc-700 border-zinc-600 text-white cursor-pointer active:scale-[0.97]'
                          : 'bg-zinc-900/60 border-zinc-800/50 text-zinc-600 cursor-not-allowed'
                      }`}
                    >
                      <div className="text-xs font-bold truncate max-w-full">
                        {p.shortName}
                      </div>
                      {p.isMagic && (
                        <div className="font-mono-tabular text-[10px] opacity-85">
                          気合{p.spiritCost}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Compact Desktop Status Card (NO commentary, NO saved records) */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4">
          <div className="rounded-2xl border border-zinc-800 bg-[#151821] p-4 space-y-4">
            <div className="flex flex-col items-center gap-3">
              <img
                src={faceImg}
                alt="主人公"
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-xl object-cover object-top bg-black border border-zinc-700"
              />
              <div className="text-center">
                <div className="text-xs text-amber-400 font-bold">
                  {TEAM_PLAYER.name}
                </div>
                <div className="font-mono-tabular text-xs text-zinc-300 mt-1">
                  攻{playerStats.power} · 速{playerStats.speed} · 顔{playerStats.face}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-zinc-800 font-mono-tabular text-center">
              <div>
                <div className="text-[11px] text-zinc-400">最長HR</div>
                <div className="text-sm font-bold text-amber-400 mt-0.5">
                  {maxHrDistance}m
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">魔球撃破</div>
                <div className="text-sm font-bold text-white mt-0.5">{magicHits}</div>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800 font-mono-tabular text-xs space-y-1.5">
              <div className="flex justify-between text-zinc-400">
                <span>気合</span>
                <span className="text-amber-400 font-bold">{spirit}%</span>
              </div>
              <div className="w-full h-2 bg-zinc-800 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    spirit >= 100 ? 'bg-amber-400' : 'bg-red-600'
                  }`}
                  style={{ width: `${Math.min(100, spirit)}%` }}
                />
              </div>
            </div>
          </div>
        </aside>
      </main>

      {attackCutIn && (
        <AttackCutInOverlay
          cutIn={attackCutIn}
          onDismiss={resumeFromCutIn}
        />
      )}

      {brawl && brawl.active && (
        <BrawlOverlay
          brawl={brawl}
          onChooseCommand={handleChooseBrawlCommand}
          onAdvanceCutIn={handleAdvanceBrawlCutIn}
          onFinishBrawl={handleFinishBrawl}
        />
      )}

      {screen === 'GAME_OVER' && (
        <ResultModal
          playerScore={playerScore}
          rivalScore={rivalScore}
          maxHrDistance={maxHrDistance}
          magicHits={magicHits}
          chaosEvents={chaosEvents}
          onPlayAgain={startNewGame}
          onBackToTitle={() => {
            clearAllTimers();
            clearScoreTimer();
            pendingSwingRef.current = null;
            setTimingAction(null);
            setScreen('TITLE_MENU');
          }}
        />
      )}
    </div>
  );
}

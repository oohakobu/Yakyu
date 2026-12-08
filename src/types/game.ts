export type GameScreen = 'TITLE_MENU' | 'STAT_SETUP' | 'PLAYING' | 'GAME_OVER';

export type HalfInning = 'TOP' | 'BOTTOM';

export interface PlayerStats {
  power: number; // 攻撃力 (0-10)
  speed: number; // スピード (0-10)
  face: number;  // 顔 (0-10) — 高いほどイケメン
}

export type BatCommandId =
  | 'POWER_SWING'
  | 'MEET_SWING'
  | 'INTIMIDATE'
  | 'PUNCH_UMP';

export type PitchTypeId =
  | 'FASTBALL'
  | 'SLIDER'
  | 'CLONE_5'
  | 'WARP_THUNDER'
  | 'MOLE_DIG'
  | 'METEOR_IRON'
  | 'BEANBALL';

export interface PitchDefinition {
  id: PitchTypeId;
  name: string;
  shortName: string;
  isMagic: boolean;
  speedMin: number;
  speedMax: number;
  sfxText: string;
  spiritCost: number;
  accentColor: string;
}

export type ActivePitchPhase =
  | 'IDLE'
  | 'CUT_IN_PAUSE'
  | 'WINDUP'
  | 'IN_FLIGHT'
  | 'BALL_IN_PLAY'
  | 'BRAWL';

export interface ActivePitch {
  id: string;
  type: PitchTypeId;
  speedKmh: number;
  startTime: number;
  durationMs: number;
  targetX: number;
  targetY: number;
  breakDirection: -1 | 1;
  realCloneIndex: number;
  isDeadBallPitch: boolean;
}

export type HitResultType =
  | 'STRIKE_SWING'
  | 'STRIKE_LOOK'
  | 'BALL'
  | 'WALK'
  | 'UMP_POINT'
  | 'UMP_EJECTED'
  | 'OUT_GROUND'
  | 'OUT_FLY'
  | 'SINGLE'
  | 'DOUBLE'
  | 'TRIPLE'
  | 'HOMERUN'
  | 'CHAOS_HOMERUN'
  | 'BIKE_TRIPLE'
  | 'DEAD_BALL';

export interface BallFlightOutcome {
  result: HitResultType;
  bannerTitle: string;
  bannerSub: string;
  sfxText: string;
  distanceM: number;
  runsScored: number;
  isChaosEvent: boolean;
  isHomeRun: boolean;
  isAttackHit: boolean;
  targetAngleDeg: number;
  timestamp: number;
}

export interface ScoreCelebration {
  id: number;
  team: 'PLAYER' | 'RIVAL';
  runs: number;
  label: string;
}

export interface AttackCutInState {
  id: number;
  shout: string;
  subText: string;
  isHomeRun: boolean;
  kind: 'GLARE_EYES' | 'UMPIRE_PUNCH';
}

export type BrawlCommandId =
  | 'RIGHT_STRAIGHT'
  | 'FLYING_SPIKE'
  | 'KAMIKAZE_METEOR'
  | 'SECRET_JACKKNIFE';

export type BrawlOutcomeKind = 'POINT' | 'FIRST_BASE' | 'OUT';

export interface BrawlState {
  active: boolean;
  attackerSide: 'PLAYER_HIT' | 'RIVAL_HIT';
  stage: 'CHOOSE' | 'CUT_IN' | 'RESULT';
  chosenCommand: BrawlCommandId | null;
  cutInShout: string;
  outcomeKind: BrawlOutcomeKind | null;
  won: boolean;
  headline: string;
  detailLine: string;
  effectLine: string;
}

export type TimingGrade = 'JUST' | 'GOOD' | 'MISS';

export interface TimingActionState {
  id: number;
  command: 'POWER_SWING' | 'MEET_SWING';
  phase: 'READY' | 'ACTIVE' | 'LOCKED';
  sweepStartTime: number;
  sweepDurationMs: number;
  justHalfWidthPct: number;
  goodHalfWidthPct: number;
  lockedResult: {
    pct: number;
    grade: TimingGrade;
    label: string;
  } | null;
}


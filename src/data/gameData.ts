import type { PitchDefinition, PitchTypeId, PlayerStats } from '../types/game';

export const MAX_INNINGS = 3;
export const MERCY_RULE_SCORE = 10;
export const TOTAL_STAT_POINTS = 10;

export const DEFAULT_PLAYER_STATS: PlayerStats = {
  power: 4,
  speed: 3,
  face: 3,
};

// 11 unique modern color manga protagonist portraits (stat 0 -> 10)
export const FACE_PORTRAITS: readonly string[] = [
  '/src/assets/images/modern_face_tier0_black_1796700725759.jpg', // 0
  '/src/assets/images/modern_face_p1_1796700743867.jpg',          // 1
  '/src/assets/images/modern_face_low_1796699834463.jpg',         // 2
  '/src/assets/images/modern_face_tier2_1796700705688.jpg',       // 3
  '/src/assets/images/modern_face_p4_1796700744403.jpg',          // 4
  '/src/assets/images/modern_face_mid_1796699833974.jpg',         // 5
  '/src/assets/images/modern_face_p6_1796700744988.jpg',          // 6
  '/src/assets/images/modern_face_tier4_1796700704218.jpg',       // 7
  '/src/assets/images/modern_face_p8_1796700745619.jpg',          // 8
  '/src/assets/images/modern_face_high_1796699834675.jpg',        // 9
  '/src/assets/images/modern_face_tier6_1796700707509.jpg',       // 10
];

export function getFaceImage(faceStat: number): string {
  const idx = Math.max(0, Math.min(FACE_PORTRAITS.length - 1, Math.round(faceStat)));
  return FACE_PORTRAITS[idx];
}

export const MANGA_ASSETS = {
  titleBrawl: '/src/assets/images/title_brawl_scene_1796698619205.jpg',
  glareEyesCutIn: '/src/assets/images/cutin_glare_eyes_1796708737084.jpg',
  umpirePunchCutIn: '/src/assets/images/yankee_umpire_punch_1796711662730.jpg',
  umpireKoCutIn: '/src/assets/images/yankee_umpire_ko_1796711662454.jpg',
  umpireAngryCutIn: '/src/assets/images/yankee_umpire_angry_1796711663188.jpg',
  brawlMelee: '/src/assets/images/yankee_brawl_melee_1796713558567.jpg',
  brawlRightStraight: '/src/assets/images/yankee_brawl_straight_v2_1796713552801.jpg',
  brawlFlyingSpike: '/src/assets/images/yankee_brawl_spike_1796711663087.jpg',
  brawlKamikazeMeteor: '/src/assets/images/yankee_brawl_meteor_1796713555462.jpg',
  brawlSecretJackknife: '/src/assets/images/yankee_brawl_jackknife_1796711664453.jpg',
  clearSfcPmAirplane: '/src/assets/images/sfc_pm_airplane_clear_1796714030773.jpg',
  stadiumBg: '/src/assets/images/stadium_catcher_view_bg_1796699262369.jpg',
  batterF1: '/src/assets/images/normal_batter_f1_stance_1796702012102.jpg',
  batterF2: '/src/assets/images/normal_batter_f2_load_1796702029078.jpg',
  batterF3: '/src/assets/images/normal_batter_f3_contact_1796702049428.jpg',
  batterF4: '/src/assets/images/normal_batter_f4_finish_1796702064156.jpg',
  pitcherF1: '/src/assets/images/normal_pitcher_f1_stance_1796702011098.jpg',
  pitcherF2: '/src/assets/images/normal_pitcher_f2_kick2_1796702049764.jpg',
  pitcherF3: '/src/assets/images/normal_pitcher_f3_throw_1796702031639.jpg',
};

export const TEAM_PLAYER = {
  name: '聖衆高校',
  short: '聖衆',
  aceBatter: '轟 鉄平',
  acePitcher: '鬼瓦 丈',
};

export const TEAM_RIVAL = {
  name: '覇王商業',
  short: '覇王',
  aceBatter: '黒田 牙',
  acePitcher: '竜崎 炎',
};

export const PITCH_CATALOG: Record<PitchTypeId, PitchDefinition> = {
  FASTBALL: {
    id: 'FASTBALL',
    name: '怒号ストレート',
    shortName: '剛速球',
    isMagic: false,
    speedMin: 158,
    speedMax: 174,
    sfxText: 'ズバァァン!!',
    spiritCost: 0,
    accentColor: '#f8fafc',
  },
  SLIDER: {
    id: 'SLIDER',
    name: 'カミソリ横滑り',
    shortName: '鬼スライダー',
    isMagic: false,
    speedMin: 138,
    speedMax: 152,
    sfxText: 'ギュイィン!!',
    spiritCost: 0,
    accentColor: '#38bdf8',
  },
  CLONE_5: {
    id: 'CLONE_5',
    name: '分身魔球・五連星',
    shortName: '五連分身',
    isMagic: true,
    speedMin: 162,
    speedMax: 185,
    sfxText: 'シュババババッ!!',
    spiritCost: 40,
    accentColor: '#f59e0b',
  },
  WARP_THUNDER: {
    id: 'WARP_THUNDER',
    name: 'ワープ魔球・雷鳴',
    shortName: '瞬間雷鳴',
    isMagic: true,
    speedMin: 280,
    speedMax: 345,
    sfxText: 'バリバリィッ!!',
    spiritCost: 50,
    accentColor: '#eab308',
  },
  MOLE_DIG: {
    id: 'MOLE_DIG',
    name: '地中潜りモグラ球',
    shortName: 'モグラ球',
    isMagic: true,
    speedMin: 145,
    speedMax: 168,
    sfxText: 'ゴゴゴゴォ!!',
    spiritCost: 40,
    accentColor: '#fb923c',
  },
  METEOR_IRON: {
    id: 'METEOR_IRON',
    name: '巨大鉄球メテオ',
    shortName: '巨大鉄球',
    isMagic: true,
    speedMin: 195,
    speedMax: 240,
    sfxText: 'ドゴォォォン!!',
    spiritCost: 60,
    accentColor: '#dc2626',
  },
  BEANBALL: {
    id: 'BEANBALL',
    name: '内角エグり危険球',
    shortName: '危険球',
    isMagic: false,
    speedMin: 160,
    speedMax: 178,
    sfxText: 'ビシュッ!!',
    spiritCost: 0,
    accentColor: '#ef4444',
  },
};

export const MAGIC_PITCH_IDS: PitchTypeId[] = [
  'CLONE_5',
  'WARP_THUNDER',
  'MOLE_DIG',
  'METEOR_IRON',
];

export const HR_DESTRUCTION_LOCATIONS = [
  { minM: 135, place: 'バックスクリーン粉砕!!' },
  { minM: 220, place: '照明塔へ直撃・大爆発!!' },
  { minM: 420, place: '球場外・駅前商店街へ着弾!!' },
  { minM: 880, place: '東京湾へ水しぶき着水!!' },
  { minM: 2500, place: '成層圏突破・人工衛星撃墜!!' },
];

export function getDestructionPlace(distanceM: number): string {
  let matched = HR_DESTRUCTION_LOCATIONS[0].place;
  for (const loc of HR_DESTRUCTION_LOCATIONS) {
    if (distanceM >= loc.minM) {
      matched = loc.place;
    }
  }
  return matched;
}

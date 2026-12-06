// Fox Blaster — Core Game Data, Cute Classic Fox Squad & 2.5D Pixel Assets Config

export const BIOMES = [
  {
    id: 'forest',
    name: '좀비 초원',
    tint: 'rgba(255, 215, 130, 0.08)',
    particleColor: '#fff3b0',
    particleKind: 'mote',
    obstacles: [
      { kind: 'zombie', name: '좀비', hpMult: 1.0, goldMult: 1.0 },
      { kind: 'slime', name: '슬라임', hpMult: 0.8, goldMult: 0.9 },
      { kind: 'chest', name: '보물상자', hpMult: 1.1, goldMult: 3.6, isTreasure: true },
    ],
    boss: { kind: 'king', name: '좀비킹', hpMult: 7.5, goldMult: 8.5 },
  },
  {
    id: 'snow',
    name: '해골 설원',
    tint: 'rgba(130, 215, 255, 0.12)',
    particleColor: '#ffffff',
    particleKind: 'snow',
    obstacles: [
      { kind: 'skeleton', name: '해골병사', hpMult: 1.15, goldMult: 1.2 },
      { kind: 'zombie', name: '얼음 좀비', hpMult: 1.3, goldMult: 1.35 },
      { kind: 'slime', name: '슬라임', hpMult: 1.0, goldMult: 1.1 },
      { kind: 'chest', name: '보물상자', hpMult: 1.2, goldMult: 4.0, isTreasure: true },
    ],
    boss: { kind: 'king', name: '설원의 좀비킹', hpMult: 8.8, goldMult: 9.5 },
  },
  {
    id: 'shrine',
    name: '악마 협곡',
    tint: 'rgba(255, 110, 175, 0.18)',
    particleColor: '#ffb3d9',
    particleKind: 'petal',
    obstacles: [
      { kind: 'imp', name: '꼬마악마', hpMult: 1.3, goldMult: 1.4 },
      { kind: 'skeleton', name: '해골병사', hpMult: 1.4, goldMult: 1.45 },
      { kind: 'chest', name: '보물상자', hpMult: 1.25, goldMult: 4.4, isTreasure: true },
    ],
    boss: { kind: 'king', name: '마왕 좀비킹', hpMult: 9.8, goldMult: 11.0 },
  },
];

// Classic adorable fluffy foxes (NO fennec!)
export const FOXES = [
  {
    id: 'red',
    name: '호두',
    title: '권총잡이 대장',
    desc: '빠른 손놀림. 전체 연사속도 +15%',
    spriteKey: 'fox_red',
    unlockCost: 0,
    unlockStage: 1,
    buff: { fireRate: 0.15 },
    slotPos: { x: 0.17, y: 0.44 },
    weaponOffset: { x: 24, y: -16 },
  },
  {
    id: 'arctic',
    name: '눈송이',
    title: '저격수',
    desc: '한 발 한 발이 묵직. 전체 공격력 +35%',
    spriteKey: 'fox_arctic',
    unlockCost: 220,
    unlockStage: 1,
    buff: { damage: 0.35 },
    slotPos: { x: 0.085, y: 0.33 },
    weaponOffset: { x: 24, y: -16 },
  },
  {
    id: 'sakura',
    name: '모래',
    title: '카우보이 샷거너',
    desc: '급소만 노린다. 치명타 확률 +20%',
    spriteKey: 'fox_sakura',
    unlockCost: 1350,
    unlockStage: 2,
    buff: { critChance: 0.2 },
    slotPos: { x: 0.17, y: 0.69 },
    weaponOffset: { x: 24, y: -16 },
  },
  {
    id: 'starlight',
    name: '루나',
    title: '미니건 특공대',
    desc: '쏟아지는 탄막. 모든 무기 기본 탄수 +1',
    spriteKey: 'fox_starlight',
    unlockCost: 8500,
    unlockStage: 3,
    buff: { extraShots: 1 },
    slotPos: { x: 0.085, y: 0.80 },
    weaponOffset: { x: 24, y: -16 },
  },
];

export const WEAPONS = [
  {
    tier: 1,
    name: '권총',
    short: '권총',
    spriteKey: 'wpn_t1',
    badgeColor: '#ffb74d',
    damage: 11,
    fireRate: 1.6,
    shots: 1,
    spread: 0.06,
    bulletSpeed: 520,
    bulletStyle: 'pellet',
    color: '#ffd84a',
    glow: '#fff8d6',
    recoil: 4,
  },
  {
    tier: 2,
    name: '기관단총',
    short: 'SMG',
    spriteKey: 'wpn_t2',
    badgeColor: '#4dd0e1',
    damage: 18,
    fireRate: 2.35,
    shots: 2,
    spread: 0.12,
    bulletSpeed: 560,
    bulletStyle: 'twin',
    color: '#ffe066',
    glow: '#e0fcff',
    recoil: 4.5,
  },
  {
    tier: 3,
    name: '샷건',
    short: '샷건',
    spriteKey: 'wpn_t3',
    badgeColor: '#ff7043',
    damage: 27,
    fireRate: 1.8,
    shots: 3,
    spread: 0.25,
    bulletSpeed: 540,
    bulletStyle: 'foxfire',
    color: '#ffb03a',
    glow: '#ffe5b4',
    recoil: 6,
  },
  {
    tier: 4,
    name: '미니건',
    short: '미니건',
    spriteKey: 'wpn_t4',
    badgeColor: '#29b6f6',
    damage: 38,
    fireRate: 3.4,
    shots: 2,
    spread: 0.16,
    bulletSpeed: 620,
    bulletStyle: 'vulcan',
    color: '#ffd84a',
    glow: '#ffffff',
    recoil: 4.5,
  },
  {
    tier: 5,
    name: '로켓런처',
    short: '로켓',
    spriteKey: 'wpn_t5',
    badgeColor: '#ff595e',
    damage: 120,
    fireRate: 1.4,
    shots: 2,
    spread: 0.18,
    bulletSpeed: 440,
    bulletStyle: 'rocket',
    splash: 72,
    color: '#ff8a3a',
    glow: '#ffd6a5',
    recoil: 8,
  },
  {
    tier: 6,
    name: '플라즈마건',
    short: '플라즈마',
    spriteKey: 'wpn_t6',
    badgeColor: '#4cc9f0',
    damage: 180,
    fireRate: 2.1,
    shots: 3,
    spread: 0.2,
    bulletSpeed: 660,
    bulletStyle: 'plasma',
    pierce: 2,
    color: '#7fe3ff',
    glow: '#ffffff',
    recoil: 6.5,
  },
  {
    tier: 7,
    name: '유도미사일',
    short: '유도탄',
    spriteKey: 'wpn_t7',
    badgeColor: '#ff66c4',
    damage: 275,
    fireRate: 1.95,
    shots: 4,
    spread: 0.36,
    bulletSpeed: 460,
    bulletStyle: 'homing',
    homing: true,
    splash: 56,
    color: '#ff9f43',
    glow: '#ffe0f4',
    recoil: 7,
  },
  {
    tier: 8,
    name: '레일건',
    short: '레일건',
    spriteKey: 'wpn_t8',
    badgeColor: '#ffd166',
    damage: 580,
    fireRate: 1.7,
    shots: 3,
    spread: 0.16,
    bulletSpeed: 760,
    bulletStyle: 'rail',
    pierce: 3,
    baseChain: 2,
    color: '#fff27a',
    glow: '#ffffff',
    recoil: 8.5,
  },
  {
    tier: 9,
    name: '박격포',
    short: '박격포',
    spriteKey: 'wpn_t9',
    badgeColor: '#b388ff',
    damage: 840,
    fireRate: 2.35,
    shots: 5,
    spread: 0.35,
    bulletSpeed: 590,
    bulletStyle: 'star',
    splash: 80,
    color: '#ffb03a',
    glow: '#ffffff',
    recoil: 8,
  },
  {
    tier: 10,
    name: '궤도포',
    short: '궤도포',
    spriteKey: 'wpn_t10',
    badgeColor: '#5ef2ff',
    damage: 1550,
    fireRate: 2.65,
    shots: 7,
    spread: 0.46,
    bulletSpeed: 640,
    bulletStyle: 'nova',
    splash: 95,
    pierce: 2,
    homing: true,
    color: '#9ff3ff',
    glow: '#ff99e5',
    recoil: 9.5,
  },
];

export const CHIPS = {
  split: {
    id: 'split',
    name: '멀티샷 탄',
    short: '멀티샷',
    spriteKey: 'chip_split',
    color: '#4cc9f0',
    desc: (lv) => `인접 무기 발사 탄수 +${lv}`,
    maxLevel: 3,
    values: [1, 2, 3],
  },
  foxfire: {
    id: 'foxfire',
    name: '폭발탄',
    short: '폭발탄',
    spriteKey: 'chip_foxfire',
    color: '#ff7b54',
    desc: (lv) => `인접 무기 폭발화 + 피해 +${[35, 75, 130][lv - 1]}%`,
    maxLevel: 3,
    values: [0.35, 0.75, 1.3],
  },
  chain: {
    id: 'chain',
    name: '전격탄',
    short: '전격탄',
    spriteKey: 'chip_chain',
    color: '#ffd94a',
    desc: (lv) => `인접 무기 연쇄 전격 ${[2, 3, 5][lv - 1]}타겟`,
    maxLevel: 3,
    values: [2, 3, 5],
  },
  haste: {
    id: 'haste',
    name: '속사 탄창',
    short: '속사',
    spriteKey: 'chip_haste',
    color: '#4ce098',
    desc: (lv) => `인접 무기 연사속도 +${[45, 95, 160][lv - 1]}%`,
    maxLevel: 3,
    values: [0.45, 0.95, 1.6],
  },
};

export const CHIP_KEYS = Object.keys(CHIPS);

export const GOLD_UPGRADES = [
  { id: 'atk', name: '화력 강화', desc: '모든 무기 공격력 +20%', baseCost: 50, costScale: 1.48, maxLevel: 50 },
  { id: 'rate', name: '연사 강화', desc: '모든 무기 연사속도 +10%', baseCost: 80, costScale: 1.55, maxLevel: 30 },
  { id: 'gold', name: '보물 감별', desc: '골드 획득량 +25%', baseCost: 65, costScale: 1.52, maxLevel: 40 },
  { id: 'crit', name: '급소 포착', desc: '치명타 확률 +4% (피해 2배)', baseCost: 110, costScale: 1.62, maxLevel: 15 },
];

export const PRESTIGE_UPGRADES = [
  { id: 'baseShots', name: '탄수 증가', desc: '모든 무기 기본 발사 탄수 +1', baseCost: 4, costScale: 2.5, maxLevel: 3 },
  { id: 'startTier', name: '고급 무기 소환', desc: '무기 소환 시 시작 등급 +1', baseCost: 3, costScale: 2.4, maxLevel: 4 },
  { id: 'orbAtk', name: '영구 화력 증폭', desc: '전체 공격력 +50% (영구)', baseCost: 2, costScale: 1.65, maxLevel: 20 },
  { id: 'orbGold', name: '황금 축복', desc: '골드 획득량 +60% (영구)', baseCost: 2, costScale: 1.65, maxLevel: 20 },
  { id: 'autoMerge', name: '자동 합성', desc: '2.5초마다 같은 무기/칩 자동 합성 토글', baseCost: 3, costScale: 1, maxLevel: 1 },
];

export const BOARD_COLS = 4;
export const BOARD_ROWS = 3;
export const BOARD_SIZE = BOARD_COLS * BOARD_ROWS;

export function formatNum(n) {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 1000) return Math.floor(n).toString();
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let idx = -1;
  let val = abs;
  while (val >= 1000 && idx < units.length - 1) {
    val /= 1000;
    idx++;
  }
  const sign = n < 0 ? '-' : '';
  return `${sign}${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)}${units[idx]}`;
}

export function getBiomeForStage(stage) {
  const idx = Math.floor((stage - 1) / 2) % BIOMES.length;
  return BIOMES[idx];
}

export function getStageHpBase(stage, wave) {
  const totalWave = (stage - 1) * 5 + (wave - 1);
  return Math.floor(42 * Math.pow(1.38, totalWave));
}

export function getStageGoldBase(stage, wave) {
  const totalWave = (stage - 1) * 5 + (wave - 1);
  return Math.floor(14 * Math.pow(1.27, totalWave));
}

export function getWeaponSummonCost(count) {
  return Math.floor(20 * Math.pow(1.24, count));
}

export function getChipSummonCost(count) {
  return Math.floor(55 * Math.pow(1.36, count));
}

// ── Slot machine (Slotbound-style) ─────────────────────────────
// 3x3 reels. Matching lines (rows / cols / diagonals) upgrade the reward.
export const SLOT_SYMBOLS = [
  { id: 'gun', weight: 34, label: '무기' },
  { id: 'split', weight: 9, label: '멀티샷', chip: true },
  { id: 'foxfire', weight: 9, label: '폭발탄', chip: true },
  { id: 'chain', weight: 9, label: '전격탄', chip: true },
  { id: 'haste', weight: 9, label: '속사', chip: true },
  { id: 'coin', weight: 22, label: '골드' },
  { id: 'star', weight: 6, label: '프리즘' },
];

export const SLOT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function getSlotSpinCost(count) {
  return Math.floor(getWeaponSummonCost(count) * 1.4);
}

// Random option rolled on every slot-spawned weapon
export const WEAPON_OPTIONS = {
  dmg: { tag: '공', name: '공격력', color: '#ff6b6b', min: 0.15, max: 0.4, fmt: (v) => `+${Math.round(v * 100)}%` },
  rate: { tag: '속', name: '연사', color: '#4ce098', min: 0.1, max: 0.3, fmt: (v) => `+${Math.round(v * 100)}%` },
  crit: { tag: '치', name: '치명', color: '#ffd94a', min: 0.05, max: 0.15, fmt: (v) => `+${Math.round(v * 100)}%` },
  shots: { tag: '탄', name: '탄수', color: '#4cc9f0', min: 1, max: 1, fmt: (v) => `+${v}` },
};

// Absorb: feeding a lower-tier weapon into a higher one grants permanent power
export const ABSORB_DMG_PER_TIER = 0.08;

// ── 총잡이 고양이-style systems ────────────────────────────────
// Letter grades per weapon tier (merge same grade -> next grade)
export const GRADES = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'Z', 'ZZ', 'ZZZ'];
export const GRADE_COLORS = ['#b8b8c8', '#7ed957', '#4cc9f0', '#b06cff', '#ffd94a', '#ffa53a', '#ff5e7e', '#ff4fd8', '#9d6bff', '#5ef0ff'];
export function gradeOf(tier) {
  return GRADES[Math.max(0, Math.min(GRADES.length - 1, tier - 1))];
}
export function gradeColor(tier) {
  return GRADE_COLORS[Math.max(0, Math.min(GRADE_COLORS.length - 1, tier - 1))];
}

// Diamond gun draw: costs gems, rolls grade offset above base tier
export const GEM_GACHA_COST = 15;
export const GEM_GACHA_WEIGHTS = [55, 27, 12, 4.5, 1.2, 0.3]; // +0 .. +5 grades

// Breakable map obstacles that block the path (drop cash / diamonds)
export const MAP_OBSTACLES = {
  tree: { name: '나무', hpMult: 1.6, goldMult: 2.0, w: 58, h: 70 },
  rock: { name: '바위', hpMult: 2.0, goldMult: 2.4, w: 54, h: 46 },
  gemtree: { name: '다이아 나무', hpMult: 2.2, goldMult: 1.5, w: 60, h: 72, gems: true },
};

// Vampire Survivors-style level-up skills (pick 1 of 3 during a run)
export const RUN_SKILLS = [
  { id: 'atk', icon: '⚔️', name: '화력 증폭', desc: '이번 판 모든 무기 공격력 +25%', color: '#ff6b6b' },
  { id: 'rate', icon: '⚡', name: '광속 연사', desc: '이번 판 연사속도 +20%', color: '#ffd94a' },
  { id: 'shots', icon: '🎯', name: '탄막 확장', desc: '이번 판 모든 무기 발사 탄수 +1', color: '#4cc9f0' },
  { id: 'crit', icon: '💥', name: '치명 일격', desc: '이번 판 치명타 확률 +12%', color: '#ff8ae2' },
  { id: 'speed', icon: '👟', name: '신속 기동', desc: '여우 부대 이동속도 +20%', color: '#7ed957' },
  { id: 'magnet', icon: '🧲', name: '경험치 자석', desc: '보석 흡수 범위 +45%', color: '#5ef0ff' },
  { id: 'heal', icon: '❤️', name: '긴급 회복', desc: 'HP 40% 회복 + 최대 HP +15', color: '#ff5e7e' },
  { id: 'gold', icon: '💰', name: '보급 잭팟', desc: '즉시 보너스 골드 + 피버 35% 충전', color: '#ffa53a' },
];

export function getUpgradeCost(upg, level) {
  return Math.floor(upg.baseCost * Math.pow(upg.costScale, level));
}

export function calcPrestigeOrbs(maxStage) {
  if (maxStage < 3) return 0;
  return Math.floor(Math.pow(maxStage - 1, 1.55) * 2.2);
}

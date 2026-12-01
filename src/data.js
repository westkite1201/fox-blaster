// Fox Blaster — Core Game Data, Cute Classic Fox Squad & 2.5D Pixel Assets Config

export const BIOMES = [
  {
    id: 'forest',
    name: '햇살 여우숲',
    bgKey: 'bg_forest',
    tint: 'rgba(255, 215, 130, 0.08)',
    particleColor: '#fff3b0',
    particleKind: 'mote',
    obstacles: [
      { kind: 'stump', name: '심술 그루터기', hpMult: 1.0, goldMult: 1.0 },
      { kind: 'crystal', name: '수정 광맥', hpMult: 1.35, goldMult: 1.35 },
      { kind: 'chest', name: '여우 보물상자', hpMult: 1.1, goldMult: 3.6, isTreasure: true },
    ],
    boss: { kind: 'golem', name: '숲의 수호 골렘', hpMult: 7.5, goldMult: 8.5 },
  },
  {
    id: 'snow',
    name: '눈꽃 여우마을',
    bgKey: 'bg_snow',
    tint: 'rgba(130, 215, 255, 0.12)',
    particleColor: '#ffffff',
    particleKind: 'snow',
    obstacles: [
      { kind: 'crystal', name: '빙정 크리스탈', hpMult: 1.15, goldMult: 1.25 },
      { kind: 'stump', name: '서리 그루터기', hpMult: 1.4, goldMult: 1.4 },
      { kind: 'chest', name: '설원 보물상자', hpMult: 1.2, goldMult: 4.0, isTreasure: true },
    ],
    boss: { kind: 'golem', name: '설원 수호 골렘', hpMult: 8.8, goldMult: 9.5 },
  },
  {
    id: 'shrine',
    name: '황혼 여우신사',
    bgKey: 'bg_forest',
    tint: 'rgba(255, 110, 175, 0.18)',
    particleColor: '#ffb3d9',
    particleKind: 'petal',
    obstacles: [
      { kind: 'stump', name: '요괴 고목', hpMult: 1.25, goldMult: 1.35 },
      { kind: 'crystal', name: '영혼 수정석', hpMult: 1.5, goldMult: 1.55 },
      { kind: 'chest', name: '신사 보물상자', hpMult: 1.25, goldMult: 4.4, isTreasure: true },
    ],
    boss: { kind: 'golem', name: '고대 여우 골렘왕', hpMult: 9.8, goldMult: 11.0 },
  },
];

// Classic adorable fluffy foxes (NO fennec!)
export const FOXES = [
  {
    id: 'red',
    name: '호두',
    title: '붉은여우 대장',
    desc: '폭신한 꼬리의 주인공! 전체 연사속도 +15%',
    spriteKey: 'fox_red',
    unlockCost: 0,
    unlockStage: 1,
    buff: { fireRate: 0.15 },
    slotPos: { x: 0.21, y: 0.78 },
    weaponOffset: { x: 24, y: -32 },
  },
  {
    id: 'arctic',
    name: '눈송이',
    title: '북극여우 저격수',
    desc: '포근한 목도리! 전체 공격력 +35%',
    spriteKey: 'fox_arctic',
    unlockCost: 220,
    unlockStage: 1,
    buff: { damage: 0.35 },
    slotPos: { x: 0.12, y: 0.67 },
    weaponOffset: { x: 22, y: -26 },
  },
  {
    id: 'sakura',
    name: '꽃비',
    title: '벚꽃여우 사수',
    desc: '행운의 방울! 치명타 확률 +20%',
    spriteKey: 'fox_sakura',
    unlockCost: 1350,
    unlockStage: 2,
    buff: { critChance: 0.2 },
    slotPos: { x: 0.13, y: 0.89 },
    weaponOffset: { x: 22, y: -26 },
  },
  {
    id: 'starlight',
    name: '루나',
    title: '별빛 검은여우',
    desc: '별빛 탄막! 모든 무기 기본 탄수 +1',
    spriteKey: 'fox_starlight',
    unlockCost: 8500,
    unlockStage: 3,
    buff: { extraShots: 1 },
    slotPos: { x: 0.27, y: 0.63 },
    weaponOffset: { x: 22, y: -26 },
  },
];

export const WEAPONS = [
  {
    tier: 1,
    name: '도토리 블래스터',
    short: '도토리건',
    spriteKey: 'wpn_blaster',
    badgeColor: '#ffb74d',
    damage: 11,
    fireRate: 1.6,
    shots: 1,
    spread: 0.06,
    bulletSpeed: 520,
    bulletStyle: 'pellet',
    color: '#ffd166',
    glow: '#fff8d6',
    recoil: 4,
  },
  {
    tier: 2,
    name: '쌍열 아쿠아 SMG',
    short: '아쿠아SMG',
    spriteKey: 'wpn_smg',
    badgeColor: '#4dd0e1',
    damage: 18,
    fireRate: 2.35,
    shots: 2,
    spread: 0.12,
    bulletSpeed: 560,
    bulletStyle: 'twin',
    color: '#5ef2ff',
    glow: '#e0fcff',
    recoil: 4.5,
  },
  {
    tier: 3,
    name: '여우불 샷건',
    short: '여우샷건',
    spriteKey: 'wpn_blaster',
    badgeColor: '#ff7043',
    damage: 27,
    fireRate: 1.8,
    shots: 3,
    spread: 0.25,
    bulletSpeed: 540,
    bulletStyle: 'foxfire',
    color: '#ff7b54',
    glow: '#ffe5b4',
    recoil: 6,
  },
  {
    tier: 4,
    name: '스톰 트윈 발칸',
    short: '트윈발칸',
    spriteKey: 'wpn_smg',
    badgeColor: '#29b6f6',
    damage: 38,
    fireRate: 3.4,
    shots: 2,
    spread: 0.16,
    bulletSpeed: 620,
    bulletStyle: 'vulcan',
    color: '#ffe066',
    glow: '#ffffff',
    recoil: 4.5,
  },
  {
    tier: 5,
    name: '당근 화염 로켓포',
    short: '화염로켓',
    spriteKey: 'wpn_rocket',
    badgeColor: '#ff595e',
    damage: 120,
    fireRate: 1.4,
    shots: 2,
    spread: 0.18,
    bulletSpeed: 440,
    bulletStyle: 'rocket',
    splash: 72,
    color: '#ff595e',
    glow: '#ffd6a5',
    recoil: 8,
  },
  {
    tier: 6,
    name: '플라즈마 쌍열포',
    short: '플라즈마',
    spriteKey: 'wpn_nova',
    badgeColor: '#4cc9f0',
    damage: 180,
    fireRate: 2.1,
    shots: 3,
    spread: 0.2,
    bulletSpeed: 660,
    bulletStyle: 'plasma',
    pierce: 2,
    color: '#4cc9f0',
    glow: '#ffffff',
    recoil: 6.5,
  },
  {
    tier: 7,
    name: '유도 여우불 포드',
    short: '유도포드',
    spriteKey: 'wpn_rocket',
    badgeColor: '#ff66c4',
    damage: 275,
    fireRate: 1.95,
    shots: 4,
    spread: 0.36,
    bulletSpeed: 460,
    bulletStyle: 'homing',
    homing: true,
    splash: 56,
    color: '#ff66c4',
    glow: '#ffe0f4',
    recoil: 7,
  },
  {
    tier: 8,
    name: '썬더 스타 레일건',
    short: '스타레일',
    spriteKey: 'wpn_nova',
    badgeColor: '#ffd166',
    damage: 580,
    fireRate: 1.7,
    shots: 3,
    spread: 0.16,
    bulletSpeed: 760,
    bulletStyle: 'rail',
    pierce: 3,
    baseChain: 2,
    color: '#ffe66d',
    glow: '#ffffff',
    recoil: 8.5,
  },
  {
    tier: 9,
    name: '메테오 캐논',
    short: '메테오포',
    spriteKey: 'wpn_rocket',
    badgeColor: '#b388ff',
    damage: 840,
    fireRate: 2.35,
    shots: 5,
    spread: 0.35,
    bulletSpeed: 590,
    bulletStyle: 'star',
    splash: 80,
    color: '#b388ff',
    glow: '#ffffff',
    recoil: 8,
  },
  {
    tier: 10,
    name: '별빛 노바 캐논',
    short: '노바캐논',
    spriteKey: 'wpn_nova',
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
    color: '#5ef2ff',
    glow: '#ff99e5',
    recoil: 9.5,
  },
];

export const CHIPS = {
  split: {
    id: 'split',
    name: '분열 칩',
    short: '분열',
    spriteKey: 'chip_split',
    color: '#4cc9f0',
    desc: (lv) => `인접 무기 발사 탄수 +${lv}`,
    maxLevel: 3,
    values: [1, 2, 3],
  },
  foxfire: {
    id: 'foxfire',
    name: '여우불 칩',
    short: '여우불',
    spriteKey: 'chip_foxfire',
    color: '#ff7b54',
    desc: (lv) => `인접 무기 폭발화 + 피해 +${[35, 75, 130][lv - 1]}%`,
    maxLevel: 3,
    values: [0.35, 0.75, 1.3],
  },
  chain: {
    id: 'chain',
    name: '번개 칩',
    short: '번개',
    spriteKey: 'chip_chain',
    color: '#ffd94a',
    desc: (lv) => `인접 무기 연쇄 번개 ${[2, 3, 5][lv - 1]}타겟`,
    maxLevel: 3,
    values: [2, 3, 5],
  },
  haste: {
    id: 'haste',
    name: '오버클럭 칩',
    short: '가속',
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
  { id: 'rate', name: '탄막 가속', desc: '모든 무기 연사속도 +10%', baseCost: 80, costScale: 1.55, maxLevel: 30 },
  { id: 'gold', name: '보물 감별', desc: '골드 획득량 +25%', baseCost: 65, costScale: 1.52, maxLevel: 40 },
  { id: 'crit', name: '급소 포착', desc: '치명타 확률 +4% (피해 2배)', baseCost: 110, costScale: 1.62, maxLevel: 15 },
];

export const PRESTIGE_UPGRADES = [
  { id: 'baseShots', name: '별빛 탄막 증폭', desc: '모든 무기 기본 발사 탄수 +1', baseCost: 4, costScale: 2.5, maxLevel: 3 },
  { id: 'startTier', name: '고급 무기 소환', desc: '무기 소환 시 시작 등급 +1', baseCost: 3, costScale: 2.4, maxLevel: 4 },
  { id: 'orbAtk', name: '영구 화력 증폭', desc: '전체 공격력 +50% (영구)', baseCost: 2, costScale: 1.65, maxLevel: 20 },
  { id: 'orbGold', name: '황금 여우 축복', desc: '골드 획득량 +60% (영구)', baseCost: 2, costScale: 1.65, maxLevel: 20 },
  { id: 'autoMerge', name: '자동 머지 요정', desc: '2.5초마다 같은 무기/칩 자동 합성 토글', baseCost: 3, costScale: 1, maxLevel: 1 },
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

export function getUpgradeCost(upg, level) {
  return Math.floor(upg.baseCost * Math.pow(upg.costScale, level));
}

export function calcPrestigeOrbs(maxStage) {
  if (maxStage < 3) return 0;
  return Math.floor(Math.pow(maxStage - 1, 1.55) * 2.2);
}

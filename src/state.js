// Game State, Persistence, Synergy Calculation & Board Logic

import {
  BOARD_COLS,
  BOARD_ROWS,
  BOARD_SIZE,
  CHIPS,
  CHIP_KEYS,
  FOXES,
  GOLD_UPGRADES,
  PRESTIGE_UPGRADES,
  WEAPONS,
  calcPrestigeOrbs,
  getChipSummonCost,
  getStageGoldBase,
  getUpgradeCost,
  getWeaponSummonCost,
  getSlotSpinCost,
  SLOT_SYMBOLS,
  SLOT_LINES,
  WEAPON_OPTIONS,
  ABSORB_DMG_PER_TIER,
  GEM_GACHA_COST,
  GEM_GACHA_WEIGHTS,
} from './data.js';

const SAVE_KEY = 'fox_blaster_save_v1';

export function createInitialState() {
  const board = new Array(BOARD_SIZE).fill(null);
  // Start with 2 cute tier-1 weapons + 1 Split chip right next to them so players immediately feel synergy!
  board[1] = { type: 'weapon', tier: 1 };
  board[5] = { type: 'chip', chipId: 'split', level: 1 };
  board[6] = { type: 'weapon', tier: 1 };

  return {
    gold: 60,
    gems: 45,
    orbs: 0,
    stage: 1,
    wave: 1,
    maxStage: 1,
    farmingBossLock: false,
    unlockedFoxes: ['red'],
    discoveredTiers: [1],
    board,
    weaponSummons: 0,
    chipSummons: 0,
    goldUpgrades: { atk: 0, rate: 0, gold: 0, crit: 0 },
    prestigeUpgrades: { baseShots: 0, startTier: 0, orbAtk: 0, orbGold: 0, autoMerge: 0 },
    autoMergeOn: false,
    autoBattleOn: true,
    totalKills: 0,
    lastSavedAt: Date.now(),
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: createInitialState(), offlineReward: null };
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    const state = {
      ...base,
      ...parsed,
      goldUpgrades: { ...base.goldUpgrades, ...(parsed.goldUpgrades || {}) },
      prestigeUpgrades: { ...base.prestigeUpgrades, ...(parsed.prestigeUpgrades || {}) },
    };
    if (!Array.isArray(state.board) || state.board.length !== BOARD_SIZE) {
      state.board = base.board;
    }
    // Migrate legacy fennec fox save -> classic red fox
    if (Array.isArray(state.unlockedFoxes)) {
      state.unlockedFoxes = Array.from(
        new Set(state.unlockedFoxes.map((id) => (id === 'fennec' ? 'red' : id === 'shadow' ? 'starlight' : id)))
      );
      if (!state.unlockedFoxes.includes('red')) state.unlockedFoxes.unshift('red');
    } else {
      state.unlockedFoxes = ['red'];
    }

    // Calculate offline idle rewards (if away >= 20 seconds, capped at 8 hours)
    let offlineReward = null;
    const elapsedSec = Math.min(8 * 3600, Math.floor((Date.now() - (state.lastSavedAt || Date.now())) / 1000));
    if (elapsedSec >= 20) {
      const gps = estimateGoldPerSec(state);
      const earned = Math.max(15, Math.floor(gps * elapsedSec * 0.55));
      state.gold += earned;
      offlineReward = { elapsedSec, earned };
    }
    return { state, offlineReward };
  } catch {
    return { state: createInitialState(), offlineReward: null };
  }
}

export function saveState(state) {
  try {
    state.lastSavedAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getAdjacentIndices(index) {
  const r = Math.floor(index / BOARD_COLS);
  const c = index % BOARD_COLS;
  const res = [];
  if (r > 0) res.push((r - 1) * BOARD_COLS + c);
  if (r < BOARD_ROWS - 1) res.push((r + 1) * BOARD_COLS + c);
  if (c > 0) res.push(r * BOARD_COLS + (c - 1));
  if (c < BOARD_COLS - 1) res.push(r * BOARD_COLS + (c + 1));
  return res;
}

export function getGlobalBonuses(state) {
  let damageMult = 1 + (state.goldUpgrades.atk || 0) * 0.2;
  damageMult *= 1 + (state.prestigeUpgrades.orbAtk || 0) * 0.5;
  const codexBonus = Math.max(0, (state.discoveredTiers?.length || 1) - 1) * 0.1;
  damageMult *= 1 + codexBonus;

  let fireRateMult = 1 + (state.goldUpgrades.rate || 0) * 0.1;
  let goldMult = 1 + (state.goldUpgrades.gold || 0) * 0.25;
  goldMult *= 1 + (state.prestigeUpgrades.orbGold || 0) * 0.6;

  let critChance = 0.06 + (state.goldUpgrades.crit || 0) * 0.04;
  let extraShots = state.prestigeUpgrades.baseShots || 0;

  for (const foxId of state.unlockedFoxes) {
    const fox = FOXES.find((f) => f.id === foxId);
    if (!fox) continue;
    if (fox.buff.damage) damageMult *= 1 + fox.buff.damage;
    if (fox.buff.fireRate) fireRateMult *= 1 + fox.buff.fireRate;
    if (fox.buff.critChance) critChance += fox.buff.critChance;
    if (fox.buff.extraShots) extraShots += fox.buff.extraShots;
    if (fox.buff.gold) goldMult *= 1 + fox.buff.gold;
  }

  return {
    damageMult,
    fireRateMult,
    goldMult,
    critChance: Math.min(0.85, critChance),
    extraShots,
  };
}

// Compute effective weapon specs + synergy connections for every cell on the board
export function computeBoardSynergies(state) {
  const bonuses = getGlobalBonuses(state);
  const weaponSpecs = new Map(); // cellIdx -> computed stats
  const links = []; // { from: chipIdx, to: weaponIdx, chipId, color }

  for (let i = 0; i < BOARD_SIZE; i++) {
    const cell = state.board[i];
    if (!cell || cell.type !== 'weapon') continue;

    const base = WEAPONS[Math.min(WEAPONS.length - 1, cell.tier - 1)];
    let extraShots = bonuses.extraShots;
    let foxfireBonus = 0;
    let chainCount = base.baseChain || 0;
    let hasteBonus = 0;
    const activeChips = [];

    for (const adj of getAdjacentIndices(i)) {
      const n = state.board[adj];
      if (!n || n.type !== 'chip') continue;
      const chipDef = CHIPS[n.chipId];
      if (!chipDef) continue;
      const val = chipDef.values[Math.min(chipDef.values.length - 1, n.level - 1)];

      links.push({ from: adj, to: i, chipId: n.chipId, color: chipDef.color });
      activeChips.push({ chipId: n.chipId, level: n.level, color: chipDef.color });

      if (n.chipId === 'split') extraShots += val;
      if (n.chipId === 'foxfire') foxfireBonus += val;
      if (n.chipId === 'chain') chainCount += val;
      if (n.chipId === 'haste') hasteBonus += val;
    }

    // Slot random option + absorbed power
    const opt = cell.opt;
    let optDmg = 0;
    let optRate = 0;
    let critBonus = 0;
    if (opt && opt.kind === 'dmg') optDmg = opt.val;
    if (opt && opt.kind === 'rate') optRate = opt.val;
    if (opt && opt.kind === 'crit') critBonus = opt.val;
    if (opt && opt.kind === 'shots') extraShots += opt.val;
    const powerMult = 1 + (cell.power || 0) * ABSORB_DMG_PER_TIER;

    const totalShots = Math.min(14, base.shots + extraShots);
    const damage = base.damage * bonuses.damageMult * (1 + foxfireBonus) * (1 + optDmg) * powerMult;
    const fireRate = base.fireRate * bonuses.fireRateMult * (1 + hasteBonus) * (1 + optRate);
    const splash = (base.splash || 0) + (foxfireBonus > 0 ? 58 : 0);
    const spread = Math.min(0.62, base.spread + Math.max(0, extraShots) * 0.045);

    const dps = damage * totalShots * fireRate * (1 + Math.min(0.95, bonuses.critChance + critBonus));

    weaponSpecs.set(i, {
      cellIdx: i,
      base,
      tier: cell.tier,
      damage,
      fireRate,
      shots: totalShots,
      spread,
      splash,
      chainCount,
      critBonus,
      opt: opt || null,
      power: cell.power || 0,
      foxfire: foxfireBonus > 0,
      haste: hasteBonus > 0,
      split: extraShots > bonuses.extraShots,
      pierce: base.pierce || 1,
      homing: !!base.homing,
      activeChips,
      dps,
    });
  }

  let totalDps = 0;
  for (const spec of weaponSpecs.values()) totalDps += spec.dps;

  return { weaponSpecs, links, totalDps, bonuses };
}

export function estimateGoldPerSec(state) {
  const bonuses = getGlobalBonuses(state);
  const baseGold = getStageGoldBase(state.stage, state.wave);
  return Math.max(2, baseGold * bonuses.goldMult * 0.45);
}

export function findEmptySlot(state) {
  return state.board.findIndex((c) => c === null);
}

export function summonWeapon(state) {
  const cost = getWeaponSummonCost(state.weaponSummons);
  if (state.gold < cost) return { ok: false, reason: 'gold' };
  const empty = findEmptySlot(state);
  if (empty === -1) return { ok: false, reason: 'full' };

  const tier = Math.min(WEAPONS.length, 1 + (state.prestigeUpgrades.startTier || 0));
  state.gold -= cost;
  state.weaponSummons += 1;
  state.board[empty] = { type: 'weapon', tier };
  if (!state.discoveredTiers.includes(tier)) state.discoveredTiers.push(tier);
  return { ok: true, slot: empty, tier };
}

export function summonChip(state) {
  const cost = getChipSummonCost(state.chipSummons);
  if (state.gold < cost) return { ok: false, reason: 'gold' };
  const empty = findEmptySlot(state);
  if (empty === -1) return { ok: false, reason: 'full' };

  const chipId = CHIP_KEYS[Math.floor(Math.random() * CHIP_KEYS.length)];
  state.gold -= cost;
  state.chipSummons += 1;
  state.board[empty] = { type: 'chip', chipId, level: 1 };
  return { ok: true, slot: empty, chipId };
}

export function rollWeaponOption() {
  const r = Math.random();
  const kind = r < 0.36 ? 'dmg' : r < 0.68 ? 'rate' : r < 0.92 ? 'crit' : 'shots';
  const def = WEAPON_OPTIONS[kind];
  const val = kind === 'shots' ? 1 : +(def.min + Math.random() * (def.max - def.min)).toFixed(2);
  return { kind, val };
}

function rollSymbol() {
  const total = SLOT_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const s of SLOT_SYMBOLS) {
    r -= s.weight;
    if (r <= 0) return s.id;
  }
  return SLOT_SYMBOLS[0].id;
}

export function getBaseTier(state) {
  return Math.min(WEAPONS.length, 1 + (state.prestigeUpgrades.startTier || 0));
}

// Slotbound-style spin: 3x3 reels, 8 lines. Returns grid + resolved rewards.
export function spinSlot(state) {
  const cost = getSlotSpinCost(state.weaponSummons);
  if (state.gold < cost) return { ok: false, reason: 'gold' };
  if (findEmptySlot(state) === -1) return { ok: false, reason: 'full' };

  state.gold -= cost;
  state.weaponSummons += 1;

  const grid = Array.from({ length: 9 }, rollSymbol);
  const baseTier = getBaseTier(state);
  const lines = [];
  for (const line of SLOT_LINES) {
    const s = grid[line[0]];
    if (grid[line[1]] === s && grid[line[2]] === s) lines.push({ cells: line, symbol: s });
  }
  const starCount = grid.filter((g) => g === 'star').length;
  const jackpot = starCount >= 3 || lines.some((l) => l.symbol === 'star');

  // Build reward list
  const rewards = [];
  if (jackpot) rewards.push({ kind: 'weapon', tier: baseTier + 3, jackpot: true });
  for (const l of lines) {
    if (l.symbol === 'star') continue; // already covered by jackpot
    if (l.symbol === 'gun') rewards.push({ kind: 'weapon', tier: baseTier + 1 });
    else if (l.symbol === 'coin') rewards.push({ kind: 'gold', amount: cost * 3 });
    else rewards.push({ kind: 'chip', chipId: l.symbol, level: 2 });
  }
  if (rewards.length === 0) {
    const c = grid[4];
    if (c === 'gun') rewards.push({ kind: 'weapon', tier: baseTier });
    else if (c === 'coin') rewards.push({ kind: 'gold', amount: Math.floor(cost * 0.6) });
    else if (c === 'star') rewards.push({ kind: 'weapon', tier: baseTier + 1 });
    else rewards.push({ kind: 'chip', chipId: c, level: 1 });
  }

  // Apply rewards; overflow converts to gold
  const slots = [];
  let goldGained = 0;
  for (const rw of rewards) {
    if (rw.kind === 'gold') {
      goldGained += rw.amount;
      continue;
    }
    const empty = findEmptySlot(state);
    if (empty === -1) {
      goldGained += Math.floor(cost * (rw.kind === 'weapon' ? rw.tier : rw.level));
      rw.overflow = true;
      continue;
    }
    if (rw.kind === 'weapon') {
      rw.tier = Math.min(WEAPONS.length, rw.tier);
      rw.opt = rollWeaponOption();
      state.board[empty] = { type: 'weapon', tier: rw.tier, opt: rw.opt };
      if (!state.discoveredTiers.includes(rw.tier)) state.discoveredTiers.push(rw.tier);
    } else {
      state.board[empty] = { type: 'chip', chipId: rw.chipId, level: rw.level };
    }
    rw.slot = empty;
    slots.push(empty);
  }
  state.gold += goldGained;

  return { ok: true, cost, grid, lines, jackpot, rewards, slots, goldGained };
}

// 총잡이 고양이-style diamond gun draw: spend gems for a random-grade gun
export function gachaGun(state) {
  if ((state.gems || 0) < GEM_GACHA_COST) return { ok: false, reason: 'gems' };
  const empty = findEmptySlot(state);
  if (empty === -1) return { ok: false, reason: 'full' };
  state.gems -= GEM_GACHA_COST;

  const total = GEM_GACHA_WEIGHTS.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  let offset = 0;
  for (let i = 0; i < GEM_GACHA_WEIGHTS.length; i++) {
    r -= GEM_GACHA_WEIGHTS[i];
    if (r <= 0) { offset = i; break; }
  }
  const tier = Math.min(WEAPONS.length, getBaseTier(state) + offset);
  const opt = rollWeaponOption();
  const isNew = !state.discoveredTiers.includes(tier);
  state.board[empty] = { type: 'weapon', tier, opt };
  if (isNew) state.discoveredTiers.push(tier);
  return { ok: true, slot: empty, tier, opt, offset, isNew };
}

export function moveOrMergeCell(state, fromIdx, toIdx) {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= BOARD_SIZE || toIdx >= BOARD_SIZE) {
    return { action: 'none' };
  }
  const src = state.board[fromIdx];
  const dst = state.board[toIdx];
  if (!src) return { action: 'none' };

  // Merge Weapons (result keeps target's option, pools absorbed power)
  if (src.type === 'weapon' && dst && dst.type === 'weapon' && src.tier === dst.tier && src.tier < WEAPONS.length) {
    const newTier = src.tier + 1;
    const merged = { type: 'weapon', tier: newTier };
    const opt = dst.opt || src.opt;
    if (opt) merged.opt = opt;
    const power = (dst.power || 0) + (src.power || 0);
    if (power) merged.power = power;
    state.board[toIdx] = merged;
    state.board[fromIdx] = null;
    const isNew = !state.discoveredTiers.includes(newTier);
    if (isNew) state.discoveredTiers.push(newTier);
    return { action: 'merge_weapon', slot: toIdx, tier: newTier, isNew };
  }

  // Absorb: lower-tier weapon dropped onto a higher-tier weapon
  if (src.type === 'weapon' && dst && dst.type === 'weapon' && src.tier < dst.tier) {
    const gain = src.tier + (src.power || 0);
    state.board[toIdx] = { ...dst, power: (dst.power || 0) + gain };
    state.board[fromIdx] = null;
    return { action: 'absorb', slot: toIdx, gain, power: state.board[toIdx].power };
  }

  // Merge Chips
  if (
    src.type === 'chip' &&
    dst &&
    dst.type === 'chip' &&
    src.chipId === dst.chipId &&
    src.level === dst.level &&
    src.level < CHIPS[src.chipId].maxLevel
  ) {
    const newLevel = src.level + 1;
    state.board[toIdx] = { type: 'chip', chipId: src.chipId, level: newLevel };
    state.board[fromIdx] = null;
    return { action: 'merge_chip', slot: toIdx, chipId: src.chipId, level: newLevel };
  }

  // Swap or Move
  state.board[toIdx] = src;
  state.board[fromIdx] = dst;
  return { action: 'move', from: fromIdx, to: toIdx };
}

export function sellCell(state, idx) {
  const item = state.board[idx];
  if (!item) return 0;
  // Don't allow selling the last weapon
  if (item.type === 'weapon') {
    const weaponCount = state.board.filter((c) => c && c.type === 'weapon').length;
    if (weaponCount <= 1) return -1;
  }
  const refund =
    item.type === 'weapon'
      ? Math.max(10, Math.floor(getWeaponSummonCost(Math.max(0, state.weaponSummons - 1)) * 0.45 * item.tier))
      : Math.max(20, Math.floor(getChipSummonCost(Math.max(0, state.chipSummons - 1)) * 0.45 * item.level));
  state.gold += refund;
  state.board[idx] = null;
  return refund;
}

export function tryAutoMergeOnce(state) {
  // Prefer merging weapons first, then chips
  for (let i = 0; i < BOARD_SIZE; i++) {
    const a = state.board[i];
    if (!a) continue;
    for (let j = i + 1; j < BOARD_SIZE; j++) {
      const b = state.board[j];
      if (!b) continue;
      if (a.type === 'weapon' && b.type === 'weapon' && a.tier === b.tier && a.tier < WEAPONS.length) {
        return moveOrMergeCell(state, j, i);
      }
      if (
        a.type === 'chip' &&
        b.type === 'chip' &&
        a.chipId === b.chipId &&
        a.level === b.level &&
        a.level < CHIPS[a.chipId].maxLevel
      ) {
        return moveOrMergeCell(state, j, i);
      }
    }
  }
  return { action: 'none' };
}

export function buyFox(state, foxId) {
  if (state.unlockedFoxes.includes(foxId)) return false;
  const fox = FOXES.find((f) => f.id === foxId);
  if (!fox) return false;
  if (state.gold < fox.unlockCost || state.maxStage < fox.unlockStage) return false;
  state.gold -= fox.unlockCost;
  state.unlockedFoxes.push(foxId);
  return true;
}

export function buyGoldUpgrade(state, upgId) {
  const upg = GOLD_UPGRADES.find((u) => u.id === upgId);
  if (!upg) return false;
  const lv = state.goldUpgrades[upgId] || 0;
  if (lv >= upg.maxLevel) return false;
  const cost = getUpgradeCost(upg, lv);
  if (state.gold < cost) return false;
  state.gold -= cost;
  state.goldUpgrades[upgId] = lv + 1;
  return true;
}

export function buyPrestigeUpgrade(state, upgId) {
  const upg = PRESTIGE_UPGRADES.find((u) => u.id === upgId);
  if (!upg) return false;
  const lv = state.prestigeUpgrades[upgId] || 0;
  if (lv >= upg.maxLevel) return false;
  const cost = getUpgradeCost(upg, lv);
  if (state.orbs < cost) return false;
  state.orbs -= cost;
  state.prestigeUpgrades[upgId] = lv + 1;
  if (upgId === 'autoMerge') state.autoMergeOn = true;
  return true;
}

export function performPrestige(state) {
  const gain = calcPrestigeOrbs(state.maxStage);
  if (gain <= 0) return 0;
  state.orbs += gain;
  state.gold = 80;
  state.stage = 1;
  state.wave = 1;
  state.farmingBossLock = false;
  state.weaponSummons = 0;
  state.chipSummons = 0;
  state.goldUpgrades = { atk: 0, rate: 0, gold: 0, crit: 0 };

  const startTier = Math.min(WEAPONS.length, 1 + (state.prestigeUpgrades.startTier || 0));
  state.board = new Array(BOARD_SIZE).fill(null);
  state.board[1] = { type: 'weapon', tier: startTier };
  state.board[5] = { type: 'chip', chipId: 'split', level: 1 };
  state.board[6] = { type: 'weapon', tier: startTier };
  if (!state.discoveredTiers.includes(startTier)) state.discoveredTiers.push(startTier);
  return gain;
}

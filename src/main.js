// Fox Blaster — Main Entry, Asset Preload, Merge Board Drag-and-Drop & Game Loop

import { sfx } from './audio.js';
import {
  BOARD_SIZE,
  CHIPS,
  FOXES,
  GOLD_UPGRADES,
  PRESTIGE_UPGRADES,
  SLOT_SYMBOLS,
  WEAPONS,
  WEAPON_OPTIONS,
  calcPrestigeOrbs,
  formatNum,
  getBiomeForStage,
  getSlotSpinCost,
  getUpgradeCost,
  GEM_GACHA_COST,
  gradeOf,
  gradeColor,
} from './data.js';
import { BattleEngine } from './game.js';
import { getAssetURL, preloadAllAssets } from './sprites.js';
import {
  buyFox,
  buyGoldUpgrade,
  buyPrestigeUpgrade,
  computeBoardSynergies,
  createInitialState,
  gachaGun,
  getBaseTier,
  loadState,
  moveOrMergeCell,
  performPrestige,
  saveState,
  sellCell,
  spinSlot,
  tryAutoMergeOnce,
} from './state.js';

function getWeaponIconURL(tier) {
  const w = WEAPONS[Math.min(WEAPONS.length - 1, tier - 1)];
  return getAssetURL(w.spriteKey);
}

function getSymbolIconURL(sym) {
  if (sym === 'gun') return getWeaponIconURL(getBaseTier(state));
  if (sym === 'coin') return getAssetURL('slot_coin');
  if (sym === 'star') return getAssetURL('slot_star');
  return getAssetURL(CHIPS[sym].spriteKey);
}

function getChipIconURL(chipId) {
  return getAssetURL(CHIPS[chipId].spriteKey);
}

function getFoxIconURL(fox) {
  return getAssetURL(fox.spriteKey);
}

// Load State
const { state, offlineReward } = loadState();

// DOM Elements
const canvas = document.getElementById('battle-canvas');
const hudGold = document.getElementById('hud-gold');
const hudOrbs = document.getElementById('hud-orbs');
const hudStage = document.getElementById('hud-stage');
const hudDps = document.getElementById('hud-dps');
const btnRetryBoss = document.getElementById('btn-retry-boss');
const btnMute = document.getElementById('btn-mute');
const toastLayer = document.getElementById('toast-layer');

const mergeGridEl = document.getElementById('merge-grid');
const synergySvg = document.getElementById('synergy-svg');
const boardHint = document.getElementById('board-hint');
const btnAutoMerge = document.getElementById('btn-automerge');
const btnSpin = document.getElementById('btn-spin');
const costSpinEl = document.getElementById('cost-spin');
const hudGems = document.getElementById('hud-gems');
const btnGacha = document.getElementById('btn-gacha');
const costGachaEl = document.getElementById('cost-gacha');
const slotResultEl = document.getElementById('slot-result');
const reelEls = Array.from(document.querySelectorAll('#slot-grid .reel'));
let spinning = false;
const trashZone = document.getElementById('trash-zone');
const dragGhost = document.getElementById('drag-ghost');

const foxListEl = document.getElementById('fox-list');
const upgradeListEl = document.getElementById('upgrade-list');
const prestigeListEl = document.getElementById('prestige-list');
const prestigePreviewEl = document.getElementById('prestige-preview');
const btnPrestige = document.getElementById('btn-prestige');
const btnHardReset = document.getElementById('btn-hard-reset');

const offlineModal = document.getElementById('offline-modal');
const offlineMsg = document.getElementById('offline-msg');
const btnOfflineOk = document.getElementById('btn-offline-ok');

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastLayer.appendChild(el);
  if (toastLayer.children.length > 3) toastLayer.firstChild.remove();
  setTimeout(() => el.remove(), 2400);
}

const engine = new BattleEngine(canvas, state, {
  onHudChange: () => updateHudAndButtons(),
  onWaveClear: (newStage) => {
    const biome = getBiomeForStage(newStage);
    showToast(`🎉 스테이지 ${newStage} 돌파! (${biome.name})`);
    renderSquadTab();
    renderPrestigeTab();
    saveState(state);
  },
  onBossFail: () => {
    showToast('⏱️ 보스 시간 초과! 화력을 키워 [👑 보스도전]을 눌러주세요!');
    updateHudAndButtons();
  },
  onToast: (msg) => showToast(msg),
});

let currentSynergies = computeBoardSynergies(state);
engine.setSynergies(currentSynergies);

function refreshSynergies(popSlot = -1) {
  currentSynergies = computeBoardSynergies(state);
  engine.setSynergies(currentSynergies);
  renderBoard(popSlot);
  updateHudAndButtons();
}

function updateHudAndButtons() {
  hudGold.textContent = formatNum(state.gold);
  hudOrbs.textContent = formatNum(state.orbs);
  const biome = getBiomeForStage(state.stage);
  const waveText = state.farmingBossLock ? '파밍' : `${state.wave}/5`;
  hudStage.textContent = `${state.stage}-${waveText} ${biome.name}`;
  hudDps.textContent = `DPS ${formatNum(currentSynergies.totalDps)}`;

  btnRetryBoss.classList.toggle('hidden', !state.farmingBossLock);

  const sCost = getSlotSpinCost(state.weaponSummons);
  const hasSpace = state.board.some((c) => c === null);

  costSpinEl.textContent = hasSpace ? `${formatNum(sCost)} G` : '보드 가득';
  btnSpin.disabled = spinning || state.gold < sCost || !hasSpace;
  hudGems.textContent = formatNum(state.gems || 0);
  costGachaEl.textContent = hasSpace ? `💎${GEM_GACHA_COST}` : '보드 가득';
  btnGacha.disabled = spinning || (state.gems || 0) < GEM_GACHA_COST || !hasSpace;

  const autoUnlocked = (state.prestigeUpgrades.autoMerge || 0) > 0;
  btnAutoMerge.classList.toggle('hidden', !autoUnlocked);
  if (autoUnlocked) {
    btnAutoMerge.classList.toggle('on', state.autoMergeOn);
    btnAutoMerge.textContent = state.autoMergeOn ? '자동머지 ON' : '자동머지 OFF';
  }

  updateBuyButtonStates();
  updateQuickBar();
}

// 총잡이 고양이-style POWER / SPEED / MONEY quick upgrades on the battlefield
function updateQuickBar() {
  for (const btn of document.querySelectorAll('.quick-btn')) {
    const upg = GOLD_UPGRADES.find((u) => u.id === btn.dataset.quick);
    const lv = state.goldUpgrades[upg.id] || 0;
    const maxed = lv >= upg.maxLevel;
    const cost = getUpgradeCost(upg, lv);
    btn.querySelector('.q-lv').textContent = `Lv.${lv}`;
    btn.querySelector('.q-cost').textContent = maxed ? 'MAX' : formatNum(cost);
    btn.disabled = maxed || state.gold < cost;
  }
}
document.querySelectorAll('.quick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.unlock();
    if (buyGoldUpgrade(state, btn.dataset.quick)) {
      sfx.summon();
      refreshSynergies();
      if (document.getElementById('tab-squad').classList.contains('active')) renderSquadTab();
      saveState(state);
    }
  });
});

// Build 12 board cells
const cellEls = [];
for (let i = 0; i < BOARD_SIZE; i++) {
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.dataset.idx = String(i);
  mergeGridEl.appendChild(cell);
  cellEls.push(cell);
}

function renderBoard(popSlot = -1) {
  for (let i = 0; i < BOARD_SIZE; i++) {
    const el = cellEls[i];
    const item = state.board[i];
    el.className = 'cell';
    el.innerHTML = '';

    if (item && item.type === 'weapon') {
      const w = WEAPONS[Math.min(WEAPONS.length - 1, item.tier - 1)];
      const spec = currentSynergies.weaponSpecs.get(i);
      el.classList.add('has-weapon');
      el.style.borderColor = w.badgeColor;

      const tierBadge = document.createElement('span');
      tierBadge.className = 'cell-tier';
      tierBadge.style.color = gradeColor(item.tier);
      tierBadge.textContent = gradeOf(item.tier);
      el.appendChild(tierBadge);

      if (spec && spec.activeChips.length > 0) {
        const pips = document.createElement('div');
        pips.className = 'cell-pips';
        for (const ac of spec.activeChips) {
          const p = document.createElement('span');
          p.className = 'pip';
          p.style.background = ac.color;
          pips.appendChild(p);
        }
        el.appendChild(pips);
      }

      const img = document.createElement('img');
      img.className = 'cell-sprite cell-weapon-img';
      img.src = getWeaponIconURL(item.tier);
      img.draggable = false;
      el.appendChild(img);

      const label = document.createElement('span');
      label.className = 'cell-label';
      label.textContent = spec && spec.shots > 1 ? `${w.short} ×${spec.shots}` : w.short;
      el.appendChild(label);

      if (item.opt || item.power) {
        const row = document.createElement('div');
        row.className = 'cell-tags';
        if (item.opt && WEAPON_OPTIONS[item.opt.kind]) {
          const od = WEAPON_OPTIONS[item.opt.kind];
          const tag = document.createElement('span');
          tag.className = 'cell-opt';
          tag.style.background = od.color;
          tag.textContent = `${od.tag}${od.fmt(item.opt.val)}`;
          row.appendChild(tag);
        }
        if (item.power) {
          const pw = document.createElement('span');
          pw.className = 'cell-power';
          pw.textContent = `★${item.power}`;
          row.appendChild(pw);
        }
        el.appendChild(row);
      }
    } else if (item && item.type === 'chip') {
      const c = CHIPS[item.chipId];
      el.classList.add('has-chip');
      el.style.borderColor = c.color;

      const lvBadge = document.createElement('span');
      lvBadge.className = 'cell-tier';
      lvBadge.style.color = c.color;
      lvBadge.textContent = `Lv.${item.level}`;
      el.appendChild(lvBadge);

      const img = document.createElement('img');
      img.className = 'cell-sprite cell-chip-img';
      img.src = getChipIconURL(item.chipId);
      img.draggable = false;
      el.appendChild(img);

      const label = document.createElement('span');
      label.className = 'cell-label';
      label.textContent = c.short;
      el.appendChild(label);
    } else {
      el.style.borderColor = '';
    }

    if (i === popSlot) el.classList.add('pop');
  }

  requestAnimationFrame(renderSynergyLines);
}

function renderSynergyLines() {
  synergySvg.innerHTML = '';
  const containerRect = synergySvg.getBoundingClientRect();
  if (containerRect.width === 0) return;

  for (const link of currentSynergies.links) {
    const fromRect = cellEls[link.from].getBoundingClientRect();
    const toRect = cellEls[link.to].getBoundingClientRect();
    const x1 = fromRect.left - containerRect.left + fromRect.width / 2;
    const y1 = fromRect.top - containerRect.top + fromRect.height / 2;
    const x2 = toRect.left - containerRect.left + toRect.width / 2;
    const y2 = toRect.top - containerRect.top + toRect.height / 2;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', link.color);
    line.style.color = link.color;
    line.classList.add('synergy-line');
    synergySvg.appendChild(line);
  }
}

// Drag & Drop
let dragState = null;

function canMergeItems(a, b) {
  if (!a || !b) return false;
  if (a.type === 'weapon' && b.type === 'weapon' && a.tier === b.tier && a.tier < WEAPONS.length) return true;
  if (
    a.type === 'chip' &&
    b.type === 'chip' &&
    a.chipId === b.chipId &&
    a.level === b.level &&
    a.level < CHIPS[a.chipId].maxLevel
  ) {
    return true;
  }
  return false;
}

function canAbsorb(a, b) {
  return !!(a && b && a.type === 'weapon' && b.type === 'weapon' && a.tier < b.tier);
}

function describeCell(idx) {
  const item = state.board[idx];
  if (!item) return '같은 무기·칩을 합치고, 칩을 무기 상하좌우에 붙여보세요!';
  if (item.type === 'weapon') {
    const spec = currentSynergies.weaponSpecs.get(idx);
    const w = WEAPONS[item.tier - 1];
    let extra = '';
    if (item.opt && WEAPON_OPTIONS[item.opt.kind]) {
      const od = WEAPON_OPTIONS[item.opt.kind];
      extra += ` · 옵션 ${od.name}${od.fmt(item.opt.val)}`;
    }
    if (item.power) extra += ` · 흡수★${item.power}`;
    return `[${gradeOf(item.tier)}] ${w.name} | ${spec.shots}발 · ${spec.fireRate.toFixed(1)}/s · DPS ${formatNum(spec.dps)}${extra}`;
  }
  const c = CHIPS[item.chipId];
  return `${c.name} Lv.${item.level} — ${c.desc(item.level)} (상하좌우 적용)`;
}

mergeGridEl.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  const cellEl = e.target.closest('.cell');
  if (!cellEl) return;
  const idx = Number(cellEl.dataset.idx);
  const item = state.board[idx];
  if (!item || spinning) return;

  boardHint.textContent = describeCell(idx);
  dragState = { fromIdx: idx, item };
  cellEl.classList.add('dragging');

  for (let i = 0; i < BOARD_SIZE; i++) {
    if (i === idx) continue;
    if (canMergeItems(item, state.board[i])) cellEls[i].classList.add('drop-merge');
    else if (canAbsorb(item, state.board[i])) cellEls[i].classList.add('drop-absorb');
  }

  dragGhost.innerHTML = '';
  const img = document.createElement('img');
  img.className = item.type === 'weapon' ? 'cell-sprite cell-weapon-img' : 'cell-sprite cell-chip-img';
  img.src = item.type === 'weapon' ? getWeaponIconURL(item.tier) : getChipIconURL(item.chipId);
  dragGhost.appendChild(img);
  dragGhost.style.left = `${e.clientX}px`;
  dragGhost.style.top = `${e.clientY}px`;
  dragGhost.classList.remove('hidden');
  e.preventDefault();
});

window.addEventListener('pointermove', (e) => {
  if (!dragState) return;
  dragGhost.style.left = `${e.clientX}px`;
  dragGhost.style.top = `${e.clientY}px`;
  const tr = trashZone.getBoundingClientRect();
  const overTrash = e.clientX >= tr.left && e.clientX <= tr.right && e.clientY >= tr.top && e.clientY <= tr.bottom;
  trashZone.classList.toggle('hover', overTrash);
});

window.addEventListener('pointerup', (e) => {
  if (!dragState) return;
  const { fromIdx } = dragState;
  dragState = null;

  dragGhost.classList.add('hidden');
  trashZone.classList.remove('hover');
  for (const el of cellEls) el.classList.remove('dragging', 'drop-merge', 'drop-absorb');

  const tr = trashZone.getBoundingClientRect();
  if (e.clientX >= tr.left && e.clientX <= tr.right && e.clientY >= tr.top && e.clientY <= tr.bottom) {
    const refund = sellCell(state, fromIdx);
    if (refund === -1) {
      showToast('⚠️ 마지막 무기는 판매할 수 없어요!');
    } else if (refund > 0) {
      sfx.coin();
      showToast(`🪙 판매 완료! +${formatNum(refund)}G`);
      refreshSynergies();
      saveState(state);
    }
    return;
  }

  const elem = document.elementFromPoint(e.clientX, e.clientY);
  const targetCell = elem ? elem.closest('.cell') : null;
  if (!targetCell) return;
  const toIdx = Number(targetCell.dataset.idx);

  const res = moveOrMergeCell(state, fromIdx, toIdx);
  if (res.action === 'merge_weapon') {
    sfx.merge(res.tier);
    const w = WEAPONS[res.tier - 1];
    if (res.isNew) showToast(`✨ NEW 무기 해금! [${gradeOf(res.tier)}] ${w.name}!`);
    boardHint.textContent = describeCell(res.slot);
    refreshSynergies(res.slot);
    saveState(state);
  } else if (res.action === 'merge_chip') {
    sfx.merge(res.level + 3);
    const c = CHIPS[res.chipId];
    showToast(`⚡ ${c.name} Lv.${res.level} 업그레이드!`);
    boardHint.textContent = describeCell(res.slot);
    refreshSynergies(res.slot);
    saveState(state);
  } else if (res.action === 'absorb') {
    sfx.merge(4);
    showToast(`🌀 흡수! 공격력 영구 +${Math.round(res.gain * 8)}% (★${res.power})`);
    boardHint.textContent = describeCell(res.slot);
    refreshSynergies(res.slot);
    saveState(state);
  } else if (res.action === 'move') {
    sfx.click();
    boardHint.textContent = describeCell(res.to);
    refreshSynergies(res.to);
    saveState(state);
  }
});

// ── Slot Machine (Slotbound-style) ───────────────────────────
function setReel(i, sym) {
  const el = reelEls[i];
  el.dataset.sym = sym;
  let img = el.firstChild;
  if (!img) {
    img = document.createElement('img');
    img.draggable = false;
    el.appendChild(img);
  }
  img.className = sym === 'gun' ? 'reel-img gun' : 'reel-img';
  img.src = getSymbolIconURL(sym);
}

function randomSymbol() {
  return SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)].id;
}

const IDLE_REELS = ['gun', 'coin', 'split', 'star', 'gun', 'star', 'haste', 'coin', 'gun'];
IDLE_REELS.forEach((s, i) => setReel(i, s));

function describeReward(rw) {
  if (rw.kind === 'gold') return `+${formatNum(rw.amount)}G`;
  if (rw.overflow) return '보드 가득→골드';
  if (rw.kind === 'weapon') {
    const od = rw.opt ? WEAPON_OPTIONS[rw.opt.kind] : null;
    return `${gradeOf(rw.tier)} ${WEAPONS[rw.tier - 1].short}${od ? ` [${od.tag}${od.fmt(rw.opt.val)}]` : ''}`;
  }
  return `${CHIPS[rw.chipId].short} Lv.${rw.level}`;
}

function resolveSpin(res) {
  res.grid.forEach((s, i) => setReel(i, s));
  const winCells = new Set();
  for (const l of res.lines) l.cells.forEach((c) => winCells.add(c));
  if (res.jackpot) res.grid.forEach((s, i) => s === 'star' && winCells.add(i));
  if (!res.lines.length && !res.jackpot) winCells.add(4);
  reelEls.forEach((el, i) => {
    el.classList.toggle('win', winCells.has(i));
    el.classList.toggle('jackpot', res.jackpot && winCells.has(i));
  });

  const summary = res.rewards.map(describeReward).join(' · ');
  if (res.jackpot) {
    slotResultEl.innerHTML = `<b class="jp">★ JACKPOT ★</b> ${summary}`;
    sfx.fever();
    engine.feverCharge = 100;
    engine.triggerFever();
    engine.shake = Math.max(engine.shake, 10);
    showToast(`🌈 프리즘 잭팟! ${summary} + 피버!`);
  } else if (res.lines.length) {
    slotResultEl.innerHTML = `<b>${res.lines.length}줄!</b> ${summary}`;
    sfx.merge(3 + res.lines.length);
    showToast(`🎰 ${res.lines.length}줄 히트! ${summary}`);
  } else {
    slotResultEl.textContent = `꽝 → 가운데 보상: ${summary}`;
    sfx.summon();
  }
  if (res.goldGained) sfx.coin();

  spinning = false;
  btnSpin.classList.remove('spinning');
  refreshSynergies(res.slots[0] ?? -1);
  for (const s of res.slots.slice(1)) cellEls[s].classList.add('pop');
  saveState(state);
}

btnSpin.addEventListener('click', () => {
  sfx.unlock();
  if (spinning) return;
  const res = spinSlot(state);
  if (!res.ok) {
    if (res.reason === 'full') showToast('📦 보드가 가득 찼어요! 합치거나 흡수해서 자리를 비우세요!');
    return;
  }
  spinning = true;
  btnSpin.classList.add('spinning');
  sfx.click();
  updateHudAndButtons();
  reelEls.forEach((el) => el.classList.remove('win', 'jackpot'));
  slotResultEl.textContent = '두구두구...';

  const stopAt = [420, 620, 820]; // per column
  const start = performance.now();
  const timer = setInterval(() => {
    const t = performance.now() - start;
    for (let i = 0; i < 9; i++) {
      const col = i % 3;
      if (t < stopAt[col]) {
        setReel(i, randomSymbol());
        reelEls[i].classList.add('rolling');
      } else if (reelEls[i].classList.contains('rolling')) {
        reelEls[i].classList.remove('rolling');
        setReel(i, res.grid[i]);
        if (i === col) sfx.click();
      }
    }
    if (t >= stopAt[2]) {
      clearInterval(timer);
      resolveSpin(res);
    }
  }, 60);
});

// 총잡이 고양이-style diamond gun draw
btnGacha.addEventListener('click', () => {
  sfx.unlock();
  if (spinning) return;
  const res = gachaGun(state);
  if (!res.ok) {
    if (res.reason === 'full') showToast('📦 보드가 가득 찼어요! 합치거나 흡수해서 자리를 비우세요!');
    else showToast('💎 다이아가 부족해요! 다이아 나무를 부수거나 보스를 잡으세요!');
    return;
  }
  const g = gradeOf(res.tier);
  const w = WEAPONS[res.tier - 1];
  const od = WEAPON_OPTIONS[res.opt.kind];
  const optText = od ? ` [${od.tag}${od.fmt(res.opt.val)}]` : '';
  slotResultEl.innerHTML = `💎 <b style="color:${gradeColor(res.tier)}">${g}</b> ${w.short}${optText}`;
  if (res.offset >= 3) {
    sfx.fever();
    engine.shake = Math.max(engine.shake, 8);
    showToast(`🌟 대박! ${g}급 ${w.name} 획득!${optText}`);
  } else if (res.offset >= 1) {
    sfx.merge(3 + res.offset);
    showToast(`💎 ${g}급 ${w.name} 획득!${optText}`);
  } else {
    sfx.summon();
  }
  refreshSynergies(res.slot);
  saveState(state);
});

btnAutoMerge.addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  state.autoMergeOn = !state.autoMergeOn;
  updateHudAndButtons();
  saveState(state);
});

btnRetryBoss.addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  engine.retryBoss();
});

btnMute.addEventListener('click', () => {
  sfx.unlock();
  const muted = sfx.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.unlock();
    sfx.click();
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.toggle('active', c.id === `tab-${tab}`));
    if (tab === 'board') requestAnimationFrame(renderSynergyLines);
    if (tab === 'squad') renderSquadTab();
    if (tab === 'prestige') renderPrestigeTab();
  });
});

// Squad Tab
function renderSquadTab() {
  foxListEl.innerHTML = '';
  for (const fox of FOXES) {
    const owned = state.unlockedFoxes.includes(fox.id);
    const stageOk = state.maxStage >= fox.unlockStage;
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="item-left">
        <div class="fox-avatar"><img src="${getFoxIconURL(fox)}" alt="${fox.name}" /></div>
        <div>
          <div class="item-name">${fox.name} <small style="color:#c96d28">${fox.title}</small></div>
          <div class="item-desc">${fox.desc}</div>
        </div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.className = owned ? 'buy-btn owned' : 'buy-btn';
    btn.dataset.buyFox = fox.id;
    if (owned) {
      btn.textContent = '출격중 ✓';
      btn.disabled = true;
    } else if (!stageOk) {
      btn.textContent = `ST.${fox.unlockStage} 해금`;
      btn.disabled = true;
    } else {
      btn.textContent = `${formatNum(fox.unlockCost)} G`;
      btn.disabled = state.gold < fox.unlockCost;
      btn.addEventListener('click', () => {
        sfx.unlock();
        if (buyFox(state, fox.id)) {
          sfx.merge(6);
          showToast(`🦊 ${fox.name}(${fox.title}) 합류!`);
          refreshSynergies();
          renderSquadTab();
          saveState(state);
        }
      });
    }
    card.appendChild(btn);
    foxListEl.appendChild(card);
  }

  upgradeListEl.innerHTML = '';
  for (const upg of GOLD_UPGRADES) {
    const lv = state.goldUpgrades[upg.id] || 0;
    const maxed = lv >= upg.maxLevel;
    const cost = getUpgradeCost(upg, lv);
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="item-left">
        <div>
          <div class="item-name">${upg.name} <small style="color:#2b995e">Lv.${lv}/${upg.maxLevel}</small></div>
          <div class="item-desc">${upg.desc}</div>
        </div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.className = 'buy-btn';
    btn.dataset.buyUpg = upg.id;
    btn.textContent = maxed ? 'MAX' : `${formatNum(cost)} G`;
    btn.disabled = maxed || state.gold < cost;
    btn.addEventListener('click', () => {
      sfx.unlock();
      if (buyGoldUpgrade(state, upg.id)) {
        sfx.summon();
        refreshSynergies();
        renderSquadTab();
        saveState(state);
      }
    });
    card.appendChild(btn);
    upgradeListEl.appendChild(card);
  }
}

function renderPrestigeTab() {
  const gain = calcPrestigeOrbs(state.maxStage);
  prestigePreviewEl.textContent = `✨ ${formatNum(gain)}`;
  btnPrestige.disabled = gain <= 0;

  prestigeListEl.innerHTML = '';
  for (const upg of PRESTIGE_UPGRADES) {
    const lv = state.prestigeUpgrades[upg.id] || 0;
    const maxed = lv >= upg.maxLevel;
    const cost = getUpgradeCost(upg, lv);
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="item-left">
        <div>
          <div class="item-name">${upg.name} <small style="color:#7d42e6">Lv.${lv}/${upg.maxLevel}</small></div>
          <div class="item-desc">${upg.desc}</div>
        </div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.className = 'buy-btn';
    btn.dataset.buyPrestige = upg.id;
    btn.textContent = maxed ? 'MAX' : `✨ ${formatNum(cost)}`;
    btn.disabled = maxed || state.orbs < cost;
    btn.addEventListener('click', () => {
      sfx.unlock();
      if (buyPrestigeUpgrade(state, upg.id)) {
        sfx.merge(5);
        showToast(`✨ ${upg.name} 강화 완료!`);
        refreshSynergies();
        renderPrestigeTab();
        saveState(state);
      }
    });
    card.appendChild(btn);
    prestigeListEl.appendChild(card);
  }
}

function updateBuyButtonStates() {
  document.querySelectorAll('[data-buy-fox]').forEach((btn) => {
    const fox = FOXES.find((f) => f.id === btn.dataset.buyFox);
    if (!fox || state.unlockedFoxes.includes(fox.id)) return;
    btn.disabled = state.maxStage < fox.unlockStage || state.gold < fox.unlockCost;
  });
  document.querySelectorAll('[data-buy-upg]').forEach((btn) => {
    const upg = GOLD_UPGRADES.find((u) => u.id === btn.dataset.buyUpg);
    if (!upg) return;
    const lv = state.goldUpgrades[upg.id] || 0;
    btn.disabled = lv >= upg.maxLevel || state.gold < getUpgradeCost(upg, lv);
  });
  document.querySelectorAll('[data-buy-prestige]').forEach((btn) => {
    const upg = PRESTIGE_UPGRADES.find((u) => u.id === btn.dataset.buyPrestige);
    if (!upg) return;
    const lv = state.prestigeUpgrades[upg.id] || 0;
    btn.disabled = lv >= upg.maxLevel || state.orbs < getUpgradeCost(upg, lv);
  });
}

btnPrestige.addEventListener('click', () => {
  sfx.unlock();
  const gain = performPrestige(state);
  if (gain > 0) {
    sfx.fever();
    showToast(`환생 완료! 메달 +${formatNum(gain)} 획득!`);
    engine.spawnWave();
    refreshSynergies();
    renderSquadTab();
    renderPrestigeTab();
    saveState(state);
  }
});

btnHardReset.addEventListener('click', () => {
  if (!confirm('정말 세이브 데이터를 처음부터 초기화할까요?')) return;
  localStorage.removeItem('fox_blaster_save_v1');
  Object.assign(state, createInitialState());
  engine.spawnWave();
  refreshSynergies();
  renderSquadTab();
  renderPrestigeTab();
  showToast('🔄 초기화 완료!');
});

if (offlineReward) {
  const mins = Math.floor(offlineReward.elapsedSec / 60);
  const secs = offlineReward.elapsedSec % 60;
  const timeStr = mins > 0 ? `${mins}분 ${secs}초` : `${secs}초`;
  offlineMsg.innerHTML = `자리를 비운 <b>${timeStr}</b> 동안 여우단이 열심히 사냥해서<br/><b style="color:#d97816;font-size:18px">+${formatNum(offlineReward.earned)} G</b>를 모아두었어요!`;
  offlineModal.classList.remove('hidden');
}

btnOfflineOk.addEventListener('click', () => {
  sfx.unlock();
  sfx.coin();
  offlineModal.classList.add('hidden');
  updateHudAndButtons();
});

setInterval(() => {
  if (!state.autoMergeOn || (state.prestigeUpgrades.autoMerge || 0) <= 0 || dragState) return;
  const res = tryAutoMergeOnce(state);
  if (res.action === 'merge_weapon' || res.action === 'merge_chip') {
    sfx.merge(res.tier || res.level + 2);
    refreshSynergies(res.slot);
    saveState(state);
  }
}, 2500);

setInterval(() => saveState(state), 6000);

window.addEventListener('resize', () => {
  engine.resize();
  renderSynergyLines();
});

// Boot after preloading high-craft pixel art assets
preloadAllAssets().then(() => {
  engine.resize();
  renderBoard();
  renderSquadTab();
  renderPrestigeTab();
  updateHudAndButtons();
  engine.spawnWave();

  let lastTime = null;
  function loop(now) {
    const dt = lastTime === null ? 0.016 : Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    engine.update(dt);
    engine.render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
});

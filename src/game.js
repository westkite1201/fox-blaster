// HD-2D 2.5D Pixel Art Battlefield & Danmaku Engine

import { sfx } from './audio.js';
import {
  FOXES,
  WEAPONS,
  formatNum,
  getBiomeForStage,
  getStageGoldBase,
  getStageHpBase,
  MAP_OBSTACLES,
} from './data.js';
import { getAsset, getObstacleAsset } from './sprites.js';

const OUTLINE = '#1e1828';

// Pixel pipeline: the world is rendered into a low-res buffer (1 art px = PX css px)
// and upscaled with nearest-neighbour, so every shape and sprite comes out as crisp dots.
const PX = 2;
const FONT = '"Galmuri11", "DungGeunMo", monospace';
const snap = (v) => Math.round(v / PX) * PX;

// Top-down pixel field palettes per biome
const FIELD_PALETTES = {
  forest: { ground: '#78b45a', patch: '#86c266', tuft: '#5c9a46', flower: '#f4e27a', cliff: '#8a6a48', tree: '#3d7a3a', treeLight: '#58a04c' },
  snow: { ground: '#e4eef4', patch: '#f4f9fc', tuft: '#b4c8d6', flower: '#9fd0f0', cliff: '#8aa0b4', tree: '#4f7f6a', treeLight: '#eef6fa' },
  shrine: { ground: '#8c6c8a', patch: '#9a7a98', tuft: '#6e5270', flower: '#ff8fa8', cliff: '#4e3858', tree: '#b4485e', treeLight: '#de7086' },
};

// Debris colours per monster kind
const DEBRIS = {
  zombie: ['#6aa84f', '#8fcf6a', '#4a6a3a'],
  slime: ['#a77bd8', '#c9a6f0', '#7b52b0'],
  skeleton: ['#f0e8d0', '#d8ccb0', '#a89c80'],
  imp: ['#e0483c', '#ff7a5c', '#8a2a2a'],
  king: ['#6aa84f', '#f6c445', '#7a4a8a'],
  chest: ['#f6c445', '#fff2a8', '#8a5a2a'],
  tree: ['#4fbf4a', '#9be86a', '#a0643a'],
  rock: ['#a8a8bc', '#e2e2ee', '#6e6e88'],
  gemtree: ['#5fd6ee', '#ff7ae0', '#ffffff'],
};

export class BattleEngine {
  constructor(canvas, stateRef, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.state = stateRef;
    this.hooks = hooks;

    this.width = 432;
    this.height = 360;
    this.time = 0;
    this.scrollX = 0;
    this.marching = false;
    this.marchTimer = 0;

    this.synergies = null;
    this.cooldowns = new Map();
    this.foxRecoil = new Map();

    this.obstacles = [];
    this.bullets = [];
    this.particles = [];
    this.shockwaves = [];
    this.shells = [];
    this.coins = [];
    this.expGems = [];
    this.lightnings = [];
    this.floats = [];
    this.muzzles = [];

    // Vampire Survivors-style playable squad leader & run state
    this.player = { x: 280, y: 220, hp: 100, maxHp: 100, invuln: 0, facing: 1, moving: false };
    this.autoPilot = true;
    this.keys = new Set();
    this.dragMove = { active: false, x: 0, y: 0, startX: 0, startY: 0, moved: false };
    this.runActive = false;
    this.runKills = 0;
    this.runGold = 0;
    this.runGems = 0;
    this.runLevel = 1;
    this.runExp = 0;
    this.runExpNext = 14;
    this.runBuffs = { atk: 0, rate: 0, shots: 0, crit: 0, speed: 0, magnet: 0 };

    // Ambient floating HD-2D light motes / snow / petals
    this.ambient = Array.from({ length: 20 }, () => ({
      x: Math.random() * 450,
      y: Math.random() * 340,
      size: 2 + Math.floor(Math.random() * 3),
      vx: -10 - Math.random() * 14,
      vy: 6 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
    }));

    this.shake = 0;
    this.feverCharge = 0;
    this.feverTime = 0;
    this.bossTimer = 0;
    this.bossMaxTimer = 28;
    this.focusTargetId = null;
    this.nextObsId = 1;

    this._bindCanvasTap();
  }

  startRun() {
    this.runActive = true;
    this.state.wave = 1;
    this.state.farmingBossLock = false;
    this.obstacles = [];
    this.bullets = [];
    this.particles = [];
    this.shockwaves = [];
    this.shells = [];
    this.coins = [];
    this.expGems = [];
    this.lightnings = [];
    this.floats = [];
    this.muzzles = [];
    this.cooldowns.clear();
    this.feverCharge = 0;
    this.feverTime = 0;
    this.bossTimer = 0;
    this.marching = false;
    this.marchTimer = 0;
    this.runKills = 0;
    this.runGold = 0;
    this.runGems = 0;
    this.runLevel = 1;
    this.runExp = 0;
    this.runExpNext = 14;
    this.runBuffs = { atk: 0, rate: 0, shots: 0, crit: 0, speed: 0, magnet: 0 };
    this.player = {
      x: this.width * 0.5,
      y: this.height * 0.56,
      hp: 100,
      maxHp: 100,
      invuln: 0.6,
      facing: 1,
      moving: false,
    };
    this.spawnWave();
  }

  applyRunSkill(skillId) {
    if (skillId === 'atk') this.runBuffs.atk += 0.25;
    else if (skillId === 'rate') this.runBuffs.rate += 0.2;
    else if (skillId === 'shots') this.runBuffs.shots += 1;
    else if (skillId === 'crit') this.runBuffs.crit += 0.12;
    else if (skillId === 'speed') this.runBuffs.speed += 0.2;
    else if (skillId === 'magnet') this.runBuffs.magnet += 0.45;
    else if (skillId === 'heal') {
      this.player.maxHp += 15;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.ceil(this.player.maxHp * 0.4));
    } else if (skillId === 'gold') {
      const bonus = Math.max(40, Math.floor(getStageGoldBase(this.state.stage, this.state.wave) * 2.5));
      this.state.gold += bonus;
      this.runGold += bonus;
      this.feverCharge = Math.min(100, this.feverCharge + 35);
      this.floats.push({
        x: this.player.x,
        y: this.player.y - 42,
        vy: -36,
        text: `+${formatNum(bonus)}G!`,
        color: '#ffd166',
        size: 16,
        life: 1.1,
        maxLife: 1.1,
      });
    }
    this.hooks.onHudChange();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, Math.round(rect.width));
    this.height = Math.max(260, Math.round(rect.height));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    if (!this.low) {
      this.low = document.createElement('canvas');
      this.lctx = this.low.getContext('2d');
    }
    // Unified chunky pixel buffer (1 art pixel = PX CSS pixels)
    this.low.width = Math.ceil(this.width / PX);
    this.low.height = Math.ceil(this.height / PX);
    this.lctx.setTransform(1 / PX, 0, 0, 1 / PX, 0, 0);
    this.lctx.imageSmoothingEnabled = false;
  }

  setSynergies(synergies) {
    this.synergies = synergies;
  }

  _bindCanvasTap() {
    // Keyboard movement (WASD / Arrow keys)
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dragMove.active = false;
    });

    // Mouse / Touch drag to steer the fox squad (quick tap still fires tap burst)
    this.canvas.addEventListener('pointerdown', (e) => {
      sfx.unlock();
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.dragMove = { active: true, x, y, startX: x, startY: y, moved: false };
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragMove.active) return;
      const rect = this.canvas.getBoundingClientRect();
      this.dragMove.x = e.clientX - rect.left;
      this.dragMove.y = e.clientY - rect.top;
      if (Math.hypot(this.dragMove.x - this.dragMove.startX, this.dragMove.y - this.dragMove.startY) > 10) {
        this.dragMove.moved = true;
      }
    });
    const endDrag = () => {
      if (!this.dragMove.active) return;
      const wasTap = !this.dragMove.moved;
      const x = this.dragMove.x;
      const y = this.dragMove.y;
      this.dragMove.active = false;
      if (wasTap && this.runActive) {
        let target = null;
        let bestDist = 78;
        for (const obs of this.obstacles) {
          if (obs.hp <= 0) continue;
          const d = Math.hypot(obs.x - x, obs.y - obs.h * 0.48 - y);
          if (d < bestDist) {
            bestDist = d;
            target = obs;
          }
        }
        if (target) this.focusTargetId = target.id;
        this.feverCharge = Math.min(100, this.feverCharge + 3.5);
        this._spawnTapBurst(x, y);
        if (this.obstacles.length > 0) this._fireTapVolley(target || this.obstacles[0]);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  _spawnTapBurst(x, y) {
    this.shockwaves.push({ x, y, r: 4, maxR: 26, color: '#fff3b0', life: 0.22, maxLife: 0.22 });
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      this.particles.push({
        x,
        y,
        z: 10,
        vx: Math.cos(a) * 75,
        vy: Math.sin(a) * 40,
        vz: 45,
        size: 4,
        color: '#ffe66d',
        life: 0.25,
        maxLife: 0.25,
      });
    }
  }

  _fireTapVolley(target) {
    if (!this.synergies) return;
    const foxes = this._getActiveFoxes();
    const fox = foxes[Math.floor(Math.random() * foxes.length)];
    const muzzle = this._muzzlePos(fox);
    const sx = muzzle.x;
    const sy = muzzle.y;
    const baseDmg = Math.max(8, this.synergies.totalDps * 0.14);
    const angle = Math.atan2(target.y - target.h * 0.45 - sy, target.x - sx);

    this.bullets.push({
      x: sx,
      y: sy,
      px: sx,
      py: sy,
      vx: Math.cos(angle) * 650,
      vy: Math.sin(angle) * 650,
      damage: baseDmg,
      color: '#ff7b9c',
      glow: '#ffffff',
      style: 'foxfire',
      splash: 42,
      pierce: 1,
      hitIds: new Set(),
      chainCount: 0,
      foxfire: true,
      homing: false,
      radius: 3,
      life: 1.5,
    });
    this.foxRecoil.set(fox.id, 6);
    sfx.shoot(3);
  }

  spawnWave() {
    this.obstacles = [];
    this.focusTargetId = null;
    const biome = getBiomeForStage(this.state.stage);
    const isBoss = this.state.wave === 5 && !this.state.farmingBossLock;
    const baseHp = getStageHpBase(this.state.stage, this.state.wave);
    const baseGold = getStageGoldBase(this.state.stage, this.state.wave);
    const W = this.width;
    const H = this.height;
    const sizeOf = (kind) => {
      const spr = getObstacleAsset(kind);
      return spr ? { w: spr.width * PX, h: spr.height * PX } : { w: 32, h: 36 };
    };

    const spawnEdgePos = () => {
      const r = Math.random();
      if (r < 0.25) return { x: W + 18 + Math.random() * 55, y: H * (0.18 + Math.random() * 0.68) };
      if (r < 0.50) return { x: -18 - Math.random() * 55, y: H * (0.18 + Math.random() * 0.68) };
      if (r < 0.75) return { x: W * (0.08 + Math.random() * 0.84), y: H * 0.14 - 14 - Math.random() * 35 };
      return { x: W * (0.08 + Math.random() * 0.84), y: H * 0.94 + 10 + Math.random() * 35 };
    };

    if (isBoss) {
      const b = biome.boss;
      this.bossTimer = this.bossMaxTimer;
      const hp = Math.floor(baseHp * b.hpMult);
      const { w, h } = sizeOf(b.kind);
      this.obstacles.push({
        id: this.nextObsId++,
        kind: b.kind,
        name: b.name,
        isBoss: true,
        isTreasure: false,
        x: W + 30,
        y: H * 0.54,
        speed: 24,
        w,
        h,
        hp,
        maxHp: hp,
        gold: Math.floor(baseGold * b.goldMult),
        exp: 24,
        flash: 0,
        wobble: 0,
        phase: Math.random() * 6,
      });
      const pool = biome.obstacles.filter((o) => !o.isTreasure);
      for (let i = 0; i < 6; i++) {
        const def = pool[i % pool.length];
        const sz = sizeOf(def.kind);
        const mhp = Math.floor(baseHp * def.hpMult * 0.45);
        const sp = spawnEdgePos();
        this.obstacles.push({
          id: this.nextObsId++,
          kind: def.kind,
          name: def.name,
          isBoss: false,
          isTreasure: false,
          x: sp.x,
          y: sp.y,
          speed: 30 + Math.random() * 14,
          w: sz.w,
          h: sz.h,
          hp: mhp,
          maxHp: mhp,
          gold: Math.max(3, Math.floor(baseGold * def.goldMult * 0.15)),
          exp: 4,
          flash: 0,
          wobble: 0,
          phase: Math.random() * 6,
        });
      }
    } else {
      this.bossTimer = 0;
      const count = 9 + Math.min(14, this.state.stage * 2 + this.state.wave * 2);
      const hpScale = 5 / count;
      const pool = biome.obstacles.filter((o) => !o.isTreasure);
      for (let i = 0; i < count; i++) {
        const isTreasureRoll = i === count - 1 && Math.random() < 0.3;
        const def = isTreasureRoll
          ? biome.obstacles.find((o) => o.isTreasure) || pool[0]
          : pool[Math.floor(Math.random() * pool.length)];
        const { w, h } = sizeOf(def.kind);
        const hp = Math.floor(baseHp * def.hpMult * hpScale * (0.85 + Math.random() * 0.3) * (def.isTreasure ? 2.2 : 1));
        const sp = spawnEdgePos();
        this.obstacles.push({
          id: this.nextObsId++,
          kind: def.kind,
          name: def.name,
          isBoss: false,
          isTreasure: !!def.isTreasure,
          x: sp.x,
          y: sp.y,
          speed: def.isTreasure ? 18 : 26 + Math.random() * 18,
          w,
          h,
          hp,
          maxHp: hp,
          gold: Math.max(5, Math.floor((baseGold * def.goldMult) / count * 1.45)),
          exp: def.isTreasure ? 10 : 4,
          flash: 0,
          wobble: 0,
          phase: Math.random() * 6,
        });
      }

      // Breakable trees / rocks / diamond tree scattered on the arena (away from player)
      const monHp = baseHp * hpScale;
      const monGold = Math.max(5, (baseGold / count) * 1.45);
      const kinds = [];
      const nStatic = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < nStatic; i++) kinds.push(Math.random() < 0.6 ? 'tree' : 'rock');
      if (Math.random() < 0.38) kinds.push('gemtree');
      kinds.forEach((kind, i) => {
        const def = MAP_OBSTACLES[kind];
        const { w, h } = sizeOf(kind);
        const hp = Math.floor(monHp * def.hpMult);
        let ox = W * (0.14 + Math.random() * 0.72);
        let oy = H * (0.24 + ((i + 0.5) / kinds.length) * 0.58);
        if (Math.hypot(ox - this.player.x, oy - this.player.y) < 110) {
          ox = this.player.x > W * 0.5 ? W * 0.18 : W * 0.82;
        }
        this.obstacles.push({
          id: this.nextObsId++,
          kind,
          name: def.name,
          isBoss: false,
          isTreasure: false,
          isStatic: true,
          gems: def.gems ? 2 + Math.floor(this.state.stage / 3) : 0,
          x: ox,
          y: oy,
          speed: 0,
          w,
          h,
          hp,
          maxHp: hp,
          gold: Math.floor(monGold * def.goldMult),
          exp: def.gems ? 8 : 3,
          flash: 0,
          wobble: 0,
          phase: 0,
        });
      });
    }
  }

  retryBoss() {
    this.state.farmingBossLock = false;
    this.state.wave = 5;
    this.spawnWave();
    this.hooks.onHudChange();
  }

  triggerFever() {
    if (this.feverTime > 0 || this.feverCharge < 100) return false;
    this.feverCharge = 0;
    this.feverTime = 8.0;
    this.shake = 7;
    sfx.fever();
    this.hooks.onToast('피버 발동! 연사 2.2배!');
    return true;
  }

  _getActiveFoxes() {
    const active = FOXES.filter((f) => this.state.unlockedFoxes.includes(f.id));
    return active.length > 0 ? active : [FOXES[0]];
  }

  _foxScreenPos(fox) {
    const active = this._getActiveFoxes();
    const idx = Math.max(0, active.findIndex((f) => f.id === fox.id));
    const offsets = [
      { x: 0, y: 0 },
      { x: -28 * this.player.facing, y: -22 },
      { x: -28 * this.player.facing, y: 22 },
      { x: -50 * this.player.facing, y: 0 },
    ];
    const off = offsets[idx] || { x: 0, y: 0 };
    return {
      x: Math.max(22, Math.min(this.width - 22, this.player.x + off.x)),
      y: Math.max(this.height * 0.20, Math.min(this.height * 0.90, this.player.y + off.y)),
    };
  }

  _finishRun(victory, reason = '') {
    if (!this.runActive) return;
    this.runActive = false;
    this.keys.clear();
    this.dragMove.active = false;
    const stageCleared = this.state.stage;
    let bonusGold = 0;
    let bonusGems = 0;
    if (victory) {
      bonusGold = Math.floor(getStageGoldBase(stageCleared, 5) * 4);
      bonusGems = 8 + stageCleared * 2;
      this.state.gold += bonusGold;
      this.state.gems = (this.state.gems || 0) + bonusGems;
      this.state.stage += 1;
      this.state.wave = 1;
      if (this.state.stage > this.state.maxStage) this.state.maxStage = this.state.stage;
      sfx.fever();
    } else {
      sfx.breakObs(true);
    }
    this.hooks.onHudChange();
    this.hooks.onRunEnd?.({
      victory,
      reason,
      stage: stageCleared,
      runKills: this.runKills,
      runGold: this.runGold,
      runGems: this.runGems,
      bonusGold,
      bonusGems,
      runLevel: this.runLevel,
    });
  }

  update(dt) {
    if (!this.runActive) return;
    dt = Math.max(0, Math.min(dt, 0.05));
    this.time += dt;

    // Update ambient motes / snow / petals
    for (const a of this.ambient) {
      a.x += a.vx * dt + Math.sin(this.time * 2 + a.phase) * 8 * dt;
      a.y += a.vy * dt;
      if (a.x < -10) a.x = this.width + 10;
      if (a.y > this.height + 10) {
        a.y = -8;
        a.x = Math.random() * this.width;
      }
    }

    // ── Player WASD / Arrow / Pointer-Drag movement (with AI Auto-Kiting fallback) ──
    let mx = 0;
    let my = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
    if (mx === 0 && my === 0 && this.dragMove.active && this.dragMove.moved) {
      const dx = this.dragMove.x - this.player.x;
      const dy = this.dragMove.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        mx = dx / dist;
        my = dy / dist;
      }
    }
    const isManual = mx !== 0 || my !== 0;
    if (!isManual && this.autoPilot) {
      let ax = 0;
      let ay = 0;
      let nearestThreat = Infinity;
      let closestX = this.width * 0.5;
      let closestY = this.height * 0.5;
      for (const obs of this.obstacles) {
        if (obs.isStatic || obs.hp <= 0) continue;
        const dx = this.player.x - obs.x;
        const dy = this.player.y - obs.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < nearestThreat) {
          nearestThreat = dist;
          closestX = obs.x;
          closestY = obs.y;
        }
        const range = obs.isBoss ? 185 : 145;
        if (dist < range) {
          const weight = ((range - dist) / range) * (obs.isBoss ? 2.4 : 1.2) / Math.max(22, dist);
          ax += (dx / dist) * weight * 120;
          ay += (dy / dist) * weight * 120;
        }
      }
      if (nearestThreat < 115) {
        const pdx = this.player.x - closestX;
        const pdy = this.player.y - closestY;
        const pd = Math.hypot(pdx, pdy) || 1;
        ax += (-pdy / pd) * 0.55;
        ay += (pdx / pd) * 0.55;
      }
      // Keep away from arena edges so AI doesn't get cornered
      const padX = 76;
      const padTop = this.height * 0.28;
      const padBot = this.height * 0.80;
      if (this.player.x < padX) ax += ((padX - this.player.x) / padX) * 2.2;
      if (this.player.x > this.width - padX) ax -= ((this.player.x - (this.width - padX)) / padX) * 2.2;
      if (this.player.y < padTop) ay += ((padTop - this.player.y) / 60) * 2.2;
      if (this.player.y > padBot) ay -= ((this.player.y - padBot) / 60) * 2.2;

      // When safe, actively steer toward nearest EXP gem to collect & level up
      if (nearestThreat > 78 && this.expGems.length > 0) {
        let bestGem = null;
        let bestD = Infinity;
        for (const g of this.expGems) {
          const d = Math.hypot(g.x - this.player.x, g.y - this.player.y);
          if (d < bestD) { bestD = d; bestGem = g; }
        }
        if (bestGem && bestD > 16) {
          ax += ((bestGem.x - this.player.x) / bestD) * 0.95;
          ay += ((bestGem.y - this.player.y) / bestD) * 0.95;
        }
      } else if (Math.hypot(ax, ay) < 0.15) {
        // Gentle center drift when calm
        const cx = this.width * 0.5 - this.player.x;
        const cy = this.height * 0.56 - this.player.y;
        const cd = Math.hypot(cx, cy);
        if (cd > 45) {
          ax += (cx / cd) * 0.5;
          ay += (cy / cd) * 0.5;
        }
      }
      if (Math.hypot(ax, ay) > 0.18) {
        mx = ax;
        my = ay;
      }
    }
    const moveMag = Math.hypot(mx, my);
    if (moveMag > 0.01) {
      const speed = 138 * (1 + this.runBuffs.speed) * (isManual ? 1 : 0.92);
      this.player.x = Math.max(26, Math.min(this.width - 26, this.player.x + (mx / moveMag) * speed * dt));
      this.player.y = Math.max(this.height * 0.22, Math.min(this.height * 0.88, this.player.y + (my / moveMag) * speed * dt));
      if (Math.abs(mx) > 0.1) this.player.facing = mx > 0 ? 1 : -1;
      this.player.moving = true;
      this.scrollX += (mx / moveMag) * 28 * dt;
    } else {
      this.player.moving = false;
    }
    if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);

    if (this.feverTime > 0) {
      this.feverTime = Math.max(0, this.feverTime - dt);
    } else if (this.feverCharge >= 100) {
      this.triggerFever();
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

    if (this.marching) {
      this.scrollX += 145 * dt;
      this.marchTimer -= dt;
      if (this.marchTimer <= 0) {
        this.marching = false;
        this.spawnWave();
        this.hooks.onHudChange();
      }
    }

    // ── Enemy chase AI + contact damage ──
    let anyInRange = false;
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.isStatic) {
        const dx = this.player.x - obs.x;
        const dy = this.player.y - obs.y;
        const dist = Math.hypot(dx, dy) || 1;
        const sp = obs.speed || 28;
        obs.x += (dx / dist) * sp * dt;
        obs.y += (dy / dist) * sp * dt;
        obs.moving = true;

        // Soft separation so horde spreads into a real swarm
        for (let j = i + 1; j < this.obstacles.length; j++) {
          const o2 = this.obstacles[j];
          if (o2.isStatic) continue;
          const sx = obs.x - o2.x;
          const sy = obs.y - o2.y;
          const sd = Math.hypot(sx, sy);
          const minD = (obs.w + o2.w) * 0.34;
          if (sd > 0.1 && sd < minD) {
            const push = (minD - sd) * 2.5 * dt;
            obs.x += (sx / sd) * push;
            obs.y += (sy / sd) * push;
            o2.x -= (sx / sd) * push;
            o2.y -= (sy / sd) * push;
          }
        }

        // Contact damage against player
        const hitR = obs.isBoss ? 30 : 20;
        if (dist < hitR && this.player.invuln <= 0) {
          const dmg = obs.isBoss ? 22 : 10;
          this.player.hp = Math.max(0, this.player.hp - dmg);
          this.player.invuln = 0.75;
          this.shake = Math.max(this.shake, 7);
          obs.x -= (dx / dist) * 26;
          obs.y -= (dy / dist) * 18;
          sfx.hit(true);
          this.floats.push({
            x: this.player.x,
            y: this.player.y - 36,
            vy: -36,
            text: `-${dmg}`,
            color: '#ff4d6d',
            size: 16,
            life: 0.75,
            maxLife: 0.75,
          });
          if (this.player.hp <= 0) {
            this._finishRun(false, 'hp');
            return;
          }
        }
      } else {
        obs.moving = false;
      }

      if (obs.x > -20 && obs.x < this.width + 20 && obs.y > -20 && obs.y < this.height + 20) {
        anyInRange = true;
      }
      if (obs.flash > 0) obs.flash = Math.max(0, obs.flash - dt);
      if (obs.wobble > 0) obs.wobble = Math.max(0, obs.wobble - dt * 11);
    }

    // ── EXP Gems magnet pickup & level-up ──
    const magnetR = 92 * (1 + this.runBuffs.magnet);
    for (let i = this.expGems.length - 1; i >= 0; i--) {
      const g = this.expGems[i];
      g.age += dt;
      const dx = this.player.x - g.x;
      const dy = this.player.y - 14 - g.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < magnetR || g.pulling) {
        g.pulling = true;
        const pullSp = 280 + g.age * 120;
        g.x += (dx / dist) * pullSp * dt;
        g.y += (dy / dist) * pullSp * dt;
      }
      if (dist < 16) {
        this.expGems.splice(i, 1);
        this.runExp += g.val;
        sfx.coin();
        if (this.runExp >= this.runExpNext) {
          this.runExp -= this.runExpNext;
          this.runLevel += 1;
          this.runExpNext = Math.floor(14 * Math.pow(1.38, this.runLevel - 1));
          sfx.merge(6);
          this.hooks.onLevelUp?.(this.runLevel);
          return;
        }
      }
    }

    if (this.bossTimer > 0 && !this.marching) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0 && this.obstacles.some((o) => o.isBoss && o.hp > 0)) {
        this.bossTimer = 0;
        this._finishRun(false, 'timeout');
        return;
      }
    }

    for (const fox of this._getActiveFoxes()) {
      const r = this.foxRecoil.get(fox.id) || 0;
      if (r > 0) this.foxRecoil.set(fox.id, Math.max(0, r - dt * 36));
    }

    if (this.synergies && anyInRange && this.obstacles.length > 0 && !this.marching) {
      this._updateShooting(dt);
    }

    this._updateBullets(dt);
    this._updateEffects(dt);

    if (!this.marching && this.obstacles.length === 0) {
      this._onWaveCleared();
    }
  }

  _pickTarget() {
    if (this.obstacles.length === 0) return null;
    if (this.focusTargetId) {
      const focused = this.obstacles.find((o) => o.id === this.focusTargetId && o.hp > 0);
      if (focused) return focused;
    }
    let best = null;
    let bestScore = Infinity;
    for (const o of this.obstacles) {
      const d = Math.hypot(o.x - this.player.x, o.y - this.player.y);
      // Slightly prefer active chasers over static trees when close
      const score = o.isStatic ? d + 55 : d;
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return best;
  }

  _updateShooting(dt) {
    const foxes = this._getActiveFoxes();
    const feverMult = this.feverTime > 0 ? 2.2 : 1.0;
    const rateMult = 1 + this.runBuffs.rate;
    const dmgMult = 1 + this.runBuffs.atk;
    const specs = Array.from(this.synergies.weaponSpecs.values());

    specs.forEach((spec, idx) => {
      const cd = (this.cooldowns.get(spec.cellIdx) || 0) - dt * feverMult * rateMult;
      if (cd > 0) {
        this.cooldowns.set(spec.cellIdx, cd);
        return;
      }
      this.cooldowns.set(spec.cellIdx, 1 / Math.max(0.2, spec.fireRate));

      const target = this._pickTarget();
      if (!target) return;

      const fox = foxes[idx % foxes.length];
      const fpos = this._foxScreenPos(fox);
      const muzzle = this._muzzlePos(fox);
      const startX = muzzle.x;
      const startY = muzzle.y + ((idx % 3) - 1) * 2;

      const aimX = target.x;
      const aimY = target.y - target.h * 0.46;
      const baseAngle = Math.atan2(aimY - startY, aimX - startX);

      const shots = spec.shots + this.runBuffs.shots + (this.feverTime > 0 ? 1 : 0);
      for (let s = 0; s < shots; s++) {
        const t = shots === 1 ? 0 : s / (shots - 1) - 0.5;
        const angle = baseAngle + t * spec.spread + (Math.random() - 0.5) * 0.025;
        const speed = spec.base.bulletSpeed;
        const rainbow = this.feverTime > 0 ? `hsl(${(this.time * 320 + s * 45) % 360}, 95%, 65%)` : null;

        this.bullets.push({
          x: startX,
          y: startY,
          px: startX,
          py: startY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: spec.damage * dmgMult,
          color: rainbow || (spec.foxfire ? '#ff7b54' : spec.base.color),
          glow: rainbow ? '#ffffff' : spec.base.glow,
          style: spec.base.bulletStyle,
          splash: spec.splash,
          pierce: spec.pierce,
          critBonus: (spec.critBonus || 0) + this.runBuffs.crit,
          hitIds: new Set(),
          chainCount: spec.chainCount,
          foxfire: spec.foxfire,
          homing: spec.homing,
          radius: spec.tier >= 5 ? 2.8 : 2.0,
          life: 1.8,
        });
      }

      this.foxRecoil.set(fox.id, Math.max(this.foxRecoil.get(fox.id) || 0, spec.base.recoil));
      this.muzzles.push({ x: startX + 3 * this.player.facing, y: startY, color: spec.base.color, glow: spec.base.glow, life: 0.075, maxLife: 0.075 });

      if (this.shells.length < 34) {
        this.shells.push({
          x: fpos.x + 10 * this.player.facing,
          y: fpos.y - 4,
          z: 22,
          vx: (-38 - Math.random() * 35) * this.player.facing,
          vy: (Math.random() - 0.5) * 20,
          vz: 85 + Math.random() * 45,
          life: 0.72,
        });
      }

      sfx.shoot(spec.tier);
    });
  }

  _updateBullets(dt) {
    const critChance = this.synergies ? this.synergies.bonuses.critChance : 0.06;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.life <= 0 || b.x > this.width + 45 || b.x < -45 || b.y < -45 || b.y > this.height + 45) {
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.homing && this.obstacles.length > 0) {
        const target = this._pickTarget();
        if (target) {
          const desired = Math.atan2(target.y - target.h * 0.46 - b.y, target.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const speed = Math.hypot(b.vx, b.vy);
          const next = cur + Math.max(-7.0 * dt, Math.min(7.0 * dt, diff));
          b.vx = Math.cos(next) * speed;
          b.vy = Math.sin(next) * speed;
        }
      }

      b.px = b.x;
      b.py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if ((b.foxfire || b.style === 'rocket' || b.style === 'nova') && Math.random() < 0.5 && this.particles.length < 160) {
        this.particles.push({
          x: b.x,
          y: b.y + 14,
          z: 14,
          vx: -b.vx * 0.08 + (Math.random() - 0.5) * 24,
          vy: (Math.random() - 0.5) * 14,
          vz: 16,
          size: 4,
          color: b.color,
          life: 0.2,
          maxLife: 0.2,
        });
      }

      let consumed = false;
      for (const obs of this.obstacles) {
        if (obs.hp <= 0 || b.hitIds.has(obs.id)) continue;
        const ox = obs.x;
        const oy = obs.y - obs.h * 0.48;
        if (Math.abs(b.x - ox) < obs.w * 0.45 + b.radius && Math.abs(b.y - oy) < obs.h * 0.48 + b.radius) {
          b.hitIds.add(obs.id);
          const isCrit = Math.random() < critChance + (b.critBonus || 0);
          const dmg = b.damage * (isCrit ? 2.0 : 1.0);
          this._damageObstacle(obs, dmg, isCrit, b.color);

          if (b.splash > 0) {
            this._spawnExplosion(b.x, b.y, b.color, b.splash);
            for (const other of this.obstacles) {
              if (other.id === obs.id || other.hp <= 0) continue;
              if (Math.hypot(other.x - b.x, other.y - other.h * 0.46 - b.y) <= b.splash) {
                this._damageObstacle(other, dmg * 0.55, false, '#ff7b54');
              }
            }
          }

          if (b.chainCount > 0) {
            this._triggerChainLightning(obs, dmg * 0.5, b.chainCount);
          }

          b.pierce -= 1;
          if (b.pierce <= 0) {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) this.bullets.splice(i, 1);
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      if (this.obstacles[i].hp <= 0) {
        this._destroyObstacle(this.obstacles[i]);
        this.obstacles.splice(i, 1);
      }
    }
  }

  _damageObstacle(obs, dmg, isCrit, hitColor) {
    obs.hp -= dmg;
    obs.flash = 0.065;
    obs.wobble = 1.0;

    if (isCrit) this.shake = Math.max(this.shake, 2.5);
    sfx.hit(isCrit);

    if (this.floats.length < 38) {
      this.floats.push({
        x: obs.x + (Math.random() - 0.5) * 32,
        y: obs.y - obs.h * 0.85 + (Math.random() - 0.5) * 10,
        vy: -56,
        text: formatNum(dmg) + (isCrit ? '!' : ''),
        color: isCrit ? '#ffe66d' : '#ffffff',
        size: isCrit ? 16 : 12,
        life: 0.6,
        maxLife: 0.6,
      });
    }

    if (this.particles.length < 150) {
      for (let k = 0; k < 2; k++) {
        this.particles.push({
          x: obs.x + (Math.random() - 0.5) * 20,
          y: obs.y,
          z: 22 + Math.random() * 24,
          vx: (Math.random() - 0.5) * 125,
          vy: (Math.random() - 0.5) * 35,
          vz: 65 + Math.random() * 70,
          size: 4,
          color: hitColor || '#fff3b0',
          life: 0.28,
          maxLife: 0.28,
        });
      }
    }
  }

  _spawnExplosion(x, y, color, radius) {
    this.shake = Math.max(this.shake, 3.2);
    this.shockwaves.push({ x, y, r: 6, maxR: radius * 0.72, color, life: 0.24, maxLife: 0.24 });
    for (let i = 0; i < 9; i++) {
      if (this.particles.length > 170) break;
      const a = (Math.PI * 2 * i) / 9 + Math.random() * 0.35;
      const spd = 50 + Math.random() * (radius * 1.15);
      this.particles.push({
        x,
        y: y + 18,
        z: 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.45,
        vz: 45 + Math.random() * 60,
        size: 5 + Math.floor(Math.random() * 3),
        color: i % 2 === 0 ? color : '#fff8d6',
        life: 0.32,
        maxLife: 0.32,
      });
    }
  }

  _triggerChainLightning(originObs, dmg, count) {
    let cur = originObs;
    const visited = new Set([originObs.id]);
    for (let step = 0; step < count; step++) {
      let next = null;
      let bestDist = 185;
      for (const o of this.obstacles) {
        if (o.hp <= 0 || visited.has(o.id)) continue;
        const d = Math.hypot(o.x - cur.x, o.y - cur.y);
        if (d < bestDist) {
          bestDist = d;
          next = o;
        }
      }
      if (!next) break;
      visited.add(next.id);
      this.lightnings.push({
        x1: cur.x,
        y1: cur.y - cur.h * 0.45,
        x2: next.x,
        y2: next.y - next.h * 0.45,
        life: 0.16,
      });
      this._damageObstacle(next, dmg, false, '#ffe66d');
      cur = next;
    }
  }

  _destroyObstacle(obs) {
    const goldMult = this.synergies ? this.synergies.bonuses.goldMult : 1;
    const earned = Math.max(2, Math.floor(obs.gold * goldMult));
    this.state.gold += earned;
    this.state.totalKills += 1;
    this.runKills += 1;
    this.runGold += earned;

    if (this.feverTime <= 0) {
      this.feverCharge = Math.min(100, this.feverCharge + (obs.isBoss ? 40 : 12));
    }

    // Drop Vampire Survivors EXP gems on the ground
    const expTotal = obs.exp || 4;
    const gemDrops = obs.isBoss ? 8 : obs.isTreasure ? 3 : 1;
    const perGem = Math.max(2, Math.ceil(expTotal / gemDrops));
    for (let i = 0; i < gemDrops; i++) {
      this.expGems.push({
        x: obs.x + (Math.random() - 0.5) * 28,
        y: obs.y - 6 + (Math.random() - 0.5) * 18,
        val: perGem,
        big: obs.isBoss || obs.isTreasure || perGem >= 6,
        age: 0,
        pulling: false,
      });
    }

    this.shake = Math.max(this.shake, obs.isBoss ? 10 : 4.5);
    sfx.breakObs(obs.isBoss);
    if (obs.isBoss) this.bossTimer = 0; // boss down: stop the clock, minions are just a bonus

    this.shockwaves.push({
      x: obs.x,
      y: obs.y - obs.h * 0.45,
      r: 10,
      maxR: obs.isBoss ? 86 : 48,
      color: obs.isTreasure ? '#ffd166' : '#fff3b0',
      life: 0.3,
      maxLife: 0.3,
    });

    const debrisColors = obs.isTreasure ? DEBRIS.chest : DEBRIS[obs.kind] || DEBRIS.zombie;
    const chunks = obs.isBoss ? 18 : 6;
    for (let i = 0; i < chunks; i++) {
      this.particles.push({
        x: obs.x + (Math.random() - 0.5) * obs.w * 0.55,
        y: obs.y,
        z: 12 + Math.random() * obs.h * 0.7,
        vx: (Math.random() - 0.5) * 175,
        vy: (Math.random() - 0.5) * 65,
        vz: 105 + Math.random() * 115,
        size: obs.isBoss ? 6 : 4,
        color: debrisColors[i % debrisColors.length],
        life: 0.68 + Math.random() * 0.22,
        maxLife: 0.88,
        bounce: true,
      });
    }

    const coinCount = obs.isBoss ? 11 : obs.isTreasure ? 8 : 3;
    for (let i = 0; i < coinCount; i++) {
      this.coins.push({
        x: obs.x,
        y: obs.y,
        z: 24,
        vx: (Math.random() - 0.5) * 140,
        vy: (Math.random() - 0.5) * 55,
        vz: 115 + Math.random() * 75,
        age: 0,
        phase: 'bounce',
        bill: i % 2 === 0,
      });
    }

    this.floats.push({
      x: obs.x,
      y: obs.y - obs.h * 0.95,
      vy: -38,
      text: `+${formatNum(earned)}G`,
      color: '#ffd166',
      size: obs.isBoss || obs.isTreasure ? 18 : 14,
      life: 0.95,
      maxLife: 0.95,
    });

    // Diamonds (총잡이 고양이-style): diamond trees and bosses drop gems for gun draws
    const gems = (obs.gems || 0) + (obs.isBoss ? 10 : 0);
    if (gems > 0) {
      this.state.gems = (this.state.gems || 0) + gems;
      this.runGems += gems;
      for (let i = 0; i < Math.min(6, gems); i++) {
        this.coins.push({
          x: obs.x,
          y: obs.y,
          z: 28,
          vx: (Math.random() - 0.5) * 120,
          vy: (Math.random() - 0.5) * 50,
          vz: 130 + Math.random() * 70,
          age: 0,
          phase: 'bounce',
          gem: true,
        });
      }
      this.floats.push({
        x: obs.x,
        y: obs.y - obs.h * 0.95 - 18,
        vy: -34,
        text: `+${gems}💎`,
        color: '#7ef0ff',
        size: 16,
        life: 1.2,
        maxLife: 1.2,
      });
    }

    this.hooks.onHudChange();
  }

  _onWaveCleared() {
    for (const g of this.expGems) g.pulling = true;
    if (this.state.wave < 5) {
      this.state.wave += 1;
      this.marching = true;
      this.marchTimer = 0.7;
      this.hooks.onHudChange();
    } else {
      this._finishRun(true, 'clear');
    }
  }

  _updateEffects(dt) {
    for (let i = this.muzzles.length - 1; i >= 0; i--) {
      this.muzzles[i].life -= dt;
      if (this.muzzles[i].life <= 0) this.muzzles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const p = 1 - sw.life / sw.maxLife;
      sw.r = 6 + (sw.maxR - 6) * (1 - Math.pow(1 - p, 2));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      this.lightnings[i].life -= dt;
      if (this.lightnings[i].life <= 0) this.lightnings.splice(i, 1);
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.shells.splice(i, 1);
        continue;
      }
      s.vz -= 350 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.z < 0) {
        s.z = 0;
        s.vz = -s.vz * 0.45;
        s.vx *= 0.6;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vz -= 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z < 0) {
        p.z = 0;
        if (p.bounce) {
          p.vz = -p.vz * 0.42;
          p.vx *= 0.65;
          p.vy *= 0.65;
        }
      }
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.age += dt;
      if (c.phase === 'bounce') {
        c.vz -= 390 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        if (c.z < 0) {
          c.z = 0;
          c.vz = -c.vz * 0.45;
          c.vx *= 0.55;
        }
        if (c.age > 0.46) c.phase = 'magnet';
      } else {
        const tx = 54;
        const ty = 18;
        const dx = tx - c.x;
        const dy = ty - (c.y - c.z);
        c.x += dx * 9.5 * dt;
        c.y += dy * 9.5 * dt;
        c.z *= 0.85;
        if (Math.hypot(dx, dy) < 16 || c.age > 1.35) {
          sfx.coin();
          this.coins.splice(i, 1);
        }
      }
    }

    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.93;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
  }

  render() {
    if (!this.low) this.resize();
    const ctx = this.lctx;
    const W = this.width;
    const H = this.height;
    const biome = getBiomeForStage(this.state.stage);

    ctx.save();
    if (this.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * this.shake * 2, (Math.random() - 0.5) * this.shake * 2);
    }

    // 1. Flat cartoon top-down field (procedural, scrolls downward while marching)
    this._drawField(ctx, W, H, biome);

    // Fever tint
    if (this.feverTime > 0) {
      ctx.fillStyle = `hsla(${(this.time * 240) % 360}, 90%, 60%, 0.1)`;
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Depth-Sorted 2.5D Entities (Foxes + Obstacles)
    const drawList = [];
    const activeFoxes = this._getActiveFoxes();
    const sortedWeapons = this.synergies
      ? Array.from(this.synergies.weaponSpecs.values()).sort((a, b) => b.tier - a.tier)
      : [];

    activeFoxes.forEach((fox, idx) => {
      const pos = this._foxScreenPos(fox);
      const displayWeapon = sortedWeapons[idx % Math.max(1, sortedWeapons.length)]?.base || WEAPONS[0];
      drawList.push({ y: pos.y, kind: 'fox', fox, pos, weapon: displayWeapon, idx });
    });

    for (const obs of this.obstacles) {
      drawList.push({ y: obs.y, kind: 'obs', obs });
    }
    drawList.sort((a, b) => a.y - b.y);

    // Ground shell casings
    for (const s of this.shells) {
      ctx.fillStyle = '#e0a93a';
      ctx.fillRect(Math.floor(s.x), Math.floor(s.y - s.z), 3, 2);
    }

    for (const item of drawList) {
      if (item.kind === 'fox') {
        this._drawFox(ctx, item.fox, item.pos, item.weapon, item.idx);
      } else {
        this._drawObstacle(ctx, item.obs);
      }
    }

    // 3. Additive Muzzle Flashes
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.muzzles) {
      const a = m.life / m.maxLife;
      // Pixel muzzle flash: chunky plus-shaped burst pointing forward
      ctx.globalAlpha = a;
      const mx = snap(m.x);
      const my = snap(m.y);
      const L = a > 0.5 ? PX * 3 : PX * 2;
      ctx.fillStyle = m.color;
      ctx.fillRect(mx - PX, my - L, PX * 2, L * 2);
      ctx.fillRect(mx - PX, my - PX, L * 2 + PX, PX * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - PX, my - PX, PX * 2, PX * 2);
    }
    ctx.restore();

    // 4. Danmaku Bullets — glowing pixel pellets with a short dotted trail
    for (const b of this.bullets) {
      const sz = (b.radius >= 2.5 ? 3 : 2) * PX;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / sp;
      const uy = b.vy / sp;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(snap(b.x - ux * 7) - PX, snap(b.y - uy * 7) - PX, PX * 2, PX * 2);
      ctx.globalAlpha = 0.28;
      ctx.fillRect(snap(b.x - ux * 13) - PX / 2, snap(b.y - uy * 13) - PX / 2, PX, PX);
      ctx.globalAlpha = 1;
      const x = snap(b.x) - sz / 2;
      const y = snap(b.y) - sz / 2;
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(x - PX, y, sz + PX * 2, sz);
      ctx.fillRect(x, y - PX, sz, sz + PX * 2);
      ctx.fillStyle = b.color;
      ctx.fillRect(x, y, sz, sz);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, PX, PX);
    }

    // 5. Shockwave rings
    for (const sw of this.shockwaves) {
      const a = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3 * a + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Chain Lightning Arcs
    for (const l of this.lightnings) {
      ctx.save();
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#ffe66d';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo((l.x1 + l.x2) * 0.5 + (Math.random() - 0.5) * 24, (l.y1 + l.y2) * 0.5 + (Math.random() - 0.5) * 24);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // 7. 2.5D Voxel Debris & Sparks
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      // Square pixel debris with a dark rim
      ctx.globalAlpha = alpha;
      const ps = p.size >= 5 ? PX * 2 : PX;
      const px0 = snap(p.x);
      const py0 = snap(p.y - p.z - ps);
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(px0 - PX, py0 - PX, ps + PX * 2, ps + PX * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(px0, py0, ps, ps);
    }
    ctx.globalAlpha = 1;

    // 7b. Vampire Survivors EXP Gems on the ground
    for (const g of this.expGems) {
      const gx = snap(g.x);
      const bob = Math.sin(this.time * 6 + g.x * 0.2) > 0 ? PX : 0;
      const gy = snap(g.y - bob);
      const col = g.big ? '#5ef0ff' : '#58f287';
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(gx - PX * 2, gy - PX, PX * 4, PX * 2);
      ctx.fillRect(gx - PX, gy - PX * 2, PX * 2, PX * 4);
      ctx.fillStyle = col;
      ctx.fillRect(gx - PX, gy - PX, PX * 2, PX * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - PX, gy - PX, PX, PX);
    }

    // 8. Bouncing Shiny Gold Coins
    for (const c of this.coins) {
      // Pixel coin (5x5 art px) that flips between face and edge
      const cx0 = snap(c.x);
      const cy0 = snap(c.y - c.z - 10);
      ctx.fillStyle = 'rgba(20, 16, 30, 0.28)';
      ctx.fillRect(cx0 - PX * 2, snap(c.y), PX * 4, PX);
      if (c.bill) {
        // Pixel cash bill (8x5 art px) that flutters between flat and tilted
        const flap = Math.floor(this.time * 8 + c.x * 0.1) % 2 === 0;
        const bw = flap ? 4 : 3;
        const bh = flap ? 2 : 3;
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(cx0 - PX * (bw + 1), cy0 - PX * (bh + 1), PX * (bw * 2 + 2), PX * (bh * 2 + 2));
        ctx.fillStyle = '#5fd06a';
        ctx.fillRect(cx0 - PX * bw, cy0 - PX * bh, PX * bw * 2, PX * bh * 2);
        ctx.fillStyle = '#2f8a44';
        ctx.fillRect(cx0 - PX, cy0 - PX * (bh - 1), PX * 2, PX * (bh * 2 - 2));
        ctx.fillStyle = '#b8f5a8';
        ctx.fillRect(cx0 - PX * bw, cy0 - PX * bh, PX * bw * 2, PX);
        continue;
      }
      if (c.gem) {
        // Pixel diamond (rhombus) that twinkles
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(cx0 - PX * 3, cy0 - PX, PX * 6, PX * 3);
        ctx.fillRect(cx0 - PX * 2, cy0 - PX * 2, PX * 4, PX * 5);
        ctx.fillRect(cx0 - PX, cy0 - PX * 3, PX * 2, PX * 7);
        ctx.fillStyle = '#5fd6ee';
        ctx.fillRect(cx0 - PX * 2, cy0 - PX, PX * 4, PX * 2);
        ctx.fillRect(cx0 - PX, cy0 - PX * 2, PX * 2, PX * 4);
        ctx.fillStyle = Math.floor(this.time * 6 + c.x) % 3 === 0 ? '#ffffff' : '#c8faff';
        ctx.fillRect(cx0 - PX, cy0 - PX, PX, PX);
        continue;
      }
      const edge = Math.floor(this.time * 10 + c.x) % 4 === 0;
      const hw = edge ? 1 : 2;
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(cx0 - PX * (hw + 1), cy0 - PX, PX * (hw * 2 + 2), PX * 7);
      ctx.fillRect(cx0 - PX * hw, cy0 - PX * 2, PX * hw * 2, PX * 9);
      ctx.fillStyle = '#ffcc3a';
      ctx.fillRect(cx0 - PX * hw, cy0 - PX, PX * hw * 2, PX * 7);
      ctx.fillStyle = '#fff4b0';
      ctx.fillRect(cx0 - PX * hw, cy0, PX, PX * 3);
    }

    // 9. Ambient snow / petals (no glowing motes in the flat style)
    if (biome.particleKind !== 'mote') {
      for (const a of this.ambient) {
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = biome.particleColor;
        const as = a.size > 2 ? PX * 2 : PX;
        ctx.fillRect(snap(a.x), snap(a.y), as, as);
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Blit the pixel world up to the screen canvas (nearest-neighbour)
    const out = this.ctx;
    out.save();
    out.imageSmoothingEnabled = false;
    out.drawImage(this.low, 0, 0, this.low.width * PX, this.low.height * PX);

    // 10. Floating damage / gold numbers in a pixel font at full resolution
    out.textAlign = 'center';
    for (const f of this.floats) {
      const p = 1 - f.life / f.maxLife;
      const popScale = p < 0.15 ? 0.7 + (p / 0.15) * 0.45 : 1.0;
      out.save();
      out.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.5);
      out.translate(Math.floor(f.x), Math.floor(f.y));
      out.scale(popScale, popScale);
      out.font = `bold ${f.size}px ${FONT}`;
      out.lineWidth = 3;
      out.lineJoin = 'round';
      out.strokeStyle = OUTLINE;
      out.strokeText(f.text, 0, 0);
      out.fillStyle = f.color;
      out.fillText(f.text, 0, 0);
      out.restore();
    }

    this._drawCanvasOverlays(out, W, H);
    out.restore();
  }

  _foxDrawSize(fox) {
    const spr = getAsset(fox.spriteKey);
    return spr ? { dw: spr.width * PX, dh: spr.height * PX } : { dw: 52, dh: 52 };
  }

  // Side-view dot foxes face right: gun muzzle sits at the right edge, lower-mid height
  _muzzlePos(fox) {
    const pos = this._foxScreenPos(fox);
    const { dw, dh } = this._foxDrawSize(fox);
    return { x: pos.x + dw * 0.48 * this.player.facing, y: pos.y - dh * 0.30 };
  }

  _drawField(ctx, W, H, biome) {
    // Chunky horizontal-scrolling pixel tilemap matched to PX=2 dot sprites
    const pal = FIELD_PALETTES[biome.id] || FIELD_PALETTES.forest;
    const pathCol = biome.id === 'snow' ? '#c8dce8' : biome.id === 'shrine' ? '#6c526e' : '#c4a672';
    const pathEdge = biome.id === 'snow' ? '#a6c0d4' : biome.id === 'shrine' ? '#523c58' : '#a08050';
    const rnd = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    // Base ground
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, 0, W, H);

    // Subtle pixel tile grid + horizontal dirt/stone battle lane
    const T = 32; // 16 art pixels
    const scroll = snap(this.scrollX);
    const firstCol = Math.floor(scroll / T) - 1;
    const cols = Math.ceil(W / T) + 3;
    const laneTop = snap(H * 0.24);
    const laneBot = snap(H * 0.80);

    // Checkerboard grass patches
    ctx.fillStyle = pal.patch;
    for (let k = 0; k < cols; k++) {
      const col = firstCol + k;
      const x = col * T - scroll;
      for (let row = 0; row * T < H; row++) {
        if ((col + row) % 2 === 0) {
          ctx.fillRect(x, row * T, T, T);
        }
      }
    }

    // Horizontal battle path in the middle with organic stepped pixel edges
    ctx.fillStyle = pathCol;
    ctx.fillRect(0, laneTop, W, laneBot - laneTop);
    ctx.fillStyle = pathEdge;
    ctx.fillRect(0, laneTop, W, PX * 2);
    ctx.fillRect(0, laneBot - PX * 2, W, PX * 2);
    for (let k = 0; k < cols; k++) {
      const col = firstCol + k;
      const x = col * T - scroll;
      if (rnd(col * 41) > 0.45) {
        ctx.fillStyle = pal.ground;
        ctx.fillRect(x + PX * 2, laneTop, PX * 6, PX * 2);
      }
      if (rnd(col * 43) > 0.45) {
        ctx.fillStyle = pal.ground;
        ctx.fillRect(x + PX * 6, laneBot - PX * 2, PX * 6, PX * 2);
      }
    }

    // Scrolling pixel details: pebbles on path, grass tufts & flowers on verges
    for (let k = 0; k < cols; k++) {
      const col = firstCol + k;
      const x = col * T - scroll;
      // Path pebbles & cracks
      ctx.fillStyle = pathEdge;
      for (let i = 0; i < 3; i++) {
        const px = snap(x + rnd(col * 19 + i) * (T - PX * 3));
        const py = snap(laneTop + PX * 4 + rnd(col * 37 + i * 7) * (laneBot - laneTop - PX * 8));
        ctx.fillRect(px, py, PX * (i === 0 ? 3 : 2), PX);
      }
      // Grass tufts & flowers
      for (let i = 0; i < 2; i++) {
        const gx = snap(x + rnd(col * 31 + i) * (T - PX * 4));
        const gy = i === 0 ? snap(laneTop - PX * 4 - rnd(col * 11) * (laneTop * 0.35)) : snap(laneBot + PX * 3 + rnd(col * 17) * (H - laneBot - PX * 12));
        ctx.fillStyle = pal.tuft;
        ctx.fillRect(gx, gy, PX, PX * 2);
        ctx.fillRect(gx + PX * 2, gy + PX, PX, PX);
        if (rnd(col * 53 + i) > 0.6) {
          ctx.fillStyle = pal.flower;
          ctx.fillRect(gx + PX, gy - PX, PX * 2, PX * 2);
        }
      }
    }

    // Varied pixel props along top & bottom edges (pine trees, round bushes, rocks)
    const drawProp = (tx, ty, kind) => {
      tx = snap(tx);
      ty = snap(ty);
      if (kind === 0) {
        // Tall layered pixel pine tree
        ctx.fillStyle = 'rgba(20, 16, 30, 0.25)';
        ctx.fillRect(tx - PX * 6, ty + PX * 4, PX * 12, PX * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(tx - PX * 2, ty + PX * 1, PX * 4, PX * 4);
        ctx.fillStyle = pal.cliff;
        ctx.fillRect(tx - PX, ty + PX * 1, PX * 2, PX * 3);
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(tx - PX * 7, ty - PX * 3, PX * 14, PX * 5);
        ctx.fillRect(tx - PX * 5, ty - PX * 7, PX * 10, PX * 5);
        ctx.fillRect(tx - PX * 3, ty - PX * 10, PX * 6, PX * 4);
        ctx.fillStyle = pal.tree;
        ctx.fillRect(tx - PX * 6, ty - PX * 2, PX * 12, PX * 3);
        ctx.fillRect(tx - PX * 4, ty - PX * 6, PX * 8, PX * 4);
        ctx.fillRect(tx - PX * 2, ty - PX * 9, PX * 4, PX * 3);
        ctx.fillStyle = pal.treeLight;
        ctx.fillRect(tx - PX * 4, ty - PX * 2, PX * 4, PX);
        ctx.fillRect(tx - PX * 3, ty - PX * 6, PX * 4, PX * 2);
        ctx.fillRect(tx - PX, ty - PX * 8, PX * 2, PX * 2);
      } else if (kind === 1) {
        // Round pixel bush
        ctx.fillStyle = 'rgba(20, 16, 30, 0.22)';
        ctx.fillRect(tx - PX * 5, ty + PX * 2, PX * 10, PX * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(tx - PX * 6, ty - PX * 3, PX * 12, PX * 6);
        ctx.fillRect(tx - PX * 4, ty - PX * 5, PX * 8, PX * 2);
        ctx.fillStyle = pal.tree;
        ctx.fillRect(tx - PX * 5, ty - PX * 2, PX * 10, PX * 4);
        ctx.fillRect(tx - PX * 3, ty - PX * 4, PX * 6, PX * 2);
        ctx.fillStyle = pal.treeLight;
        ctx.fillRect(tx - PX * 4, ty - PX * 2, PX * 4, PX * 2);
      } else {
        // Pixel rock
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(tx - PX * 4, ty - PX * 2, PX * 8, PX * 5);
        ctx.fillRect(tx - PX * 3, ty - PX * 3, PX * 6, PX);
        ctx.fillStyle = pal.cliff;
        ctx.fillRect(tx - PX * 3, ty - PX, PX * 6, PX * 3);
        ctx.fillStyle = pal.treeLight;
        ctx.fillRect(tx - PX * 2, ty - PX * 2, PX * 3, PX);
      }
    };

    const propStep = 44;
    const firstT = Math.floor(scroll / propStep) - 1;
    const tCols = Math.ceil(W / propStep) + 3;
    for (let k = 0; k < tCols; k++) {
      const idx = firstT + k;
      const tx = idx * propStep - scroll + (rnd(idx * 7) - 0.5) * 14;
      const kTop = rnd(idx * 17) < 0.55 ? 0 : rnd(idx * 17) < 0.85 ? 1 : 2;
      const kBot = rnd(idx * 29) < 0.55 ? 0 : rnd(idx * 29) < 0.85 ? 1 : 2;
      drawProp(tx, H * 0.13 + rnd(idx * 13) * 14, kTop);
      drawProp(tx + 18, H * 0.90 + rnd(idx * 23) * 12, kBot);
    }
  }

  _drawFox(ctx, fox, pos, weapon, idx) {
    const spr = getAsset(fox.spriteKey);
    const isMoving = this.marching || this.player.moving;
    const walk = isMoving
      ? (Math.sin(this.time * 14 + idx * 1.6) > 0 ? PX * 2 : 0)
      : (Math.sin(this.time * 4 + idx * 1.7) > 0 ? PX : 0);
    const recoil = this.foxRecoil.get(fox.id) || 0;
    const { dw, dh } = this._foxDrawSize(fox);

    // Pixel contact shadow
    ctx.fillStyle = 'rgba(20, 16, 30, 0.28)';
    ctx.fillRect(snap(pos.x - dw * 0.34), snap(pos.y - PX * 2), snap(dw * 0.68), PX * 2);

    const blink = idx === 0 && this.player.invuln > 0 && Math.floor(this.time * 18) % 2 === 0;
    if (spr && !blink) {
      ctx.save();
      const cx = snap(pos.x - recoil * 0.5 * this.player.facing);
      ctx.translate(cx, 0);
      if (this.player.facing < 0) ctx.scale(-1, 1);
      const x0 = snap(-dw * 0.5);
      const y0 = snap(pos.y - dh - walk);
      if (isMoving) {
        const legRows = 3;
        const sh = spr.height - legRows;
        const legX = Math.sin(this.time * 14 + idx * 1.6) > 0 ? PX : -PX;
        ctx.drawImage(spr, 0, 0, spr.width, sh, x0, y0, dw, sh * PX);
        ctx.drawImage(spr, 0, sh, spr.width, legRows, x0 + legX, snap(pos.y) - legRows * PX, dw, legRows * PX);
      } else {
        ctx.drawImage(spr, x0, y0, dw, dh);
      }
      ctx.restore();
    }

    // Player HP bar directly beneath the squad leader
    if (idx === 0) {
      const bw = 42;
      const bh = 4;
      const bx = snap(pos.x - bw / 2);
      const by = snap(pos.y + 4);
      const hpRatio = Math.max(0, Math.min(1, this.player.hp / Math.max(1, this.player.maxHp)));
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(bx - PX, by - PX, bw + PX * 2, bh + PX * 2);
      ctx.fillStyle = '#262136';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = hpRatio > 0.5 ? '#58f287' : hpRatio > 0.25 ? '#ffd84a' : '#ff4d6d';
      ctx.fillRect(bx, by, snap(bw * hpRatio), bh);
    }
  }

  _drawObstacle(ctx, obs) {
    const wobX = obs.wobble > 0 ? (Math.sin(this.time * 68) > 0 ? PX : -PX) : 0;
    const spr = getObstacleAsset(obs.kind, obs.flash > 0);
    const step = obs.moving && !obs.isStatic ? (Math.sin(this.time * 12 + obs.phase) > 0 ? PX : 0) : 0;

    const drawW = spr ? spr.width * PX : obs.w;
    const drawH = spr ? spr.height * PX : obs.h;

    // Pixel contact shadow
    ctx.fillStyle = 'rgba(20, 16, 30, 0.28)';
    ctx.fillRect(snap(obs.x - drawW * 0.36), snap(obs.y - PX * 2), snap(drawW * 0.72), PX * 2);

    if (spr) {
      const x0 = snap(obs.x - drawW * 0.5 + wobX);
      const sh = spr.height - 3;
      if (obs.moving && !obs.isStatic && spr.height > 14 && obs.kind !== 'slime' && obs.kind !== 'chest') {
        // 2-frame shuffle: body bobs, legs swap sides
        const legX = step ? PX : -PX;
        ctx.drawImage(spr, 0, 0, spr.width, sh, x0, snap(obs.y - drawH - step), drawW, sh * PX);
        ctx.drawImage(spr, 0, sh, spr.width, 3, x0 + legX, snap(obs.y) - 3 * PX, drawW, 3 * PX);
      } else if (obs.moving && obs.kind === 'slime') {
        // slime squash & stretch hop
        const squash = step ? PX * 2 : 0;
        ctx.drawImage(spr, x0 - squash / 2, snap(obs.y - drawH + squash), drawW + squash, drawH - squash);
      } else {
        ctx.drawImage(spr, x0, snap(obs.y - drawH - step), drawW, drawH);
      }
    }

    if (this.focusTargetId === obs.id) {
      // Pixel crosshair corners
      const cx = snap(obs.x);
      const cy = snap(obs.y - drawH * 0.5);
      const r = snap(Math.max(drawW, drawH) * 0.6 + (Math.sin(this.time * 12) > 0 ? PX : 0));
      const L = PX * 3;
      ctx.fillStyle = '#ff4d4d';
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x0 = cx + sx * r;
        const y0 = cy + sy * r;
        ctx.fillRect(sx < 0 ? x0 : x0 - L, y0 - (sy < 0 ? 0 : PX), L, PX);
        ctx.fillRect(x0 - (sx < 0 ? 0 : PX), sy < 0 ? y0 : y0 - L, PX, L);
      }
    }

    // Pixel HP bar (only once damaged, always for the boss)
    const ratio = Math.max(0, obs.hp / obs.maxHp);
    if (ratio >= 1 && !obs.isBoss) return;
    const barW = obs.isBoss ? 72 : 24;
    const barH = obs.isBoss ? 6 : 4;
    const bx = snap(obs.x - barW * 0.5);
    const by = snap(obs.y - drawH - step - (obs.isBoss ? 10 : 6));
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(bx - PX, by - PX, barW + PX * 2, barH + PX * 2);
    ctx.fillStyle = '#3a2a3a';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = obs.isTreasure ? '#f6c445' : '#ff4757';
    ctx.fillRect(bx, by, snap(barW * ratio), barH);
  }

  _drawCanvasOverlays(ctx, W, H) {
    ctx.textAlign = 'center';

    // Top full-width Vampire Survivors EXP Bar
    const expH = 12;
    const expRatio = Math.max(0, Math.min(1, this.runExp / Math.max(1, this.runExpNext)));
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(0, 0, W, expH + 2);
    ctx.fillStyle = '#1b172c';
    ctx.fillRect(0, 0, W, expH);
    ctx.fillStyle = '#38d9f5';
    ctx.fillRect(0, 0, Math.floor(W * expRatio), expH);
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(0, 0, Math.floor(W * expRatio), 3);
    ctx.font = `bold 9px ${FONT}`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUTLINE;
    const lvLabel = `LV.${this.runLevel}  EXP ${this.runExp}/${this.runExpNext}`;
    ctx.strokeText(lvLabel, W / 2, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lvLabel, W / 2, 10);

    // Square pixel Boss Timer Banner (top center, below EXP bar)
    if (this.bossTimer > 0) {
      const bw = 180;
      const bh = 22;
      const bx = Math.floor((W - bw) / 2);
      const by = 20;
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      ctx.fillStyle = '#262136';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#e84848';
      ctx.fillRect(bx, by, Math.floor(bw * (this.bossTimer / this.bossMaxTimer)), bh);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx, by, Math.floor(bw * (this.bossTimer / this.bossMaxTimer)), 4);
      ctx.font = `bold 12px ${FONT}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = OUTLINE;
      const boss = this.obstacles.find((o) => o.isBoss);
      const label = `${boss ? boss.name : 'BOSS'} ${this.bossTimer.toFixed(1)}s`;
      ctx.strokeText(label, W / 2, by + 15);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, W / 2, by + 15);
    }

    // Square pixel Fever Gauge (top-left, below EXP bar)
    const fw = 104;
    const fh = 16;
    const fx = 10;
    const fy = 20;
    const ratio = Math.min(1, this.feverTime > 0 ? this.feverTime / 8.0 : this.feverCharge / 100);
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(fx - 2, fy - 2, fw + 4, fh + 4);
    ctx.fillStyle = '#262136';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.fillStyle = this.feverTime > 0 ? (Math.floor(this.time * 8) % 2 ? '#ff9f43' : '#ffd23f') : '#f4a836';
    ctx.fillRect(fx, fy, Math.floor(fw * ratio), fh);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(fx, fy, Math.floor(fw * ratio), 3);

    ctx.font = `bold 10px ${FONT}`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUTLINE;
    const label =
      this.feverTime > 0 ? `FEVER ${this.feverTime.toFixed(1)}s` : `피버 ${Math.floor(this.feverCharge)}%`;
    ctx.strokeText(label, fx + fw / 2, fy + 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, fx + fw / 2, fy + 12);
  }
}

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
    this.lightnings = [];
    this.floats = [];
    this.muzzles = [];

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
    this.bossMaxTimer = 24;
    this.focusTargetId = null;
    this.nextObsId = 1;

    this._bindCanvasTap();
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
    this.canvas.addEventListener('pointerdown', (e) => {
      sfx.unlock();
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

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
      if (this.obstacles.length > 0) {
        this._fireTapVolley(target || this.obstacles[0]);
      }
    });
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
        targetX: W * 0.68,
        y: H * 0.56,
        speed: 24,
        w,
        h,
        hp,
        maxHp: hp,
        gold: Math.floor(baseGold * b.goldMult),
        flash: 0,
        wobble: 0,
        phase: Math.random() * 6,
      });
      // a few minions tag along with the boss
      const pool = biome.obstacles.filter((o) => !o.isTreasure);
      for (let i = 0; i < 5; i++) {
        const def = pool[i % pool.length];
        const sz = sizeOf(def.kind);
        const mhp = Math.floor(baseHp * def.hpMult * 0.5);
        this.obstacles.push({
          id: this.nextObsId++,
          kind: def.kind,
          name: def.name,
          isBoss: false,
          isTreasure: false,
          x: W + 24 + Math.random() * 110,
          targetX: W * (0.50 + Math.random() * 0.18),
          y: H * (0.24 + i * 0.14),
          speed: 28 + Math.random() * 16,
          w: sz.w,
          h: sz.h,
          hp: mhp,
          maxHp: mhp,
          gold: Math.max(3, Math.floor(baseGold * def.goldMult * 0.15)),
          flash: 0,
          wobble: 0,
          phase: Math.random() * 6,
        });
      }
    } else {
      this.bossTimer = 0;
      // Survivor-style horde marching from right to left
      const count = 9 + Math.min(12, this.state.stage * 2 + this.state.wave);
      const hpScale = 5 / count;
      const pool = biome.obstacles.filter((o) => !o.isTreasure);
      for (let i = 0; i < count; i++) {
        const isTreasureRoll = i === count - 1 && Math.random() < 0.3;
        const def = isTreasureRoll
          ? biome.obstacles.find((o) => o.isTreasure) || pool[0]
          : pool[Math.floor(Math.random() * pool.length)];
        const { w, h } = sizeOf(def.kind);
        const hp = Math.floor(baseHp * def.hpMult * hpScale * (0.85 + Math.random() * 0.3) * (def.isTreasure ? 2.5 : 1));
        this.obstacles.push({
          id: this.nextObsId++,
          kind: def.kind,
          name: def.name,
          isBoss: false,
          isTreasure: !!def.isTreasure,
          x: W + 18 + Math.random() * W * 0.38,
          targetX: W * (0.44 + Math.random() * 0.38),
          y: H * (0.24 + Math.random() * 0.60),
          speed: def.isTreasure ? 20 : 28 + Math.random() * 24,
          w,
          h,
          hp,
          maxHp: hp,
          gold: Math.max(5, Math.floor((baseGold * def.goldMult) / count * 1.45)),
          flash: 0,
          wobble: 0,
          phase: Math.random() * 6,
        });
      }

      // 총잡이 고양이-style: breakable trees / rocks (and sometimes a diamond tree) on the path
      const monHp = baseHp * hpScale;
      const monGold = Math.max(5, (baseGold / count) * 1.45);
      const kinds = [];
      const nStatic = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < nStatic; i++) kinds.push(Math.random() < 0.6 ? 'tree' : 'rock');
      if (Math.random() < 0.34) kinds.push('gemtree');
      kinds.forEach((kind, i) => {
        const def = MAP_OBSTACLES[kind];
        const { w, h } = sizeOf(kind);
        const hp = Math.floor(monHp * def.hpMult);
        const lane = (i + 0.5) / kinds.length;
        this.obstacles.push({
          id: this.nextObsId++,
          kind,
          name: def.name,
          isBoss: false,
          isTreasure: false,
          isStatic: true,
          gems: def.gems ? 2 + Math.floor(this.state.stage / 3) : 0,
          x: W + 40 + Math.random() * W * 0.25,
          targetX: W * (0.5 + Math.random() * 0.34),
          y: H * (0.26 + lane * 0.56),
          speed: 155,
          w,
          h,
          hp,
          maxHp: hp,
          gold: Math.floor(monGold * def.goldMult),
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
    return {
      x: this.width * fox.slotPos.x,
      y: this.height * fox.slotPos.y,
    };
  }

  update(dt) {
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

    if (this.feverTime > 0) {
      this.feverTime = Math.max(0, this.feverTime - dt);
    } else if (this.feverCharge >= 100) {
      this.triggerFever();
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

    if (this.marching) {
      this.scrollX += 155 * dt;
      this.marchTimer -= dt;
      if (this.marchTimer <= 0) {
        this.marching = false;
        this.spawnWave();
        this.hooks.onHudChange();
      }
    } else {
      this.scrollX += 12 * dt;
    }

    let anyInRange = false;
    for (const obs of this.obstacles) {
      if (obs.x > obs.targetX) {
        const sp = obs.x > this.width - 18 ? 220 : obs.speed || 32;
        obs.x = Math.max(obs.targetX, obs.x - sp * dt);
        obs.moving = true;
      } else {
        obs.moving = false;
      }
      if (obs.x < this.width - 4) anyInRange = true;
      if (obs.flash > 0) obs.flash = Math.max(0, obs.flash - dt);
      if (obs.wobble > 0) obs.wobble = Math.max(0, obs.wobble - dt * 11);
    }

    if (this.bossTimer > 0 && !this.marching) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0 && this.obstacles.some((o) => o.isBoss && o.hp > 0)) {
        this.bossTimer = 0;
        this.state.farmingBossLock = true;
        this.state.wave = 4;
        this.hooks.onBossFail();
        this.spawnWave();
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
    let best = this.obstacles[0];
    for (const o of this.obstacles) {
      if (o.x < best.x) best = o;
    }
    return best;
  }

  _updateShooting(dt) {
    const foxes = this._getActiveFoxes();
    const feverMult = this.feverTime > 0 ? 2.2 : 1.0;
    const specs = Array.from(this.synergies.weaponSpecs.values());

    specs.forEach((spec, idx) => {
      const cd = (this.cooldowns.get(spec.cellIdx) || 0) - dt * feverMult;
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

      const shots = spec.shots + (this.feverTime > 0 ? 1 : 0);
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
          damage: spec.damage,
          color: rainbow || (spec.foxfire ? '#ff7b54' : spec.base.color),
          glow: rainbow ? '#ffffff' : spec.base.glow,
          style: spec.base.bulletStyle,
          splash: spec.splash,
          pierce: spec.pierce,
          critBonus: spec.critBonus || 0,
          hitIds: new Set(),
          chainCount: spec.chainCount,
          foxfire: spec.foxfire,
          homing: spec.homing,
          radius: spec.tier >= 5 ? 2.8 : 2.0,
          life: 1.8,
        });
      }

      this.foxRecoil.set(fox.id, Math.max(this.foxRecoil.get(fox.id) || 0, spec.base.recoil));
      this.muzzles.push({ x: startX + 3, y: startY, color: spec.base.color, glow: spec.base.glow, life: 0.075, maxLife: 0.075 });

      if (this.shells.length < 34) {
        this.shells.push({
          x: fpos.x + 14,
          y: fpos.y - 4,
          z: 22,
          vx: -38 - Math.random() * 35,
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

    if (this.feverTime <= 0) {
      this.feverCharge = Math.min(100, this.feverCharge + (obs.isBoss ? 40 : 12));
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
    if (this.state.farmingBossLock) {
      this.marching = true;
      this.marchTimer = 0.65;
      return;
    }

    if (this.state.wave < 5) {
      this.state.wave += 1;
    } else {
      this.state.stage += 1;
      this.state.wave = 1;
      if (this.state.stage > this.state.maxStage) this.state.maxStage = this.state.stage;
      this.hooks.onWaveClear(this.state.stage);
    }

    this.marching = true;
    this.marchTimer = 0.85;
    this.hooks.onHudChange();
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
    return { x: pos.x + dw * 0.48, y: pos.y - dh * 0.30 };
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
    const walk = this.marching
      ? (Math.sin(this.time * 14 + idx * 1.6) > 0 ? PX * 2 : 0)
      : (Math.sin(this.time * 4 + idx * 1.7) > 0 ? PX : 0);
    const recoil = this.foxRecoil.get(fox.id) || 0;
    const { dw, dh } = this._foxDrawSize(fox);

    // Pixel contact shadow
    ctx.fillStyle = 'rgba(20, 16, 30, 0.28)';
    ctx.fillRect(snap(pos.x - dw * 0.34), snap(pos.y - PX * 2), snap(dw * 0.68), PX * 2);

    if (spr) {
      const x0 = snap(pos.x - dw * 0.5 - recoil * 0.5);
      const y0 = snap(pos.y - dh - walk);
      if (this.marching) {
        // 2-frame walk: body bobs, the bottom 3 art rows (legs) shuffle back and forth
        const legRows = 3;
        const sh = spr.height - legRows;
        const legX = Math.sin(this.time * 14 + idx * 1.6) > 0 ? PX : -PX;
        ctx.drawImage(spr, 0, 0, spr.width, sh, x0, y0, dw, sh * PX);
        ctx.drawImage(spr, 0, sh, spr.width, legRows, x0 + legX, snap(pos.y) - legRows * PX, dw, legRows * PX);
      } else {
        ctx.drawImage(spr, x0, y0, dw, dh);
      }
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

    // Square pixel Boss Timer Banner (top center)
    if (this.bossTimer > 0) {
      const bw = 180;
      const bh = 22;
      const bx = Math.floor((W - bw) / 2);
      const by = 8;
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

    // Square pixel Fever Gauge (top-left)
    const fw = 104;
    const fh = 16;
    const fx = 10;
    const fy = 10;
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

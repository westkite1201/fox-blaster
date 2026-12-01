// HD-2D 2.5D Pixel Art Battlefield & Danmaku Engine

import { sfx } from './audio.js';
import {
  FOXES,
  WEAPONS,
  formatNum,
  getBiomeForStage,
  getStageGoldBase,
  getStageHpBase,
} from './data.js';
import { getAsset, getObstacleAsset } from './sprites.js';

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
    const pos = this._foxScreenPos(fox);
    const sx = pos.x + fox.weaponOffset.x + 18;
    const sy = pos.y + fox.weaponOffset.y;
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
      radius: 5.5,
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

    if (isBoss) {
      const b = biome.boss;
      this.bossTimer = this.bossMaxTimer;
      const hp = Math.floor(baseHp * b.hpMult);
      this.obstacles.push({
        id: this.nextObsId++,
        kind: b.kind,
        name: b.name,
        isBoss: true,
        isTreasure: false,
        x: this.width + 70,
        targetX: this.width * 0.77,
        y: this.height * 0.84,
        w: 108,
        h: 122,
        hp,
        maxHp: hp,
        gold: Math.floor(baseGold * b.goldMult),
        flash: 0,
        wobble: 0,
        phase: Math.random() * 6,
      });
    } else {
      this.bossTimer = 0;
      const count = 3 + Math.min(2, Math.floor((this.state.stage + this.state.wave) / 3));
      const lanes = [0.66, 0.78, 0.90, 0.72, 0.84];
      for (let i = 0; i < count; i++) {
        const isTreasureRoll = i === count - 1 && Math.random() < 0.3;
        const pool = biome.obstacles.filter((o) => !o.isTreasure);
        const def = isTreasureRoll
          ? biome.obstacles.find((o) => o.isTreasure) || pool[0]
          : pool[Math.floor(Math.random() * pool.length)];

        const laneY = this.height * lanes[i % lanes.length];
        const colOffset = Math.floor(i / 2) * 46 + (i % 2) * 26;
        const targetX = Math.min(this.width - 42, this.width * 0.63 + colOffset + (Math.random() * 12 - 6));
        const hp = Math.floor(baseHp * def.hpMult * (0.9 + Math.random() * 0.22));
        const sz = def.isTreasure ? 68 : 74;
        this.obstacles.push({
          id: this.nextObsId++,
          kind: def.kind,
          name: def.name,
          isBoss: false,
          isTreasure: !!def.isTreasure,
          x: this.width + 55 + i * 36,
          targetX,
          y: laneY,
          w: sz,
          h: sz,
          hp,
          maxHp: hp,
          gold: Math.max(5, Math.floor((baseGold * def.goldMult) / count * 1.45)),
          flash: 0,
          wobble: 0,
          phase: Math.random() * 6,
        });
      }
      this.obstacles.sort((a, b) => a.y - b.y);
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
    this.hooks.onToast('🦊 여우불 피버 발동! 연사 2.2배 + 무지개 탄막 폭주!');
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
        obs.x = Math.max(obs.targetX, obs.x - 310 * dt);
      }
      if (obs.x < this.width + 12) anyInRange = true;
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
      const startX = fpos.x + fox.weaponOffset.x + 22;
      const startY = fpos.y + fox.weaponOffset.y + ((idx % 3) - 1) * 3;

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
          hitIds: new Set(),
          chainCount: spec.chainCount,
          foxfire: spec.foxfire,
          homing: spec.homing,
          radius: spec.tier >= 5 ? 6.5 : 4.5,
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
          const isCrit = Math.random() < critChance;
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

    this.shockwaves.push({
      x: obs.x,
      y: obs.y - obs.h * 0.45,
      r: 10,
      maxR: obs.isBoss ? 86 : 48,
      color: obs.isTreasure ? '#ffd166' : '#fff3b0',
      life: 0.3,
      maxLife: 0.3,
    });

    const debrisColors = obs.isTreasure
      ? ['#ffd166', '#fff8d6', '#c97a3a']
      : obs.kind === 'crystal'
      ? ['#5ef2ff', '#d6a4ff', '#ffffff', '#94d85b']
      : ['#9c6644', '#8ce05a', '#ffe6a7', '#ff9e6d'];
    const chunks = obs.isBoss ? 24 : 12;
    for (let i = 0; i < chunks; i++) {
      this.particles.push({
        x: obs.x + (Math.random() - 0.5) * obs.w * 0.55,
        y: obs.y,
        z: 12 + Math.random() * obs.h * 0.7,
        vx: (Math.random() - 0.5) * 175,
        vy: (Math.random() - 0.5) * 65,
        vz: 105 + Math.random() * 115,
        size: obs.isBoss ? 7 : 5,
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
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const biome = getBiomeForStage(this.state.stage);

    ctx.save();
    if (this.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * this.shake * 2, (Math.random() - 0.5) * this.shake * 2);
    }

    // 1. Lush Painted 2.5D Pixel Art Background (seamless mirrored scroll)
    const bg = getAsset(biome.bgKey) || getAsset('bg_forest');
    if (bg) {
      const scale = Math.max(W / bg.width, H / bg.height);
      const dw = Math.ceil(bg.width * scale);
      const dh = Math.ceil(bg.height * scale);
      const dy = Math.floor(H - dh); // anchor bottom path nicely
      const span = dw * 2;
      const offset = ((this.scrollX * 0.45) % span + span) % span;

      // Draw tiled normal + mirrored pair for seamless infinite scrolling
      for (let tile = -1; tile <= 2; tile++) {
        const tx = Math.floor(tile * dw - (offset % dw));
        const tileIndex = Math.floor(offset / dw) + tile;
        const flipped = ((tileIndex % 2) + 2) % 2 === 1;
        ctx.save();
        if (flipped) {
          ctx.translate(tx + dw, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(bg, 0, 0, dw, dh);
        } else {
          ctx.drawImage(bg, tx, dy, dw, dh);
        }
        ctx.restore();
      }
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#88d4f7');
      g.addColorStop(0.55, '#ffe8b5');
      g.addColorStop(1, '#78be66');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Biome atmospheric color wash
    ctx.fillStyle = biome.tint;
    ctx.fillRect(0, 0, W, H);

    // Subtle HD-2D sunlight beams from top-right
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beamGrad = ctx.createLinearGradient(W * 0.85, 0, W * 0.35, H * 0.8);
    beamGrad.addColorStop(0, 'rgba(255, 245, 190, 0.22)');
    beamGrad.addColorStop(1, 'rgba(255, 245, 190, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(W * 0.62, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W * 0.68, H);
    ctx.lineTo(W * 0.22, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Fever rainbow warmth overlay
    if (this.feverTime > 0) {
      ctx.fillStyle = `hsla(${(this.time * 240) % 360}, 95%, 62%, 0.16)`;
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
      ctx.fillStyle = 'rgba(30, 18, 12, 0.32)';
      ctx.fillRect(Math.floor(s.x), Math.floor(s.y), 5, 2);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(Math.floor(s.x), Math.floor(s.y - s.z), 5, 3);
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
      ctx.globalAlpha = a;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 13 * a + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 6 * a + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Danmaku Bullets (2.5D shadow + glowing trail + crisp pixel core!)
    for (const b of this.bullets) {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(32, 18, 12, 0.24)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 24, b.radius * 1.1, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Motion trail
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.radius * 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.032, b.y - b.vy * 0.032);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Additive glow aura
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Crisp dark outline + bright core
      ctx.fillStyle = '#2d1810';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.glow;
      ctx.beginPath();
      ctx.arc(b.x - 1, b.y - 1, Math.max(2, b.radius * 0.55), 0, Math.PI * 2);
      ctx.fill();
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
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(30, 18, 12, 0.25)';
      ctx.fillRect(Math.floor(p.x - p.size / 2), Math.floor(p.y), p.size, 2);
      ctx.fillStyle = '#2d1810';
      ctx.fillRect(Math.floor(p.x - p.size / 2 - 1), Math.floor(p.y - p.z - p.size - 1), p.size + 2, p.size + 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x - p.size / 2), Math.floor(p.y - p.z - p.size), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 8. Bouncing Shiny Gold Coins
    for (const c of this.coins) {
      ctx.fillStyle = 'rgba(30, 18, 12, 0.28)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 1, 5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      const cy = Math.floor(c.y - c.z - 8);
      ctx.fillStyle = '#3a2010';
      ctx.beginPath();
      ctx.arc(c.x, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(c.x, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff9d9';
      ctx.fillRect(Math.floor(c.x - 2), cy - 3, 2, 4);
    }

    // 9. Ambient HD-2D floating motes / petals / snow
    for (const a of this.ambient) {
      ctx.globalAlpha = 0.55 + Math.sin(this.time * 3 + a.phase) * 0.35;
      ctx.fillStyle = biome.particleColor;
      ctx.fillRect(Math.floor(a.x), Math.floor(a.y), a.size, a.size);
    }
    ctx.globalAlpha = 1;

    // 10. Crisp Outlined Floating Damage / Gold Numbers
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      const p = 1 - f.life / f.maxLife;
      const popScale = p < 0.15 ? 0.7 + (p / 0.15) * 0.45 : 1.0;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.5);
      ctx.translate(Math.floor(f.x), Math.floor(f.y));
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${f.size}px "Jua", "Pretendard", sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#301912';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    // 11. Subtle warm vignette for HD-2D depth
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(35, 18, 10, 0.25)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    this._drawCanvasOverlays(ctx, W, H);
    ctx.restore();
  }

  _drawFox(ctx, fox, pos, weapon, idx) {
    const spr = getAsset(fox.spriteKey);
    const wpnSpr = getAsset(weapon.spriteKey);

    const bobSpeed = this.marching ? 14 : 5.2;
    const wave = Math.sin(this.time * bobSpeed + idx * 1.6);
    const hop = this.marching ? Math.abs(wave) * 9 : Math.max(0, wave) * 2.5;
    const stretchY = 1 + wave * (this.marching ? 0.05 : 0.032);
    const stretchX = 1 - wave * (this.marching ? 0.04 : 0.025);
    const recoil = this.foxRecoil.get(fox.id) || 0;

    // 2.5D Soft Contact Shadow
    ctx.fillStyle = 'rgba(35, 18, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y - 2, 26 * (1 - hop * 0.02), 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw Fox Sprite with squash & stretch anchored at feet
    if (spr) {
      const targetH = fox.id === 'red' ? 76 : 66;
      const aspect = spr.width / spr.height;
      const dw = targetH * aspect * stretchX;
      const dh = targetH * stretchY;
      ctx.drawImage(spr, Math.floor(pos.x - dw * 0.5 - recoil * 0.35), Math.floor(pos.y - dh - hop), Math.round(dw), Math.round(dh));
    }

    // Draw Oversized Chunky Pixel Weapon with recoil kickback & slight tilt!
    if (wpnSpr) {
      const wpnW = 46;
      const wpnH = (wpnSpr.height / wpnSpr.width) * wpnW;
      const gx = pos.x + fox.weaponOffset.x - recoil;
      const gy = pos.y + fox.weaponOffset.y - hop * 0.8;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(-recoil * 0.035);
      ctx.drawImage(wpnSpr, -wpnW * 0.25, -wpnH * 0.5, wpnW, wpnH);
      ctx.restore();
    }
  }

  _drawObstacle(ctx, obs) {
    const wobX = obs.wobble > 0 ? Math.sin(this.time * 68) * obs.wobble * 4.5 : 0;
    const squash = obs.wobble > 0 ? obs.wobble * 0.09 : 0;
    const idlePulse = Math.sin(this.time * 3.2 + obs.phase) * 0.02;

    const spr = getObstacleAsset(obs.kind, obs.flash > 0);

    // 2.5D Ground Contact Shadow
    ctx.fillStyle = 'rgba(35, 18, 12, 0.38)';
    ctx.beginPath();
    ctx.ellipse(obs.x, obs.y - 3, obs.w * 0.48, obs.isBoss ? 14 : 9, 0, 0, Math.PI * 2);
    ctx.fill();

    let drawW = obs.w;
    let drawH = obs.h;
    if (spr) {
      const aspect = spr.width / spr.height;
      drawH = obs.h * (1 - squash + idlePulse);
      drawW = drawH * aspect * (1 + squash - idlePulse * 0.5);
      const drawX = Math.floor(obs.x - drawW * 0.5 + wobX);
      const drawY = Math.floor(obs.y - drawH);
      ctx.drawImage(spr, drawX, drawY, Math.round(drawW), Math.round(drawH));

      // Focus target reticle
      if (this.focusTargetId === obs.id) {
        const pulse = Math.sin(this.time * 12) * 3;
        ctx.strokeStyle = '#ff595e';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(drawX - 4 - pulse * 0.5, drawY - 4 - pulse * 0.5, drawW + 8 + pulse, drawH + 8 + pulse);
      }
    }

    // Glossy Cozy RPG HP Bar
    const ratio = Math.max(0, obs.hp / obs.maxHp);
    const barW = obs.isBoss ? 96 : 52;
    const barH = obs.isBoss ? 10 : 7;
    const bx = Math.floor(obs.x - barW * 0.5);
    const by = Math.floor(obs.y - drawH - (obs.isBoss ? 16 : 10));

    ctx.fillStyle = '#331a12';
    ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#5c362c';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = obs.isBoss ? '#ff4d6d' : obs.isTreasure ? '#ffd166' : '#52e58c';
    ctx.fillRect(bx, by, Math.max(0, Math.ceil(barW * ratio)), barH);
    // Top shine pixel strip
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(bx, by, Math.max(0, Math.ceil(barW * ratio)), 2);

    if (obs.isBoss) {
      ctx.font = '900 13px "Jua", "Pretendard", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#331a12';
      ctx.strokeText(`👑 ${obs.name}`, obs.x, by - 5);
      ctx.fillStyle = '#ffe66d';
      ctx.fillText(`👑 ${obs.name}`, obs.x, by - 5);
    }
  }

  _drawCanvasOverlays(ctx, W, H) {
    // Boss Timer Banner
    if (this.bossTimer > 0) {
      const bw = 184;
      const bx = Math.floor((W - bw) / 2);
      const by = 10;
      ctx.fillStyle = 'rgba(51, 26, 18, 0.88)';
      ctx.fillRect(bx - 5, by - 3, bw + 10, 26);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 5, by - 3, bw + 10, 26);

      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(bx, by + 14, Math.floor(bw * (this.bossTimer / this.bossMaxTimer)), 6);
      ctx.font = '800 12px "Jua", "Pretendard", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff5cc';
      ctx.fillText(`🔥 BOSS 제한시간 ${this.bossTimer.toFixed(1)}s`, W / 2, by + 10);
    }

    // Fever Gauge Pill (bottom-left)
    const fw = 136;
    const fx = 10;
    const fy = H - 26;
    const ratio = this.feverTime > 0 ? this.feverTime / 8.0 : this.feverCharge / 100;
    ctx.fillStyle = 'rgba(51, 26, 18, 0.86)';
    ctx.fillRect(fx, fy, fw, 18);
    ctx.strokeStyle = '#f5c26b';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx, fy, fw, 18);

    ctx.fillStyle =
      this.feverTime > 0 ? `hsl(${(this.time * 280) % 360}, 95%, 60%)` : '#ff7b47';
    ctx.fillRect(fx + 2, fy + 2, Math.floor((fw - 4) * Math.min(1, ratio)), 14);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(fx + 2, fy + 2, Math.floor((fw - 4) * Math.min(1, ratio)), 4);

    ctx.font = '800 11px "Jua", "Pretendard", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#331a12';
    const label =
      this.feverTime > 0
        ? `🦊 FEVER ${this.feverTime.toFixed(1)}s!`
        : `🔥 여우불 피버 ${Math.floor(this.feverCharge)}%`;
    ctx.strokeText(label, fx + fw / 2, fy + 13);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, fx + fw / 2, fy + 13);
  }
}

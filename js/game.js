// 게임 규칙. 화면을 전혀 모르며, 일어난 일은 events 배열로 알린다.
import * as C from './config.js';
import { pathAt, heightAt, nearestOnPath, GATE_S, GATE_Z, SUMMIT } from './terrain.js';

const rand = (a, b) => a + Math.random() * (b - a);
export const HERO_POS = { x: 0, y: SUMMIT + 9.6, z: GATE_Z + 0.6 };

export class Game {
  constructor() {
    this.gold = C.START_GOLD;
    this.wave = 0;            // 마지막으로 시작한 공세 번호
    this.phase = 'ready';     // ready | wave | won | lost
    this.endless = false;
    this.time = 0;
    this.kills = 0;
    this.shots = 0;
    this.goblins = [];
    this.arrows = [];
    this.rains = [];
    this.queue = [];
    this.events = [];
    this.levels = { damage: 0, rate: 0, multi: 0, fire: 0 };
    this.hero = { aim: null, cooldown: 0 };
    this.rainCooldown = 0;
    this.gate = { kind: 'gate', level: 0, hp: C.GATES[0].hp, max: C.GATES[0].hp, s: GATE_S };
    this.walls = [];
    this.towers = [];
    this.nextId = 1;
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ── 공세 ──
  waveDef(n) {
    if (n <= C.WAVES.length) return C.WAVES[n - 1];
    const k = n - C.WAVES.length;
    return { note: `무한 공세 ${k}`, groups: [
      ['grunt', 20 + k * 4, 0.6, 0], ['shield', 8 + k * 2, 1, 3], ['runner', 12 + k * 3, 0.45, 8],
      ['bomber', 5 + k, 1.6, 6], ['ogre', 1 + k, 5, 10], ...(k % 3 === 0 ? [['king', k / 3, 9, 16]] : []),
    ] };
  }
  startWave() {
    if (this.phase !== 'ready') return false;
    this.wave++;
    this.phase = 'wave';
    this.waveTime = 0;
    this.queue = this.waveDef(this.wave).groups
      .flatMap(([type, n, gap, at]) => Array.from({ length: n }, (_, i) => ({ type, at: at + i * gap })))
      .sort((a, b) => a.at - b.at);
    this.emit('wave', { wave: this.wave, note: this.waveDef(this.wave).note });
    return true;
  }
  spawn(type, s = 0) {
    const d = C.GOBLINS[type], hp = Math.round(d.hp * C.hpScale(this.wave || 1));
    const g = { id: this.nextId++, type, def: d, hp, max: hp, s, side: d.boss ? 0 : rand(-1.5, 1.5), speed: d.speed * rand(0.93, 1.07),
      reach: rand(1.1, 2.6) + d.radius * 0.6, state: 'walk', burn: 0, burnDps: 0, incoming: 0, phase: rand(0, 6), pos: null, dead: false };
    g.pos = pathAt(g.s, g.side);
    this.goblins.push(g);
    this.emit('spawn', { goblin: g });
    return g;
  }

  // ── 구매 ──
  pay(cost) {
    if (this.gold < cost) { this.emit('poor'); return false; }
    this.gold -= cost;
    return true;
  }
  get over() { return this.phase === 'won' || this.phase === 'lost'; }
  upgradeCost(key) { const u = C.UPGRADES[key], l = this.levels[key]; return l >= u.max ? null : u.cost(l); }
  upgrade(key) {
    const cost = this.upgradeCost(key);
    if (this.over || cost === null || !this.pay(cost)) return false;
    this.levels[key]++;
    this.emit('upgrade', { key });
    return true;
  }
  // 같은 종류를 많이 세울수록 비싸진다
  placeCost(what) {
    const wall = what === 'wall', n = wall ? this.walls.length : this.towers.length;
    return Math.round(((wall ? C.WALLS[0].cost : C.TOWERS[what].levels[0].cost) * (1 + C.BUILD.costGrowth * n)) / 5) * 5;
  }
  // 가리킨 곳을 실제로 놓일 자리로 바꾸고, 놓을 수 없으면 이유를 준다
  site(what, x, z) {
    const B = C.BUILD, near = nearestOnPath(x, z);
    if (what === 'wall') {
      const s = Math.max(B.wallFrom, Math.min(GATE_S - B.wallToGate, near.s));
      const why = near.dist > 7 ? '방벽은 길 위에 세웁니다' : this.walls.length >= B.maxWalls ? `방벽은 ${B.maxWalls}개까지입니다`
        : this.walls.some((w) => Math.abs(w.s - s) < B.wallGap) ? '다른 방벽과 너무 가깝습니다' : null;
      return { s, pos: { s, ...pathAt(s) }, why };
    }
    const why = near.dist < B.pathGap ? '길에서 조금 떨어뜨려 주세요'
      : Math.abs(x) > 50 || z > 66 || z < -21 ? '성에서 너무 멉니다'
      : z < -17.5 && Math.abs(x) < 18 ? '성벽과 너무 가깝습니다'
      : this.towers.some((t) => Math.hypot(t.pos.x - x, t.pos.z - z) < B.towerGap) ? '다른 탑과 너무 가깝습니다' : null;
    return { pos: { x, y: heightAt(x, z), z }, why };
  }
  place(what, x, z) {
    const site = this.site(what, x, z), cost = this.placeCost(what);
    if (this.over || site.why || !this.pay(cost)) return null;
    const hp = C.WALLS[0].hp;
    const b = what === 'wall' ? { kind: 'wall', level: 0, hp, max: hp, s: site.s, pos: site.pos }
      : { kind: 'tower', type: what, level: 0, pos: site.pos, cooldown: 0, spent: cost };
    (what === 'wall' ? this.walls : this.towers).push(b);
    this.emit('build', { target: b });
    return b;
  }
  nextTower(t) { return C.TOWERS[t.type].levels[t.level + 1] || null; }
  upgradeTower(t) {
    const next = this.nextTower(t);
    if (this.over || !next || !this.pay(next.cost)) return false;
    t.level++; t.spent += next.cost;
    this.emit('build', { target: t });
    return true;
  }
  sellTower(t) {
    if (this.over || !this.towers.includes(t)) return false;
    this.gold += Math.round(t.spent * C.SELL_RATE);
    this.towers = this.towers.filter((o) => o !== t);
    this.emit('sold', { target: t });
    return true;
  }
  tiers(b) { return b.kind === 'gate' ? C.GATES : C.WALLS; }
  upgradeBarrier(b) {
    const next = this.tiers(b)[b.level + 1];
    if (this.over || b.hp <= 0 || !next || !this.pay(next.cost)) return false;
    b.level++; b.max = next.hp; b.hp = next.hp;
    this.emit('build', { target: b });
    return true;
  }
  repairCost(b) { return Math.ceil((b.max - b.hp) * C.REPAIR_COST_PER_HP); }
  repair(b) {
    const cost = this.repairCost(b);
    if (this.over || b.hp <= 0 || cost <= 0) return false;
    // 돈이 모자라면 가진 만큼만 수리한다
    const paid = Math.min(cost, Math.floor(this.gold));
    if (paid <= 0) { this.emit('poor'); return false; }
    this.gold -= paid;
    b.hp = paid === cost ? b.max : b.hp + paid / C.REPAIR_COST_PER_HP;
    this.emit('repair', { target: b });
    return true;
  }

  // ── 화살 ──
  shoot(from, { goblin = null, aim = null, damage, kind, burn = 0, pierce = 1 }) {
    const to = goblin ? goblin.pos : aim;
    const dist = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const lift = goblin ? goblin.def.size * 1.1 : 0;
    this.arrows.push({ from: { ...from }, to: { x: to.x, y: to.y + lift, z: to.z }, lift, goblin, damage, kind, burn, pierce,
      t: 0, life: 0.18 + dist / 78, arc: 1 + dist * 0.09 });
    if (goblin) goblin.incoming += damage;
  }
  hurt(g, damage, { pure = false, burn = 0 } = {}) {
    if (g.dead) return;
    const dealt = pure ? damage : Math.max(damage * 0.3, damage - g.def.armor);
    g.hp -= dealt;
    if (burn) { g.burn = 3; g.burnDps = Math.max(g.burnDps, burn); }
    this.emit('hit', { goblin: g, blocked: !pure && g.def.armor > damage * 0.35 });
    if (g.hp <= 0) this.kill(g, g.def.gold);
  }
  kill(g, gold) {
    if (g.dead) return;
    g.dead = true;
    this.kills++;
    this.gold += gold;
    this.emit('die', { goblin: g, gold });
    if (g.def.blast) {
      this.emit('boom', { pos: g.pos });
      for (const o of this.goblins) if (!o.dead && Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) < 4.5) this.hurt(o, 45, { pure: true });
    }
  }
  near(p, r) {
    return this.goblins.filter((g) => !g.dead && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < r + g.def.radius)
      .sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z));
  }
  land(a) {
    let hit = a.goblin && !a.goblin.dead ? [a.goblin] : this.near(a.to, a.kind === 'rain' ? C.RAIN.splash : 0.9).slice(0, a.kind === 'rain' ? 9 : 1);
    if (a.pierce > 1 && hit.length) hit = [hit[0], ...this.near(hit[0].pos, 2.6).filter((g) => g !== hit[0])].slice(0, a.pierce);
    for (const g of hit) this.hurt(g, a.damage, { pure: a.kind === 'bolt', burn: a.burn });
    if (!hit.length) this.emit('miss', { arrow: a });
  }
  castRain(p) {
    if (this.rainCooldown > 0 || this.over) return false;
    this.rainCooldown = C.RAIN.cooldown;
    this.rains.push({ x: p.x, z: p.z, left: C.RAIN.arrows, timer: 0 });
    this.emit('rain', { pos: p });
    return true;
  }
  fireHero(aim) {
    const L = this.levels, n = 1 + L.multi;
    const locked = aim.goblin && !aim.goblin.dead ? aim.goblin : null;
    const center = locked ? locked.pos : aim;
    const targets = [locked || this.near(center, 1.2)[0] || null];
    for (const g of this.near(center, 7)) if (targets.length < n && !targets.includes(g)) targets.push(g);
    while (targets.length < n) targets.push(null);
    targets.forEach((g, i) => {
      const x = center.x + (i ? rand(-2.5, 2.5) : 0), z = center.z + (i ? rand(-2.5, 2.5) : 0);
      this.shoot(HERO_POS, { goblin: g, aim: { x, y: i ? heightAt(x, z) : center.y, z },
        damage: C.heroDamage(L.damage) * (i ? 0.7 : 1), kind: 'hero', burn: C.heroBurn(L.fire) });
    });
    this.shots++;
    this.emit('shoot', { kind: 'hero', to: center });
  }

  // ── 한 스텝 ──
  update(dt) {
    if (this.over) return;
    this.time += dt;
    this.rainCooldown = Math.max(0, this.rainCooldown - dt);

    if (this.phase === 'wave') {
      this.waveTime += dt;
      while (this.queue.length && this.queue[0].at <= this.waveTime) this.spawn(this.queue.shift().type);
    }

    this.hero.cooldown -= dt;
    if (this.hero.aim && this.hero.cooldown <= 0) {
      this.fireHero(this.hero.aim);
      this.hero.cooldown = 1 / C.heroRate(this.levels.rate);
    }
    this.updateTowers(dt);
    this.updateRain(dt);
    this.updateArrows(dt);
    this.updateGoblins(dt);
    this.goblins = this.goblins.filter((g) => !g.dead);

    if (this.gate.hp <= 0) {
      this.phase = 'lost';
      this.emit('lost');
    } else if (this.phase === 'wave' && !this.queue.length && !this.goblins.length) {
      const bonus = 20 + this.wave * 8;
      this.gold += bonus;
      this.phase = 'ready';
      this.emit('cleared', { wave: this.wave, bonus });
      if (this.wave === C.WAVES.length && !this.endless) { this.phase = 'won'; this.emit('won'); }
    }
  }
  continueEndless() { if (this.phase === 'won') { this.endless = true; this.phase = 'ready'; } }

  updateTowers(dt) {
    for (const t of this.towers) {
      t.cooldown -= dt;
      if (t.cooldown > 0) continue;
      const L = C.TOWERS[t.type].levels[t.level];
      // 성에 가장 가까운 적을 고르되, 이미 죽을 만큼 화살이 날아가는 적은 피한다
      let best = null;
      for (const g of this.goblins) {
        if (g.dead || g.s < 6 || Math.hypot(g.pos.x - t.pos.x, g.pos.z - t.pos.z) > L.range) continue;
        const score = g.s - (g.incoming >= g.hp + g.def.armor * 2 ? 1000 : 0);
        if (!best || score > best.score) best = { g, score };
      }
      if (!best) continue;
      t.cooldown = 1 / L.rate;
      const bolt = t.type === 'ballista';
      this.shoot({ x: t.pos.x, y: t.pos.y + 5.4 + t.level * 0.7, z: t.pos.z }, { goblin: best.g, damage: L.damage, kind: bolt ? 'bolt' : 'tower', pierce: bolt ? 3 : 1 });
      this.emit('shoot', { kind: t.type, tower: t, to: best.g.pos });
    }
  }
  updateRain(dt) {
    const R = C.RAIN;
    for (const r of this.rains) {
      r.timer -= dt;
      while (r.timer <= 0 && r.left > 0) {
        r.timer += R.duration / R.arrows; r.left--;
        const a = rand(0, Math.PI * 2), d = Math.sqrt(Math.random()) * R.radius, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d, y = heightAt(x, z);
        this.arrows.push({ from: { x: x - 4, y: y + 30, z: z - 10 }, to: { x, y, z }, lift: 0, goblin: null, damage: R.damage + this.levels.damage * 5, kind: 'rain',
          burn: C.heroBurn(this.levels.fire), pierce: 1, t: 0, life: 0.55, arc: 0 });
      }
    }
    this.rains = this.rains.filter((r) => r.left > 0);
  }
  updateArrows(dt) {
    for (const a of this.arrows) {
      if (a.goblin && !a.goblin.dead) { const p = a.goblin.pos; a.to.x = p.x; a.to.y = p.y + a.lift; a.to.z = p.z; }
      a.t += dt / a.life;
      if (a.t >= 1) {
        if (a.goblin) a.goblin.incoming -= a.damage;
        this.land(a);
      }
    }
    this.arrows = this.arrows.filter((a) => a.t < 1);
  }
  updateGoblins(dt) {
    const barriers = [...this.walls.filter((w) => w.hp > 0), this.gate];
    for (const g of this.goblins) {
      if (g.dead) continue;
      if (g.burn > 0) {
        g.burn -= dt; g.hp -= g.burnDps * dt;
        if (g.hp <= 0) { this.kill(g, g.def.gold); continue; }
      } else g.burnDps = 0;
      let block = null;
      for (const b of barriers) if (b.hp > 0 && b.s > g.s && (!block || b.s < block.s)) block = b;
      const stop = block ? block.s - g.reach : Infinity;
      if (g.s < stop) {
        g.state = 'walk';
        g.s = Math.min(stop, g.s + g.speed * dt);
        g.pos = pathAt(g.s, g.side);
      } else if (block) {
        if (g.def.blast) {
          this.strike(block, g.def.blast);
          this.kill(g, 0);
        } else {
          g.state = 'attack';
          this.strike(block, g.def.dps * dt);
        }
      }
    }
  }
  strike(b, damage) {
    if (b.hp <= 0) return;
    b.hp = Math.max(0, b.hp - damage);
    b.lastHit = this.time;
    if (b.hp === 0) {
      this.emit('broken', { target: b });
      if (b.kind === 'wall') this.walls = this.walls.filter((w) => w !== b);
    }
  }
}

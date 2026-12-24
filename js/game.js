// 게임 규칙. 화면을 전혀 모르며, 일어난 일은 events 배열로 알린다.
import * as C from './config.js';
import { pathAt, heightAt, nearestOnPath, GATE_S, GATE_Z, SUMMIT } from './terrain.js';

const rand = (a, b) => a + Math.random() * (b - a);
export const HERO_POS = { x: 0, y: SUMMIT + 9.6, z: GATE_Z + 0.6 };

const look = (up) => { const n = Object.values(up).reduce((a, b) => a + b, 0); return C.TOWER_LOOKS.filter((need) => n >= need).length - 1; };
const blank = (type) => Object.fromEntries(Object.keys(C.UPGRADES[type]).map((k) => [k, 0]));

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
    this.boulders = [];
    this.queue = [];
    this.events = [];
    this.hero = { kind: 'hero', type: 'hero', up: blank('hero'), aim: null, cooldown: 0 };
    this.rollCooldown = 0;
    this.gate = { kind: 'gate', level: 0, hp: C.GATES[0].hp, max: C.GATES[0].hp, s: GATE_S };
    this.walls = [];
    this.towers = [];
    this.nextId = 1;
    this.tries = 0;           // 이 공세에서 진 횟수
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ── 공세 ──
  waveDef(n) { return C.waveDef(n); }
  // ── 저장: 공세 사이의 상태만 담는다 ──
  save() {
    const { gold, wave, kills, endless, tries } = this;
    return { v: 1, gold, wave, kills, endless, tries, hero: this.hero.up, gate: { level: this.gate.level, hp: this.gate.hp },
      walls: this.walls.map(({ level, hp, s }) => ({ level, hp, s })), towers: this.towers.map(({ type, up, spent, pos }) => ({ type, up, spent, x: pos.x, z: pos.z })) };
  }
  static load(d) {
    if (d?.v !== 1 || !(d.gold >= 0) || !(d.wave >= 0)) return null;
    const g = new Game();
    try {
      const fit = (type, up) => Object.fromEntries(Object.keys(C.UPGRADES[type]).map((k) => [k, Math.max(0, Math.min(C.UPGRADES[type][k].max, up[k] | 0))]));
      Object.assign(g, { gold: d.gold, wave: d.wave | 0, kills: d.kills | 0, tries: d.tries | 0, endless: !!d.endless || d.wave >= C.TOTAL_WAVES });
      g.hero.up = fit('hero', d.hero);
      const max = C.GATES[d.gate.level].hp; Object.assign(g.gate, { level: d.gate.level, max, hp: Math.min(max, d.gate.hp) });
      g.walls = d.walls.map(({ level, hp, s }) => ({ kind: 'wall', level, hp, max: C.WALLS[level].hp, s, pos: { s, ...pathAt(s) } }));
      g.towers = d.towers.map(({ type, up, spent, x, z }) => { const t = { kind: 'tower', type, up: fit(type, up), pos: { x, y: heightAt(x, z), z }, cooldown: 0, spent }; t.level = look(t.up); return t; });
    } catch { return null; }
    return g;
  }
  // 진 공세를 시작 직전으로 되돌린다. 성문을 고쳐 주고 지원금을 얹어 막다른 길이 되지 않게 한다.
  retry() {
    const g = Game.load(this.checkpoint);
    if (g) { g.gate.hp = g.gate.max; g.gold += C.retryAid(g.wave + 1); g.tries++; }
    return g;
  }
  startWave() {
    if (this.phase !== 'ready') return false;
    this.checkpoint = this.save(); // 지면 여기서 다시 도전한다
    this.wave++;
    this.phase = 'wave';
    this.waveTime = 0;
    this.queue = this.waveDef(this.wave).groups
      .flatMap(([type, n, gap, at]) => Array.from({ length: n }, (_, i) => ({ type, at: at + i * gap })))
      .sort((a, b) => a.at - b.at);
    this.emit('wave', { chapter: this.wave % 10 === 1 && this.wave <= C.TOTAL_WAVES ? C.CHAPTERS[(this.wave - 1) / 10][0] : null, wave: this.wave, note: this.waveDef(this.wave).note });
    return true;
  }
  spawn(type, s = 0) {
    const d = C.GOBLINS[type], w = this.wave || 1, T = this.waveDef(w).trait || {}, hp = Math.round(d.hp * C.hpScale(w) * (T.hp || 1) * Math.max(0.5, C.MERCY ** this.tries));
    const g = { id: this.nextId++, type, def: d, hp, max: hp, s, side: d.boss ? 0 : rand(-1.5, 1.5), speed: d.speed * rand(0.93, 1.07) * (T.speed || 1), armor: (d.armor + (T.armor || 0)) * C.armorScale(w), trait: T,
      reach: rand(1.1, 2.6) + d.radius * 0.6, state: 'walk', burn: 0, burnDps: 0, melt: 0, slow: 0, slowPct: 0, stun: 0, grounded: 0, incoming: 0, phase: rand(0, 6), pos: null, dead: false };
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
  // target = 내 활(this.hero) 또는 탑
  stat(target, key) { return C.UPGRADES[target.type][key].value(target.up[key]); }
  rangeOf(t) { return t.up.range === undefined ? C.TOWERS[t.type].range : this.stat(t, 'range'); }
  // 근처 군기탑의 효과. 여러 개가 겹치면 가장 좋은 것만 적용된다.
  aura(pos, key) {
    let best = 0;
    for (const b of this.towers) if (b.type === 'banner' && Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z) <= this.rangeOf(b)) best = Math.max(best, this.stat(b, key));
    return best;
  }
  upgradeCost(target, key) { const u = C.UPGRADES[target.type][key], l = target.up[key]; return l >= u.max ? null : u.cost(l); }
  upgrade(target, key) {
    const cost = this.upgradeCost(target, key);
    if (this.over || cost === null || !this.pay(cost)) return false;
    target.up[key]++;
    if (target.kind === 'tower') {
      target.spent += cost;
      target.level = look(target.up);
    }
    this.emit('upgrade', { target, key });
    return true;
  }
  // 지금 가진 돈으로 강화할 수 있는가
  canImprove(b) {
    if (b.up) return Object.keys(b.up).some((k) => { const c = this.upgradeCost(b, k); return c !== null && c <= this.gold; });
    const next = this.tiers(b)[b.level + 1];
    return !!next && next.cost <= this.gold;
  }
  // 같은 종류를 많이 세울수록 비싸진다
  placeCost(what) {
    const wall = what === 'wall', n = wall ? this.walls.length : this.towers.length;
    return Math.round(((wall ? C.WALLS[0].cost : C.TOWERS[what].cost) * (1 + C.BUILD.costGrowth * n)) / 5) * 5;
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
      : { kind: 'tower', type: what, level: 0, up: blank(what), pos: site.pos, cooldown: 0, spent: cost };
    (what === 'wall' ? this.walls : this.towers).push(b);
    this.emit('build', { target: b });
    return b;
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
  shoot(from, { goblin = null, aim = null, damage, kind, burn = 0, pierce = 1, splash = 0, chill = null }) {
    const to = goblin ? goblin.pos : aim;
    const dist = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const lift = goblin ? goblin.def.size * 1.1 : 0;
    this.arrows.push({ from: { ...from }, to: { x: to.x, y: to.y + lift, z: to.z }, lift, goblin, damage, kind, burn, pierce, splash, chill,
      t: 0, life: kind === 'rock' ? 0.6 + dist / 32 : 0.18 + dist / 78, arc: kind === 'rock' ? 5 + dist * 0.16 : 1 + dist * 0.09 });
    if (goblin) goblin.incoming += damage;
  }
  hurt(g, damage, { pure = false, pen = 0, burn = 0, burnTime = 3 } = {}) {
    if (g.dead) return;
    const armor = g.armor * Math.max(0, 1 - g.melt / 100) * (1 - pen), dealt = pure ? damage : Math.max(damage * 0.3, damage - armor);
    g.hp -= dealt;
    if (burn) { g.burn = Math.max(g.burn, burnTime); g.burnDps = Math.max(g.burnDps, burn); }
    this.emit('hit', { goblin: g, blocked: !pure && armor > damage * 0.35 });
    if (g.hp <= 0) this.kill(g, g.def.gold);
  }
  kill(g, gold) {
    if (g.dead) return;
    g.dead = true;
    this.kills++;
    if (gold) gold = Math.round(gold * C.goldScale(this.wave) * (g.trait.gold || 1) * (1 + this.aura(g.pos, 'loot') / 100));
    this.gold += gold;
    this.emit('die', { goblin: g, gold });
    if (g.def.blast) {
      this.emit('boom', { pos: g.pos });
      for (const o of this.goblins) if (!o.dead && Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) < 4.5) this.hurt(o, 45 * C.hpScale(this.wave) / 3, { pure: true });
    }
  }
  near(p, r) {
    return this.goblins.filter((g) => !g.dead && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < r + g.def.radius)
      .sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z));
  }
  chill(g, pct, time) {
    const k = g.def.boss ? 0.5 : 1; // 큰 놈들은 덜 언다
    g.slowPct = Math.max(g.slow > 0 ? g.slowPct : 0, pct * k); g.slow = Math.max(g.slow, time);
  }
  land(a) {
    if (a.splash) {
      const center = a.goblin && !a.goblin.dead ? a.goblin.pos : a.to;
      this.near(center, a.splash).forEach((g, i) => { this.hurt(g, a.damage * (i ? 0.75 : 1), { burn: a.burn }); if (a.chill) this.chill(g, a.chill.pct, a.chill.time); });
      this.emit('splash', { pos: { x: center.x, y: center.y, z: center.z }, kind: a.kind, radius: a.splash });
      return;
    }
    let hit = a.goblin && !a.goblin.dead ? [a.goblin] : this.near(a.to, 0.9).slice(0, 1);
    if (a.pierce > 1 && hit.length) hit = [hit[0], ...this.near(hit[0].pos, 2.6).filter((g) => g !== hit[0])].slice(0, a.pierce);
    for (const g of hit) this.hurt(g, a.damage, { pure: a.kind === 'bolt', burn: a.burn });
    if (!hit.length) this.emit('miss', { arrow: a });
  }
  // p에서 가장 가까운 길 위에서 바위를 굴린다
  rollFrom(p) { return Math.max(20, Math.min(GATE_S - 4, nearestOnPath(p.x, p.z).s)); }
  roll(p) {
    if (this.rollCooldown > 0 || this.over) return false;
    this.rollCooldown = C.ROLL.cooldown;
    const s = this.rollFrom(p);
    this.boulders.push({ s, end: Math.max(0, s - C.ROLL.length), speed: C.ROLL.from, pos: pathAt(s), hit: new Set() });
    this.emit('roll', { pos: pathAt(s) });
    return true;
  }
  fireHero(aim) {
    const n = this.stat(this.hero, 'multi');
    const locked = aim.goblin && !aim.goblin.dead ? aim.goblin : null;
    const center = locked ? locked.pos : aim;
    const targets = [locked || this.near(center, 1.2)[0] || null];
    for (const g of this.near(center, 7)) if (targets.length < n && !targets.includes(g)) targets.push(g);
    while (targets.length < n) targets.push(null);
    targets.forEach((g, i) => {
      const x = center.x + (i ? rand(-2.5, 2.5) : 0), z = center.z + (i ? rand(-2.5, 2.5) : 0);
      this.shoot(HERO_POS, { goblin: g, aim: { x, y: i ? heightAt(x, z) : center.y, z },
        damage: this.stat(this.hero, 'damage') * (i ? 0.7 : 1), kind: 'hero', burn: (this.stat(this.hero, 'damage') * this.stat(this.hero, 'fire')) / 100 });
    });
    this.shots++;
    this.emit('shoot', { kind: 'hero', to: center });
  }

  // ── 한 스텝 ──
  update(dt) {
    if (this.over) return;
    this.time += dt;
    this.rollCooldown = Math.max(0, this.rollCooldown - dt);

    if (this.phase === 'wave') {
      this.waveTime += dt;
      while (this.queue.length && this.queue[0].at <= this.waveTime) this.spawn(this.queue.shift().type);
    }

    this.hero.cooldown -= dt;
    if (this.hero.aim && this.hero.cooldown <= 0) {
      this.fireHero(this.hero.aim);
      this.hero.cooldown = 1 / this.stat(this.hero, 'rate');
    }
    this.updateTowers(dt);
    this.updateBoulders(dt);
    this.updateArrows(dt);
    this.updateGoblins(dt);
    this.goblins = this.goblins.filter((g) => !g.dead);

    if (this.gate.hp <= 0) {
      this.phase = 'lost';
      this.emit('lost');
    } else if (this.phase === 'wave' && !this.queue.length && !this.goblins.length) {
      const bonus = 25 + this.wave * 11;
      this.gold += bonus;
      this.phase = 'ready'; this.tries = 0;
      this.emit('cleared', { wave: this.wave, bonus });
      if (this.wave === C.TOTAL_WAVES && !this.endless) { this.phase = 'won'; this.emit('won'); }
    }
  }
  continueEndless() { if (this.phase === 'won') { this.endless = true; this.phase = 'ready'; } }

  updateTowers(dt) {
    for (const t of this.towers) {
      t.cooldown -= dt;
      if (t.cooldown > 0) continue;
      if (t.type === 'banner') continue;
      const range = this.rangeOf(t), at = { x: t.pos.x, y: t.pos.y + 6.7 + t.level * 0.85, z: t.pos.z };
      // 성에 가장 가까운 적부터. 이미 죽을 만큼 화살이 날아가는 적과, 서리탑이면 이미 언 적은 뒤로 미룬다.
      const found = this.goblins.filter((g) => !g.dead && g.s >= 6 && Math.hypot(g.pos.x - t.pos.x, g.pos.z - t.pos.z) <= range)
        .map((g) => ({ g, score: g.s - (g.incoming >= g.hp + g.armor * 2 ? 1000 : 0) - (t.type === 'frost' && g.slow > 0.5 ? 500 : 0) })).sort((a, b) => b.score - a.score).map((o) => o.g);
      if (!found.length) continue;
      const might = 1 + this.aura(t.pos, 'damage') / 100, haste = 1 + this.aura(t.pos, 'rate') / 100;
      const has = (key) => (t.up[key] === undefined ? 0 : this.stat(t, key));
      const damage = has('damage') * might, burn = t.type === 'cauldron' ? has('fire') * might : (damage * has('fire')) / 100; // 불화살은 그 탑 피해의 비율
      t.cooldown = 1 / ((has('rate') || 2) * haste);
      if (t.type === 'cauldron') {
        for (const g of found) { g.melt = Math.max(g.melt, has('melt')); g.burn = Math.max(g.burn, has('hold')); g.burnDps = Math.max(g.burnDps, burn * haste); }
      } else if (t.type === 'storm') {
        // 가까운 적으로 옮겨 붙으며 조금씩 약해진다
        const hits = [found[0]];
        while (hits.length < has('chain')) {
          const next = this.near(hits.at(-1).pos, 7).find((g) => !hits.includes(g));
          if (!next) break;
          hits.push(next);
        }
        this.emit('zap', { points: [at, ...hits.map((g) => ({ x: g.pos.x, y: g.pos.y + g.def.size * 1.2, z: g.pos.z }))] });
        hits.forEach((g, i) => {
          // 한 번 감전되면 한동안 다시 감전되지 않는다. 아니면 번개탑만으로 모두를 영원히 묶어 둔다
          if (has('stun') && g.grounded <= 0) { g.stun = Math.max(g.stun, has('stun') * (g.def.boss ? 0.4 : 1)); g.grounded = C.GROUNDED; }
          this.hurt(g, damage * 0.85 ** i, { pen: 0.5 });
        });
      } else {
        const kind = { archer: 'tower', ballista: 'bolt', catapult: 'rock', frost: 'ice' }[t.type];
        for (const goblin of found.slice(0, has('multi') || 1)) {
          this.shoot(at, { goblin, damage, burn, kind, pierce: has('pierce') || 1, splash: t.type === 'frost' ? 2.2 : has('splash'),
            chill: t.type === 'frost' ? { pct: has('slow'), time: has('hold') } : null });
        }
      }
      this.emit('shoot', { kind: t.type, tower: t, to: found[0].pos });
    }
  }
  updateBoulders(dt) {
    const R = C.ROLL;
    for (const b of this.boulders) {
      b.speed = Math.min(R.to, b.speed + 14 * dt); b.s -= b.speed * dt; b.pos = pathAt(Math.max(0, b.s));
      for (const g of this.goblins) if (!g.dead && !b.hit.has(g) && Math.abs(g.s - b.s) < R.radius + g.def.radius) {
        b.hit.add(g);
        g.push = g.def.boss ? R.bossPush : R.push; g.stun = Math.max(g.stun, R.stun * (g.def.boss ? 0.5 : 1));
        this.hurt(g, g.max * (g.def.boss ? R.bossShare : R.share), { pure: true });
      }
      if (b.s <= b.end) { b.done = true; this.emit('crumble', { pos: b.pos }); }
    }
    this.boulders = this.boulders.filter((b) => !b.done);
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
      } else { g.burnDps = 0; g.melt = 0; }
      g.slow -= dt; g.stun -= dt; g.grounded -= dt;
      if (g.push > 0) { const back = Math.min(g.push, 34 * dt); g.push -= back; g.s = Math.max(0, g.s - back); g.pos = pathAt(g.s, g.side); } // 바위에 밀려나는 중
      if (g.stun > 0) { g.state = 'stun'; continue; }
      const pace = g.slow > 0 ? 1 - g.slowPct / 100 : 1;
      g.pace = pace;
      if (g.def.heal && (g.chant = (g.chant ?? 1.5) - dt) <= 0) { // 주술사: 주변 동료 치료
        g.chant = 1.5;
        const hurt = this.near(g.pos, 6).filter((o) => o !== g && o.hp < o.max && this.time - (o.healed ?? -9) > 1.4); // 여럿이 있어도 겹치지 않는다
        for (const o of hurt) { o.healed = this.time; o.hp = Math.min(o.max, o.hp + o.max * g.def.heal * (o.def.boss ? 0.3 : 1)); }
        if (hurt.length) this.emit('heal', { goblin: g, targets: hurt });
      }
      let block = null;
      for (const b of barriers) if (b.hp > 0 && b.s > g.s && (!block || b.s < block.s)) block = b;
      const stop = block ? block.s - g.reach : Infinity;
      if (g.s < stop) {
        g.state = 'walk';
        g.s = Math.min(stop, g.s + g.speed * pace * dt);
        g.pos = pathAt(g.s, g.side);
      } else if (block) {
        if (g.def.blast) {
          this.strike(block, g.def.blast * C.dpsScale(this.wave));
          this.kill(g, 0);
        } else {
          g.state = 'attack';
          this.strike(block, g.def.dps * C.dpsScale(this.wave) * pace * dt);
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

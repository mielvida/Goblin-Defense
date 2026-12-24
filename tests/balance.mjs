// 봇이 게임을 처음부터 끝까지 돌려 난이도 곡선이 의도대로인지 확인한다.
import assert from 'node:assert/strict';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { Game } from '../js/game.js';
import { nearestOnPath, GATE_S } from '../js/terrain.js';
import { TOTAL_WAVES, TOWERS } from '../js/config.js';

const BOTS = {
  '방치 (아무것도 안 함)': { aim: 0, shop: false },
  '활만 쏨 (구매 없음)': { aim: 0.8, shop: false },
  '짓기만 함 (활 안 쏨)': { aim: 0, shop: true },
  '서툰 플레이': { aim: 0.45, shop: true },
  '능숙한 플레이': { aim: 0.85, shop: true, roll: true },
};

// 위쪽 굽이 사이부터 채워 내려온다
const SITES = [[-5, -4.4], [4, -4.6], [-2, 5.4], [8, 4.6], [-9, 5], [0, 15.3], [9, 14.6], [-10, 14.8], [-1, 25.8], [10, 25]];
for (const z of [-13, -4.5, 5.3, 15.2, 25.6, 35.6]) for (let x = -20; x <= 20; x += 5) if (SITES.every(([a, b]) => Math.hypot(a - x, b - z) > 4.6) && !new Game().site('archer', x, z).why) SITES.push([x, z]);
const WALL_AT = [[0, -9], [2, 0.6], [0, 10.4], [0, 20.5]];
function shop(g, mix = ['archer', 'archer', 'frost', 'ballista', 'catapult', 'banner', 'cauldron', 'storm', 'archer', 'ballista']) {
  const n = g.towers.length, can = (cost) => cost !== null && g.gold >= cost;
  const tower = (type = mix[g.towers.length % mix.length]) => n < SITES.length && can(g.placeCost(type)) && g.place(type, ...SITES[n]);
  const wall = () => { const w = WALL_AT.find(([x, z]) => !g.site('wall', x, z).why); return w && can(g.placeCost('wall')) && g.place('wall', ...w); };
  const wish = [
    () => g.gate.hp < g.gate.max * 0.6 && g.repair(g.gate),
    () => n < 2 && tower(),
    () => !g.walls.length && wall(),
    () => g.hero.up.damage < 2 && can(g.upgradeCost(g.hero, 'damage')) && g.upgrade(g.hero, 'damage'),
    () => g.towers.length < 4 && tower(),
    () => g.gate.level < 1 && can(120) && g.upgradeBarrier(g.gate),
    () => { // 때가 되면 성문 보강을 먼저 챙긴다
      const want = [0, 8, 22, 38, 58].filter((w) => g.wave >= w).length, next = g.tiers(g.gate)[g.gate.level + 1];
      if (g.gate.level >= want) return false;
      return can(next.cost) ? g.upgradeBarrier(g.gate) : g.wave > 7 && g.hold;
    },
    // 탑과 활을 통틀어 싼 강화부터, 내 활을 조금 더 우선
    () => {
      const all = [g.hero, ...g.towers].flatMap((t) => Object.keys(t.up).map((k) => ({ t, k, c: g.upgradeCost(t, k) }))).filter((o) => o.c !== null).sort((a, b) => a.c * (a.t === g.hero ? 0.5 : 1) - b.c * (b.t === g.hero ? 0.5 : 1));
      return (g.towers.length >= 6 || all[0]?.c < 90) && (g.towers.length >= SITES.length || all[0]?.c < g.placeCost('archer') * 1.6) && all.length && can(all[0].c) && g.upgrade(all[0].t, all[0].k);
    },
    () => g.towers.length < SITES.length && tower(),
    () => g.walls.some((w) => g.tiers(w)[w.level + 1] && can(g.tiers(w)[w.level + 1].cost * 1.5) && g.upgradeBarrier(w)),
    wall,
  ];
  for (let k = 0; k < 30 && wish.some((f) => f()); k++);
}
function play(bot) {
  const g = new Game(), dt = 1 / 30, log = [];
  let think = 0, front = 0;
  for (let steps = 0; !g.over && steps < 30 * 60 * 300; steps++) {
    if (g.phase === 'ready') {
      if (g.wave) log.push(g.gate.hp < g.gate.max * 0.995 ? `!${Math.round((g.gate.hp / g.gate.max) * 100)}` : Math.round(front * 100)); // 적이 올라온 높이(%), !는 남은 성문(%)
      front = 0;
      if (bot.shop) shop(g, bot.mix);
      g.startWave();
    }
    if ((think -= dt) <= 0) {
      think = 0.4;
      if (bot.shop) shop(g, bot.mix);
      for (const o of g.goblins) front = Math.max(front, o.s / GATE_S);
      const lead = g.goblins.reduce((m, x) => (!m || x.s > m.s ? x : m), null);
      g.hero.aim = lead && Math.random() < bot.aim ? { goblin: lead, ...lead.pos } : null;
      if (bot.roll && lead && g.goblins.filter((o) => lead.s - o.s < 90).length >= 8) g.roll(lead.pos);
    }
    g.update(dt);
    g.events.length = 0;
    assert(Number.isFinite(g.gold) && g.gold >= 0, '금화가 음수이거나 NaN');
  }
  assert(g.over, '게임이 끝나지 않음');
  return { won: g.phase === 'won', wave: g.wave, min: g.time / 60, log, spent: g.towers.length };
}

if (!isMainThread) { parentPort.postMessage(play(Object.values(BOTS)[workerData])); process.exit(); }

// 건설 규칙
{
  const g = new Game(); g.gold = 1e5;
  for (const [x, z] of SITES) assert(g.place('archer', x, z), `탑 자리 ${x},${z}: ${g.site('archer', x, z).why}`);
  assert(g.site('archer', 0, 10.4).why, '길 위에는 탑을 못 세운다');
  assert(g.site('archer', ...SITES[0]).why, '탑은 겹칠 수 없다');
  assert(g.placeCost('archer') > 60, '많이 세울수록 비싸다');
  const w = g.place('wall', 0, 11); assert(w && g.site('wall', 1, 10).why, '방벽은 겹칠 수 없다');
  g.strike(w, 1e9); assert.equal(g.walls.length, 0); assert(!g.site('wall', 0, 11).why, '무너진 자리에 다시 세울 수 있다');
  for (const type of Object.keys(TOWERS)) { // 탑마다 제 몫을 하는지
    const h = new Game(); h.gold = 1e5; const t = h.place(type, -2, 5.4), foe = h.spawn('shield'); foe.hp = foe.max = 1e4; foe.s = nearestOnPath(4, 0.6).s;
    if (type === 'banner') { h.place('archer', 3, 5.4); assert(h.aura(h.towers[1].pos, 'damage') > 0, '군기탑 효과'); continue; }
    for (let i = 0; i < 60 * 8; i++) h.update(1 / 60);
    assert(foe.hp < 1e4, `${type}이 피해를 준다`); assert(t.up);
    if (type === 'frost') assert(foe.slow > 0 || foe.pace < 1, '서리탑은 느리게 한다');
  }
  { // 바위: 길을 따라 내려가며 치고 밀어낸다. 공세가 뒤로 가도 같은 비율로 아프다
    for (const wave of [3, 90]) {
      const h = new Game(); h.wave = wave;
      const near = h.spawn('grunt', 200), far = h.spawn('grunt', 40), boss = h.spawn('king', 180); for (const o of h.goblins) o.speed = 0;
      assert(h.roll(near.pos) && !h.roll(near.pos), '다시 굴리려면 기다려야 한다');
      for (let i = 0; i < 60 * 8; i++) h.update(1 / 60);
      assert(Math.abs(near.hp / near.max - 0.7) < 0.02 && near.s < 190, '맞은 고블린'); assert(Math.abs(boss.hp / boss.max - 0.9) < 0.02 && boss.s < 176, '보스는 덜'); assert.equal(far.hp, far.max); assert.equal(h.boulders.length, 0);
    }
  }
  const [a, b] = g.towers; g.upgrade(a, 'damage'); assert(g.stat(a, 'damage') > g.stat(b, 'damage'), '강화는 그 탑에만 적용된다');
  const gold = g.gold; g.sellTower(g.towers[0]); assert(g.gold > gold && g.towers.length === SITES.length - 1);
}
{
  console.log(`길 길이 ${GATE_S.toFixed(0)}, 보통 고블린이 성문까지 ${(GATE_S / 3.7).toFixed(0)}초`);
}

// 같은 금액으로 궁수탑 2 + 해당 탑 2를 키웠을 때 준 피해 (궁수탑만 = 100)
function battery(type, foes) {
  const g = new Game(); g.gold = 1e9; g.gate.hp = g.gate.max = 1e9; g.wave = 1;
  let left = 1000;
  const spend = (cost, act) => cost !== null && cost <= left && (left -= cost, act());
  for (const [i, t] of ['archer', type, 'archer', type].entries()) spend(TOWERS[t].cost, () => g.place(t, ...[[-2, 5.4], [3, 5.2], [-5, -4.4], [4, -4.6]][i]));
  for (let more = true; more;) {
    const [best] = g.towers.flatMap((t) => Object.keys(t.up).filter((k) => k !== 'loot').map((k) => ({ t, k, c: g.upgradeCost(t, k) }))).filter((o) => o.c !== null && o.c <= left).sort((a, b) => a.c - b.c);
    more = !!best && (spend(best.c, () => g.upgrade(best.t, best.k)), true);
  }
  const list = foes.map(([kind, hp], i) => { const f = g.spawn(kind, 215 - i * 1.6); f.hp = f.max = hp; return f; });
  for (let i = 0; i < 30 * 110; i++) { g.update(1 / 30); g.events.length = 0; }
  return list.reduce((s, f) => s + f.max - Math.max(0, f.hp), 0);
}
if (process.argv[2] === 'towers') { // node tests/balance.mjs towers: 탑 종류별 비교
  const crowd = Array.from({ length: 36 }, (_, i) => [i % 4 === 3 ? 'shield' : 'grunt', 900]), boss = [['king', 1e5]];
  const run = (t, f) => [1, 2, 3, 4].reduce((s) => s + battery(t, f), 0), base = [run('archer', crowd), run('archer', boss)];
  for (const t of Object.keys(TOWERS)) console.log(TOWERS[t].name.padEnd(6), '무리', Math.round((run(t, crowd) / base[0]) * 100), ' 보스', Math.round((run(t, boss) / base[1]) * 100));
  process.exit();
}

// 판마다 일꾼 하나. 오래 걸리는 판부터 코어 수만큼 동시에 돌린다.
const names = Object.keys(BOTS), RUNS = +process.env.RUNS || 3, only = process.env.BOT?.split(',').map(Number);
const jobs = names.flatMap((_, b) => Array(RUNS).fill(b)).filter((b) => !only || only.includes(b)).sort((a, b) => b - a), results = names.map(() => []);
await Promise.all(Array.from({ length: +process.env.JOBS || 3 }, async () => {
  while (jobs.length) {
    const b = jobs.shift();
    results[b].push(await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: b }).on('message', ok).on('error', no)));
  }
}));
const summary = results.map((runs, b) => { const avg = (f) => +(runs.reduce((s, r) => s + f(r), 0) / runs.length).toFixed(2); return { 이름: names[b], 승률: avg((r) => +r.won), 도달: avg((r) => r.wave), 분: avg((r) => r.min), 성문: runs[0]?.log.join(' ') }; });
for (const [b, r] of summary.entries()) if (results[b].length) console.log(`${r.이름}: 승률 ${r.승률}, 도달 ${results[b].map((x) => x.wave).join('/')}, ${r.분}분\n  ${r.성문}`);
if (!only) {
  const [idle, bowOnly, buildOnly, clumsy, good] = summary;
  assert(idle.도달 <= 2, '방치하면 일찍 져야 한다');
  assert(bowOnly.승률 === 0 && bowOnly.도달 < 15, '구매 없이는 이길 수 없어야 한다');
  assert(good.승률 >= 0.6, '능숙하면 대체로 이겨야 한다');
  assert(clumsy.도달 >= 50 && clumsy.승률 <= good.승률 && buildOnly.도달 < clumsy.도달, '직접 쏘는 것이 의미 있어야 한다');
  console.log('밸런스 검사 통과');
}

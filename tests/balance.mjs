// 봇이 게임을 처음부터 끝까지 돌려 난이도 곡선이 의도대로인지 확인한다.
import assert from 'node:assert/strict';
import { Game } from '../js/game.js';
import { WAVES } from '../js/config.js';

const BOTS = {
  '방치 (아무것도 안 함)': { aim: 0, shop: false },
  '활만 쏨 (구매 없음)': { aim: 0.8, shop: false },
  '짓기만 함 (활 안 쏨)': { aim: 0, shop: true },
  '서툰 플레이': { aim: 0.45, shop: true },
  '능숙한 플레이': { aim: 0.85, shop: true, rain: true },
};

function shop(g) {
  const wish = [
    () => g.gate.hp < g.gate.max * 0.6 && g.repair(g.gate),
    ...[5, 4, 6].map((i) => () => !g.towers[i].type && g.gold >= 60 && g.buildTower(g.towers[i], 'archer')),
    () => g.walls[2].level < 0 && g.gold >= 40 && g.buildBarrier(g.walls[2]),
    () => g.levels.damage < 2 && g.gold >= g.upgradeCost('damage') && g.upgrade('damage'),
    () => g.gate.level < 1 && g.gold >= 120 && g.buildBarrier(g.gate),
    () => !g.towers[3].type && g.gold >= 110 && g.buildTower(g.towers[3], 'ballista'),
    () => g.towers.some((t) => t.type && t.level < 2 && g.gold >= g.nextTower(t).cost && g.buildTower(t)),
    () => ['multi', 'rate', 'fire', 'damage'].some((k) => g.upgradeCost(k) && g.gold >= g.upgradeCost(k) && g.upgrade(k)),
    () => g.walls.some((w) => w.level < 2 && g.gold >= 160 && g.buildBarrier(w)),
    () => g.gate.level < 2 && g.gold >= 260 && g.buildBarrier(g.gate),
  ];
  for (let n = 0; n < 30 && wish.some((f) => f()); n++);
}
function play(bot) {
  const g = new Game(), dt = 1 / 30, log = [];
  let think = 0;
  for (let steps = 0; !g.over && steps < 30 * 60 * 40; steps++) {
    if (g.phase === 'ready') {
      if (g.wave) log.push(Math.round((g.gate.hp / g.gate.max) * 100));
      if (bot.shop) shop(g);
      g.startWave();
    }
    if ((think -= dt) <= 0) {
      think = 0.4;
      if (bot.shop) shop(g);
      const lead = g.goblins.reduce((m, x) => (!m || x.s > m.s ? x : m), null);
      g.hero.aim = lead && Math.random() < bot.aim ? { goblin: lead, ...lead.pos } : null;
      if (bot.rain && lead && g.near(lead.pos, 5).length >= 5) g.castRain(lead.pos);
    }
    g.update(dt);
    g.events.length = 0;
    assert(Number.isFinite(g.gold) && g.gold >= 0, '금화가 음수이거나 NaN');
  }
  assert(g.over, '게임이 끝나지 않음');
  return { won: g.phase === 'won', wave: g.wave, min: g.time / 60, log };
}

const N = 12, summary = {};
for (const [name, bot] of Object.entries(BOTS)) {
  const runs = Array.from({ length: N }, () => play(bot));
  const avg = (f) => runs.reduce((s, r) => s + f(r), 0) / N;
  summary[name] = { 승률: avg((r) => +r.won), 도달: +avg((r) => r.wave).toFixed(1), 분: +avg((r) => r.min).toFixed(1), 성문: runs[0].log.join(' ') };
}
console.table(summary);
const S = Object.values(summary);
assert(S[0].도달 <= 2, '방치하면 일찍 져야 한다');
assert(S[1].승률 === 0 && S[1].도달 < WAVES.length, '구매 없이는 이길 수 없어야 한다');
assert(S[4].승률 >= 0.8, '능숙하면 대체로 이겨야 한다');
assert(S[2].승률 < S[4].승률, '직접 쏘는 것이 의미 있어야 한다');
console.log('밸런스 검사 통과');

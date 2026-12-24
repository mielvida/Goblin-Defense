// HTML HUD: 상단 정보, 업그레이드, 건물 메뉴
import * as C from './config.js';
import { renderIcons } from './models.js';

const $ = (id) => document.getElementById(id);
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
// 큰 금액은 짧게: 12345 → 1.2만
export const coin = (n) => (n < 10000 ? String(Math.floor(n)) : `${(Math.floor(n / 1000) / 10).toFixed(n < 1e6 ? 1 : 0)}만`);
const toggle = (el, c, on) => el.classList.toggle(c, !!on);

const SIGN_ICON = { 'catapult.damage': 'rock', 'frost.damage': 'damage', 'cauldron.fire': 'flame', 'storm.damage': 'bolt' };

export class UI {
  constructor(game, view) {
    this.game = game; this.view = view; this.selected = null;
    this.icons = renderIcons();
    this.builds = [...Object.entries(C.TOWERS).map(([id, t]) => [id, t.name, t.desc]), ['wall', '방벽', '길을 막아 고블린을 세웁니다']].map(([id, name, desc], i) => {
      const b = document.createElement('button');
      b.innerHTML = '<img alt="" draggable="false"><strong></strong><span class="cost"></span>';
      b.children[0].src = this.icons[id]; b.children[1].textContent = name; b.title = `${name} (${i + 1}): ${desc}`; b.onclick = () => this.onBuild(id);
      $('builds').append(b);
      return { id, b, cost: b.children[2] };
    });
    $('rainIcon').src = this.icons.rain;
    this.floats = Array.from({ length: 16 }, () => { const b = document.createElement('b'); $('floats').append(b); return { el: b, t: 9 }; });
  }
  reset(game) { this.game = game; this.close(); for (const f of this.floats) f.t = 9; }

  nameOf(t) {
    return t.kind === 'hero' ? '내 활' : t.kind === 'tower' ? C.TOWERS[t.type].name : this.game.tiers(t)[t.level].name;
  }
  open(target) { this.selected = target; this.key = ''; $('panel').hidden = false; this.drawPanel(); }
  close() { this.selected = null; $('panel').hidden = true; this.view.showRange(null); }

  // 고른 건물을 가운데 두고 강화 팻말을 둘레에 펼친다
  drawPanel() {
    const t = this.selected, g = this.game, panel = $('panel');
    if (!t) return;
    if ((t.kind === 'wall' && !g.walls.includes(t)) || (t.kind === 'tower' && !g.towers.includes(t))) return this.close();
    const key = t.kind === 'tower' ? 'up' + g.rangeOf(t) : t.up ? 'up' : String(t.level);
    if (key !== this.key) {
      const focus = [...panel.querySelectorAll('.sign')].indexOf(document.activeElement);
      this.key = key; this.signs = [];
      const title = document.createElement('h3'), foot = document.createElement('div');
      title.textContent = this.nameOf(t); panel.setAttribute('aria-label', title.textContent);
      panel.replaceChildren(title); panel.classList.toggle('pair', !t.up);
      const sign = (icon, name, value, cost, act) => {
        const b = document.createElement('button'); b.className = 'sign';
        b.innerHTML = '<img alt="" draggable="false"><strong></strong><small></small><span class="cost"></span>';
        b.children[0].src = this.icons[icon]; b.children[1].textContent = name; b.onclick = act;
        panel.append(b); this.signs.push({ b, value, cost });
      };
      if (t.up) {
        const n = (v) => (v >= 10000 ? coin(v) : String(+v.toFixed(v < 1 ? 2 : v < 100 ? 1 : 0)));
        for (const [k, u] of Object.entries(C.UPGRADES[t.type])) {
          sign(SIGN_ICON[t.type + '.' + k] || k, u.name, () => { const l = t.up[k]; return `${u.unit}${/[+-]$/.test(u.unit) ? '' : ' '}${n(u.value(l))}${l < u.max ? '→' + n(u.value(l + 1)) : ''}${u.suffix}`; }, () => g.upgradeCost(t, k), () => g.upgrade(t, k));
        }
        if (t.kind === 'tower') this.view.showRange(t.pos, g.rangeOf(t));
      } else {
        const next = g.tiers(t)[t.level + 1];
        if (next) sign(t.kind + (t.level + 1), next.name, () => `내구 ${t.max}→${next.hp}`, () => next.cost, () => g.upgradeBarrier(t));
        sign('repair', '수리', () => `${Math.ceil(t.hp)}/${t.max}`, () => g.repairCost(t) || null, () => g.repair(t));
        this.view.showRange(null);
      }
      foot.className = 'foot';
      if (t.kind === 'tower') {
        const b = document.createElement('button'); b.onclick = () => { if (g.sellTower(t)) this.close(); };
        foot.append(b); this.sell = b;
      }
      const x = document.createElement('button'); x.textContent = '닫기'; x.onclick = () => this.close(); foot.append(x);
      panel.append(foot);
      if (focus >= 0) (this.signs[focus] || this.signs[0]).b.focus();
    }
    for (const { b, value, cost } of this.signs) {
      const c = cost();
      text(b.children[2], value()); text(b.children[3], c === null ? (t.up ? '최대' : '멀쩡함') : coin(c));
      toggle(b, 'poor', c !== null && c > g.gold); toggle(b, 'full', c === null); b.disabled = c === null;
    }
    const boost = t.kind === 'tower' && t.type !== 'banner' ? g.aura(t.pos, 'damage') : 0;
    text(panel.firstChild, this.nameOf(t) + (boost ? ` (군기 +${boost}%)` : ''));
    if (t.kind === 'tower') text(this.sell, `철거 +${coin(t.spent * C.SELL_RATE)}`);
    // 팻말 사이 빈칸의 중심이 건물 중심에 오도록 놓는다
    const an = this.view.anchor(t), p = this.view.project(an, an.h * 0.5), w = panel.offsetWidth, h = panel.offsetHeight;
    const first = this.signs[0].b, last = this.signs.at(-1).b, mid = (first.offsetTop + last.offsetTop + last.offsetHeight) / 2;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    panel.style.transform = `translate(${Math.round(clamp(p.x - w / 2, 6, innerWidth - w - 6))}px, ${Math.round(clamp(p.y - mid, innerWidth > 1099 ? 6 : 58, innerHeight - h - 88))}px)`;
  }

  toast(msg, sec = 2.6) { $('toast').textContent = msg; $('toast').classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => $('toast').classList.remove('on'), sec * 1000); }
  float(pos, msg) { const f = this.floats.reduce((a, b) => (a.t > b.t ? a : b)); f.t = 0; f.pos = { ...pos }; f.el.textContent = msg; }
  poor() { const e = $('gold'); e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); }

  update(dt, { armed, building, auto }) {
    const g = this.game;
    text($('gold'), coin(g.gold));
    text($('gateName'), C.GATES[g.gate.level].name);
    text($('gateHp'), String(Math.ceil(g.gate.hp)));
    $('gateBar').style.transform = `scaleX(${g.gate.hp / g.gate.max})`;
    text($('wave'), g.endless || g.wave > C.TOTAL_WAVES ? String(g.wave) : `${g.wave}/${C.TOTAL_WAVES}`);
    for (const { id, b, cost } of this.builds) {
      const c = g.placeCost(id);
      text(cost, coin(c)); toggle(b, 'poor', c > g.gold); toggle(b, 'on', building === id);
    }
    const rain = $('btnRain'), k = g.rainCooldown / C.RAIN.cooldown;
    rain.firstElementChild.style.transform = `scaleY(${k})`;
    toggle(rain, 'armed', armed); rain.disabled = k > 0;
    text($('rainText'), armed ? '위치 선택' : k > 0 ? `${Math.ceil(g.rainCooldown)}초` : '준비됨');
    const ready = g.phase === 'ready', left = g.goblins.length + g.queue.length;
    $('btnWave').disabled = !ready; toggle($('btnWave'), 'auto', auto > 0);
    text($('btnWave').children[0], ready ? `공세 ${g.wave + 1} 시작` : '전투 중');
    text($('btnWave').children[1], !ready ? `남은 적 ${left}` : auto > 0 ? `${Math.ceil(auto)}초 뒤 자동` : '스페이스');
    $('next').hidden = !ready;
    if (ready && this.nextFor !== g.wave + 1 + '/' + g.endless) {
      this.nextFor = g.wave + 1 + '/' + g.endless;
      const sum = {}, def = g.waveDef(g.wave + 1);
      for (const [type, n] of def.groups) sum[type] = (sum[type] || 0) + n;
      $('next').textContent = (def.trait ? `다음(${def.trait.name}): ` : '다음: ') + Object.entries(sum).map(([type, n]) => `${C.GOBLINS[type].name} ${n}`).join(', ');
    }
    const boss = g.goblins.filter((x) => x.def.boss).sort((a, b) => b.max - a.max)[0];
    $('boss').hidden = !boss;
    if (boss) { text($('boss').children[0], boss.def.name); $('boss').querySelector('i').style.transform = `scaleX(${Math.max(0, boss.hp / boss.max)})`; }

    for (const f of this.floats) {
      f.t += dt;
      if (f.t > 1) { f.el.style.opacity = 0; continue; }
      const p = this.view.project(f.pos, 2.5);
      f.el.style.opacity = Math.min(1, (1 - f.t) * 2.5);
      f.el.style.transform = `translate(${p.x - 12}px, ${p.y - f.t * 34 - 10}px)`;
    }
    this.drawPanel();
  }
}

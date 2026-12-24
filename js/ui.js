// HTML HUD: 상단 정보, 업그레이드, 건물 메뉴
import * as C from './config.js';
import { SUMMIT, GATE_Z } from './terrain.js';

const $ = (id) => document.getElementById(id);
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const toggle = (el, c, on) => el.classList.toggle(c, !!on);

export class UI {
  constructor(game, view) {
    this.game = game; this.view = view; this.selected = null;
    this.upgrades = Object.entries(C.UPGRADES).map(([key, u], i) => {
      const b = document.createElement('button');
      b.innerHTML = `<strong>${u.name}</strong><small></small><span class="cost"></span>`;
      b.title = `${u.name} (${i + 1})`;
      b.onclick = () => this.game.upgrade(key);
      $('upgrades').append(b);
      return { key, u, b, desc: b.children[1], cost: b.children[2] };
    });
    this.floats = Array.from({ length: 16 }, () => { const b = document.createElement('b'); $('floats').append(b); return { el: b, t: 9 }; });
    this.makeBadges();
  }
  reset(game) { this.game = game; this.close(); this.makeBadges(); for (const f of this.floats) f.t = 9; }

  makeBadges() {
    const g = this.game;
    $('badges').replaceChildren();
    this.badges = [...g.towers, ...g.walls, g.gate].map((target) => {
      const el = document.createElement('button');
      el.append(document.createElement('span'));
      el.onclick = () => (this.selected === target ? this.close() : this.open(target));
      $('badges').append(el);
      const pos = target.kind === 'gate' ? { x: 5.6, y: SUMMIT + 0.5, z: GATE_Z + 3 } : target.pos;
      return { target, el, pos };
    });
  }
  nameOf(t) {
    if (t.kind === 'tower') return t.type ? C.TOWERS[t.type].name : '빈 터';
    return t.level < 0 ? '방벽 자리' : this.game.tiers(t)[t.level].name;
  }
  open(target) { this.selected = target; this.key = ''; $('panel').hidden = false; this.drawPanel(); }
  close() { this.selected = null; $('panel').hidden = true; this.view.showRange(null); }

  drawPanel() {
    const t = this.selected, g = this.game, panel = $('panel');
    if (!t) return;
    // 내용이 바뀔 때만 다시 그려 클릭과 포커스가 끊기지 않게 한다
    const key = [t.type, t.level].join();
    if (key !== this.key) {
      const hadFocus = panel.contains(document.activeElement);
      this.key = key; this.options = [];
      const h = document.createElement('h3'), p = document.createElement('p'), x = document.createElement('button');
      x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', '닫기'); x.onclick = () => this.close();
      h.textContent = this.nameOf(t) + (t.type ? ` ${t.level + 1}단계` : ''); panel.setAttribute('aria-label', h.textContent);
      panel.replaceChildren(h, p, x);
      this.info = p;
      const add = (label, desc, cost, act) => {
        const b = document.createElement('button'); b.className = 'opt';
        b.innerHTML = '<strong></strong><span class="cost"></span><small></small>';
        b.children[0].textContent = label; b.children[2].textContent = desc;
        b.onclick = act; panel.append(b); this.options.push({ b, cost });
      };
      if (t.kind === 'tower') {
        const stat = (l) => `피해 ${l.damage}, 초당 ${l.rate}발, 사거리 ${l.range}`;
        if (!t.type) {
          p.textContent = '사거리 안의 고블린을 스스로 쏩니다.';
          for (const [type, d] of Object.entries(C.TOWERS)) add(d.name, d.desc, () => d.levels[0].cost, () => g.buildTower(t, type) && this.close());
          this.view.showRange(t.pos, C.TOWERS.archer.levels[0].range);
        } else {
          const next = g.nextTower(t);
          p.textContent = stat(C.TOWERS[t.type].levels[t.level]);
          if (next) add('강화', stat(next), () => next.cost, () => g.buildTower(t));
          add('철거', `금화 ${Math.round(t.spent * C.SELL_RATE)} 돌려받기`, null, () => g.sellTower(t) && this.close());
          this.view.showRange(t.pos, C.TOWERS[t.type].levels[t.level].range);
        }
      } else {
        const next = g.tiers(t)[t.level + 1];
        if (next) add(t.level < 0 ? `${next.name} 세우기` : `${next.name}으로 강화`, `내구도 ${next.hp}${t.level < 0 ? ', 길을 막습니다' : ', 완전히 수리됩니다'}`, () => next.cost, () => g.buildBarrier(t));
        if (t.level >= 0) add('수리', '내구도 회복', () => g.repairCost(t), () => g.repair(t));
        this.view.showRange(null);
      }
      if (hadFocus) this.options[0]?.b.focus();
    }
    if (t.kind !== 'tower') text(this.info, t.level < 0 ? '고블린을 멈춰 세워 쏠 시간을 법니다.' : `내구도 ${Math.ceil(t.hp)} / ${t.max}`);
    for (const { b, cost } of this.options) {
      const c = cost ? cost() : null;
      text(b.children[1], c ? String(c) : ''); b.children[1].hidden = !c;
      toggle(b, 'poor', c > g.gold); b.disabled = cost !== null && c === 0;
    }
    const a = this.view.project(this.badges.find((x) => x.target === t).pos), w = panel.offsetWidth, h = panel.offsetHeight;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const side = innerWidth > 700;
    const x = side ? (a.x + 34 + w < innerWidth - 10 ? a.x + 34 : a.x - 34 - w) : a.x - w / 2;
    const y = side ? a.y - h / 2 : a.y + 30 + h < innerHeight - 160 ? a.y + 30 : a.y - 30 - h;
    panel.style.transform = `translate(${Math.round(clamp(x, 10, innerWidth - w - 10))}px, ${Math.round(clamp(y, 64, innerHeight - h - 100))}px)`;
  }

  toast(msg, sec = 2.6) { $('toast').textContent = msg; $('toast').classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => $('toast').classList.remove('on'), sec * 1000); }
  float(pos, msg) { const f = this.floats.reduce((a, b) => (a.t > b.t ? a : b)); f.t = 0; f.pos = { ...pos }; f.el.textContent = msg; }
  poor() { const e = $('gold'); e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); }

  update(dt, { armed }) {
    const g = this.game;
    text($('gold'), String(Math.floor(g.gold)));
    text($('gateName'), C.GATES[g.gate.level].name);
    text($('gateHp'), String(Math.ceil(g.gate.hp)));
    $('gateBar').style.transform = `scaleX(${g.gate.hp / g.gate.max})`;
    text($('wave'), g.endless || g.wave > C.WAVES.length ? String(g.wave) : `${g.wave}/${C.WAVES.length}`);
    for (const { key, u, b, desc, cost } of this.upgrades) {
      const l = g.levels[key], c = g.upgradeCost(key);
      text(desc, u.unit[0] + u.value(l) + (c === null ? '' : `→${u.value(l + 1)}`) + u.unit[1]);
      text(cost, c === null ? '최대' : String(c));
      toggle(b, 'poor', c !== null && c > g.gold); b.disabled = c === null;
    }
    const rain = $('btnRain'), k = g.rainCooldown / C.RAIN.cooldown;
    rain.firstElementChild.style.transform = `scaleY(${k})`;
    toggle(rain, 'armed', armed); rain.disabled = k > 0;
    text($('rainText'), armed ? '위치 선택' : k > 0 ? `${Math.ceil(g.rainCooldown)}초` : '준비됨');
    const ready = g.phase === 'ready', left = g.goblins.length + g.queue.length;
    $('btnWave').disabled = !ready;
    text($('btnWave').children[0], ready ? `공세 ${g.wave + 1} 시작` : '전투 중');
    text($('btnWave').children[1], ready ? '스페이스' : `남은 적 ${left}`);
    $('next').hidden = !ready;
    if (ready && this.nextFor !== g.wave + 1 + '/' + g.endless) {
      this.nextFor = g.wave + 1 + '/' + g.endless;
      const sum = {};
      for (const [type, n] of g.waveDef(g.wave + 1).groups) sum[type] = (sum[type] || 0) + n;
      $('next').textContent = '다음: ' + Object.entries(sum).map(([type, n]) => `${C.GOBLINS[type].name} ${n}`).join(', ');
    }
    const boss = g.goblins.filter((x) => x.def.boss).sort((a, b) => b.max - a.max)[0];
    $('boss').hidden = !boss;
    if (boss) { text($('boss').children[0], boss.def.name); $('boss').querySelector('i').style.transform = `scaleX(${Math.max(0, boss.hp / boss.max)})`; }

    for (const { target: t, el, pos } of this.badges) {
      const p = this.view.project(pos, t.kind === 'tower' && t.type ? -0.4 : 0.3), built = t.level >= 0;
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      const next = t.kind === 'tower' ? t.type && g.nextTower(t) : g.tiers(t)[t.level + 1];
      const hurt = built && t.kind !== 'tower' && t.hp < t.max * 0.5;
      text(el.firstChild, built ? String(t.level + 1) : '+');
      const cls = `${t.kind} ${built ? 'built' : 'empty'}${hurt ? ' hurt' : built && next && g.gold >= next.cost ? ' up' : ''}${t === this.selected ? ' sel' : ''}`;
      if (el.className !== cls) { el.className = cls; el.setAttribute('aria-label', this.nameOf(t)); el.title = this.nameOf(t); }
    }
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

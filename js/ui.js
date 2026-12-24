// HTML HUD: 상단 정보, 업그레이드, 건물 메뉴
import * as C from './config.js';
import { renderIcons } from './models.js';

const $ = (id) => document.getElementById(id);
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const toggle = (el, c, on) => el.classList.toggle(c, !!on);

export class UI {
  constructor(game, view) {
    this.game = game; this.view = view; this.selected = null;
    const icons = renderIcons();
    const item = (parent, id, name, title, act) => {
      const b = document.createElement('button');
      b.innerHTML = '<img alt="" draggable="false"><strong></strong><small></small><span class="cost"></span>';
      b.children[0].src = icons[id]; b.children[1].textContent = name; b.title = title; b.setAttribute('aria-label', title); b.onclick = act;
      $(parent).append(b);
      return { id, b, desc: b.children[2], cost: b.children[3] };
    };
    this.upgrades = Object.entries(C.UPGRADES).map(([key, u], i) => ({ key, u, ...item('upgrades', key, u.name, `${u.name} (${i + 1})`, () => this.game.upgrade(key)) }));
    this.builds = [['archer', '궁수탑', '비탈에'], ['ballista', '쇠뇌탑', '비탈에'], ['wall', '방벽', '길 위에']]
      .map(([id, name, where], i) => { const it = item('builds', id, name, `${name} (${i + 5})`, () => this.onBuild(id)); it.b.title += `, ${where}`; return it; });
    $('rainIcon').src = icons.rain;
    this.floats = Array.from({ length: 16 }, () => { const b = document.createElement('b'); $('floats').append(b); return { el: b, t: 9 }; });
  }
  reset(game) { this.game = game; this.close(); for (const f of this.floats) f.t = 9; }

  nameOf(t) {
    return t.kind === 'tower' ? C.TOWERS[t.type].name : this.game.tiers(t)[t.level].name;
  }
  open(target) { this.selected = target; this.key = ''; $('panel').hidden = false; this.drawPanel(); }
  close() { this.selected = null; $('panel').hidden = true; this.view.showRange(null); }

  drawPanel() {
    const t = this.selected, g = this.game, panel = $('panel');
    if (!t) return;
    if (t.kind !== 'gate' && !(t.kind === 'wall' ? g.walls : g.towers).includes(t)) return this.close(); // 무너진 방벽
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
        {
          const next = g.nextTower(t);
          p.textContent = stat(C.TOWERS[t.type].levels[t.level]);
          if (next) add('강화', stat(next), () => next.cost, () => g.upgradeTower(t));
          add('철거', `금화 ${Math.round(t.spent * C.SELL_RATE)} 돌려받기`, null, () => g.sellTower(t) && this.close());
          this.view.showRange(t.pos, C.TOWERS[t.type].levels[t.level].range);
        }
      } else {
        const next = g.tiers(t)[t.level + 1];
        if (next) add(`${next.name}으로 강화`, `내구도 ${next.hp}, 완전히 수리됩니다`, () => next.cost, () => g.upgradeBarrier(t));
        add('수리', '내구도 회복', () => g.repairCost(t), () => g.repair(t));
        this.view.showRange(null);
      }
      if (hadFocus) this.options[0]?.b.focus();
    }
    if (t.kind !== 'tower') text(this.info, `내구도 ${Math.ceil(t.hp)} / ${t.max}`);
    for (const { b, cost } of this.options) {
      const c = cost ? cost() : null;
      text(b.children[1], c ? String(c) : ''); b.children[1].hidden = !c;
      toggle(b, 'poor', c > g.gold); b.disabled = cost !== null && c === 0;
    }
    const a = this.view.project(this.view.anchor(t), 3), w = panel.offsetWidth, h = panel.offsetHeight;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const side = innerWidth > 700;
    const x = side ? (a.x + 34 + w < innerWidth - 10 ? a.x + 34 : a.x - 34 - w) : a.x - w / 2;
    const y = side ? a.y - h / 2 : a.y + 30 + h < innerHeight - 160 ? a.y + 30 : a.y - 30 - h;
    panel.style.transform = `translate(${Math.round(clamp(x, 10, innerWidth - w - 10))}px, ${Math.round(clamp(y, 64, innerHeight - h - 100))}px)`;
  }

  toast(msg, sec = 2.6) { $('toast').textContent = msg; $('toast').classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => $('toast').classList.remove('on'), sec * 1000); }
  float(pos, msg) { const f = this.floats.reduce((a, b) => (a.t > b.t ? a : b)); f.t = 0; f.pos = { ...pos }; f.el.textContent = msg; }
  poor() { const e = $('gold'); e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); }

  update(dt, { armed, building }) {
    const g = this.game;
    text($('gold'), String(Math.floor(g.gold)));
    text($('gateName'), C.GATES[g.gate.level].name);
    text($('gateHp'), String(Math.ceil(g.gate.hp)));
    $('gateBar').style.transform = `scaleX(${g.gate.hp / g.gate.max})`;
    text($('wave'), g.endless || g.wave > C.WAVES.length ? String(g.wave) : `${g.wave}/${C.WAVES.length}`);
    for (const { key, u, b, desc, cost } of this.upgrades) {
      const l = g.levels[key], c = g.upgradeCost(key);
      text(desc, u.value(l) + (c === null ? '' : `→${u.value(l + 1)}`));
      text(cost, c === null ? '최대' : String(c));
      toggle(b, 'poor', c !== null && c > g.gold); b.disabled = c === null;
    }
    for (const { id, b, cost } of this.builds) {
      const c = g.placeCost(id);
      text(cost, String(c)); toggle(b, 'poor', c > g.gold); toggle(b, 'on', building === id);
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

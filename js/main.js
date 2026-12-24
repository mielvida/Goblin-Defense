import { Game } from './game.js';
import { View } from './view.js';
import { UI } from './ui.js';
import { TOTAL_WAVES, TOWERS, chapterOf, retryAid } from './config.js';
import { SUMMIT, GATE_Z } from './terrain.js';
import * as save from './save.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  pause: svg('<path d="M8 5v14M16 5v14" stroke-width="3"/>'), play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  effects: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path d="M3 3l18 18"/>'),
  sound: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/>'), mute: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
};

let game = new Game(), view, ui, started = false, paused = false, speed = 1, armed = false, building = null, sound = 0;
let pointer = null, holding = false, shownEnd = null, auto = false, autoLeft = 0, saved = null;
const AUTO_WAIT = 6; // 자동 시작까지 기다리는 초

try {
  view = new View($('scene'), game);
  ui = new UI(game, view);
} catch (err) {
  console.error(err);
  $('btnPlay').textContent = '실행할 수 없음';
  $('intro').querySelector('p').textContent = '이 브라우저에서 3D 화면(WebGL)을 열 수 없습니다. 하드웨어 가속을 켜거나 다른 브라우저로 열어 주세요.';
  throw err;
}

// ── 조작 ──
const playing = () => started && !paused && !game.over;
function toggleRoll() { if (playing() && game.rollCooldown <= 0) { setBuilding(null); armed = !armed; } }
function setBuilding(what) { building = what; view.showGhost(what, null); if (what) { armed = false; ui.close(); } }
function chooseBuild(what) {
  if (!playing()) return;
  if (building === what) return setBuilding(null);
  if (game.gold < game.placeCost(what)) return game.emit('poor');
  setBuilding(what);
  ui.toast(what === 'wall' ? '방벽: 길 위에서 막을 곳을 누르세요' : `${TOWERS[what].name}: ${TOWERS[what].desc}`, 3.2);
}
// 손가락에 가리지 않도록 터치에서는 조금 위를 가리킨다
const buildSite = () => { const p = view.pick(pointer.x, pointer.y - (pointer.touch ? 56 : 0), 0); return p && { ...game.site(building, p.x, p.z), p }; };
function setPaused(p) { paused = p; $('btnPause').innerHTML = p ? ICON.play : ICON.pause; $('btnPause').classList.toggle('on', p); if (p) ui.toast('일시정지', 1.2); }
// 0 모두 켬, 1 음악만 끔, 2 모두 끔
const SOUND = [['sound', '음악과 효과음'], ['effects', '효과음만'], ['mute', '소리 끔']];
function setSound(n) {
  sound = n; audio.setMuted(n === 2, n === 0); $('btnSound').innerHTML = ICON[SOUND[n][0]]; $('btnSound').title = `소리: ${SOUND[n][1]} (M)`;
  try { localStorage.setItem('goblin-sound', n); } catch { /* 저장 불가 */ }
}
const nextSound = () => { setSound((sound + 1) % 3); if (started) ui.toast(SOUND[sound][1], 1.2); };
const lastSound = () => { try { return Math.min(2, Math.max(0, localStorage.getItem('goblin-sound') | 0)); } catch { return 0; } };
function setSpeed(s) { speed = s; $('btnSpeed').textContent = s + '×'; $('btnSpeed').classList.toggle('on', s > 1); }
function start(from) {
  if (started) return;
  // 새 판이면 첫 공세를 시작할 때까지 예전 기록이 남아 있다
  if (from) swap(from);
  started = true; document.body.classList.remove('intro'); $('intro').hidden = true; audio.unlock(); ui.toast(from ? `공세 ${game.wave + 1}부터 이어서 합니다` : '탑을 골라 산비탈에 세우세요. 세운 탑이나 성문 위 궁수를 누르면 강화합니다', 4.5);
}
// 다른 판으로 갈아 끼운다
function swap(next) {
  game = next; view.reset(game); ui.reset(game);
  shownEnd = null; armed = holding = false; building = null; setPaused(false);
  $('result').hidden = true; document.body.classList.remove('ended'); autoLeft = AUTO_WAIT;
}
function restart() { swap(new Game()); }
function retry() { const g = game.retry(); if (!g) return restart(); swap(g); save.store(g.save()); ui.toast(`지원금 ${retryAid(g.wave + 1)}을 받고, 적이 조금 약해졌습니다`, 3.4); }
function setAuto(a) { auto = a; autoLeft = AUTO_WAIT; $('btnAuto').classList.toggle('on', a); $('btnAuto').setAttribute('aria-pressed', a); }
// 저장된 판이 있으면 첫 화면에서 이어서 할 수 있다
function offer(rec) {
  if (started || !rec || (saved && saved.at >= rec.at)) return;
  saved = rec; const g = Game.load(rec.game), has = !!g && (g.wave > 0 || g.towers.length > 0);
  $('btnLoad').hidden = !has; $('btnPlay').classList.toggle('alt', has);
  if (has) { $('btnLoad').textContent = `이어서 하기 (공세 ${g.wave + 1})`; $('btnLoad').onclick = () => start(g); }
  if (ready) label();
}
let ready = false;
const label = () => { $('btnPlay').disabled = false; $('btnPlay').textContent = $('btnLoad').hidden ? '성벽에 오르기' : '처음부터'; };
$('btnPause').onclick = () => setPaused(!paused);
$('btnSpeed').onclick = () => setSpeed(speed === 1 ? 2 : speed === 2 ? 3 : 1);
$('btnSound').onclick = nextSound;
$('btnWave').onclick = () => { if (playing()) game.startWave(); };
$('btnRoll').onclick = toggleRoll;
ui.onBuild = chooseBuild;
$('btnPlay').onclick = () => start();
$('btnRetry').onclick = retry;
$('btnAuto').onclick = () => { setAuto(!auto); if (started) ui.toast(auto ? '다음 공세를 자동으로 시작합니다' : '자동 시작을 껐습니다', 1.6); };
$('btnAgain').onclick = restart;
$('btnEndless').onclick = () => { game.continueEndless(); save.store(game.save()); autoLeft = AUTO_WAIT; shownEnd = null; $('result').hidden = true; document.body.classList.remove('ended'); };
setPaused(false); setSound(lastSound()); setSpeed(1); setAuto(false);
offer(save.local());
// 이 기기에 기록이 없으면 계정의 기록을 잠깐 기다린다
const cloud = save.remote().then(offer), waited = saved ? null : Promise.race([cloud, new Promise((ok) => setTimeout(ok, 4000))]);

const canvas = $('scene');
const touches = new Map();
let placing = false, drag = null, pinch = null, tapped = null;
const track = (e) => { pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; };
const spread = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  track(e);
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { holding = placing = false; tapped = null; pinch = spread(); return; } // 두 손가락: 확대·이동
    if (touches.size > 2) return;
  }
  if (e.button === 1 || e.button === 2) { drag = { x: e.clientX, y: e.clientY, moved: 0 }; return; }
  if (!playing()) return;
  if (building) { placing = true; return; }
  if (armed) { const p = view.pick(pointer.x, pointer.y, 0); if (p && game.roll(p)) armed = false; return; }
  const hadPanel = !!ui.selected;
  ui.close();
  if (!view.pick(pointer.x, pointer.y, pointer.touch ? 26 : 18)?.goblin) {
    const b = view.pickBuilding(pointer.x, pointer.y, pointer.touch ? 14 : 8);
    if (b && pointer.touch) { tapped = b; return; } // 두 손가락 확대의 첫 손가락일 수 있으니 뗄 때 연다
    if (b) return ui.open(b);
  }
  // 열린 간판을 닫는 첫 누름에는 쏘지 않는다
  if (!hadPanel || game.phase === 'wave') holding = true;
});
canvas.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) { const s = spread(); view.panBy(s.x - pinch.x, s.y - pinch.y); view.zoomAt(s.x, s.y, s.d / pinch.d); pinch = s; return; }
  if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; view.panBy(dx, dy); drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) }; }
  track(e);
});
const release = () => { holding = placing = false; };
const lift = (e) => {
  touches.delete(e.pointerId);
  if (pinch) { if (!touches.size) pinch = null; release(); return; }
  if (tapped) { if (e.type === 'pointerup' && playing()) ui.open(tapped); tapped = null; return; }
  if (drag) { if (drag.moved < 6) { armed = false; setBuilding(null); } drag = null; return; }
  if (placing && building && playing() && e.type === 'pointerup') {
    track(e);
    const s = buildSite();
    if (s?.why) { ui.toast(s.why, 1.8); audio.play('poor', 0.15); }
    else if (s && game.place(building, s.p.x, s.p.z)) setBuilding(null);
  }
  release();
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { if (!holding && !placing) pointer = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (started) view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0014)); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => { release(); touches.clear(); });
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!started) return;
  const k = e.code;
  if (k === 'Space') { if (e.target.closest?.('button')) return; e.preventDefault(); if (playing()) game.startWave(); }
  else if (k === 'KeyQ') toggleRoll();
  else if (k === 'KeyP') setPaused(!paused);
  else if (k === 'KeyA') $('btnAuto').click();
  else if (k === 'KeyM') nextSound();
  else if (k === 'Escape') { armed = false; setBuilding(null); ui.close(); }
  else if (/^Digit[1-8]$/.test(k)) chooseBuild([...Object.keys(TOWERS), 'wall'][k.at(-1) - 1]);
});
// 버튼을 눌러도 스페이스가 다음 공세로 이어지도록 포인터 클릭 뒤에는 포커스를 뺀다
addEventListener('click', (e) => { if (e.detail && e.target.closest?.('button')) document.activeElement?.blur(); });

// ── 이벤트 → 화면·소리 ──
function handle(e) {
  view.onEvent(e);
  switch (e.type) {
    case 'shoot': audio.play(e.kind, e.kind === 'cauldron' ? 0.7 : 0.06); break;
    case 'splash': if (e.kind === 'rock') audio.play('crash', 0.1); break;
    case 'roll': audio.play('roll'); break;
    case 'crumble': audio.play('crash'); break;
    case 'hit': audio.play(e.blocked ? 'blocked' : 'hit', 0.05); break;
    case 'die': audio.play('die', 0.08); if (e.gold) ui.float(e.goblin.pos, `+${e.gold}`); break;
    case 'boom': case 'broken': audio.play('boom', 0.1); if (e.type === 'broken' && e.target.kind === 'wall') ui.toast('방벽이 무너졌습니다'); break;
    case 'build': case 'repair': case 'sold': audio.play('build'); break;
    case 'upgrade': audio.play('upgrade'); break;
    case 'poor': audio.play('poor', 0.15); ui.poor(); break;
    case 'wave': audio.play('wave'); save.store(game.checkpoint);
      ui.toast(`${e.chapter ? `제${chapterOf(e.wave) + 1}장 ${e.chapter}. ` : ''}공세 ${e.wave}. ${e.note}`, e.chapter ? 4.6 : 3.4); break;
    case 'cleared': audio.play('upgrade'); autoLeft = AUTO_WAIT; if (game.phase !== 'lost') save.store(game.save()); ui.toast(`막아냈습니다. 보상 금화 ${e.bonus}`); break;
    case 'won': case 'lost': audio.play(e.type); break;
  }
}
function showEnd() {
  shownEnd = game.phase;
  const won = game.phase === 'won';
  ui.close(); document.body.classList.add('ended');
  $('result').querySelector('h2').textContent = won ? '산을 지켜냈다' : '성문이 무너졌다';
  $('result').querySelector('p').textContent = `공세 ${game.wave}${won ? '까지 모두 막고' : '에서'} 고블린 ${game.kills}마리를 쓰러뜨렸습니다.`
    + (won ? '' : ` 이 공세부터 다시 도전하면 성문을 고치고 지원금 ${retryAid(game.wave)}을 받습니다. 적도 조금 약해집니다.`);
  $('btnRetry').hidden = won; if (!won) $('btnRetry').textContent = `공세 ${game.wave} 다시 도전`;
  $('btnAgain').classList.toggle('alt', !won); $('btnAgain').textContent = '처음부터';
  $('btnEndless').hidden = !won;
  $('result').hidden = false;
}

// ── 루프 ──
const STEP = 1 / 60;
let prev = performance.now(), acc = 0, clock = 0, gateSound = 0, endDelay = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; clock += dt;
  let sim = 0;
  const aim = started && pointer && !game.over ? view.pick(pointer.x, pointer.y, armed ? 0 : pointer.touch ? 44 : 30) : null;
  game.hero.aim = holding ? aim : null;
  if (started && !paused) {
    acc += dt * speed;
    if (auto && game.phase === 'ready' && game.wave > 0 && !building && !ui.selected && (autoLeft -= dt) <= 0) game.startWave();
    while (acc >= STEP) { game.update(STEP); acc -= STEP; sim += STEP; }
  }
  for (const e of game.events.splice(0)) handle(e);
  if (game.gate.lastHit !== undefined && game.time - game.gate.lastHit < 0.1 && clock - gateSound > 0.35 && !paused && !game.over) {
    gateSound = clock; audio.play('gate'); view.burst({ x: 0, y: SUMMIT + 2, z: GATE_Z + 2.4 }, 4, ['#8a5a34', '#5b3820'], { size: 0.3 });
  }
  audio.scene(game.phase !== 'wave' ? 0 : game.goblins.some((g) => g.type === 'king' || g.type === 'lord') ? 2 : 1, paused);
  const hover = started && pointer && !pointer.touch && !holding && !armed && !building && !aim?.goblin ? view.pickBuilding(pointer.x, pointer.y) : null;
  canvas.style.cursor = hover ? 'pointer' : '';
  if (building) view.showGhost(building, pointer && (!pointer.touch || placing) ? buildSite() : null);
  if (hover || ui.selected) { const a = view.anchor(hover || ui.selected); view.showReticle({ x: a.x, y: a.y, z: a.z }, (hover || ui.selected).kind === 'hero' ? 1.4 : 2.9, '#ffc93c'); }
  view.showRun(armed && aim && !paused ? game.rollFrom(aim) : null);
  const show = aim && !armed && !paused && !building && (holding || !pointer.touch);
  if (!hover && !(ui.selected && !show)) view.showReticle(show ? aim : null, aim?.goblin ? 1.2 * aim.goblin.def.size : 1);
  // 게임이 끝난 뒤에도 남은 효과는 마저 재생한다
  view.render(dt, game.over ? dt : sim, clock, !started);
  ui.update(sim || (game.over ? dt : 0), { armed, building, auto: auto && game.wave > 0 ? autoLeft : 0 });
  if (game.over && shownEnd !== game.phase) { endDelay += dt; if (endDelay > 1.4) showEnd(); } else endDelay = 0;
}
requestAnimationFrame((t) => { prev = t; tick(t); Promise.resolve(waited).then(() => { ready = true; label(); }); });

// 자동 테스트와 디버깅용
Object.defineProperty(window, 'goblin', { value: { get game() { return game; }, view } });

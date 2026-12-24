import { Game } from './game.js';
import { View } from './view.js';
import { UI } from './ui.js';
import { WAVES } from './config.js';
import { SUMMIT, GATE_Z } from './terrain.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  pause: svg('<path d="M8 5v14M16 5v14" stroke-width="3"/>'), play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  view: svg('<path d="M2 20L9 7l4 7 2-3 7 9z"/><circle cx="17" cy="5" r="2"/>'),
  sound: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/>'), mute: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
};

let game = new Game(), view, ui, started = false, paused = false, speed = 1, armed = false, muted = false;
let pointer = null, holding = false, shownEnd = null;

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
function toggleRain() { if (playing() && game.rainCooldown <= 0) armed = !armed; }
function setPaused(p) { paused = p; $('btnPause').innerHTML = p ? ICON.play : ICON.pause; $('btnPause').classList.toggle('on', p); if (p) ui.toast('일시정지', 1.2); }
function setMute(m) { muted = m; audio.setMuted(m); $('btnSound').innerHTML = m ? ICON.mute : ICON.sound; }
function setSpeed(s) { speed = s; $('btnSpeed').textContent = s + '×'; $('btnSpeed').classList.toggle('on', s > 1); }
function flipView() { view.setMode(view.mode === 'front' ? 'wall' : 'front'); }
function start() { if (started) return; started = true; document.body.classList.remove('intro'); $('intro').hidden = true; audio.unlock(); ui.toast('+ 표시를 눌러 탑을 짓고 공세를 시작하세요', 4.5); }
function restart() {
  game = new Game(); view.reset(game); ui.reset(game);
  shownEnd = null; armed = holding = false; setPaused(false);
  $('result').hidden = true; document.body.classList.remove('ended');
}
$('btnPause').onclick = () => setPaused(!paused);
$('btnSpeed').onclick = () => setSpeed(speed === 1 ? 2 : speed === 2 ? 3 : 1);
$('btnView').innerHTML = ICON.view; $('btnView').onclick = flipView;
$('btnSound').onclick = () => setMute(!muted);
$('btnWave').onclick = () => { if (playing()) game.startWave(); };
$('btnRain').onclick = toggleRain;
$('btnPlay').onclick = start;
$('btnAgain').onclick = restart;
$('btnEndless').onclick = () => { game.continueEndless(); shownEnd = null; $('result').hidden = true; document.body.classList.remove('ended'); };
setPaused(false); setMute(false); setSpeed(1);

const canvas = $('scene');
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
  if (!playing() || e.button) return;
  ui.close();
  if (armed) { const p = view.pick(pointer.x, pointer.y, 0); if (p && game.castRain(p)) armed = false; return; }
  holding = true;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; });
const release = () => { holding = false; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => { if (!holding) pointer = null; });
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); armed = false; });
addEventListener('blur', release);
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!started) return;
  const k = e.code;
  if (k === 'Space') { if (e.target.closest?.('button')) return; e.preventDefault(); if (playing()) game.startWave(); }
  else if (k === 'KeyQ') toggleRain();
  else if (k === 'KeyC') flipView();
  else if (k === 'KeyP') setPaused(!paused);
  else if (k === 'KeyM') setMute(!muted);
  else if (k === 'Escape') { armed = false; ui.close(); }
  else if (/^Digit[1-4]$/.test(k) && playing()) game.upgrade(['damage', 'rate', 'multi', 'fire'][k.at(-1) - 1]);
});
// 버튼을 눌러도 스페이스가 다음 공세로 이어지도록 포인터 클릭 뒤에는 포커스를 뺀다
addEventListener('click', (e) => { if (e.detail && e.target.closest?.('button')) document.activeElement?.blur(); });

// ── 이벤트 → 화면·소리 ──
function handle(e) {
  view.onEvent(e);
  switch (e.type) {
    case 'shoot': audio.play(e.kind, 0.06); break;
    case 'hit': audio.play(e.blocked ? 'blocked' : 'hit', 0.05); break;
    case 'die': audio.play('die', 0.08); if (e.gold) ui.float(e.goblin.pos, `+${e.gold}`); break;
    case 'boom': case 'broken': audio.play('boom', 0.1); if (e.type === 'broken' && e.target.kind === 'wall') ui.toast('방벽이 무너졌습니다'); break;
    case 'build': case 'repair': audio.play('build'); break;
    case 'upgrade': audio.play('upgrade'); break;
    case 'poor': audio.play('poor', 0.15); ui.poor(); break;
    case 'wave': audio.play('wave'); ui.toast(`공세 ${e.wave}. ${e.note}`, 3.4); break;
    case 'cleared': audio.play('upgrade'); ui.toast(`막아냈습니다. 보상 금화 ${e.bonus}`); break;
    case 'won': case 'lost': audio.play(e.type); break;
  }
}
function showEnd() {
  shownEnd = game.phase;
  const won = game.phase === 'won';
  ui.close(); document.body.classList.add('ended');
  $('result').querySelector('h2').textContent = won ? '산을 지켜냈다' : '성문이 무너졌다';
  $('result').querySelector('p').textContent = `공세 ${game.wave}${won ? '까지 모두 막고' : '에서'} 고블린 ${game.kills}마리를 쓰러뜨렸습니다.`
    + (won || game.wave > WAVES.length ? '' : ' 방벽 앞에 고블린을 모아 놓고 화살비를 떨어뜨려 보세요.');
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
    while (acc >= STEP) { game.update(STEP); acc -= STEP; sim += STEP; }
  }
  for (const e of game.events.splice(0)) handle(e);
  if (game.gate.lastHit !== undefined && game.time - game.gate.lastHit < 0.1 && clock - gateSound > 0.35 && !paused && !game.over) {
    gateSound = clock; audio.play('gate'); view.burst({ x: 0, y: SUMMIT + 2, z: GATE_Z + 2.4 }, 4, ['#8a5a34', '#5b3820'], { size: 0.3 });
  }
  const show = aim && !paused && (armed || holding || !pointer.touch);
  view.showReticle(show ? aim : null, armed ? 5.4 : aim?.goblin ? 1.2 * aim.goblin.def.size : 1);
  // 게임이 끝난 뒤에도 남은 효과는 마저 재생한다
  view.render(dt, game.over ? dt : sim, clock, !started);
  ui.update(sim || (game.over ? dt : 0), { armed });
  if (game.over && shownEnd !== game.phase) { endDelay += dt; if (endDelay > 1.4) showEnd(); } else endDelay = 0;
}
requestAnimationFrame((t) => { prev = t; tick(t); $('btnPlay').disabled = false; $('btnPlay').textContent = '성벽에 오르기'; });

// 자동 테스트와 디버깅용
Object.defineProperty(window, 'goblin', { value: { get game() { return game; }, view } });

// 파일 없이 WebAudio로 합성하는 효과음과 배경음악
import { Music } from './music.js';
let ctx, out, noiseBuf, muted = false, music, musicOn = true, quiet = false;
const MUSIC_VOLUME = 0.7;
const last = {};
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    ctx = new AudioContext();
    // 소리가 몰려도 찢어지지 않게 마지막에 눌러 준다
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.connect(ctx.destination);
    out = ctx.createGain(); out.gain.value = muted ? 0 : 0.35; out.connect(limit);
    music = new Music(ctx, limit); music.out.gain.value = 0; blend(1.5);
    setInterval(() => { if (ctx.state === 'running' && musicOn && !muted) music.schedule(ctx.currentTime + 0.5); }, 120);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
}
export function setMuted(m, withMusic = true) { muted = m; musicOn = withMusic; if (out) { out.gain.value = m ? 0 : 0.35; blend(0.2); } }
function blend(sec) { music?.out.gain.setTargetAtTime(muted || !musicOn ? 0 : quiet ? MUSIC_VOLUME * 0.35 : MUSIC_VOLUME, ctx.currentTime, sec / 3); }
// 장면에 맞춰 음악의 세기를 바꾼다. 일시정지 중에는 작게.
export function scene(level, paused) { if (!music) return; music.level = level; if (paused !== quiet) { quiet = paused; blend(0.6); } }
// 다른 앱이나 탭으로 가면 소리도 멈춘다
document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
function env(vol, dur, at) { const g = ctx.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur); g.connect(out); return g; }
function tone(type, a, b, dur, vol, delay = 0) { const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); o.connect(env(vol, dur, t)); o.start(t); o.stop(t + dur); }
function hiss(freq, dur, vol, type = 'bandpass') { const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; s.connect(f).connect(env(vol, dur, t)); s.start(t, Math.random() * 0.5, dur); }
const SOUNDS = {
  hero: () => { tone('triangle', 520, 130, 0.12, 0.35); hiss(2600, 0.1, 0.35); },
  archer: () => hiss(3200, 0.07, 0.14),
  ballista: () => { tone('square', 150, 60, 0.16, 0.2); hiss(900, 0.14, 0.3); },
  catapult: () => { tone('sawtooth', 110, 70, 0.18, 0.12); hiss(500, 0.2, 0.25); },
  crash: () => { hiss(380, 0.28, 0.7, 'lowpass'); tone('sine', 90, 45, 0.2, 0.4); },
  frost: () => { tone('sine', 1800, 2600, 0.12, 0.07); hiss(5200, 0.08, 0.1); },
  cauldron: () => hiss(700, 0.45, 0.16),
  storm: () => { hiss(4200, 0.16, 0.4, 'highpass'); tone('sawtooth', 900, 90, 0.14, 0.14); },
  roll: () => { hiss(170, 1, 1.6, 'lowpass'); tone('sine', 62, 40, 3.2, 0.55); tone('triangle', 95, 50, 2.6, 0.25, 0.1); },
  hit: () => tone('triangle', 230, 90, 0.07, 0.25),
  blocked: () => tone('square', 1500, 900, 0.05, 0.07),
  die: () => { tone('sawtooth', 420, 120, 0.2, 0.1); tone('sine', 1100, 1500, 0.08, 0.09, 0.05); },
  boom: () => { hiss(300, 0.6, 1.3, 'lowpass'); tone('sine', 120, 35, 0.5, 0.9); },
  build: () => { tone('square', 200, 150, 0.07, 0.2); tone('square', 250, 180, 0.07, 0.2, 0.12); },
  upgrade: () => [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.16, 0.25, i * 0.07)),
  poor: () => tone('square', 160, 120, 0.14, 0.14),
  wave: () => { tone('sawtooth', 147, 147, 0.5, 0.2); tone('sawtooth', 220, 220, 0.9, 0.2, 0.4); },
  gate: () => { hiss(240, 0.16, 0.6, 'lowpass'); tone('sine', 110, 60, 0.13, 0.4); },
  won: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.5, 0.28, i * 0.15)),
  lost: () => [330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * 0.96, 0.5, 0.16, i * 0.28)),
};
export function play(name, gap = 0.05) {
  if (!ctx || muted || !SOUNDS[name]) return;
  const t = ctx.currentTime;
  if (t - (last[name] ?? -1) < gap) return;
  last[name] = t; SOUNDS[name]();
}

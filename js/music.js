// 배경음악. 도리아 선법의 8분의 6박자 민요풍 곡을 그 자리에서 연주한다.
// 세기(level) 0 = 쉬는 동안: 류트와 피리, 1 = 전투: 북과 저음이 더해진다, 2 = 보스: 낮은 금관과 큰북
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const CHORD = { Dm: [38, 45, 50, 53, 57], C: [36, 43, 48, 52, 55], Am: [33, 40, 45, 48, 52], F: [41, 48, 53, 57, 60], G: [43, 50, 55, 59, 62] };
// 한 마디 = 화음 + 여덟분음표 여섯 개 (0은 앞 음을 끈다)
const A = [['Dm', 69, 0, 0, 74, 0, 76], ['C', 76, 0, 74, 72, 0, 67], ['Am', 69, 0, 72, 76, 0, 72], ['Dm', 74, 0, 0, 69, 0, 0], ['Dm', 69, 0, 0, 74, 0, 76], ['F', 77, 0, 81, 79, 0, 77], ['C', 76, 0, 72, 74, 0, 76], ['Dm', 74, 0, 0, 0, 0, 0]];
const B = [['F', 81, 0, 0, 79, 0, 77], ['C', 79, 0, 76, 72, 0, 76], ['G', 74, 0, 71, 74, 0, 79], ['Dm', 77, 0, 76, 74, 0, 0], ['F', 72, 0, 77, 81, 0, 77], ['C', 76, 0, 79, 76, 0, 72], ['Am', 69, 0, 72, 71, 0, 69], ['Dm', 74, 0, 0, 0, 0, 0]];
// 쉬는 부분을 사이에 두어 오래 들어도 물리지 않게 한다
const FORM = [[A, null], [A, 'flute'], [B, 'flute'], [A, 'fiddle'], [B, null], [B, 'fiddle'], [A, 'flute'], [A, null]];
const ARP = [0, 2, 3, 4, 3, 2], ARP2 = [0, 1, 2, 4, 2, 3];

export class Music {
  constructor(ctx, dest) {
    this.ctx = ctx; this.level = 0; this.heat = 0; this.bar = 0; this.at = null; this.plucks = new Map();
    this.out = ctx.createGain(); this.out.connect(dest);
    // 돌로 지은 방에서 울리는 듯한 잔향
    const rate = ctx.sampleRate, ir = ctx.createBuffer(1, rate * 1.1, rate);
    const d = ir.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const room = ctx.createConvolver(), wet = ctx.createGain(); room.buffer = ir; wet.gain.value = 0.22; room.connect(wet).connect(this.out);
    this.send = ctx.createGain(); this.send.connect(this.out); this.send.connect(room);
    // 음마다 만들지 않고 자리 다섯 개를 나눠 쓴다
    this.seats = [-0.5, -0.25, 0, 0.25, 0.5].map((v) => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(this.send); return p; });
    this.noise = ctx.createBuffer(1, rate / 2, rate);
    const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  }
  seat(pan) { return this.seats[Math.max(0, Math.min(4, Math.round(pan * 4) + 2))]; }
  // 뜯는 줄 소리 (Karplus-Strong)
  pluck(note, t, vol, pan = 0) {
    const ctx = this.ctx;
    if (!this.plucks.has(note)) {
      const rate = 24000, len = Math.floor(rate * 1.7), buf = ctx.createBuffer(1, len, rate), d = buf.getChannelData(0), P = rate / hz(note), N = Math.floor(P - 0.5), frac = P - 0.5 - N;
      let prev = 0; for (let i = 0; i <= N; i++) { prev = prev * 0.45 + (Math.random() * 2 - 1) * 0.55; d[i] = prev; }
      // 음정이 정확하도록 소수점 지연까지 보간한다
      const read = (i) => (i < 0 ? 0 : d[i]);
      for (let i = N + 1; i < len; i++) { const a = read(i - N) * (1 - frac) + read(i - N - 1) * frac, b = read(i - N - 1) * (1 - frac) + read(i - N - 2) * frac; d[i] = (a + b) * 0.4982; }
      for (let i = 0; i < 2400; i++) d[len - 1 - i] *= i / 2400;
      this.plucks.set(note, buf);
    }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.plucks.get(note); g.gain.value = vol;
    s.connect(g).connect(this.seat(pan)); s.start(t);
  }
  voice(type, note, t, dur, vol, { attack = 0.05, cut = 2400, vibrato = 0, detune = 0, pan = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + dur;
    o.type = type; o.frequency.value = hz(note); o.detune.value = detune; f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(vol * 0.75, t + attack, 0.25); g.gain.setTargetAtTime(0, end - 0.06, 0.06);
    if (vibrato && dur > 0.35) { const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = 5.2; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vibrato, t + 0.4); l.connect(a).connect(o.detune); l.start(t); l.stop(end + 0.4); }
    o.connect(f).connect(g).connect(this.seat(pan)); o.start(t); o.stop(end + 0.4);
  }
  drum(t, vol, from, to, dur, snap = 0) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.5); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.send); o.start(t); o.stop(t + dur);
    if (snap) this.shake(t, snap, 1900, 0.07);
  }
  shake(t, vol, freq, dur) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(this.send); s.start(t, Math.random() * 0.3, dur);
  }
  playBar(t, e) {
    const part = Math.floor(this.bar / 8) % FORM.length, [tune, lead] = FORM[part], b = this.bar % 8, [name, ...line] = tune[b], c = CHORD[name], full = e * 6, heat = this.heat;
    const vary = (v) => v * (0.88 + Math.random() * 0.24);
    // 류트
    const arp = b % 2 ? ARP2 : ARP;
    for (let i = 0; i < 6; i++) this.pluck(c[arp[i]] + 12, t + i * e + Math.random() * 0.008, vary(i % 3 ? 0.2 : 0.3), -0.3);
    // 받쳐 주는 현
    for (const [k, d] of [[2, -6], [3, 5], [4, 0]]) this.voice('sawtooth', c[k], t, full, 0.022 + heat * 0.006, { attack: 0.35, cut: 620 + heat * 260, detune: d, pan: k * 0.25 - 0.7 });
    // 가락
    for (let i = 0; i < 6; i++) if (lead && line[i]) {
      let n = 1; while (i + n < 6 && !line[i + n]) n++;
      const at = t + i * e, dur = e * n;
      if (lead === 'flute') {
        this.voice('triangle', line[i], at, dur, vary(0.13), { attack: 0.045, cut: 3000, vibrato: 14, pan: 0.2 }); this.voice('sine', line[i] + 12, at, dur, 0.022, { attack: 0.06, pan: 0.2 });
        if (n > 1 && Math.random() < 0.3) this.voice('triangle', line[i] + 2, at - 0.05, 0.06, 0.07, { attack: 0.01, cut: 3000, pan: 0.2 }); // 꾸밈음
      } else for (const d of [-5, 5]) this.voice('sawtooth', line[i] - 12, at, dur, vary(0.04), { attack: 0.07, cut: 1900, vibrato: 18, detune: d, pan: 0.3 });
    } else if (!lead && line[i] && i % 3 === 0) this.pluck(line[i], t + i * e, 0.2, 0.25);
    // 쉬는 동안에는 작은북을 가끔
    if (!heat) { if (part % 2) { this.drum(t, 0.16, 120, 70, 0.3); this.shake(t + 3 * e, 0.03, 5200, 0.09); } return; }
    // 전투
    const fill = b === 7;
    for (const [i, v] of fill ? [[0, 1], [2, 0.7], [3, 0.9], [4, 0.8], [5, 1]] : [[0, 1], [3, 0.8], [5, 0.45]]) this.drum(t + i * e, 0.42 * v, 135, 52, 0.36, 0.05 * v);
    for (const i of [2, 4]) this.drum(t + i * e, 0.13, 230, 150, 0.14, 0.09);
    for (let i = 0; i < 6; i++) this.shake(t + i * e, i % 3 ? 0.018 : 0.035, 6800, 0.05);
    for (const i of [0, 2, 3, 5]) this.voice('sawtooth', c[0] + (i === 5 ? 7 : 0), t + i * e, e * 0.85, 0.1, { attack: 0.015, cut: 480 });
    if (heat < 2) return;
    // 보스
    for (const d of [-8, 8]) { this.voice('sawtooth', c[2], t, e * 2.7, 0.055, { attack: 0.06, cut: 1000, detune: d, pan: d / 16 }); this.voice('sawtooth', c[2] + (b % 2 ? -2 : 7), t + 3 * e, e * 2.6, 0.045, { attack: 0.06, cut: 900, detune: d, pan: -d / 16 }); }
    this.drum(t, 0.5, 78, 34, 0.8, 0.06); this.drum(t + 3 * e, 0.34, 78, 38, 0.6);
  }
  // until까지의 마디를 미리 예약한다
  schedule(until) {
    if (this.at === null || this.at < this.ctx.currentTime) this.at = this.ctx.currentTime + 0.12;
    while (this.at < until) {
      this.heat = this.level; // 마디 첫머리에서만 분위기를 바꾼다
      const e = [0.24, 0.205, 0.195][this.heat];
      this.playBar(this.at, e);
      this.at += e * 6; this.bar++;
    }
  }
}

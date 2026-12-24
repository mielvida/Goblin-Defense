// 산의 모양과 구불구불한 길. three.js에 의존하지 않는 순수 계산이다.
import { TOWER_PADS, WALL_SPOTS } from './config.js';

const POINTS = [
  [-46, 42], [-32, 37], [-12, 33.5], [8, 32.5], [18, 30.5], [21.5, 26], [16, 22], [2, 20.3], [-13, 18.8],
  [-21, 15.5], [-20.5, 10], [-13, 7.4], [0, 6.2], [11, 4.6], [17, 1], [16, -4], [9, -6.6], [0, -7.4],
  [-8, -9], [-11.5, -12.5], [-8, -16], [-2.5, -17.6], [0, -20], [0, -26],
];
export const SUMMIT = 26;
export const GATE_Z = -23;
export const PLAIN_Y = -1.6;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), u), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}

function mountain(x, z) {
  const up = SUMMIT * clamp((35 - z) / 54, 0, 1);
  const back = 1 - smooth(-41, -70, z) ;
  const k = clamp((35 - z) / 54, 0, 1);
  const half = lerp(33, 17, k);
  return up * (1 - smooth(half, half + 26, Math.abs(x))) * back;
}

// 길을 0.25 간격으로 샘플링
const samples = [];
{
  const raw = [];
  for (let i = 0; i < POINTS.length - 1; i++) {
    const p0 = POINTS[Math.max(0, i - 1)], p1 = POINTS[i], p2 = POINTS[i + 1], p3 = POINTS[Math.min(POINTS.length - 1, i + 2)];
    for (let j = 0; j < 60; j++) {
      const t = j / 60, t2 = t * t, t3 = t2 * t;
      const f = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
      raw.push([f(0), f(1)]);
    }
  }
  let acc = 0, next = 0;
  for (let i = 1; i < raw.length; i++) {
    const [ax, az] = raw[i - 1], [bx, bz] = raw[i], d = Math.hypot(bx - ax, bz - az);
    while (next <= acc + d) {
      const t = d ? (next - acc) / d : 0;
      samples.push({ x: lerp(ax, bx, t), z: lerp(az, bz, t), y: 0 });
      next += 0.25;
    }
    acc += d;
  }
  let top = 0;
  for (const p of samples) p.y = top = Math.max(top, mountain(p.x, p.z));
  for (let pass = 0; pass < 6; pass++) {
    const ys = samples.map((p) => p.y);
    samples.forEach((p, i) => {
      let s = 0, n = 0;
      for (let k = -6; k <= 6; k++) { const y = ys[i + k]; if (y !== undefined) { s += y; n++; } }
      p.y = s / n;
    });
  }
}
export const PATH_LENGTH = (samples.length - 1) * 0.25;

export function pathAt(s, side = 0) {
  const f = clamp(s / 0.25, 0, samples.length - 1.001), i = Math.floor(f), t = f - i;
  const a = samples[i], b = samples[i + 1];
  const c = samples[Math.max(0, i - 3)], d = samples[Math.min(samples.length - 1, i + 4)];
  const dx = d.x - c.x, dz = d.z - c.z, l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l;
  return { x: lerp(a.x, b.x, t) - tz * side, y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) + tx * side, tx, tz };
}
export function nearestOnPath(x, z) {
  let best = Infinity, bi = 0;
  for (let i = 0; i < samples.length; i += 2) {
    const p = samples[i], d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  return { s: bi * 0.25, dist: Math.sqrt(best), y: samples[bi].y };
}

export const edgeFade = (x, z) => Math.max(smooth(56, 77, Math.abs(x)), smooth(72, 92, z), smooth(-60, -74, z));

function rawHeight(x, z) {
  const m = mountain(x, z), near = nearestOnPath(x, z);
  const crag = (noise(x * 0.16, z * 0.16) - 0.45) * 4.5 + (noise(x * 0.5 + 9, z * 0.5) - 0.5) * 1.5;
  const wild = m + crag * (0.25 + 0.75 * smooth(0, 8, m));
  let h = lerp(near.y, wild, smooth(2.6, 6, near.dist));
  for (const [px, pz] of TOWER_PADS) {
    const d = Math.hypot(px - x, pz - z);
    if (d < 4) h = lerp(mountain(px, pz) + 0.6, h, smooth(1.9, 3.8, d));
  }
  // 성이 앉을 자리를 평평하게
  const e = Math.max(Math.abs(x) - 16, Math.abs(z + 31) - 9);
  h = lerp(SUMMIT, h, smooth(0, 5, e));
  // 격자 끝은 평원 높이로 내려 이음매를 감춘다
  return lerp(h, PLAIN_Y - 0.3, edgeFade(x, z));
}

// 높이 격자를 한 번만 만들고 이후에는 보간해서 쓴다
export const GRID = { x0: -80, z0: -76, nx: 161, nz: 171, cell: 1 };
const heights = new Float32Array(GRID.nx * GRID.nz);
for (let j = 0; j < GRID.nz; j++) for (let i = 0; i < GRID.nx; i++) heights[j * GRID.nx + i] = rawHeight(GRID.x0 + i, GRID.z0 + j);

export function heightAt(x, z) {
  const fx = clamp(x - GRID.x0, 0, GRID.nx - 1.001), fz = clamp(z - GRID.z0, 0, GRID.nz - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * GRID.nx + i;
  return lerp(lerp(heights[k], heights[k + 1], u), lerp(heights[k + GRID.nx], heights[k + GRID.nx + 1], u), v);
}

export const GATE_S = nearestOnPath(0, GATE_Z + 1.2).s;
export const wallSpots = WALL_SPOTS.map(([x, z]) => { const s = nearestOnPath(x, z).s; return { s, ...pathAt(s) }; });
export const towerPads = TOWER_PADS.map(([x, z]) => ({ x, z, y: heightAt(x, z) }));

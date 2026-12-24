// 무대 배경: 땅과 길(픽셀 단위 셰이더), 강, 숲, 풀, 울타리, 등불, 마을
import * as THREE from 'three';
import * as K from './models.js';
import { heightAt, noise, nearestOnPath, pathAt, smooth, GRID, PLAIN_Y, GATE_S, riverX } from './terrain.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// ── 무늬 (이어 붙여도 티 나지 않게 직접 만든다) ──
function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 3; ch++) {
    const sum = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let cells = 4 << ch; cells <= 128; cells *= 2) {
      const g = Float32Array.from({ length: cells * cells }, Math.random), k = cells / size;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x * k, fy = y * k, ix = Math.floor(fx), iy = Math.floor(fy), u = smooth(0, 1, fx - ix), v = smooth(0, 1, fy - iy);
        const at = (i, j) => g[((j + cells) % cells) * cells + ((i + cells) % cells)];
        sum[y * size + x] += amp * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v);
      }
      total += amp; amp *= 0.55;
    }
    // 가운데로 몰린 값을 펴서 대비를 준다
    for (let i = 0; i < sum.length; i++) data[i * 4 + ch] = 255 * Math.max(0, Math.min(1, (sum[i] / total - 0.5) * 1.9 + 0.5));
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
// r = 돌의 밝기, g = 돌이 있는 곳
function pavingTexture(size = 512, rows = 7) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'), h = size / rows;
  g.fillStyle = 'rgb(70,0,0)'; g.fillRect(0, 0, size, size);
  for (let r = 0; r < rows; r++) {
    const n = 5 + (r % 3), cuts = Array.from({ length: n }, (_, i) => ((i + rand(-0.16, 0.16)) / n) * size + (r % 2) * h * 0.5);
    cuts.push(cuts[0] + size);
    for (let i = 0; i < n; i++) {
      const tone = rand(120, 225), w = cuts[i + 1] - cuts[i], pad = rand(4, 8);
      for (const ox of [-size, 0, size]) {
        const x = cuts[i] + ox + pad, y = r * h + pad * 0.8, sw = w - pad * 2, sh = h - pad * 1.6;
        const stone = (dx, dy, t, s) => { g.fillStyle = `rgb(${t},255,0)`; g.beginPath(); g.roundRect(x + dx, y + dy, sw - s, sh - s, 15); g.fill(); };
        stone(0, 0, tone * 0.62, 0); stone(0, 0, Math.min(255, tone * 1.14), 5); stone(3, 3, tone, 9);
      }
    }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

function groundMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPath; varying vec2 vPath; varying vec3 vW; varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPath = aPath; vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vPath; varying vec3 vW; varying vec3 vN;
      uniform sampler2D uNoise, uPave; uniform vec3 uCol[11];
      vec3 ground() {
        vec3 big = texture2D(uNoise, vW.xz * .009).rgb, mid = texture2D(uNoise, vW.xz * .045).rgb, fine = texture2D(uNoise, vW.xz * .21).rgb;
        // 풀밭: 아래는 푸르스름, 위로 갈수록 가을빛
        float high = smoothstep(0., 13., vW.y + (big.r - .5) * 11.);
        vec3 grass = mix(mix(uCol[0], uCol[1], smoothstep(.35, .7, mid.r)), mix(uCol[2], uCol[3], smoothstep(.3, .75, mid.g)), high);
        grass = mix(grass, uCol[4], smoothstep(.62, .8, mid.b) * .55);
        grass *= .74 + .5 * fine.b;
        // 절벽: 높이를 따라 쌓인 지층과 갈라진 틈
        float along = vW.x + vW.z * .6;
        float layer = texture2D(uNoise, vec2(along * .012, vW.y * .11)).g, chip = texture2D(uNoise, vec2(along * .07, vW.y * .16)).b;
        vec3 rock = mix(uCol[5], uCol[6], smoothstep(.3, .7, layer)) * (.66 + .62 * chip);
        rock = mix(rock, uCol[4] * .8, smoothstep(.62, .78, mid.r) * .35);
        float steep = 1. - normalize(vN).y;
        vec3 col = mix(grass, rock, smoothstep(.17, .27, steep + (fine.g - .5) * .13));
        // 길: 흙길 위에 닳은 포석, 바퀴 자국, 흐트러진 가장자리
        float d = abs(vPath.y), edge = 2.75 + (fine.g - .5) * .55;
        vec3 dirt = mix(uCol[7], uCol[8], mid.g) * (.8 + .4 * fine.b);
        vec2 pave = texture2D(uPave, vec2(vPath.x, vPath.y) / 7.7).rg;
        float worn = smoothstep(.2, .46, texture2D(uNoise, vec2(vPath.x * .021, vPath.y * .05)).r);
        vec3 stone = mix(uCol[9], uCol[10], pave.r) * (.86 + .28 * fine.r);
        vec3 road = mix(dirt, stone, pave.g * worn * .92);
        road *= mix(.8, 1., smoothstep(.0, .42, abs(d - 1.15))) ;
        road *= mix(1., .8, smoothstep(1.9, 2.8, d));
        col = mix(col, dirt * .72, (1. - smoothstep(edge, edge + 1.1, d)) * .85);
        col = mix(col, road, 1. - smoothstep(edge - .14, edge + .06, d));
        // 성 앞마당
        float yard = (1. - smoothstep(14.5, 16., abs(vW.x))) * (1. - smoothstep(-23.4, -22.6, vW.z)) * smoothstep(-41., -39., vW.z);
        vec2 yp = texture2D(uPave, vW.xz / 9.).rg;
        col = mix(col, mix(dirt, mix(uCol[9], uCol[10], yp.r), yp.g), yard);
        // 물가의 젖은 모래
        float bank = abs(vW.x - (66. + sin(vW.z * .045) * 7. + sin(vW.z * .021 + 1.) * 5.));
        return mix(col, uCol[8] * .8, (1. - smoothstep(7., 9.5, bank + (fine.g - .5) * 2.5)) * .8);
      }`).replace('#include <color_fragment>', 'diffuseColor.rgb = ground();');
  };
  return m;
}

export class Scenery {
  constructor(scene) {
    this.scene = scene; this.time = { value: 0 };
    this.nature = []; // 탑을 세우면 그 자리의 것들을 치운다
    this.noise = noiseTexture();
    this.ground(); this.river(); this.plants(); this.roadside(); this.village();
  }
  ground() {
    const { x0, z0, nx, nz } = GRID, pos = [], path = [], idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i, z = z0 + j, near = nearestOnPath(x, z), a = pathAt(near.s), dx = x - a.x, dz = z - a.z;
      pos.push(x, heightAt(x, z), z);
      // 길을 따라간 거리와 길 가운데에서 벗어난 거리. 이 값이 매끄럽게 이어져 길 가장자리도 매끄럽다.
      path.push(near.s + dx * a.tx + dz * a.tz, Math.sign(dz * a.tx - dx * a.tz || 1) * near.dist);
      if (i < nx - 1 && j < nz - 1) { const k = j * nx + i; if ((i + j) % 2) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); else idx.push(k, k + nx, k + nx + 1, k, k + nx + 1, k + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPath', new THREE.Float32BufferAttribute(path, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const cols = ['#6f7a35', '#8b8a3c', '#c08a33', '#d9a544', '#a8592c', '#5f4a4c', '#a98672', '#a57b50', '#c79c68', '#8d7f78', '#e2d3bd'].map((v) => new THREE.Color(v));
    const mat = groundMaterial({ uNoise: { value: this.noise }, uPave: { value: pavingTexture() }, uCol: { value: cols } });
    const land = new THREE.Mesh(g, mat); land.receiveShadow = land.castShadow = true; this.scene.add(land);
    const pg = new THREE.PlaneGeometry(1600, 1600, 1, 1).rotateX(-Math.PI / 2);
    pg.setAttribute('aPath', new THREE.Float32BufferAttribute([-99, 99, -99, 99, -99, 99, -99, 99], 2));
    const plain = new THREE.Mesh(pg, mat); plain.position.y = PLAIN_Y; plain.receiveShadow = true; this.scene.add(plain);
  }
  river() {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= 90; i++) {
      const z = -190 + i * 4, x = riverX(z), w = 5.6 + Math.sin(z * 0.09) * 0.8;
      pos.push(x - w, -1.05, z, x + w, -1.05, z); uv.push(-1, z, 1, z);
      if (i < 90) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ color: '#4f9aa6' });
    m.onBeforeCompile = (s) => {
      s.uniforms.uNoise = { value: this.noise }; s.uniforms.uTime = this.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; varying vec2 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aUv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vR; uniform sampler2D uNoise; uniform float uTime;').replace('#include <color_fragment>', `
        float a = texture2D(uNoise, vec2(vR.x * .22, vR.y * .02 - uTime * .035)).g, b = texture2D(uNoise, vec2(vR.x * .3 + .4, vR.y * .035 - uTime * .06)).b;
        diffuseColor.rgb = mix(vec3(.05, .24, .3), vec3(.2, .5, .53), a);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.1, .85, .62), smoothstep(.66, .86, a * .5 + b * .5) * .55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .95, .85), smoothstep(.8, 1., abs(vR.x) + (b - .5) * .3) * .55);`);
    };
    const water = new THREE.Mesh(g, m); water.receiveShadow = true; this.scene.add(water);
  }

  // 같은 모양을 한꺼번에 그리는 묶음. list: [x, y, z, 크기, 돌림, 색, 기울임x, 기울임z]
  instances(geo, list, { material = K.solid, shadow = true, keep = false } = {}) {
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, list.length)); m.castShadow = shadow; m.receiveShadow = shadow;
    if (!list.length) m.count = 0;
    list.forEach(([x, y, z, s, ry, color, rx = 0, rz = 0], k) => {
      const sc = Array.isArray(s) ? s : [s, s, s];
      m.setMatrixAt(k, m4.compose(p3.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s3.set(...sc)));
      m.setColorAt(k, c.set(color || '#ffffff'));
      if (!keep) this.nature.push({ m, k, x, z });
    });
    this.scene.add(m);
    return m;
  }
  plants() {
    const W = '#ffffff', trunk = '#5a3a28';
    const pine = K.merge([[K.cyl(0.17, 0.27, 1.3, 6), trunk, [0, 0.5, 0]], [K.cone(1.45, 1.7, 8), '#c4ccc8', [0, 1.65, 0], [0.04, 0, 0]], [K.cone(1.2, 1.6, 8), '#dfe5e1', [0.04, 2.5, 0], [0, 0.4, 0.05]], [K.cone(0.9, 1.4, 7), '#f1f4f2', [0, 3.3, 0], [0, 0.8, 0]], [K.cone(0.56, 1.3, 6), W, [0, 4.1, 0]]]);
    const oak = K.merge([[K.cyl(0.18, 0.34, 1.7, 6), trunk, [0, 0.7, 0]], [K.cyl(0.08, 0.13, 1, 5), trunk, [0.4, 1.5, 0], [0, 0, -0.8]], [K.ball(1.15), '#d9d0cc', [0, 2.1, 0]], [K.ball(1), '#f2ece8', [0.75, 2.35, 0.25]], [K.ball(0.95), '#e6deda', [-0.75, 2.4, -0.1]], [K.ball(0.95), W, [0.05, 3, 0.05]], [K.ball(0.6), W, [-0.35, 2.6, 0.75]]]);
    const birch = K.merge([[K.cyl(0.1, 0.16, 3, 6), '#e9dfd2', [0, 1.4, 0]], [K.box(0.2, 0.09, 0.2), '#4a3a34', [0, 1, 0.03]], [K.box(0.2, 0.07, 0.2), '#4a3a34', [0, 1.7, 0.03]], [K.ball(0.8), '#eee6de', [0.1, 2.9, 0], [0, 0, 0], [0.9, 1.2, 0.9]], [K.ball(0.62), W, [-0.1, 3.8, 0], [0, 0, 0], [0.9, 1.25, 0.9]], [K.ball(0.45), '#e2d8d0', [0.55, 2.4, 0.2]]]);
    const rock = K.merge([[K.ball(0.95, 0), '#a28a7c', [0, 0.3, 0], [0.4, 0.3, 0], [1.25, 0.85, 1]], [K.ball(0.55, 0), '#8b7369', [0.95, 0.12, 0.4]], [K.ball(0.4, 0), '#b39c8c', [-0.75, 0.1, 0.55]]]);
    const crag = K.merge([[K.ball(1.1, 0), '#8f776c', [0, 0, 0], [0.5, 0.2, 0.1], [1.5, 1, 0.8]], [K.ball(0.85, 0), '#7a655f', [1.1, -0.35, 0.1], [0.1, 0.9, 0.4], [1.1, 1, 0.8]], [K.ball(0.7, 0), '#a08878', [-0.9, 0.3, 0.15], [0.7, 0.3, 0.2], [1.1, 0.9, 0.9]]]);
    const bush = K.merge([[K.ball(0.6), '#e6deda', [0, 0.3, 0], [0, 0, 0], [1.2, 0.8, 1]], [K.ball(0.45), W, [0.5, 0.35, 0.2]], [K.ball(0.4), '#d6cec8', [-0.5, 0.25, 0.1]]]);
    const tuft = K.merge([[-0.14, 0.3], [0.02, -0.1], [0.16, -0.35], [0.05, 0.5]].map(([x, r], i) => [K.cone(0.075, 0.75 + (i % 2) * 0.25, 3), i % 2 ? W : '#dcd4bc', [x, 0.33, (i % 2) * 0.12], [r * 0.5, i, r]]));
    const flower = K.merge([[K.cyl(0.03, 0.03, 0.55, 3), '#5f7a35', [0, 0.25, 0]], [K.ball(0.16, 0), W, [0, 0.58, 0]], [K.cyl(0.03, 0.03, 0.4, 3), '#5f7a35', [0.28, 0.18, 0.1]], [K.ball(0.13, 0), W, [0.28, 0.42, 0.1]]]);

    const free = (x, z, gap) => nearestOnPath(x, z).dist > gap && !(Math.abs(x) < 20 && z < -17 && z > -45) && !(z > 60 && z < 80 && x < -20 && x > -66) && Math.abs(x - riverX(z)) > 8 && !(x < -52 && x > -84 && z > -22 && z < 26);
    const slope = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    const gather = (n, test, make, box = [-92, 92, -58, 94]) => {
      const out = [];
      for (let t = 0; out.length < n && t < n * 25; t++) { const x = rand(box[0], box[1]), z = rand(box[2], box[3]); if (test(x, z)) out.push(make(x, z)); }
      return out;
    };
    // 숲은 무리 지어 자라고, 산길 사이에는 드문드문
    const forest = (x, z) => (Math.abs(x) < 34 - z * 0.05 + 8 && z < 60 ? Math.random() < 0.22 : noise(x * 0.06 + 40, z * 0.06) > 0.4) && free(x, z, 4.3) && slope(x, z) < 1.25;
    const tree = (colors, lo, hi) => (x, z) => { const s = rand(lo, hi) * (nearestOnPath(x, z - 3).dist < 3.8 ? 0.5 : 1); return [x, heightAt(x, z) - 0.15, z, [s, s * rand(0.88, 1.2), s], rand(0, 6), pickOne(colors), rand(-0.04, 0.04), rand(-0.04, 0.04)]; };
    this.instances(pine, gather(330, forest, tree(['#3f7a5f', '#4d8a62', '#336a58', '#5c8f55'], 0.8, 1.5)));
    this.instances(oak, gather(230, forest, tree(['#e0662c', '#ee9430', '#c9452e', '#f0bb44'], 0.75, 1.3)));
    this.instances(birch, gather(90, forest, tree(['#f3c545', '#f0a838', '#e9d06a'], 0.85, 1.25)));
    this.instances(rock, gather(150, (x, z) => free(x, z, 3.7), (x, z) => [x, heightAt(x, z) - 0.1, z, rand(0.3, 1.05), rand(0, 6), pickOne(['#ffffff', '#e8dcd4', '#d8ccc8'])]));
    // 절벽에서 튀어나온 바위
    this.instances(crag, gather(260, (x, z) => slope(x, z) > 0.85 && free(x, z, 3.7), (x, z) => [x, heightAt(x, z) - 0.25, z, rand(0.55, 1.25), Math.atan2(heightAt(x - 1, z) - heightAt(x + 1, z), heightAt(x, z - 1) - heightAt(x, z + 1)), pickOne(['#ffffff', '#efe2da', '#dccfc8'])], [-46, 46, -22, 56]));
    const low = (x, z) => free(x, z, 3.2) && slope(x, z) < 0.8;
    this.fine = []; // 느린 기기에서 먼저 감추는 잔풀
    this.instances(bush, gather(240, (x, z) => free(x, z, 3.7) && noise(x * 0.12, z * 0.12) > 0.45, (x, z) => [x, heightAt(x, z) - 0.05, z, rand(0.5, 1), rand(0, 6), pickOne(['#7f8f3c', '#a08a35', '#c96a2e', '#5f7f45'])]), { shadow: false });
    this.fine.push(this.instances(tuft, gather(2600, low, (x, z) => [x, heightAt(x, z), z, rand(0.7, 1.5), rand(0, 6), pickOne(['#c9a746', '#e0bb55', '#a99a40', '#8b9440'])], [-60, 60, -20, 76]), { shadow: false }));
    this.fine.push(this.instances(flower, gather(420, (x, z) => low(x, z) && noise(x * 0.14 + 9, z * 0.14) > 0.52, (x, z) => [x, heightAt(x, z), z, rand(0.8, 1.4), rand(0, 6), pickOne(['#fff3d6', '#f0705a', '#b58be0', '#ffd84a'])], [-55, 55, -20, 72]), { shadow: false }));
    // 평원 너머의 먼 숲
    const far = [];
    for (let i = 0; i < 900; i++) { const a = rand(0, 6.283), r = rand(100, 240), x = Math.cos(a) * r, z = Math.sin(a) * r - 10; if ((Math.abs(x) > 94 || z < -72 || z > 108) && noise(x * 0.025 + 7, z * 0.025) > 0.42 && Math.abs(x - riverX(z)) > 10) { const s = rand(1.2, 2.4); far.push([x, PLAIN_Y - 0.2, z, s, rand(0, 6), pickOne(['#3f7a5f', '#336a58', '#c9762e', '#d9a03a'])]); } }
    this.instances(K.merge([[K.cone(1.3, 2.4, 6), '#dfe5e1', [0, 1.6, 0]], [K.cone(0.9, 2, 6), W, [0, 2.9, 0]]]), far, { shadow: false, keep: true });
  }
  roadside() {
    // 경계석
    const curb = K.merge([[K.box(0.9, 0.5, 0.5), '#ffffff', [0, 0.14, 0], [0.06, 0.05, 0.04]], [K.box(0.74, 0.12, 0.38), '#fff8ee', [0, 0.42, 0], [0.03, 0.05, 0.06]]]);
    const stones = [];
    for (const side of [-1, 1]) for (let s = 6; s < GATE_S - 3; s += rand(0.95, 1.2)) {
      if (Math.random() < 0.1) continue;
      const p = pathAt(s, side * rand(2.85, 3)); if (nearestOnPath(p.x, p.z).dist < 2.6) continue;
      stones.push([p.x, heightAt(p.x, p.z), p.z, [rand(0.8, 1.12), rand(0.75, 1.3), rand(0.85, 1.2)], Math.atan2(-p.tz, p.tx) + rand(-0.14, 0.14), pickOne(['#cfc0ae', '#b9a998', '#a89a8e', '#dccdb8']), 0, rand(-0.07, 0.07)]);
    }
    this.instances(curb, stones, { keep: true });
    // 비탈 아래쪽 나무 울타리
    const posts = [], rails = [];
    let last = null;
    for (let s = 20; s < GATE_S - 12; s += 2.1) {
      const a = pathAt(s, 6), b = pathAt(s, -6), side = heightAt(a.x, a.z) < heightAt(b.x, b.z) ? 3.45 : -3.45, p = pathAt(s, side);
      if (noise(s * 0.05, 3.3) < 0.47 || nearestOnPath(p.x, p.z).dist < 3.2) { last = null; continue; }
      const now = { x: p.x, y: heightAt(p.x, p.z), z: p.z, side };
      posts.push([now.x, now.y, now.z, [1, rand(0.92, 1.1), 1], rand(0, 3), pickOne(['#8a5a34', '#7a4d2b', '#96663c']), rand(-0.06, 0.06), rand(-0.06, 0.06)]);
      if (last && last.side === side) {
        const dx = now.x - last.x, dy = now.y - last.y, dz = now.z - last.z, len = Math.hypot(dx, dy, dz);
        for (const h of [0.5, 0.98]) rails.push([(now.x + last.x) / 2, (now.y + last.y) / 2 + h, (now.z + last.z) / 2, [1, 1, len], Math.atan2(dx, dz), '#a06f42', -Math.asin(dy / len) + rand(-0.03, 0.03), 0]);
      }
      last = now;
    }
    this.instances(K.merge([[K.cyl(0.12, 0.15, 1.7, 5), '#ffffff', [0, 0.5, 0]], [K.cone(0.14, 0.2, 5), '#fff3dc', [0, 1.44, 0]]]), posts);
    this.instances(K.merge([[K.box(0.1, 0.17, 1.08), '#ffffff']]), rails);
    // 등불
    const lamps = [];
    for (let s = 34; s < GATE_S - 8; s += 25) { const side = Math.round(s / 25) % 2 ? 3.7 : -3.7, p = pathAt(s, side); lamps.push([p.x, heightAt(p.x, p.z), p.z, 1.25, Math.atan2(-Math.sign(side) * -p.tz, -Math.sign(side) * p.tx), '#ffffff']); }
    this.instances(K.merge([[K.cyl(0.1, 0.15, 2.9, 5), '#5b3820', [0, 1.3, 0]], [K.box(0.11, 0.11, 0.95), '#5b3820', [0, 2.65, 0.35]], [K.cone(0.33, 0.24, 4), '#2b2730', [0, 2.52, 0.7], [0, 0.78, 0]], [K.box(0.36, 0.07, 0.36), '#2b2730', [0, 1.93, 0.7]]]), lamps);
    this.instances(K.merge([[K.box(0.3, 0.44, 0.3), '#ffd98a', [0, 2.18, 0.7]]]), lamps, { material: K.glow, shadow: false });
    this.instances(K.merge([[K.ball(0.95, 2), '#ff9a3c', [0, 2.18, 0.7]]]), lamps, { material: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }), shadow: false });
  }
  village() {
    // 산기슭 왼쪽의 밭과 마을
    const parts = [], fields = [];
    for (const [x, z, w, d, ry, col] of [[-66, 16, 13, 9, 0.2, '#e3bb4e'], [-78, 6, 11, 12, 0.2, '#a9a03e'], [-74, 22, 9, 8, 0.1, '#b8743a']]) {
      const n = Math.floor(w / 1.1);
      for (let i = 0; i < n; i++) { const o = (i / (n - 1) - 0.5) * w, px = x + Math.cos(ry) * o, pz = z - Math.sin(ry) * o; fields.push([px, heightAt(px, pz) + 0.05, pz, [0.62, rand(0.75, 1), d], ry, col]); }
    }
    this.instances(K.merge([[K.cyl(0.5, 0.72, 0.7, 5), '#ffffff', [0, 0.2, 0], [Math.PI / 2, 0, 0], [1, 1.43, 1]]]), fields, { keep: true });
    const house = (x, z, ry, s, roof) => {
      const y = heightAt(x, z) - 0.2, C = Math.cos(ry), S = Math.sin(ry), at = (a, b, d) => [x + (a * C + d * S) * s, y + b * s, z + (-a * S + d * C) * s], r = [0, ry, 0], k = [s, s, s];
      parts.push([K.box(4, 2.6, 3), '#ead9c0', at(0, 1.3, 0), r, k], [K.box(4.1, 0.6, 3.1), '#9a8a7c', at(0, 0.2, 0), r, k], [K.box(0.8, 1.5, 0.12), '#5b3820', at(0.8, 0.9, 1.53), r, k], [K.box(0.75, 0.7, 0.12), '#ffcf6b', at(-0.9, 1.5, 1.53), r, k],
        [new THREE.CylinderGeometry(2.35, 2.35, 4.6, 3), roof, at(0, 3.1, 0), [0, ry + Math.PI / 2, Math.PI / 2, 'YXZ'], [s * 0.72, s, s * 0.95]], [K.box(0.55, 1.5, 0.55), '#8f7f76', at(-1.2, 4, -0.5), r, k]);
      for (const a of [-1.95, 0, 1.95]) parts.push([K.box(0.16, 2.6, 0.12), '#6e4529', at(a, 1.3, 1.52), r, k]);
    };
    house(-62, 3, 0.5, 1, '#b04a30'); house(-69, -5, 0.2, 1.15, '#a8432f'); house(-60, -9, 0.9, 0.9, '#8d5a38'); house(-77, -12, 0.4, 1, '#b8562f');
    // 풍차
    const [mx, mz] = [-57, 14], my = heightAt(mx, mz);
    parts.push([K.cyl(1.35, 2.1, 6.4, 8), '#e6d6c0', [mx, my + 3, mz]], [K.cyl(2.15, 2.3, 0.8, 8), '#9a8a7c', [mx, my + 0.2, mz]], [K.cone(1.75, 1.9, 8), '#8e3a2b', [mx, my + 7.1, mz]], [K.box(0.9, 1.6, 0.2), '#5b3820', [mx + 0.5, my + 1.2, mz + 1.85], [0, 0.25, 0]], [K.box(0.6, 0.7, 0.2), '#ffcf6b', [mx + 0.4, my + 4, mz + 1.6], [0, 0.25, 0]]);
    this.scene.add(K.mesh(parts));
    const sail = [[K.cyl(0.22, 0.22, 0.8, 6), '#5b3820', [0, 0, -0.2], [Math.PI / 2, 0, 0]]];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; sail.push([K.box(0.14, 4.4, 0.12), '#5b3820', [-Math.sin(a) * 2.1, Math.cos(a) * 2.1, 0], [0, 0, a]], [K.box(0.95, 3.3, 0.05), '#fff1dd', [-Math.sin(a) * 2.55 + Math.cos(a) * 0.45, Math.cos(a) * 2.55 + Math.sin(a) * 0.45, 0], [0, 0, a]]); }
    this.sails = K.mesh(sail); this.sails.position.set(mx + 0.45, my + 5.9, mz + 2); this.sails.rotation.y = 0.25; this.scene.add(this.sails);
  }
  clear(p, r) {
    for (const n of this.nature) if (!n.gone && Math.hypot(n.x - p.x, n.z - p.z) < r) { n.gone = new THREE.Matrix4(); n.m.getMatrixAt(n.k, n.gone); n.m.setMatrixAt(n.k, ZERO); n.m.instanceMatrix.needsUpdate = true; }
  }
  restore() { for (const n of this.nature) if (n.gone) { n.m.setMatrixAt(n.k, n.gone); n.gone = null; n.m.instanceMatrix.needsUpdate = true; } }
  update(dt, t, calm) { this.time.value = calm ? 0 : t; if (!calm) this.sails.rotation.z -= dt * 0.55; }
}

// three.js 렌더링. Game의 상태를 읽기만 한다.
import * as THREE from 'three';
import { baseRange, CHAPTERS, chapterOf, ROLL } from './config.js';
import { heightAt, noise, pathAt, smooth, SUMMIT, GATE_Z } from './terrain.js';
import { HERO_POS } from './game.js';
import * as K from './models.js';
import { Scenery } from './scenery.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), s1 = new THREE.Vector3(), c1 = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const rand = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOG = '#e9b48f';

// 장마다 바뀌는 하늘빛: 해, 하늘 반사광, 안개, 하늘 색조, 밝기, 등불
const MOODS = Object.fromEntries(Object.entries({
  sunset: ['#ffd9a0', 3.1, '#bfe0ee', 1.5, '#e9b48f', '#ffffff', 1.12, 0.2],
  dusk:   ['#ffb184', 2.4, '#b9a6dc', 1.5, '#b77f86', '#c08a9c', 1.1, 0.34],
  night:  ['#9dbcff', 1.75, '#6f8fd6', 1.55, '#34466e', '#2f4576', 1.28, 0.6],
  dawn:   ['#ffd0c0', 2.6, '#c9d6f2', 1.6, '#dcb7bd', '#d9c3dc', 1.12, 0.26],
  day:    ['#fff1d6', 3.3, '#cfeaf5', 1.7, '#cfdcd8', '#cfe6ee', 1.05, 0.12],
}).map(([k, [sun, power, hemi, fill, fog, sky, exposure, lamp]]) => [k, { sun: new THREE.Color(sun), hemi: new THREE.Color(hemi), fog: new THREE.Color(fog), sky: new THREE.Color(sky), power, fill, exposure, lamp }]));

// 이 점들이 모두 화면에 들어오도록 카메라 거리를 맞춘다
const VIEW = { dir: [0.1, 0.52, 1], fov: 34, look: [0, 16, 10], fit: [[-32, 10, 34], [33, 5, 47], [-34, 2, 54], [0, 56, -34], [7, 58.5, -32], [-15, 46, -23], [15, 46, -23], [0, 0, 55]] };

export class View {
  constructor(canvas, game) {
    this.game = game;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(FOG, 100, 330);
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 900);
    this.shake = 0;
    this.quality = 2;
    this.meshes = new Map();
    this.dying = [];
    this.tinted = []; // 하늘빛을 따라가는 재질
    this.stuck = [];
    this.lights();
    this.sky();
    this.scenery = new Scenery(this.scene);
    this.castle();
    this.camp();
    this.pools();
    this.zoom = 1; this.panX = this.panY = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // ── 무대 ──
  lights() {
    this.hemi = new THREE.HemisphereLight('#bfe0ee', '#a0694a', 1.5); this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#ffd9a0', 3.1);
    sun.position.set(-78, 92, 72); sun.target.position.set(0, 12, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(3072, 3072);
    Object.assign(sun.shadow.camera, { left: -74, right: 74, top: 62, bottom: -62, near: 10, far: 260 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.12;
    this.scene.add(sun, sun.target); this.sun = sun;
  }
  sky() {
    const g = new THREE.SphereGeometry(600, 24, 16), p = g.attributes.position, col = [];
    const low = new THREE.Color(FOG), mid = new THREE.Color('#f3cf9f'), top = new THREE.Color('#3f8c9c');
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 600;
      c1.copy(low).lerp(mid, smooth(-0.02, 0.07, h)).lerp(top, smooth(0.05, 0.5, h));
      col.push(c1.r, c1.g, c1.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false })); this.scene.add(dome); this.tinted.push(dome.material);
    const halo = document.createElement('canvas'); halo.width = halo.height = 128;
    const hc = halo.getContext('2d'), hg = hc.createRadialGradient(64, 64, 6, 64, 64, 64); hg.addColorStop(0, '#fff2cfcc'); hg.addColorStop(0.35, '#ffdca055'); hg.addColorStop(1, '#ffd08a00'); hc.fillStyle = hg; hc.fillRect(0, 0, 128, 128);
    const shine = new THREE.Mesh(new THREE.PlaneGeometry(230, 230), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(halo), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    shine.position.set(-105, 62, -419); this.scene.add(shine);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(17, 32), new THREE.MeshBasicMaterial({ color: '#fff0c9', fog: false, toneMapped: false }));
    sun.position.set(-105, 62, -420); this.scene.add(sun);
    // 멀리 겹친 산맥
    for (const [z, color, h, seed] of [[-330, '#c99c8f', 95, 3], [-240, '#a87f80', 66, 11], [-165, '#7f6670', 38, 23]]) {
      const s = new THREE.Shape(); s.moveTo(-460, -80);
      for (let x = -460; x <= 460; x += 11) s.lineTo(x, h * (0.25 + noise(x * 0.018 + seed, seed) * 0.7 + noise(x * 0.07, seed) * 0.22) - 26);
      s.lineTo(460, -80);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }));
      this.tinted.push(m.material);
      m.position.z = z; this.scene.add(m);
    }
    this.clouds = Array.from({ length: 7 }, (_, i) => {
      const parts = Array.from({ length: 5 }, (_, j) => [K.ball(5 - Math.abs(j - 2) * 1.2), '#fff1e0', [(j - 2) * 5, Math.abs(j - 2) * -0.6, 0], [0, 0, 0], [1, 0.45, 0.6]]);
      const c = new THREE.Mesh(K.merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissive: '#7a5548' }));
      c.position.set(-150 + i * 48, 50 + (i * 17) % 32, -110 - (i * 29) % 60); this.scene.add(c);
      return c;
    });
  }
  castle() {
    const c = K.makeCastle(); c.position.y = SUMMIT; this.scene.add(c);
    this.flags = [[0, 21.5, GATE_Z - 11], [14, 14.8, GATE_Z], [-14, 14.8, GATE_Z], [7, 24.4, GATE_Z - 9]].map(([x, y, z]) => {
      const pole = K.mesh([[K.cyl(0.08, 0.08, 3.4, 5), '#4a3020', [0, 1, 0]]]); pole.position.set(x, SUMMIT + y, z);
      const f = K.makeFlag(); f.position.y = 2; pole.add(f); this.scene.add(pole);
      return f;
    });
    this.hero = K.makeArcher('#d2293a'); this.hero.scale.setScalar(1.7);
    this.hero.position.set(HERO_POS.x, SUMMIT + 8.7, HERO_POS.z); this.scene.add(this.hero);
    this.guards = [-10, -6.5, 6.5, 10].map((x) => { const a = K.makeArcher('#2f5d73'); a.position.set(x, SUMMIT + 6.3, GATE_Z); this.scene.add(a); return a; });
    this.barriers = new Map(); this.towers = new Map();
    const hintGeo = K.merge([[K.cone(0.55, 0.7, 4), '#ffc93c', [0, 0.35, 0]], [K.box(0.36, 0.6, 0.36), '#e8a91f', [0, -0.25, 0]]]);
    this.range = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.range.visible = false; this.scene.add(this.range);
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.12, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d2293a', transparent: true, opacity: 0.9, depthTest: false }));
    // 지금 강화할 수 있는 건물 위에 도는 금빛 화살촉
    this.hints = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(hintGeo, K.solid); m.visible = false; this.scene.add(m); return m; });
    this.ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.82 });
    this.reticle.renderOrder = 5; this.reticle.visible = false; this.scene.add(this.reticle);
  }
  camp() {
    // 산기슭의 고블린 야영지
    const tents = [];
    for (const [x, z, s, c] of [[-45, 69, 1.4, '#7c4a32'], [-36, 67, 1.1, '#8f5b36'], [-55, 54, 1.2, '#6d3f34'], [-27, 63, 1, '#7c4a32'], [-60, 76, 1.2, '#8f5b36']]) {
      const y = heightAt(x, z);
      tents.push([K.cone(3 * s, 4.4 * s, 5), c, [x, y + 2 * s, z], [0, x, 0]], [K.cyl(0.08, 0.08, 6 * s, 4), '#3b2b2b', [x, y + 3 * s, z]], [K.box(1.2 * s, 2 * s, 0.1), '#241616', [x, y + 0.9 * s, z + 2.2 * s], [-0.45, 0, 0]]);
    }
    for (const [x, z] of [[-38, 52.5], [-36, 60.5]]) { const y = heightAt(x, z); tents.push([K.cyl(0.2, 0.28, 5, 5), '#4a3020', [x, y + 2.5, z]], [K.ball(0.7), '#eadfcb', [x, y + 5.3, z]], [K.box(1.8, 2, 0.1), '#6b8f2c', [x, y + 3.7, z + 0.2]]); }
    this.scene.add(K.mesh(tents));
    this.fires = [[-41, 63.5], [-31, 60.5]].map(([x, z]) => new THREE.Vector3(x, heightAt(x, z) + 0.3, z));
    this.fires.push(new THREE.Vector3(-3.4, SUMMIT + 7.4, GATE_Z + 2.7), new THREE.Vector3(3.4, SUMMIT + 7.4, GATE_Z + 2.7));
  }
  pools() {
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO); m.setColorAt(0, c1.set('#fff')); this.scene.add(m); return m; };
    const shaft = K.merge([[K.box(0.13, 0.13, 2.2), '#fff3d6'], [K.cone(0.2, 0.55, 4), '#4d5666', [0, 0, 1.3], [Math.PI / 2, 0, 0]], [K.box(0.5, 0.06, 0.5), '#d2293a', [0, 0, -1]], [K.box(0.06, 0.5, 0.5), '#d2293a', [0, 0, -1]]]);
    this.arrowMesh = inst(shaft, K.solid, 320);
    this.trailMesh = inst(K.box(0.12, 0.12, 1).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 320);
    this.bitMesh = inst(K.box(1, 1, 1), new THREE.MeshBasicMaterial(), 700);
    this.bits = []; 
    const bar = new THREE.PlaneGeometry(1, 1), bm = (o) => new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false, toneMapped: false, ...o });
    this.rockMesh = inst(K.merge([[K.ball(0.85, 0), '#8b8089']]), K.solid, 40);
    this.zapMesh = inst(K.box(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ toneMapped: false }), 260);
    this.zaps = [];
    this.barBack = inst(bar, bm({ color: '#241822' }), 90); this.barBack.renderOrder = 8;
    this.barFill = inst(bar.clone().translate(0.5, 0, 0), bm({}), 90); this.barFill.renderOrder = 9;
    this.leafTimer = 0; this.fireTimer = 0;
  }

  // ── 카메라 ──
  frame() {
    const V = VIEW, cam = new THREE.PerspectiveCamera(V.fov, this.aspect, 1, 900);
    if (this.aspect < 0.8) cam.fov = V.fov + 12;
    cam.updateProjectionMatrix();
    // 세로 화면은 위아래가 남으므로 더 내려다보아 굽이 사이를 벌린다
    const dir = new THREE.Vector3(...V.dir); if (this.aspect < 0.8) dir.y = 0.85; dir.normalize();
    const look = new THREE.Vector3(...V.look);
    const portrait = this.aspect < 0.8;
    const top = portrait ? 1 - 156 / this.height : this.height < 500 ? 0.8 : 0.99, bottom = -1 + (2 * (this.width <= 600 ? 146 : this.height < 500 ? 84 : 98)) / this.height; // 아래 선반이 차지하는 높이
    let lo = 30, hi = 420;
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2;
      // 위아래 여백이 균형을 이루도록 초점도 함께 옮긴다
      let minY, maxY, maxX;
      const at = look.clone();
      for (let k = 0; k < 5; k++) {
        cam.position.copy(at).addScaledVector(dir, d); cam.lookAt(at); cam.updateMatrixWorld();
        minY = 9; maxY = -9; maxX = 0;
        for (const p of V.fit) { v1.set(...p).project(cam); minY = Math.min(minY, v1.y); maxY = Math.max(maxY, v1.y); maxX = Math.max(maxX, Math.abs(v1.x)); }
        const off = maxY - top; // 성을 위쪽에 맞추고 남는 자리는 아래로
        at.addScaledVector(v2.set(0, 1, 0).applyQuaternion(cam.quaternion), off * d * Math.tan((cam.fov * Math.PI) / 360));
      }
      if (maxX > (portrait ? 1.06 : 0.97) || maxY - minY > top - bottom) lo = d; else hi = d;
      cam.userData.dist = d;
    }
    return { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, dist: cam.userData.dist };
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h; this.boost = this.aspect < 0.8 ? 1.2 : 1; // 세로 화면은 산이 멀어지므로 고블린을 조금 더 키운다
    this.width = w; this.height = h;
    this.home = this.frame(); this.clampPan();
  }
  moveCamera(dt, t, intro) {
    const c = this.camera, { pos, quat, fov, dist } = this.home;
    c.position.copy(pos); c.quaternion.copy(quat); c.fov = fov;
    if (intro && !calm) { c.position.x += Math.sin(t * 0.22) * 5; c.position.y += Math.sin(t * 0.17) * 1.5; }
    if (this.shake > 0 && !calm) { this.shake = Math.max(0, this.shake - dt * 1.8); const a = this.shake * 0.9; c.position.x += rand(-a, a); c.position.y += rand(-a, a); }
    this.scene.fog.near = dist + 32; this.scene.fog.far = dist + 165;
    c.aspect = this.aspect; c.setViewOffset(this.width, this.height, this.panX, this.panY, this.width / this.zoom, this.height / this.zoom); c.updateMatrixWorld();
  }
  project(p, lift = 0) {
    v1.set(p.x, p.y + lift, p.z).project(this.camera);
    return { x: (v1.x * 0.5 + 0.5) * this.width, y: (-v1.y * 0.5 + 0.5) * this.height };
  }
  // 건물의 바닥 위치와 높이
  anchor(b) {
    if (b.kind === 'hero') return { x: HERO_POS.x, y: SUMMIT + 8.7, z: HERO_POS.z, h: 3 };
    if (b.kind === 'gate') return { x: 0, y: SUMMIT, z: GATE_Z + 2, h: 6 };
    return { ...b.pos, h: b.kind === 'wall' ? 3.6 : 9.1 + b.level * 0.85 };
  }
  // 누른 곳에 서 있는 건물
  pickBuilding(sx, sy, slack = 8) {
    let best = null, bd = Infinity;
    for (const b of [this.game.hero, ...this.game.towers, ...this.game.walls, this.game.gate]) {
      const a = this.anchor(b), lo = this.project(a), hi = this.project(a, a.h);
      const len = Math.max(12, Math.hypot(hi.x - lo.x, hi.y - lo.y)), k = Math.max(0, Math.min(1, ((sx - lo.x) * (hi.x - lo.x) + (sy - lo.y) * (hi.y - lo.y)) / len ** 2));
      const d = Math.hypot(lo.x + (hi.x - lo.x) * k - sx, lo.y + (hi.y - lo.y) * k - sy), r = len * (b.kind === 'tower' ? 0.3 : 0.6) + slack;
      if (d < r && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  // 놓기 전 미리보기. site가 없으면 숨긴다.
  showGhost(what, site) {
    if (this.ghost && this.ghost.what !== what) { this.scene.remove(this.ghost.obj); this.ghost = null; }
    if (!what) return;
    if (!this.ghost) {
      const obj = what === 'wall' ? K.makeWall(0) : K.makeTower(what, 0);
      obj.traverse((o) => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = false; } });
      this.scene.add(obj); this.ghost = { what, obj };
    }
    const o = this.ghost.obj; o.visible = !!site;
    if (!site) { this.showRange(null); return; }
    o.position.set(site.pos.x, site.pos.y, site.pos.z);
    if (what === 'wall') o.rotation.y = Math.atan2(site.pos.tx, site.pos.tz);
    this.ghostMat.color.set(site.why ? '#ff6a55' : '#ffffff'); this.ghostMat.emissive.set(site.why ? '#7a0f0f' : '#3a3a1a');
    this.showRange(what === 'wall' ? null : site.pos, what === 'wall' ? 0 : baseRange(what), site.why);
  }
  // ── 확대와 이동 (화면을 잘라 보는 방식이라 조준 계산은 그대로 맞는다) ──
  zoomAt(sx, sy, factor) {
    const z = Math.max(1, Math.min(3, this.zoom * factor)), k = 1 / this.zoom - 1 / z;
    this.panX += sx * k; this.panY += sy * k; this.zoom = z; this.clampPan();
  }
  panBy(dx, dy) { this.panX -= dx / this.zoom; this.panY -= dy / this.zoom; this.clampPan(); }
  clampPan() {
    const f = 1 - 1 / this.zoom;
    this.panX = Math.max(0, Math.min(this.width * f, this.panX)); this.panY = Math.max(0, Math.min(this.height * f, this.panY));
  }
  // 화면 좌표 → 조준점. 고블린 근처를 가리키면 그 고블린을 잡는다.
  pick(sx, sy, snap = 30) {
    let best = null, bd = snap;
    for (const g of this.game.goblins) {
      const p = this.project(g.pos, g.def.size * 1.2), q = this.project(g.pos, g.def.size * 2.4);
      const d = Math.hypot(p.x - sx, p.y - sy) - Math.abs(p.y - q.y) * 0.6;
      if (!g.dead && d < bd) { bd = d; best = g; }
    }
    if (best) return { goblin: best, x: best.pos.x, y: best.pos.y, z: best.pos.z };
    const o = this.camera.position, d = v2.set((sx / this.width) * 2 - 1, 1 - (sy / this.height) * 2, 0.5).unproject(this.camera).sub(o).normalize();
    for (let t = 20; t < 560; t += 0.6) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (Math.abs(x) < 92 && z > -44 && z < 108 && y <= heightAt(x, z)) return { goblin: null, x, y: heightAt(x, z), z };
    }
    return null;
  }

  // ── 효과 ──
  burst(p, n, colors, { speed = 6, size = 0.35, life = 0.6, up = 5, gravity = 16 } = {}) {
    for (let i = 0; i < n && this.bits.length < 700; i++) this.bits.push({ x: p.x + rand(-0.4, 0.4), y: p.y + rand(0, 0.8), z: p.z + rand(-0.4, 0.4),
      vx: rand(-speed, speed), vy: rand(0.2, 1) * up, vz: rand(-speed, speed), life, max: life * rand(0.7, 1.2), size: size * rand(0.6, 1.3), color: colors[i % colors.length], gravity, spin: rand(-6, 6) });
  }
  onEvent(e) {
    const at = (p, y) => ({ x: p.x, y: p.y + y, z: p.z });
    if (e.type === 'hit') {
      const o = this.meshes.get(e.goblin.id); if (o) o.userData.punch = 1;
      this.burst(at(e.goblin.pos, e.goblin.def.size * 1.3), e.blocked ? 3 : 5, e.blocked ? ['#fff3d6', '#c4ccd8'] : ['#b5e04a', '#5fae35'], { speed: 4, size: 0.26, life: 0.4 });
    } else if (e.type === 'die') {
      const o = this.meshes.get(e.goblin.id);
      if (o) { this.meshes.delete(e.goblin.id); this.dying.push({ o, t: 0, vx: rand(-3, 3), vz: rand(2, 6), spin: rand(4, 8), size: e.goblin.def.size }); }
      this.burst(at(e.goblin.pos, 1), e.goblin.def.boss ? 40 : 12, ['#5fae35', '#8fcf4a', '#ffc93c'], { size: 0.4 * e.goblin.def.size, speed: 5 * e.goblin.def.size });
      if (e.goblin.def.boss) this.shake = 0.8;
    } else if (e.type === 'heal') {
      for (const o of e.targets.slice(0, 6)) this.burst(at(o.pos, o.def.size * 1.6), 2, ['#8dff9a', '#d8ffe0'], { speed: 1.2, size: 0.32, life: 0.6, up: 5, gravity: -3 });
    } else if (e.type === 'boom') {
      this.burst(at(e.pos, 1), 46, ['#ff7a1a', '#ffc93c', '#5a4650', '#fff3d6'], { speed: 11, size: 0.8, life: 0.75, up: 11 }); this.shake = Math.max(this.shake, 0.6);
    } else if (e.type === 'crumble') {
      this.burst(at(e.pos, 1.5), 40, ['#8f847c', '#a89a8c', '#776c68', '#c79c6a'], { speed: 9, size: 0.85, life: 0.9, up: 11 }); this.shake = Math.max(this.shake, 0.4);
    } else if (e.type === 'splash') {
      if (e.kind === 'rock') { this.burst(at(e.pos, 0.6), 26, ['#9a8f98', '#cda873', '#8c7468'], { speed: e.radius * 2.2, size: 0.55, life: 0.7, up: 10 }); this.shake = Math.max(this.shake, 0.12); }
      else this.burst(at(e.pos, 1), 9, ['#bfeaf7', '#ffffff', '#86e0fb'], { speed: 4, size: 0.36, life: 0.55, up: 5, gravity: 8 });
    } else if (e.type === 'zap') {
      this.zaps.push({ life: 0.24, points: e.points });
      for (const p of e.points.slice(1)) this.burst(p, 5, ['#b9a2ff', '#ffffff', '#ffd84a'], { speed: 5, size: 0.28, life: 0.35 });
    } else if (e.type === 'miss' ) {
      this.burst(e.arrow.to, 3, ['#cda873', '#e3c592'], { speed: 2.5, size: 0.24, life: 0.4 });
      if (this.stuck.length > 70) this.stuck.shift();
      const a = e.arrow; this.stuck.push({ p: new THREE.Vector3(a.to.x, a.to.y + 0.5, a.to.z), dir: new THREE.Vector3(a.to.x - a.from.x, a.to.y - a.from.y - 8, a.to.z - a.from.z).normalize(), life: 3 });
    } else if (e.type === 'broken') {
      const p = e.target.kind === 'gate' ? { x: 0, y: SUMMIT + 2, z: GATE_Z + 2 } : at(e.target.pos, 1);
      this.burst(p, 60, ['#8a5a34', '#5b3820', '#a89d94'], { speed: 9, size: 0.75, life: 1.1, up: 12 }); this.shake = 1.1;
    } else if (e.type === 'upgrade') {
      const a = this.anchor(e.target); this.burst(at(a, a.h * 0.6), 22, ['#ffc93c', '#fff3d6'], { speed: 4.5, size: 0.4, up: 9 });
      this.pop = { target: e.target, t: 0 };
    } else if (e.type === 'sold') {
      this.burst(at(e.target.pos, 2), 30, ['#8a5a34', '#b3a698', '#cda873'], { speed: 6, size: 0.6, life: 0.9, up: 7 });
    } else if (e.type === 'build' || e.type === 'repair') {
      if (e.target.kind === 'tower') this.scenery.clear(e.target.pos, 3.2);
      const p = e.target.kind === 'gate' ? { x: 0, y: SUMMIT + 1, z: GATE_Z + 3 } : at(e.target.pos, 1.4);
      this.burst(p, 20, ['#fff3d6', '#ffc93c', '#cda873'], { speed: 5, size: 0.42, up: 8 });
      this.pop = { target: e.target, t: 0 };
    } else if (e.type === 'shoot') {
      if (e.kind === 'cauldron') { // 불길이 범위 끝까지 퍼진다
        const r = this.game.rangeOf(e.tower), p = e.tower.pos;
        for (let i = 0; i < 12 && this.bits.length < 640; i++) { const a = rand(0, 6.283), v = rand(0.5, 1.15) * r; this.bits.push({ x: p.x, y: p.y + 7.6, z: p.z, vx: Math.cos(a) * v, vy: rand(1, 4), vz: Math.sin(a) * v, life: 0.85, max: 0.85, size: rand(0.5, 1), color: ['#ff7a1a', '#ffc93c', '#ff5533'][i % 3], gravity: 15, spin: 5 }); }
      }
      const o = e.kind === 'hero' ? this.hero : this.towers.get(e.tower)?.obj.userData.head;
      if (o) { o.getWorldPosition(v1); o.rotation.y = Math.atan2(e.to.x - v1.x, e.to.z - v1.z); o.userData.kick = 1; }
    }
  }
  // 장이 바뀌면 하늘과 햇빛이 천천히 따라간다
  drawMood(dt) {
    const name = CHAPTERS[chapterOf(this.game.wave || 1)][1], M = MOODS[name];
    const n = (this.mood ??= { ...M, sun: M.sun.clone(), hemi: M.hemi.clone(), fog: M.fog.clone(), sky: M.sky.clone(), base: this.tinted.map((m) => m.color.clone()) }), k = Math.min(1, dt * 0.7);
    for (const c of ['sun', 'hemi', 'fog', 'sky']) n[c].lerp(M[c], k);
    for (const v of ['power', 'fill', 'exposure', 'lamp']) n[v] += (M[v] - n[v]) * k;
    this.sun.color.copy(n.sun); this.sun.intensity = n.power; this.hemi.color.copy(n.hemi); this.hemi.intensity = n.fill;
    this.scene.fog.color.copy(n.fog); this.renderer.toneMappingExposure = n.exposure; this.scenery.lampGlow.opacity = n.lamp / 4;
    this.tinted.forEach((m, i) => m.color.copy(n.base[i]).multiply(n.sky).lerp(n.fog, i ? 0.35 : 0)); // 먼 산은 안개에 묻힌다
  }
  syncBuildings(dt) {
    const g = this.game;
    for (const b of [g.gate, ...g.walls]) {
      const cur = this.barriers.get(b);
      if (cur?.level !== b.level) {
        if (cur) { this.scene.remove(cur.obj); cur.obj.geometry.dispose(); this.barriers.delete(b); }
        if (b.level >= 0) {
          const obj = b.kind === 'gate' ? K.makeGate(b.level) : K.makeWall(b.level);
          if (b.kind === 'gate') obj.position.set(0, SUMMIT, GATE_Z + 1.5); else { obj.position.set(b.pos.x, b.pos.y - 0.15, b.pos.z); obj.rotation.y = Math.atan2(b.pos.tx, b.pos.tz); }
          this.scene.add(obj); this.barriers.set(b, { obj, level: b.level, y: obj.position.y });
        }
      }
      const c = this.barriers.get(b);
      if (c) {
        const hit = b.lastHit !== undefined && g.time - b.lastHit < 0.12;
        c.obj.position.y = c.y + (hit ? rand(-0.07, 0.07) : 0);
        c.obj.rotation.z = hit ? rand(-0.02, 0.02) : 0;
        c.obj.visible = b.hp > 0;
      }
    }
    for (const [b, c] of this.barriers) if (b.kind === 'wall' && !g.walls.includes(b)) { this.scene.remove(c.obj); c.obj.geometry.dispose(); this.barriers.delete(b); }
    for (const [t, c] of this.towers) if (!g.towers.includes(t)) { this.scene.remove(c.obj); c.obj.traverse((o) => o.geometry?.dispose()); this.towers.delete(t); }
    g.towers.forEach((t) => {
      const cur = this.towers.get(t), key = t.type + t.level;
      if (cur?.key !== key) {
        if (cur) { this.scene.remove(cur.obj); cur.obj.traverse((o) => o.geometry?.dispose()); }
        { const obj = K.makeTower(t.type, t.level); obj.position.set(t.pos.x, t.pos.y, t.pos.z); obj.userData.head.rotation.y = 0.4; this.scene.add(obj); this.towers.set(t, { obj, key }); }
      }
    });
    if (this.pop) {
      const o = (this.towers.get(this.pop.target) || this.barriers.get(this.pop.target))?.obj;
      this.pop.t += dt * 3.2;
      const k = Math.min(1, this.pop.t), s = 1 + Math.sin(k * Math.PI) * 0.16 * (1 - k * 0.4);
      if (o) o.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      if (k === 1) { if (o) o.scale.setScalar(1); this.pop = null; }
    }
  }
  // 지형을 따라 휘는 사거리 원
  showRange(pos, r, bad) {
    this.range.visible = !!pos;
    if (!pos) return;
    this.range.material.color.set(bad ? '#ff6a55' : '#fff3d6');
    const p = [], idx = [], n = 80;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; for (const k of [r - 0.4, r]) { const x = pos.x + Math.cos(a) * k, z = pos.z + Math.sin(a) * k; p.push(x, heightAt(x, z) + 0.45, z); } if (i < n) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }
    this.range.geometry.dispose();
    const g = (this.range.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  }
  // 바위가 굴러갈 길을 띠로 보여 준다. 아래로 갈수록 옅어진다
  showRun(s) {
    if (!this.run) {
      const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < 80; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(81 * 6), 3)); g.setIndex(idx);
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 81 }, (_, i) => [0, 1].flatMap(() => [1, 0.1, 0.03, 0.7 * (1 - i / 95)])).flat(), 4));
      this.run = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false })); this.run.frustumCulled = false; this.run.renderOrder = 5; this.scene.add(this.run);
    }
    this.run.visible = s !== null;
    if (s === null || Math.abs(s - (this.runAt ?? -9)) < 0.3) return;
    this.runAt = s; const p = this.run.geometry.attributes.position;
    for (let i = 0; i <= 80; i++) { const at = Math.max(0, s - (i / 80) * ROLL.length); for (const k of [0, 1]) { const a = pathAt(at, k ? 1.9 : -1.9); p.setXYZ(i * 2 + k, a.x, a.y + 0.45, a.z); } }
    p.needsUpdate = true;
  }
  drawBoulders(dt) {
    this.boulders ??= new Map();
    for (const b of this.game.boulders) {
      let o = this.boulders.get(b);
      if (!o) { o = K.mesh([[K.ball(ROLL.radius, 1), '#6a5f66'], [K.ball(ROLL.radius * 0.72, 0), '#877a7c', [0.95, 0.8, 0.7]], [K.ball(ROLL.radius * 0.66, 0), '#6f7f3c', [-1.1, 0.7, 0.8]]]); this.scene.add(o); this.boulders.set(b, o); }
      const p = b.pos; o.position.set(p.x, p.y + ROLL.radius * 0.9 + Math.abs(Math.sin(b.s * 0.32)) * 0.5, p.z);
      o.rotateOnWorldAxis(v1.set(-p.tz, 0, p.tx).normalize(), (b.speed * dt) / ROLL.radius);
      if (dt && Math.random() < dt * 45) this.burst({ x: p.x, y: p.y + 0.4, z: p.z }, 2, ['#c79c6a', '#a5774b', '#8f847c'], { speed: 3.5, size: 0.6, life: 0.6, up: 5 });
      this.shake = Math.max(this.shake, 0.1);
    }
    for (const [b, o] of this.boulders) if (!this.game.boulders.includes(b)) { this.scene.remove(o); o.geometry.dispose(); this.boulders.delete(b); }
  }
  showReticle(p, r = 1, color = '#d2293a') {
    this.reticle.material.color.set(color);
    this.reticle.visible = !!p;
    if (p) { this.reticle.position.set(p.x, p.y + 0.35, p.z); this.reticle.scale.setScalar(r); }
  }

  // ── 프레임 ──
  // 초당 38프레임을 못 채우면 화질을 한 단계씩 낮춘다
  adapt(dt) {
    if (this.quality === 0 || this.lockQuality) return;
    this.pace = (this.pace ?? 0.016) * 0.97 + dt * 0.03;
    if ((this.settle = (this.settle ?? 0) + 1) < 150 || this.pace < 1 / 38) return;
    this.quality--; this.settle = 0; this.pace = 0.016;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality ? 1.4 : 1));
    this.renderer.setSize(this.width, this.height, false);
    for (const m of this.scenery.fine) m.visible = false;
    if (!this.quality) this.renderer.shadowMap.autoUpdate = false; // 그림자는 세 프레임에 한 번
  }
  render(dt, simDt, t, intro) {
    this.adapt(dt);
    if (!this.quality && (this.tick = (this.tick ?? 0) + 1) % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.moveCamera(dt, t, intro);
    this.drawMood(dt);
    this.syncBuildings(dt);
    this.drawGoblins(simDt);
    this.drawArrows(simDt);
    this.drawBoulders(simDt);
    this.drawBits(simDt || dt * 0.5);
    this.ambient(dt, t);
    this.renderer.render(this.scene, this.camera);
  }
  drawGoblins(dt) {
    let bars = 0;
    const quat = this.camera.quaternion, right = v2.set(1, 0, 0).applyQuaternion(quat).clone();
    for (const g of this.game.goblins) {
      if (g.dead) continue;
      let o = this.meshes.get(g.id);
      if (!o) { o = K.makeGoblin(g.type); o.userData.punch = 0; o.rotation.y = Math.atan2(g.pos.tx, g.pos.tz); this.scene.add(o); this.meshes.set(g.id, o); }
      const u = o.userData, size = g.def.size * this.boost;
      if (g.slow > 0 !== !!u.icy) { u.icy = g.slow > 0; for (const m of u.pose.children) m.material = u.icy ? K.frozen : K.solid; }
      if (g.stun > 0 && Math.random() < dt * 12) this.burst({ x: g.pos.x, y: g.pos.y + size * 2.4, z: g.pos.z }, 1, ['#ffd84a', '#ffffff'], { speed: 2.5, size: 0.3, life: 0.35, up: 2 });
      g.phase += (g.stun > 0 ? 0 : dt * (g.pace ?? 1)) * (g.state === 'attack' ? 7 : (g.speed * 2.1) / size);
      const w = Math.sin(g.phase);
      o.position.set(g.pos.x, g.pos.y, g.pos.z);
      let turn = Math.atan2(g.pos.tx, g.pos.tz) - o.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      o.rotation.y += turn * Math.min(1, dt * 9);
      u.punch = Math.max(0, u.punch - dt * 6);
      o.scale.set(size * (1 + u.punch * 0.2), size * (1 - u.punch * 0.16), size * (1 + u.punch * 0.2));
      if (g.state === 'attack') { u.arm.rotation.x = -1.4 + w * 1.1; u.legL.rotation.x = u.legR.rotation.x = 0; u.pose.rotation.x = 0.12 + w * 0.08; u.pose.position.y = 0; }
      else { u.legL.rotation.x = w * 0.85; u.legR.rotation.x = -w * 0.85; u.arm.rotation.x = -0.5 - w * 0.5; u.pose.position.y = Math.abs(Math.cos(g.phase)) * 0.16; u.pose.rotation.set(0.1, 0, w * 0.08); }
      if (g.type === 'bomber') u.arm.visible = false;
      if (g.type === 'wolf' && g.state !== 'attack') { u.arm.rotation.x = -0.15; u.pose.position.y *= 2; u.pose.rotation.set(w * 0.09, 0, 0); }
      if (g.type === 'shaman' && g.state !== 'attack') u.arm.rotation.x = -0.2 + w * 0.15;
      if (g.burn > 0 && Math.random() < dt * 14) this.burst({ x: g.pos.x, y: g.pos.y + size, z: g.pos.z }, 1, ['#ff7a1a', '#ffc93c'], { speed: 0.8, up: 5, gravity: -4, size: 0.4, life: 0.5 });
      if (g.hp < g.max && bars < 90) {
        const W = 1.9 * Math.sqrt(size) * (g.def.boss ? 1.5 : 1), H = g.def.boss ? 0.5 : 0.34, k = Math.max(0, g.hp / g.max), y = g.pos.y + size * ({ bomber: 4.1, wolf: 3.4, shaman: 3.5, iron: 3.4, lord: 3.4 }[g.type] || 2.9);
        this.barBack.setMatrixAt(bars, m4.compose(v1.set(g.pos.x, y, g.pos.z), quat, s1.set(W + 0.16, H + 0.16, 1)));
        this.barFill.setMatrixAt(bars, m4.compose(v1.set(g.pos.x, y, g.pos.z).addScaledVector(right, -W / 2), quat, s1.set(W * k, H, 1)));
        this.barFill.setColorAt(bars++, c1.set(g.burn > 0 ? '#ff9a2e' : '#f0483e'));
      }
    }
    for (const b of [...this.game.walls, this.game.gate]) {
      if (b.hp >= b.max || b.hp <= 0 || bars >= 90) continue;
      const p = this.anchor(b), W = 5, H = 0.55;
      this.barBack.setMatrixAt(bars, m4.compose(v1.set(p.x, p.y + p.h + 0.8, p.z), quat, s1.set(W + 0.24, H + 0.24, 1)));
      this.barFill.setMatrixAt(bars, m4.compose(v1.set(p.x, p.y + p.h + 0.8, p.z).addScaledVector(right, -W / 2), quat, s1.set((W * b.hp) / b.max, H, 1)));
      this.barFill.setColorAt(bars++, c1.set('#7cc4d1'));
    }
    for (const m of [this.barBack, this.barFill]) { m.count = bars; m.instanceMatrix.needsUpdate = true; }
    this.barFill.instanceColor.needsUpdate = true;
    this.dying = this.dying.filter((d) => {
      d.t += dt; const o = d.o;
      o.position.x += d.vx * dt; o.position.z += d.vz * dt; o.position.y += (7 - d.t * 24) * dt;
      o.rotation.x -= d.spin * dt; o.scale.setScalar(d.size * Math.max(0.01, 1 - (d.t / 0.75) ** 3));
      if (d.t < 0.75) return true;
      this.scene.remove(o); return false;
    });
  }
  drawArrows(dt) {
    let n = 0, k = 0, rocks = 0;
    const at = (a, t, out) => out.set(a.from.x + (a.to.x - a.from.x) * t, a.from.y + (a.to.y - a.from.y) * t + a.arc * 4 * t * (1 - t), a.from.z + (a.to.z - a.from.z) * t);
    for (const a of this.game.arrows) {
      if (n >= 240) break;
      at(a, a.t, v1); at(a, Math.min(1, a.t) + 0.02, v2).sub(v1).normalize();
      q1.setFromUnitVectors(FWD, v2);
      const s = a.kind === 'bolt' ? 1.55 : 1.05;
      if (a.kind === 'rock') {
        if (rocks < 40) this.rockMesh.setMatrixAt(rocks++, m4.compose(v1, q1.setFromAxisAngle(s1.set(0.7, 0.2, 0.68), a.t * 9), s1.setScalar(1)));
        if (a.burn && Math.random() < dt * 40) this.burst(v1, 1, ['#ff7a1a', '#ffc93c'], { speed: 1, up: 1, gravity: 2, size: 0.6, life: 0.45 });
        continue;
      }
      this.arrowMesh.setMatrixAt(n, m4.compose(v1, q1, s1.setScalar(s)));
      this.trailMesh.setMatrixAt(k, m4.compose(v1, q1, s1.set(s, s, a.burn ? 5.5 : 4)));
      this.trailMesh.setColorAt(k++, c1.set(a.burn ? '#ff8a1f' : a.kind === 'ice' ? '#7fe0ff' : a.kind === 'bolt' ? '#a9d8e6' : '#fff3d6'));
      if (a.burn && Math.random() < dt * 25) this.burst(v1, 1, ['#ff7a1a', '#ffc93c'], { speed: 0.8, up: 1, gravity: 2, size: 0.3, life: 0.35 });
      n++;
    }
    this.stuck = this.stuck.filter((s) => (s.life -= dt) > 0);
    for (const s of this.stuck) this.arrowMesh.setMatrixAt(n++, m4.compose(s.p, q1.setFromUnitVectors(FWD, s.dir), s1.setScalar(Math.min(1, s.life))));
    this.rockMesh.count = rocks; this.rockMesh.instanceMatrix.needsUpdate = true;
    let z = 0;
    this.zaps = this.zaps.filter((b) => (b.life -= dt) > 0);
    for (const b of this.zaps) for (let i = 1; i < b.points.length; i++) {
      const p = b.points[i - 1], q = b.points[i], from = v1.set(p.x, p.y, p.z), parts = 5;
      for (let j = 1; j <= parts && z < 260; j++) {
        const f = j / parts, w = j < parts ? 0.7 : 0;
        v2.set(p.x + (q.x - p.x) * f + rand(-w, w), p.y + (q.y - p.y) * f + rand(-w, w), p.z + (q.z - p.z) * f + rand(-w, w)).sub(from);
        const len = v2.length(), t = 0.32 * (b.life / 0.24) / Math.sqrt(i);
        this.zapMesh.setMatrixAt(z, m4.compose(from, q1.setFromUnitVectors(FWD, v2.divideScalar(len || 1)), s1.set(t, t, len)));
        this.zapMesh.setColorAt(z++, c1.set(j % 2 ? '#ffffff' : '#c3a8ff'));
        from.addScaledVector(v2, len);
      }
    }
    this.zapMesh.count = z; this.zapMesh.instanceMatrix.needsUpdate = true; this.zapMesh.instanceColor.needsUpdate = true;
    this.arrowMesh.count = n; this.trailMesh.count = k;
    this.arrowMesh.instanceMatrix.needsUpdate = this.trailMesh.instanceMatrix.needsUpdate = true;
    this.trailMesh.instanceColor.needsUpdate = true;
  }
  drawBits(dt) {
    let n = 0;
    this.bits = this.bits.filter((b) => {
      b.life -= dt; if (b.life <= 0) return false;
      b.vy -= b.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const s = b.size * Math.min(1, (b.life / b.max) * 1.6);
      this.bitMesh.setMatrixAt(n, m4.compose(v1.set(b.x, b.y, b.z), q1.setFromAxisAngle(s1.set(0.6, 0.6, 0.53), b.life * b.spin), s1.setScalar(s)));
      this.bitMesh.setColorAt(n++, c1.set(b.color));
      return true;
    });
    this.bitMesh.count = n; this.bitMesh.instanceMatrix.needsUpdate = true; this.bitMesh.instanceColor.needsUpdate = true;
  }
  ambient(dt, t) {
    this.scenery.update(dt, t, calm);
    for (const f of this.flags) {
      const p = f.geometry.attributes.position, b = f.userData.base;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(x * 2.2 - t * 5) * 0.2 * x * 0.6); p.setY(i, b[i * 3 + 1] - x * 0.06); }
      p.needsUpdate = true;
    }
    for (const c of this.clouds) { c.position.x += dt * 1.4; if (c.position.x > 190) c.position.x = -190; }
    if ((this.fireTimer += dt) > 0.07) { this.fireTimer = 0; for (const f of this.fires) this.burst(f, 1, ['#ff7a1a', '#ffc93c', '#ff5533'], { speed: 0.5, up: 4.5, gravity: -2, size: 0.65, life: 0.7 }); }
    if (!calm && (this.leafTimer += dt) > 0.25) { this.leafTimer = 0; this.bits.push({ x: rand(-55, 30), y: rand(20, 45), z: rand(-10, 45), vx: rand(3, 6), vy: -1, vz: rand(-1, 1), life: 7, max: 7, size: 0.38, color: ['#d9602b', '#e58a2e', '#c23f2c'][Math.floor(rand(0, 3))], gravity: 0.35, spin: 3 }); }
    // 공세 사이에만, 살 수 있는 강화가 있는 건물 위에 표시
    const g = this.game, ups = g.phase !== 'ready' ? [] : [g.hero, ...g.towers, ...g.walls, g.gate].filter((b) => { return g.canImprove(b); });
    this.hints.forEach((m, i) => {
      const b = ups[i]; m.visible = !!b;
      if (b) { const p = this.anchor(b); m.position.set(p.x, p.y + p.h + 1.6 + Math.sin(t * 2.6 + i) * 0.3, p.z); m.rotation.y = t * 1.6; }
    });
    for (const o of [this.hero, ...[...this.towers.values()].map((x) => x.obj.userData.head)]) { const k = (o.userData.kick = Math.max(0, (o.userData.kick || 0) - dt * 6)); o.rotation.x = -k * 0.18; }
  }
  reset(game) {
    this.game = game;
    for (const o of this.meshes.values()) this.scene.remove(o);
    for (const d of this.dying) this.scene.remove(d.o);
    for (const b of [...this.barriers.values(), ...this.towers.values()]) this.scene.remove(b.obj);
    this.meshes.clear(); this.barriers.clear(); this.towers.clear(); this.dying = []; this.stuck = []; this.bits = []; this.zaps = []; this.pop = null;
    this.showRange(null); this.showReticle(null); this.showGhost(null); this.showRun(null);
    this.scenery.restore();
  }
}

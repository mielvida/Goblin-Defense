// 도형을 합쳐 만든 로우폴리 모델들. 외부 에셋은 쓰지 않는다.
import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
export const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const frozen = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: '#8fd8ff', emissive: '#1d4a66' });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
export const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
// 변이 앞을 보는 사각뿔. 돌린 다음에 누르면 마름모로 틀어지므로 모양 자체를 미리 돌려 둔다.
export const pyramid = (r, h) => new THREE.ConeGeometry(r, h, 4).rotateY(Math.PI / 4);
export const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

// parts: [geometry, color, [x,y,z], [rx,ry,rz], [sx,sy,sz]]
export function merge(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(M.compose(V.set(...p), Q.setFromEuler(E.set(r[0], r[1], r[2], r[3] || 'XYZ')), S.set(...s)));
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    c.set(color);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
export function mesh(parts, material = solid) {
  const m = new THREE.Mesh(merge(parts), material);
  m.castShadow = m.receiveShadow = material === solid;
  return m;
}

// ── 고블린 (+z를 바라본다) ──
const LOOK = {
  grunt:  { skin: '#5fae35', dark: '#3f7d22', cloth: '#6b3f24' },
  runner: { skin: '#93c63a', dark: '#648f22', cloth: '#c23a2b' },
  shield: { skin: '#4d9a3a', dark: '#336b28', cloth: '#4a4e5c' },
  bomber: { skin: '#6fb83c', dark: '#467f25', cloth: '#5d3377' },
  ogre:   { skin: '#6f8f5a', dark: '#4b6540', cloth: '#51352a' },
  king:   { skin: '#4f9a2c', dark: '#33691a', cloth: '#8e1f34' },
  wolf:   { skin: '#7fae3a', dark: '#4c4650', cloth: '#7d4a2a' },
  shaman: { skin: '#5aa58a', dark: '#33695a', cloth: '#4b3a86' },
  iron:   { skin: '#5a8a3a', dark: '#4a505e', cloth: '#59616f' },
  lord:   { skin: '#4a4552', dark: '#2f2b38', cloth: '#a8321f' },
};
const goblinGeo = {};
function goblinParts(type) {
  if (goblinGeo[type]) return goblinGeo[type];
  const L = LOOK[type], big = type === 'ogre' || type === 'king' || type === 'lord', hw = big ? 0.8 : 1;
  let body = [
    [cyl(0.36, 0.52, 0.85, 7), L.cloth, [0, 0.95, 0]],
    [cyl(0.54, 0.54, 0.13, 7), '#2b1a14', [0, 0.78, 0]],
    [ball(0.58), L.skin, [0, 1.72, 0.06], [0, 0, 0], [1.12 * hw, 0.88 * hw, hw]],
    [cone(0.2, 0.95, 4), L.skin, [0.92 * hw, 1.84, 0], [0, 0, -1.3], [1, 1, 0.45]],
    [cone(0.2, 0.95, 4), L.skin, [-0.92 * hw, 1.84, 0], [0, 0, 1.3], [1, 1, 0.45]],
    [cone(0.13, 0.42, 5), L.dark, [0, 1.65, 0.72 * hw], [1.75, 0, 0]],
    [ball(0.13, 0), '#ffe04a', [0.24 * hw, 1.84, 0.5 * hw]],
    [ball(0.13, 0), '#ffe04a', [-0.24 * hw, 1.84, 0.5 * hw]],
    [box(0.42, 0.07, 0.1), '#2a120f', [0, 1.43, 0.5 * hw]],
    [cone(0.06, 0.2, 4), '#fff3d6', [0.14, 1.5, 0.55 * hw]],
    [cone(0.06, 0.2, 4), '#fff3d6', [-0.14, 1.5, 0.55 * hw]],
  ];
  const arm = [[cyl(0.11, 0.13, 0.62, 5), L.skin, [0, -0.26, 0]]];
  const club = (k, c = '#7a4a2a') => arm.push([cyl(0.19 * k, 0.08, 1.15 * k, 6), c, [0, -0.52, 0.48 * k], [Math.PI / 2, 0, 0]]);
  const blade = (l) => arm.push([box(0.07, 0.2, l), '#dfe4ea', [0, -0.55, 0.2 + l / 2]], [box(0.1, 0.32, 0.1), '#2b1a14', [0, -0.55, 0.18]]);
  if (type === 'grunt') club(1);
  if (type === 'runner') { blade(0.6); body.push([cone(0.62, 0.75, 7), L.cloth, [0, 2.12, -0.14], [-0.35, 0, 0]]); }
  if (type === 'shield') {
    blade(0.95);
    body.push([ball(0.6), '#8b93a3', [0, 1.93, 0], [0, 0, 0], [1.05, 0.62, 1.03]], [cone(0.13, 0.4, 5), '#d9b13c', [0, 2.45, 0]],
      [cyl(0.78, 0.78, 0.13, 8), '#93592f', [-0.3, 1.02, 0.74], [Math.PI / 2, 0, 0]], [cyl(0.24, 0.3, 0.2, 6), '#c4ccd8', [-0.3, 1.02, 0.84], [Math.PI / 2, 0, 0]]);
  }
  if (type === 'bomber') body.push(
    [ball(0.74), '#26222e', [0, 2.8, 0]], [cyl(0.17, 0.17, 0.2, 6), '#6b6478', [0, 3.52, 0]], [ball(0.16, 0), '#ff7a1a', [0, 3.76, 0]],
    [cyl(0.1, 0.1, 1.15, 5), L.skin, [0.56, 1.85, 0], [0, 0, -0.18]], [cyl(0.1, 0.1, 1.15, 5), L.skin, [-0.56, 1.85, 0], [0, 0, 0.18]]);
  if (big) {
    club(1.25, type === 'ogre' ? '#6b4327' : '#3b3440');
    body.push([ball(0.56), L.skin, [0, 1.05, 0.12], [0, 0, 0], [1.15, 0.9, 1]], [ball(0.28, 0), '#8d6b4a', [0.55, 1.35, 0]], [ball(0.28, 0), '#8d6b4a', [-0.55, 1.35, 0]]);
  }
  if (type === 'king') {
    body.push([box(1.05, 1.35, 0.1), L.cloth, [0, 0.95, -0.52], [0.18, 0, 0]], [cyl(0.45, 0.4, 0.22, 8), '#ffc93c', [0, 2.2, 0]]);
    for (let i = 0; i < 6; i++) body.push([cone(0.1, 0.34, 4), '#ffc93c', [Math.sin(i * 1.047) * 0.4, 2.44, Math.cos(i * 1.047) * 0.4]]);
  }
  if (type === 'lord') {
    body.push([box(1.25, 1.5, 0.1), L.cloth, [0, 0.9, -0.54], [0.18, 0, 0]], [ball(0.17, 0), '#ff5a1f', [0.2, 1.86, 0.44]], [ball(0.17, 0), '#ff5a1f', [-0.2, 1.86, 0.44]], [box(0.5, 0.09, 0.12), '#ff7a1a', [0, 1.42, 0.44]]);
    for (const s of [-1, 1]) {
      body.push([cone(0.2, 0.75, 5), '#e9dcc6', [s * 0.42, 2.3, 0], [0, 0, -s * 0.75]], [cone(0.12, 0.6, 5), '#e9dcc6', [s * 0.76, 2.72, 0], [0, 0, s * 0.25]]);
      body.push([ball(0.4, 0), '#2b2730', [s * 0.62, 1.42, 0]], ...[-0.18, 0.12].map((z) => [cone(0.1, 0.45, 4), '#ff7a1a', [s * 0.72, 1.8, z], [0, 0, -s * 0.4]]));
    }
    for (let i = 0; i < 5; i++) body.push([box(0.07, 0.34, 0.05), '#ff7a1a', [-0.3 + i * 0.15, 1.05 + (i % 2) * 0.16, 0.64], [0, 0, (i % 2 ? 1 : -1) * 0.5]]);
  }
  if (type === 'iron') {
    arm.push([cyl(0.06, 0.06, 1.7, 5), '#5b3820', [0, -0.52, 0.35], [Math.PI / 2, 0, 0]], [cyl(0.42, 0.42, 0.1, 7), '#dfe4ea', [0, -0.52, 1.05], [0, 0, Math.PI / 2]]);
    body.push([cyl(0.5, 0.62, 0.8, 8), '#8b93a3', [0, 1.02, 0]], [cyl(0.66, 0.7, 0.86, 8), '#7a8292', [0, 1.86, 0]], [cone(0.66, 0.4, 8), '#9aa2b2', [0, 2.48, 0]], [box(0.72, 0.13, 0.12), '#17131c', [0, 1.9, 0.63]],
      [ball(0.09, 0), '#ffe04a', [0.2, 1.9, 0.7]], [ball(0.09, 0), '#ffe04a', [-0.2, 1.9, 0.7]], [box(0.1, 0.5, 0.75), '#b3202c', [0, 2.72, -0.05]], [ball(0.32, 0), '#9aa2b2', [0.62, 1.35, 0]], [ball(0.32, 0), '#9aa2b2', [-0.62, 1.35, 0]]);
  }
  if (type === 'shaman') {
    arm.push([cyl(0.06, 0.07, 2.5, 5), '#6b4327', [0, -0.15, 0.25]], [ball(0.26), '#efe5d0', [0, 1.2, 0.25]], [ball(0.07, 0), '#8dff9a', [0.1, 1.24, 0.47]], [ball(0.07, 0), '#8dff9a', [-0.1, 1.24, 0.47]], [cone(0.08, 0.35, 4), '#efe5d0', [0.2, 1.45, 0.25], [0, 0, -0.6]], [cone(0.08, 0.35, 4), '#efe5d0', [-0.2, 1.45, 0.25], [0, 0, 0.6]]);
    body.push([cyl(0.4, 0.78, 1.05, 8), L.cloth, [0, 0.72, 0]], [cyl(0.8, 0.8, 0.1, 8), '#c9a23c', [0, 0.24, 0]]);
    for (let i = -2; i <= 2; i++) body.push([cone(0.13, 0.95, 4), ['#d2293a', '#ffc93c', '#8a6be0'][Math.abs(i)], [i * 0.24, 2.5 - Math.abs(i) * 0.1, -0.12], [-0.15, 0, -i * 0.26]]);
  }
  if (type === 'wolf') { // 늑대 위에 올라탄 고블린. 다리는 늑대의 것이다.
    arm.push([cyl(0.05, 0.05, 2.1, 5), '#8a5a34', [0, -0.45, 0.6], [Math.PI / 2, 0, 0]], [cone(0.13, 0.45, 4), '#dfe4ea', [0, -0.45, 1.8], [Math.PI / 2, 0, 0]]);
    const fur = '#6d6673', fur2 = '#8f8794';
    body = body.map(([g, c, [x, y, z], r, k]) => [g, c, [x, y + 0.55, z - 0.15], r, k]);
    body.push([ball(0.55), fur, [0, 0.95, 0.35], [0, 0, 0], [0.9, 0.95, 1.15]], [ball(0.46), fur, [0, 0.9, -0.65], [0, 0, 0], [0.9, 0.9, 1.4]], [ball(0.4), fur2, [0, 1.3, 1.1], [0, 0, 0], [0.95, 0.9, 1.05]], [box(0.32, 0.26, 0.55), fur2, [0, 1.17, 1.55]], [ball(0.1, 0), '#17131c', [0, 1.26, 1.84]],
      [cone(0.14, 0.4, 4), fur, [0.22, 1.7, 1], [-0.2, 0, -0.15]], [cone(0.14, 0.4, 4), fur, [-0.22, 1.7, 1], [-0.2, 0, 0.15]], [ball(0.08, 0), '#ffb03a', [0.19, 1.42, 1.42]], [ball(0.08, 0), '#ffb03a', [-0.19, 1.42, 1.42]], [cone(0.2, 1.1, 5), fur2, [0, 1.15, -1.6], [-2, 0, 0]]);
  }
  const leg = type === 'wolf' ? [-0.75, 0.55].flatMap((z) => [[cyl(0.13, 0.09, 0.62, 5), '#5a5460', [0, -0.18, z]], [box(0.2, 0.12, 0.3), '#4a4450', [0, -0.46, z + 0.05]]]) : [[cyl(0.13, 0.12, 0.5, 5), L.dark, [0, -0.22, 0]], [box(0.24, 0.14, 0.42), '#3a251b', [0, -0.45, 0.09]]];
  return (goblinGeo[type] = { body: merge(body), arm: merge(arm), leg: merge(leg) });
}
export function makeGoblin(type) {
  const g = goblinParts(type), root = new THREE.Group(), pose = new THREE.Group();
  const add = (geo, x, y) => { const m = new THREE.Mesh(geo, solid); m.position.set(x, y, 0); m.castShadow = true; pose.add(m); return m; };
  root.add(pose);
  root.userData = { pose, body: add(g.body, 0, 0), legL: add(g.leg, 0.22, 0.52), legR: add(g.leg, -0.22, 0.52), arm: add(g.arm, 0.55, 1.22) };
  return root;
}

// ── 성 ──
const STONE = '#cfc3b4', STONE2 = '#b3a698', ROOF = '#2f5d73', WOOD = '#6e4529', DARK = '#3b2b2b';
function crenel(parts, w, y, z, x0 = 0, axis = 'x', color = STONE) {
  for (let i = -w / 2 + 0.6; i <= w / 2 - 0.5; i += 1.5) parts.push([box(0.85, 0.9, 0.85), color, axis === 'x' ? [x0 + i, y, z] : [x0, y, z + i]]);
}
export function makeCastle() {
  const p = [], zf = -23;
  for (const sx of [-1, 1]) {
    p.push([box(10.5, 7, 2.2), STONE, [sx * 8.2, 2.6, zf]], [box(10.5, 0.5, 2.8), STONE2, [sx * 8.2, 6.1, zf]]);
    crenel(p, 10.5, 6.8, zf + 0.95, sx * 8.2);
    for (let i = 0; i < 10; i++) p.push([box(1.1, 0.5, 0.2), STONE2, [sx * (4 + (i * 2.7) % 8), 0.8 + (i * 1.9) % 4.4, zf + 1.08]]);
    // 모서리 탑
    p.push([cyl(2.5, 2.9, 11, 10), STONE, [sx * 14, 3.6, zf]], [cyl(3.1, 2.6, 1.1, 10), STONE2, [sx * 14, 9.4, zf]], [cone(3.5, 5, 10), ROOF, [sx * 14, 12.4, zf]],
      [box(0.55, 1.5, 0.3), DARK, [sx * 14, 6.2, zf + 2.6]], [box(2, 6, 15), STONE2, [sx * 14.4, 2, zf - 8]]);
    // 문루 기둥
    p.push([box(2.4, 9.4, 4), STONE, [sx * 3.4, 3.7, zf]]);
  }
  p.push([box(9.2, 2.6, 4), STONE, [0, 7.2, zf]], [box(9.8, 0.5, 4.6), STONE2, [0, 8.5, zf]]);
  crenel(p, 9.8, 9.1, zf + 1.9);
  // 본성
  const k = zf - 11;
  p.push([box(11, 15, 8), STONE, [0, 6.5, k]], [box(12, 0.8, 9), STONE2, [0, 14.2, k]], [pyramid(9, 6.4), ROOF, [0, 17.8, k], [0, 0, 0], [1, 1, 0.77]],
    [cyl(1.9, 1.9, 21, 8), STONE, [7, 9, k + 2]], [cone(2.6, 5, 8), ROOF, [7, 22, k + 2]], [cyl(1.5, 1.5, 17, 8), STONE, [-7, 7, k + 2]], [cone(2.1, 4, 8), ROOF, [-7, 17.4, k + 2]]);
  const castle = mesh(p);
  const lit = [];
  for (const x of [-3, 0, 3]) lit.push([box(0.9, 1.9, 0.2), '#ffcf6b', [x, 11.4, k + 4.05]]);
  lit.push([box(0.6, 1.2, 0.2), '#ffcf6b', [7, 15.5, k + 3.95]], [box(0.5, 1, 0.2), '#ffcf6b', [-7, 12.5, k + 3.55]]);
  castle.add(mesh(lit, glow));
  for (const x of [-3.4, 3.4]) castle.add(mesh([[box(1.5, 3.6, 0.12), '#b3202c', [x, 4.6, zf + 2.08]], [pyramid(1.06, 0.8), '#b3202c', [x, 2.4, zf + 2.08], [Math.PI, 0, 0], [1, 1, 0.08]], [ball(0.42, 0), '#ffc93c', [x, 5, zf + 2.16], [0, 0, 0], [1, 1, 0.3]]]));
  return castle;
}
export function makeFlag(color = '#d2293a') {
  const g = new THREE.PlaneGeometry(2.6, 1.3, 8, 1); g.translate(1.3, 0, 0);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  m.userData.base = g.attributes.position.array.slice();
  return m;
}
export function makeGate(level) {
  const p = [], c = ['#7b4d2c', '#6a4228', '#59616f', '#2f2b38', '#8a2436', '#1f6b62'][level], band = ['#4a3020', '#8790a0', '#c9a23c', '#aab2c0', '#ffc93c', '#ffc93c'][level];
  for (let i = 0; i < 5; i++) p.push([box(0.84, 5.6, 0.5), i % 2 ? c : new THREE.Color(c).multiplyScalar(0.86), [-1.76 + i * 0.88, 2.8, 0]]);
  for (const y of [1, 2.9, 4.8]) p.push([box(4.4, 0.36, 0.7), band, [0, y, 0]]);
  if (level) for (const y of [1, 2.9, 4.8]) for (const x of [-1.7, -0.6, 0.6, 1.7]) p.push([cone(0.2, 0.5, 5), band, [x, y, 0.5], [Math.PI / 2, 0, 0]]);
  if (level > 3) p.push([ball(0.75, 0), band, [0, 3.9, 0.35], [0, 0, 0], [1, 1, 0.35]], [ball(0.4, 0), level > 4 ? '#8dffe0' : '#ff5a4a', [0, 3.9, 0.62]]);
  if (level > 4) for (let i = 0; i < 12; i++) p.push([cone(0.34, 0.5, 4), i % 2 ? '#2f8f80' : '#277a6e', [-1.6 + (i % 4) * 1.06, 1.5 + Math.floor(i / 4) * 0.65 + (i > 7 ? 1 : 0), 0.28], [Math.PI, 0, 0], [1, 1, 0.4]]);
  return mesh(p);
}
export function makeWall(level) {
  const p = [];
  if (level === 0) {
    for (let i = 0; i < 8; i++) { const x = -2.7 + i * 0.77, h = 2.4 + (i % 3) * 0.25; p.push([cyl(0.36, 0.38, h, 6), i % 2 ? '#8a5a34' : '#7a4d2b', [x, h / 2, 0]], [cone(0.36, 0.7, 6), '#c79763', [x, h + 0.35, 0]]); }
    p.push([box(6, 0.28, 0.25), '#5b3820', [0, 1.6, 0.42]], [box(6, 0.28, 0.25), '#5b3820', [0, 0.8, 0.42]]);
  } else {
    const c = ['', '#a89d94', '#5d6675', '#3a3644', '#d8c7ae'][level], d = ['', '#8f857d', '#495160', '#2b2735', '#b9a489'][level];
    p.push([box(6.2, 2.7, 1.3), c, [0, 1.35, 0]]);
    for (let i = 0; i < 9; i++) p.push([box(1.2, 0.45, 1.42), d, [-2.4 + (i * 1.7) % 5, 0.4 + (i % 4) * 0.62, 0]]);
    for (let i = 0; i < 4; i++) p.push([box(0.95, 0.8, 1.3), c, [-2.6 + i * 1.73, 3.1, 0]]);
    if (level === 4) for (let i = 0; i < 4; i++) p.push([pyramid(0.8, 0.7), '#2f5d73', [-2.6 + i * 1.73, 3.85, 0]], [box(0.7, 1.3, 0.1), '#b3202c', [-2.6 + i * 1.73, 1.75, 0.76]], [ball(0.16, 0), '#ffc93c', [-2.6 + i * 1.73, 1.95, 0.84]]);
    if (level === 2 || level === 3) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) p.push([cone(0.2, 1.1, 5), '#dfe4ea', [-2.5 + i, 1.7, s * 1.1], [s * Math.PI / 2, 0, 0]]);
  }
  return mesh(p);
}
export function makeArcher(cloth = '#b3202c') {
  const root = new THREE.Group();
  root.add(mesh([[cyl(0.26, 0.42, 1, 7), cloth, [0, 0.6, 0]], [ball(0.32), '#e8b48c', [0, 1.38, 0]], [cone(0.42, 0.65, 7), '#33402f', [0, 1.72, -0.06], [-0.2, 0, 0]],
    [new THREE.TorusGeometry(0.72, 0.06, 4, 10, Math.PI), '#6e4529', [0.1, 0.95, 0.42], [0, -Math.PI / 2, -Math.PI / 2]], [cyl(0.1, 0.1, 0.7, 5), cloth, [0.2, 0.95, 0.28], [Math.PI / 2, 0, 0]]]));
  return root;
}
export function makeTower(type, level) {
  const p = [], h = 4 + level * 0.7, root = new THREE.Group();
  const main = {
    archer: [WOOD, '#8a5a34', '#b8aa9a'], ballista: ['#8f857d', '#a89d94', '#5d6675'], catapult: ['#a08a72', '#b8aa9a', '#6b6f7c'],
    frost: ['#7fa9bd', '#6d9fba', '#4d86a8'], cauldron: ['#6b4a42', '#5a4048', '#4a3a48'], storm: ['#6f6488', '#63568a', '#4b3f78'], banner: ['#7a4d2b', '#8a5a34', '#b8aa9a'],
  }[type][level];
  // 비탈에 세워도 떠 보이지 않도록 돌 기초를 땅속까지 내린다
  p.push([cyl(1.95, 2.35, 4.4, 8), '#9a8276', [0, -1.75, 0]], [cyl(2.1, 2.1, 0.3, 8), '#b8a497', [0, 0.45, 0]]);
  for (let i = 0; i < 6; i++) p.push([ball(0.5, 0), '#8b7369', [Math.sin(i * 1.05 + 0.4) * 2.1, -0.1 - (i % 3) * 0.7, Math.cos(i * 1.05 + 0.4) * 2.1]]);
  // 단계만큼 걸리는 깃발
  for (let i = 0; i <= level; i++) { const x = (i - level / 2) * 0.75; p.push([box(0.5, 1, 0.08), '#d2293a', [x, h - 1, 1.62]], [pyramid(0.35, 0.4), '#d2293a', [x, h - 1.7, 1.62], [Math.PI, 0, 0], [1, 1, 0.12]], [ball(0.13, 0), '#ffc93c', [x, h - 0.9, 1.68]]); }
  const sides = type === 'archer' || type === 'banner' ? 6 : 8;
  const wide = { catapult: 1.25, cauldron: 1.15, storm: 0.82 }[type] || 1;
  p.push([cyl(1.35 * wide, 1.75 * wide, h, sides), main, [0, h / 2 - 0.3, 0]], [cyl(1.95 * wide, 1.45 * wide, 0.6, sides), STONE2, [0, h, 0]]);
  const lit = []; // 빛나는 부분
  let head = new THREE.Group();
  if (type === 'archer') {
    for (const [x, z] of [[1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]]) p.push([cyl(0.1, 0.1, 2.5, 4), DARK, [x, h + 1.4, z]]);
    p.push([cone(2.35, 1.7, 4), ['#a8432f', '#b3202c', ROOF][level], [0, h + 3.4, 0], [0, Math.PI / 4, 0]]);
    if (level === 2) p.push([ball(0.3, 0), '#ffc93c', [0, h + 4.4, 0]]);
    head = makeArcher(['#8a5a34', '#b3202c', '#2f5d73'][level]);
  } else if (type === 'ballista') {
    const c = ['#7a4d2b', '#6e4529', '#c9a23c'][level];
    head.add(mesh([[box(0.4, 0.4, 2.9), c, [0, 1.1, 0]], [box(1.6, 0.24, 0.24), DARK, [0.72, 1.15, 1], [0, 0.45, 0]], [box(1.6, 0.24, 0.24), DARK, [-0.72, 1.15, 1], [0, -0.45, 0]],
      [cyl(0.09, 0.09, 2.8, 5), '#e6dccb', [0, 1.4, 0.3], [Math.PI / 2, 0, 0]], [cone(0.22, 0.6, 5), '#dfe4ea', [0, 1.4, 1.9], [Math.PI / 2, 0, 0]], [cyl(0.3, 0.45, 1, 6), DARK, [0, 0.5, 0]]]));
  } else if (type === 'catapult') {
    const c = ['#8a5a34', '#6e4529', '#c9a23c'][level];
    const parts = [[ball(0.72 + level * 0.1, 0), '#7d7480', [0, 2.75, -1.55]], [cyl(0.6, 0.35, 0.4, 7), DARK, [0, 2.25, -1.5], [-0.5, 0, 0]], [box(0.3, 0.3, 3.4), c, [0, 1.5, -0.3], [0.5, 0, 0]], [cyl(0.16, 0.16, 2.3, 6), DARK, [0, 1.45, 0.1], [0, 0, Math.PI / 2]]];
    for (const x of [-1, 1]) parts.push([box(0.28, 0.35, 3.3), c, [x, 0.3, 0]], [box(0.26, 2, 0.26), c, [x, 1.1, 0.55], [-0.45, 0, 0]], [box(0.26, 1.6, 0.26), c, [x, 1, -0.4], [0.5, 0, 0]], [cyl(0.5, 0.5, 0.2, 8), '#5b3820', [x * 1.22, 0.35, 1], [0, 0, Math.PI / 2]], [cyl(0.5, 0.5, 0.2, 8), '#5b3820', [x * 1.22, 0.35, -1], [0, 0, Math.PI / 2]]);
    head.add(mesh(parts));
  } else if (type === 'frost') {
    const n = 5 + level * 2;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; p.push([cone(0.3, 1.7 + (i % 2) * 0.5, 5), '#bfeaf7', [Math.sin(a) * 1.5, h + 0.75, Math.cos(a) * 1.5], [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45]]); }
    for (let i = 0; i < 4; i++) p.push([cone(0.16, 0.8, 4), '#dff6fc', [Math.sin(i * 1.57 + 0.8) * 1.5, h - 0.65, Math.cos(i * 1.57 + 0.8) * 1.5], [Math.PI, 0, 0]]);
    head.add(mesh([[new THREE.OctahedronGeometry(0.95 + level * 0.16), '#86e0fb', [0, 2.3, 0], [0, 0, 0], [0.8, 1.7, 0.8]]], glow), mesh([[new THREE.OctahedronGeometry(0.5), '#e6fbff', [0, 2.6, 0.45], [0, 0, 0], [0.7, 1.5, 0.7]]], glow));
  } else if (type === 'cauldron') {
    p.push([cyl(1.75, 1.15, 1.7, 9), '#2b2730', [0, h + 1.15, 0]], [cyl(1.95, 1.95, 0.35, 9), ['#4a4450', '#8790a0', '#c9a23c'][level], [0, h + 2, 0]]);
    for (const s of [-1, 1]) p.push([new THREE.TorusGeometry(0.42, 0.1, 4, 8), '#8790a0', [s * 1.95, h + 1.5, 0], [0, Math.PI / 2, 0]]);
    lit.push([cyl(1.7, 1.7, 0.1, 9), '#ff8a1f', [0, h + 2.18, 0]], [ball(0.42, 0), '#ffc93c', [0.55, h + 2.25, 0.4]], [ball(0.32, 0), '#ffe08a', [-0.6, h + 2.25, -0.25]]);
    for (let i = 0; i < 4 + level; i++) lit.push([cone(0.42, 1.5 + (i % 3) * 0.4, 5), i % 2 ? '#ff7a1a' : '#ffb13c', [Math.sin(i * 1.6) * 0.85, h + 2.8, Math.cos(i * 1.6) * 0.85]]);
  } else if (type === 'storm') {
    p.push([cyl(0.16, 0.3, 2.8, 6), '#b8733a', [0, h + 1.4, 0]]);
    for (let i = 0; i < 3; i++) p.push([new THREE.TorusGeometry(0.95 - i * 0.2, 0.13, 5, 10), ['#b8733a', '#d08a45', '#ffc93c'][level], [0, h + 0.8 + i * 0.7, 0], [Math.PI / 2, 0, 0]]);
    for (const [x, z] of [[1.15, 0], [-1.15, 0], [0, 1.15], [0, -1.15]]) p.push([cone(0.16, 1.2, 4), '#b8733a', [x, h + 0.8, z]]);
    head.add(mesh([[ball(0.72 + level * 0.14), '#b9a2ff', [0, 3, 0]], [ball(0.45, 0), '#f4efff', [0, 3.1, 0.45]]], glow));
  } else if (type === 'banner') {
    const c = ['#d2293a', '#d2293a', '#8e1f34'][level], w = 1.9 + level * 0.25;
    p.push([cyl(0.11, 0.14, 5.6, 6), DARK, [0, h + 2.8, -0.5]], [cyl(0.09, 0.09, w + 0.7, 5), DARK, [0, h + 5.1, -0.35], [0, 0, Math.PI / 2]], [ball(0.32, 0), '#ffc93c', [0, h + 5.75, -0.5]],
      [box(w, 2.9, 0.1), c, [0, h + 3.6, -0.25]], [box(w, 0.28, 0.14), '#ffc93c', [0, h + 4.9, -0.25]], [pyramid(w / 2 / 0.72, 0.9), c, [0, h + 1.75, -0.25], [Math.PI, 0, 0], [1, 1, 0.05]], [new THREE.OctahedronGeometry(0.62), '#ffc93c', [0, h + 3.65, -0.18], [0, 0, 0], [1, 1.2, 0.2]]);
    head.add(mesh([[cyl(0.75, 0.62, 0.9, 9), '#8a3b2a', [0, 0.6, 1]], [cyl(0.78, 0.78, 0.12, 9), '#f0dfc2', [0, 1.1, 1]], [cyl(0.79, 0.79, 0.1, 9), '#ffc93c', [0, 0.95, 1]]]));
  }
  root.add(mesh(p));
  if (lit.length) root.add(mesh(lit, glow));
  head.position.y = h + 0.3;
  root.add(head);
  const outer = new THREE.Group(); // 바깥 묶음은 등장 효과가 크기를 바꾸므로 안쪽에서 키운다
  root.scale.setScalar(1.2); outer.add(root); outer.userData.head = head;
  return outer;
}

// ── 메뉴에 쓰는 작은 3D 그림 ──
export function renderIcons(size = 160) {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100), sun = new THREE.DirectionalLight('#ffe2b8', 3.2);
  sun.position.set(-3, 5, 5); scene.add(sun, new THREE.HemisphereLight('#d5ecf5', '#a0694a', 2));
  const shaft = (x, y, tilt, head = 1) => {
    const c = Math.cos(tilt), s = Math.sin(tilt), at = (l) => [x - s * l, y + c * l, 0], rot = [0, 0, tilt];
    return [[cyl(0.09, 0.09, 3, 6), '#e8c48f', at(0), rot], [cone(0.32 * head, 0.85 * head, 4), '#dfe4ea', at(1.5 + 0.35 * head), rot], [box(0.62, 0.75, 0.08), '#d2293a', at(-1.2), rot], [box(0.08, 0.75, 0.62), '#b3202c', at(-1.2), rot]];
  };
  const flame = [[ball(0.75), '#ff7a1a', [-1, 1.15, 0], [0, 0, 0], [1, 1.25, 1]], [cone(0.62, 1.5, 6), '#ff7a1a', [-1.15, 2, 0], [0, 0, 0.1]], [cone(0.4, 1, 6), '#ffc93c', [-0.8, 1.35, 0.65]], [cone(0.3, 0.8, 5), '#ff5533', [-0.45, 1.75, 0], [0, 0, -0.3]]];
  const bolt = (x, y, s) => [[box(0.42 * s, 1.5 * s, 0.3), '#ffd84a', [x + 0.28 * s, y + 0.62 * s, 0], [0, 0, -0.5]], [box(0.95 * s, 0.32 * s, 0.3), '#ffd84a', [x, y, 0]], [cone(0.32 * s, 1.6 * s, 4), '#ffd84a', [x - 0.3 * s, y - 0.75 * s, 0], [0, 0, Math.PI - 0.45]]];
  const ring = (r, c) => [new THREE.TorusGeometry(r, 0.13, 6, 20), c, [0, 0, 0]];
  const models = {
    ...Object.fromEntries(['frost', 'cauldron', 'storm', 'banner', 'catapult'].map((t) => [t, [makeTower(t, 0), t === 'banner' ? 8 : 6.9, t === 'banner' ? 9.6 : 7.4]])),
    rock: [mesh([[ball(1.35, 0), '#9a8f98', [0, 0, 0], [0.4, 0.5, 0]]]), 0, 4.4],
    splash: [mesh([[ball(0.7, 0), '#9a8f98', [0, 0, 0]], ...[0, 1, 2, 3, 4, 5].map((i) => [ball(0.32, 0), '#c3a988', [Math.cos(i * 1.047) * 1.5, Math.sin(i * 1.047) * 1.5, 0]])]), 0, 4.4],
    slow: [mesh([0, 1, 2].flatMap((i) => [[box(0.24, 3.3, 0.24), '#bdeefc', [0, 0, 0], [0, 0, i * 1.047]], ...[-1, 1].map((s) => [box(0.9, 0.2, 0.2), '#8fdcf5', [Math.sin(-i * 1.047) * s * 1.05, Math.cos(i * 1.047) * s * 1.05, 0], [0, 0, i * 1.047]])]), glow), 0, 4.2],
    hold: [mesh([[cone(0.85, 1.3, 8), '#f3d9a0', [0, 0.62, 0], [Math.PI, 0, 0]], [cone(0.85, 1.3, 8), '#e8b450', [0, -0.62, 0]], [cyl(1.1, 1.1, 0.25, 8), '#8a5a34', [0, 1.38, 0]], [cyl(1.1, 1.1, 0.25, 8), '#8a5a34', [0, -1.38, 0]]]), 0, 4.2],
    range: [mesh([ring(1.6, '#fff3d6'), ring(0.95, '#ffc93c'), [ball(0.35), '#d2293a']]), 0, 4.2],
    melt: [mesh([[cyl(1.25, 1.25, 0.3, 8), '#8b93a3', [0, 0.2, 0], [Math.PI / 2, 0, 0]], [cyl(0.4, 0.5, 0.3, 6), '#dfe4ea', [0, 0.2, 0.2], [Math.PI / 2, 0, 0]], [cone(0.3, 1.1, 5), '#ff7a1a', [-0.6, -1.2, 0.2], [Math.PI, 0, 0]], [cone(0.25, 0.8, 5), '#ffc93c', [0.5, -1.2, 0.2], [Math.PI, 0, 0]]]), 0, 4],
    chain: [mesh([...bolt(-0.75, 0.55, 0.8), ...bolt(0.75, -0.45, 0.8)]), 0, 4.2], bolt: [mesh(bolt(0, 0, 1.15)), 0, 4],
    stun: [mesh([0, 1, 2].map((i) => [new THREE.OctahedronGeometry(1.5), '#ffd84a', [0, 0, 0], [0, 0, i * 1.047], [0.35, 1, 0.3]]), glow), 0, 4],
    flame: [mesh([[ball(1), '#ff7a1a', [0, -0.5, 0]], [cone(0.92, 2.2, 7), '#ff7a1a', [0, 0.7, 0]], [cone(0.55, 1.5, 6), '#ffd84a', [0, -0.2, 0.7]]]), 0, 4.2],
    loot: [mesh([[0, -0.9], [0.1, -0.5], [-0.08, -0.1], [0.05, 0.3]].map(([x, y]) => [cyl(1, 1, 0.32, 10), '#ffc93c', [x, y, 0], [0.25, 0, 0]]).concat([[cyl(0.95, 0.95, 0.3, 10), '#ffd970', [0.75, 0.95, 0.2], [1.2, 0, 0.4]]])), 0, 4.4],
    archer: [makeTower('archer', 0), 7.2, 8.2], ballista: [makeTower('ballista', 0), 6.2, 6.8], wall: [makeWall(0), 1.2, 7],
    damage: [mesh(shaft(0.1, -0.2, 0.7, 1.9)), 0, 4.2],
    rate: [mesh([...shaft(-0.7, -0.5, 0.7), ...shaft(0.1, 0, 0.7), ...shaft(0.9, 0.5, 0.7)]), 0, 4.6],
    multi: [mesh([...shaft(-0.75, 0, 0.5), ...shaft(0, 0.15, 0), ...shaft(0.75, 0, -0.5)]), 0.1, 4.6],
    fire: [mesh([...shaft(0.1, -0.2, 0.7), ...flame]), 0.2, 4.8],
    pierce: [mesh([...shaft(0.1, -0.2, 0.7, 1.4), [box(0.5, 1.9, 1.2), '#8a5a34', [-0.35, 0.25, 0], [0, 0, 0.7 - Math.PI / 2]]]), 0, 4.4],
    repair: [mesh([[cyl(0.16, 0.16, 2.8, 6), '#c79763', [0.1, -0.3, 0], [0, 0, 0.7]], [box(1.9, 0.85, 0.85), '#8b93a3', [-0.85, 0.85, 0], [0, 0, 0.7]]]), 0, 4.2],
    wall1: [makeWall(1), 1.5, 7.4], ...Object.fromEntries([2, 3, 4].map((l) => ['wall' + l, [makeWall(l), 1.5, 7.4]])), ...Object.fromEntries([1, 2, 3, 4, 5].map((l) => ['gate' + l, [makeGate(l), 2.8, 7]])),
    rain: [mesh([-1.3, -0.45, 0.45, 1.3].flatMap((x, i) => shaft(x, (i % 2) * 0.9 - 0.4, Math.PI - 0.25))), 0, 5],
  };
  const standing = /^(archer|ballista|catapult|frost|cauldron|storm|banner|wall|gate)/; // 비스듬히 내려다보고 그릴 것
  const out = {};
  for (const [name, [obj, y, span]] of Object.entries(models)) {
    scene.add(obj);
    const flat = !standing.test(name), d = span / 2 / Math.tan((12 * Math.PI) / 180);
    cam.position.set(flat ? 0 : d * 0.42, y + (flat ? 0 : d * 0.24), d * (flat ? 1 : 0.88)); cam.lookAt(0, y, 0);
    r.render(scene, cam); out[name] = r.domElement.toDataURL();
    scene.remove(obj);
  }
  r.dispose(); r.forceContextLoss();
  return out;
}

// 게임 밸런스 수치는 모두 이 파일에 있다.

export const START_GOLD = 150;

export const GOBLINS = {
  grunt:  { name: '고블린',       hp: 30,   speed: 3.7, dps: 7,  gold: 5,   armor: 0, size: 1.95,  radius: 0.9 },
  runner: { name: '날쌘 고블린',  hp: 18,   speed: 6.2, dps: 5,  gold: 4,   armor: 0, size: 1.7, radius: 0.8 },
  shield: { name: '방패 고블린',  hp: 62,   speed: 3.1, dps: 9,  gold: 8,   armor: 5, size: 2.05, radius: 1.0 },
  bomber: { name: '폭탄 고블린',  hp: 36,   speed: 4.0, dps: 0,  gold: 8,   armor: 0, size: 1.9,  radius: 0.9, blast: 90 },
  ogre:   { name: '오우거',       hp: 420,  speed: 2.5, dps: 32, gold: 40,  armor: 3, size: 3.1,  radius: 1.6, boss: true },
  king:   { name: '고블린 왕',    hp: 1200, speed: 2.2, dps: 48, gold: 250, armor: 5, size: 3.9,  radius: 2.0, boss: true },
};

// 한 묶음 = [종류, 마릿수, 간격(초), 시작 시각(초)]
export const WAVES = [
  { note: '정찰대가 올라옵니다',            groups: [['grunt', 8, 1.5, 0]] },
  { note: '수가 늘었습니다',                groups: [['grunt', 13, 1.1, 0]] },
  { note: '날쌘 고블린이 섞여 있습니다',    groups: [['grunt', 9, 1.2, 0], ['runner', 9, 0.8, 7]] },
  { note: '방패 고블린은 약한 화살을 튕겨냅니다', groups: [['shield', 6, 2.2, 0], ['grunt', 12, 1.0, 3]] },
  { note: '오우거 출현',                    groups: [['grunt', 10, 1.0, 0], ['ogre', 1, 1, 6], ['runner', 8, 0.7, 14]] },
  { note: '폭탄 고블린: 방벽에 닿기 전에 터뜨리세요', groups: [['bomber', 6, 2.6, 2], ['grunt', 18, 0.8, 0]] },
  { note: '날쌘 무리가 몰려옵니다',         groups: [['runner', 26, 0.45, 0], ['shield', 6, 1.8, 6]] },
  { note: '방패 행렬과 폭탄병',             groups: [['shield', 13, 1.2, 0], ['bomber', 7, 1.8, 6], ['grunt', 12, 0.8, 10]] },
  { note: '오우거 셋',                      groups: [['ogre', 3, 6, 0], ['grunt', 22, 0.7, 3], ['runner', 14, 0.5, 14]] },
  { note: '고블린 왕이 직접 올라옵니다',    groups: [['shield', 10, 1.2, 0], ['king', 1, 1, 8], ['bomber', 8, 2, 10], ['grunt', 26, 0.7, 12], ['ogre', 2, 8, 20]] },
];
export const hpScale = (wave) => 1 + 0.31 * (wave - 1) + 0.045 * (wave - 1) ** 2;

// 강화는 쏘는 쪽(내 활, 탑 하나하나)마다 따로 쌓인다. value(단계)가 곧 실제 능력치다.
const up = (name, max, base, growth, value, unit) => ({ name, max, value, unit, cost: (l) => Math.round((base * growth ** l) / 5) * 5 });
export const UPGRADES = {
  hero: {
    damage: up('화살 위력', 6, 50, 1.5, (l) => 12 + 6 * l, '피해'),
    rate: up('연사 속도', 5, 55, 1.5, (l) => 2.4 * (1 + 0.2 * l), '초당'),
    multi: up('다발 사격', 3, 120, 1.8, (l) => 1 + l, '화살'),
    fire: up('불화살', 3, 90, 1.7, (l) => 5 * l, '화상'),
  },
  archer: {
    damage: up('화살 위력', 4, 45, 1.5, (l) => 13 + 6 * l, '피해'),
    rate: up('연사 속도', 4, 45, 1.5, (l) => 1.2 * (1 + 0.22 * l), '초당'),
    multi: up('다발 사격', 2, 100, 1.9, (l) => 1 + l, '화살'),
    fire: up('불화살', 3, 55, 1.6, (l) => 4 * l, '화상'),
  },
  ballista: {
    damage: up('화살 위력', 4, 70, 1.5, (l) => 52 + 26 * l, '피해'),
    rate: up('연사 속도', 4, 70, 1.5, (l) => 0.42 * (1 + 0.2 * l), '초당'),
    pierce: up('관통', 2, 90, 1.8, (l) => 3 + 2 * l, '적'),
    fire: up('불화살', 3, 80, 1.6, (l) => 9 * l, '화상'),
  },
};
export const TOWERS = {
  archer: { name: '궁수탑', cost: 60, range: 17 },
  ballista: { name: '쇠뇌탑', cost: 110, range: 21 },
};
// 강화 횟수가 이만큼 쌓이면 탑의 모습이 바뀐다
export const TOWER_LOOKS = [0, 3, 7];

export const WALLS = [
  { name: '목책',   cost: 40,  hp: 160 },
  { name: '돌벽',   cost: 80,  hp: 400 },
  { name: '철갑벽', cost: 160, hp: 900 },
];
export const GATES = [
  { name: '나무 성문', cost: 0,   hp: 300 },
  { name: '철띠 성문', cost: 120, hp: 650 },
  { name: '강철 성문', cost: 260, hp: 1300 },
];
export const REPAIR_COST_PER_HP = 0.12;
export const SELL_RATE = 0.6;

export const RAIN = { cooldown: 26, radius: 5.5, arrows: 26, duration: 1.4, damage: 16, splash: 1.8 };

// 건설 규칙: 탑은 길과 다른 탑에서 떨어진 산비탈 어디든, 방벽은 길 위 어디든
export const BUILD = { pathGap: 3.9, towerGap: 3.7, wallGap: 14, wallFrom: 45, wallToGate: 9, maxWalls: 6, costGrowth: 0.12 };

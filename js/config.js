// 게임 밸런스 수치는 모두 이 파일에 있다.

export const START_GOLD = 150;

export const GOBLINS = {
  grunt:  { name: '고블린',       hp: 30,   speed: 3.7, dps: 7,  gold: 5,   armor: 0, size: 1.95,  radius: 0.9 },
  runner: { name: '날쌘 고블린',  hp: 18,   speed: 6.2, dps: 5,  gold: 4,   armor: 0, size: 1.7, radius: 0.8 },
  shield: { name: '방패 고블린',  hp: 62,   speed: 3.1, dps: 9,  gold: 8,   armor: 5, size: 2.05, radius: 1.0 },
  bomber: { name: '폭탄 고블린',  hp: 36,   speed: 4.0, dps: 0,  gold: 8,   armor: 0, size: 1.9,  radius: 0.9, blast: 90 },
  ogre:   { name: '오우거',       hp: 420,  speed: 2.5, dps: 32, gold: 40,  armor: 3, size: 3.1,  radius: 1.6, boss: true },
  king:   { name: '고블린 왕',    hp: 1500, speed: 2.2, dps: 48, gold: 250, armor: 5, size: 3.9,  radius: 2.0, boss: true },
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
export const hpScale = (wave) => 1 + 0.31 * (wave - 1) + 0.07 * (wave - 1) ** 2;

export const HERO = { damage: 12, rate: 2.4 };
export const UPGRADES = {
  damage: { name: '화살 위력', max: 6, cost: (l) => Math.round(50 * 1.5 ** l),  unit: ['피해 ', ''], value: (l) => heroDamage(l) },
  rate:   { name: '연사 속도', max: 5, cost: (l) => Math.round(55 * 1.5 ** l),  unit: ['', '발/초'], value: (l) => heroRate(l).toFixed(1) },
  multi:  { name: '다발 사격', max: 3, cost: (l) => Math.round(120 * 1.8 ** l), unit: ['', '발'], value: (l) => l + 1 },
  fire:   { name: '불화살',    max: 3, cost: (l) => Math.round(90 * 1.7 ** l),  unit: ['화상 ', ''], value: (l) => heroBurn(l) },
};
export const heroDamage = (l) => HERO.damage + 6 * l;
export const heroRate = (l) => HERO.rate * (1 + 0.2 * l);
export const heroBurn = (l) => 5 * l;

export const TOWERS = {
  archer: {
    name: '궁수탑', desc: '빠르게 한 명씩 쏩니다',
    levels: [
      { cost: 60,  damage: 13, rate: 1.2, range: 16 },
      { cost: 80,  damage: 22, rate: 1.5, range: 18 },
      { cost: 150, damage: 36, rate: 1.9, range: 20 },
    ],
  },
  ballista: {
    name: '쇠뇌탑', desc: '느리지만 갑옷을 뚫고 3명까지 관통합니다',
    levels: [
      { cost: 110, damage: 52,  rate: 0.42, range: 20 },
      { cost: 140, damage: 95,  rate: 0.48, range: 22 },
      { cost: 230, damage: 160, rate: 0.55, range: 25 },
    ],
  },
};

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

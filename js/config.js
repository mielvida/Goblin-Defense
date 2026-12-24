// 게임 밸런스 수치는 모두 이 파일에 있다.

export const START_GOLD = 150;

export const GOBLINS = {
  grunt:  { name: '고블린',       hp: 30,   speed: 3.7, dps: 7,  gold: 5,   armor: 0, size: 1.95,  radius: 0.9 },
  runner: { name: '날쌘 고블린',  hp: 18,   speed: 6.2, dps: 5,  gold: 4,   armor: 0, size: 1.7, radius: 0.8 },
  shield: { name: '방패 고블린',  hp: 62,   speed: 3.1, dps: 9,  gold: 8,   armor: 5, size: 2.05, radius: 1.0 },
  bomber: { name: '폭탄 고블린',  hp: 36,   speed: 4.0, dps: 0,  gold: 8,   armor: 0, size: 1.9,  radius: 0.9, blast: 90 },
  ogre:   { name: '오우거',       hp: 300, speed: 2.5, dps: 32, gold: 40,  armor: 3, size: 3.1,  radius: 1.6, boss: true },
  king:   { name: '고블린 왕',    hp: 500, speed: 2.2, dps: 48, gold: 250, armor: 5, size: 3.9,  radius: 2.0, boss: true },
  wolf:   { name: '늑대 기병',    hp: 55,   speed: 6.4, dps: 9,  gold: 9,   armor: 0, size: 1.75, radius: 1.2 },
  shaman: { name: '주술사',       hp: 60,   speed: 3.4, dps: 4,  gold: 14,  armor: 0, size: 1.95, radius: 0.9, heal: 0.05 },
  iron:   { name: '철갑 고블린',  hp: 95,   speed: 2.9, dps: 14, gold: 14,  armor: 14, size: 2.2, radius: 1.1 },
  lord:   { name: '산의 군주',    hp: 750, speed: 2.0, dps: 80, gold: 800, armor: 12, size: 4.7, radius: 2.6, boss: true },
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
// 11번째부터는 같은 규칙으로 점점 커지는 공세를 만든다
export const TOTAL_WAVES = 100;
// 장마다 하늘빛이 바뀐다 (view.js의 MOODS)
export const CHAPTERS = [['노을 속 정찰대', 'sunset'], ['해 질 녘 늑대 떼', 'dusk'], ['한밤의 철갑 군단', 'night'], ['새벽의 주술사들', 'dawn'], ['산의 군주', 'sunset'], ['맑은 날의 대행진', 'day'], ['붉은 저녁', 'dusk'], ['돌아온 군주', 'night'], ['왕국의 총공격', 'dawn'], ['마지막 밤', 'night']];
export const chapterOf = (wave) => Math.max(0, Math.floor((wave - 1) / 10)) % CHAPTERS.length;
const PATTERN = [ // n % 10 순서. c = 규모(1~4), 뒤로 갈수록 커진다
  (c) => ['고블린 왕의 친위대', [['shield', 8 + 2 * c, 1, 0], ['king', Math.ceil(c / 2), 10, 8], ['shaman', 1 + c, 3, 10], ['grunt', 16 + 3 * c, 0.6, 12], ['ogre', 1 + c, 7, 18]]],
  (c) => ['끝없는 행렬', [['grunt', 26 + 7 * c, 0.6, 0], ['runner', 8 + 3 * c, 0.6, 9]]],
  (c) => ['늑대 떼가 달려옵니다', [['wolf', 9 + 4 * c, 0.9, 0], ['runner', 14 + 4 * c, 0.45, 6]]],
  (c) => ['방패벽', [['shield', 15 + 5 * c, 0.9, 0], ['shaman', 1 + c, 4, 5]]],
  (c) => ['폭탄 돌격대: 방벽을 지키세요', [['bomber', 9 + 4 * c, 1, 0], ['wolf', 5 + 2 * c, 1, 5], ['grunt', 12 + 3 * c, 0.7, 3]]],
  (c) => ['오우거 무리', [['ogre', 2 + 2 * c, 4, 0], ['grunt', 16 + 4 * c, 0.7, 3], ['shaman', c, 5, 6]]],
  (c) => ['철갑 고블린: 쇠뇌와 갑옷 녹이기가 잘 듣습니다', [['iron', 6 + 4 * c, 1.4, 0], ['runner', 12 + 3 * c, 0.5, 8]]],
  (c) => ['주술사가 동료를 치료합니다. 먼저 노리세요', [['shaman', 3 + 2 * c, 2.4, 1], ['shield', 10 + 3 * c, 1, 0], ['wolf', 5 + 2 * c, 1, 10]]],
  (c) => ['쉬지 않고 몰려옵니다', [['runner', 18 + 5 * c, 0.4, 0], ['wolf', 8 + 3 * c, 0.8, 4], ['bomber', 6 + 2 * c, 1.4, 6]]],
  (c) => ['모든 부대가 함께 올라옵니다', [['iron', 5 + 2 * c, 1.4, 0], ['ogre', 1 + c, 6, 4], ['shield', 8 + 2 * c, 1, 3], ['shaman', 2 + c, 3, 8], ['grunt', 10 + 4 * c, 0.6, 10]]],
];
// 21번째부터 이따금 붙는 특성. 같은 구성이라도 다르게 막아야 한다.
export const TRAITS = {
  swift: { name: '질주', note: '모두 빠르게 달립니다', speed: 1.25, hp: 0.85 },
  tough: { name: '거구', note: '느리지만 튼튼합니다', speed: 0.85, hp: 1.4 },
  gold:  { name: '황금', note: '금화를 두 배로 떨어뜨립니다', gold: 2, hp: 1.1 },
  steel: { name: '강철', note: '모두 갑옷을 입었습니다', armor: 6 },
};
const TRAIT_ORDER = ['swift', 'gold', 'tough', 'steel'];
const LORDS = { // 장을 마무리하는 큰 싸움
  50: { note: '산의 군주가 깨어났습니다', groups: [['iron', 12, 1.3, 0], ['lord', 1, 1, 10], ['shaman', 5, 3, 12], ['wolf', 14, 0.9, 16], ['ogre', 4, 6, 20], ['grunt', 26, 0.5, 14]] },
  80: { note: '산의 군주가 왕을 앞세워 돌아왔습니다', groups: [['shield', 16, 1, 0], ['king', 2, 10, 6], ['lord', 1, 1, 18], ['shaman', 6, 3, 12], ['bomber', 12, 1.2, 16], ['grunt', 24, 0.5, 14]] },
  100: { note: '두 군주가 함께 올라옵니다. 마지막 공세입니다', groups: [['iron', 14, 1.3, 0], ['lord', 2, 45, 8], ['king', 1, 1, 30], ['shaman', 6, 3, 12], ['wolf', 14, 0.9, 16], ['ogre', 4, 6, 24], ['grunt', 26, 0.5, 14]] },
};
const cache = new Map();
export function waveDef(n) {
  if (n <= WAVES.length) return WAVES[n - 1];
  if (LORDS[n]) return LORDS[n];
  if (cache.has(n)) return cache.get(n);
  const [note, groups] = PATTERN[n % 10](Math.min(4, 1 + (n - 11) / 25 | 0));
  const trait = n > 20 && n % 10 && n % 3 === 0 ? TRAITS[TRAIT_ORDER[(n / 3) % 4]] : null;
  const def = { note: trait ? `${note}. ${trait.name}: ${trait.note}` : note, groups, trait };
  cache.set(n, def);
  return def;
}
const past = (wave) => Math.max(0, wave - 10), early = (wave) => Math.min(wave, 10) - 1;
export const hpScale = (wave) => (1 + 0.31 * early(wave) + 0.03 * early(wave) ** 2) * (1 + past(wave) / 12) ** 2 * 1.006 ** past(wave); // 수입이 느는 속도에 맞춰 꾸준히 오른다. 일정 비율로 불리면 중반은 쉽고 끝에서 벽이 된다
export const GROUNDED = 4; // 감전된 뒤 다시 감전되기까지 걸리는 시간(초)
export const MERCY = 0.88; // 같은 공세에서 질 때마다 적 체력에 곱한다
export const armorScale = (wave) => (1 + past(wave) / 12) ** 1.4;
export const dpsScale = (wave) => 1 + 0.03 * past(wave);
export const retryAid = (wave) => 50 + 30 * wave;
export const goldScale = (wave) => 1 + 0.03 * past(wave);

// 강화는 쏘는 쪽(내 활, 탑 하나하나)마다 따로 쌓인다. value(단계)가 곧 실제 능력치다.
const up = (name, max, base, growth, value, unit, suffix = '') => ({ name, max, value, unit, suffix, cost: (l) => Math.round((base * growth ** l) / 5) * 5 });
export const UPGRADES = {
  hero: {
    damage: up('화살 위력', 20, 50, 1.5, (l) => 12 * 1.3 ** l, '피해'),
    rate: up('연사 속도', 7, 55, 1.5, (l) => 2.4 * (1 + 0.2 * l), '초당'),
    multi: up('다발 사격', 3, 120, 1.8, (l) => 1 + l, '화살'),
    fire: up('불화살', 3, 90, 1.7, (l) => 20 * l, '화상', '%'),
  },
  archer: {
    damage: up('화살 위력', 20, 45, 1.5, (l) => 15 * 1.32 ** l, '피해'),
    rate: up('연사 속도', 7, 45, 1.5, (l) => 1.2 * (1 + 0.22 * l), '초당'),
    multi: up('다발 사격', 4, 100, 1.9, (l) => 1 + l, '화살'),
    fire: up('불화살', 3, 55, 1.6, (l) => 15 * l, '화상', '%'),
  },
  ballista: {
    damage: up('화살 위력', 20, 70, 1.5, (l) => 48 * 1.32 ** l, '피해'),
    rate: up('연사 속도', 7, 70, 1.5, (l) => 0.42 * (1 + 0.2 * l), '초당'),
    pierce: up('관통', 2, 90, 1.8, (l) => 3 + 2 * l, '적'),
    fire: up('불화살', 3, 80, 1.6, (l) => 10 * l, '화상', '%'),
  },
  catapult: {
    damage: up('바위 무게', 20, 75, 1.5, (l) => 32 * 1.32 ** l, '피해'),
    rate: up('장전 속도', 7, 75, 1.5, (l) => 0.3 * (1 + 0.2 * l), '초당'),
    splash: up('파편', 3, 80, 1.6, (l) => 3.4 + 0.8 * l, '범위'),
    fire: up('불덩이', 3, 85, 1.6, (l) => 10 * l, '화상', '%'),
  },
  frost: {
    damage: up('얼음 촉', 20, 45, 1.5, (l) => 8 * 1.4 ** l, '피해'),
    rate: up('연사 속도', 4, 50, 1.5, (l) => 0.8 * (1 + 0.2 * l), '초당'),
    slow: up('한기', 3, 70, 1.6, (l) => 35 + 10 * l, '둔화', '%'),
    hold: up('서리 지속', 3, 55, 1.6, (l) => +(2 + 0.8 * l).toFixed(1), '지속', '초'),
  },
  cauldron: {
    fire: up('화력', 20, 60, 1.5, (l) => 11 * 1.36 ** l, '화상'),
    range: up('긴 불길', 3, 70, 1.6, (l) => 8.5 + 1.3 * l, '거리'),
    hold: up('끈끈한 기름', 3, 55, 1.6, (l) => 3 + 1.5 * l, '지속', '초'),
    melt: up('갑옷 녹이기', 5, 60, 1.6, (l) => 20 * l, '갑옷 -', '%'),
  },
  storm: {
    damage: up('전압', 20, 85, 1.5, (l) => 50 * 1.32 ** l, '피해'),
    rate: up('충전 속도', 7, 80, 1.5, (l) => 0.5 * (1 + 0.2 * l), '초당'),
    chain: up('연쇄', 5, 85, 1.6, (l) => 3 + l, '적'),
    stun: up('감전', 3, 90, 1.6, (l) => +(0.3 * l).toFixed(1), '기절', '초'),
  },
  banner: {
    damage: up('용맹', 7, 65, 1.5, (l) => 25 + 9 * l, '피해 +', '%'),
    rate: up('북소리', 6, 65, 1.5, (l) => 20 + 6 * l, '연사 +', '%'),
    range: up('높은 깃발', 3, 60, 1.6, (l) => 10 + 1.5 * l, '범위'),
    loot: up('전리품', 3, 75, 1.7, (l) => 15 * l, '금화 +', '%'),
  },
};
export const TOWERS = {
  archer:   { name: '궁수탑',    cost: 60,  range: 17, desc: '빠르게 한 명씩 쏩니다' },
  frost:    { name: '서리탑',    cost: 80,  range: 16, desc: '얼음 화살로 무리를 느리게 합니다' },
  cauldron: { name: '화염 가마', cost: 90,  desc: '가까운 적을 모두 태웁니다. 길 바로 옆에 두세요' },
  ballista: { name: '쇠뇌탑',    cost: 110, range: 21, desc: '갑옷을 뚫고 여럿을 꿰뚫습니다' },
  banner:   { name: '군기탑',    cost: 110, desc: '공격하지 않고, 범위 안의 탑을 강하게 합니다' },
  catapult: { name: '투석탑',    cost: 130, range: 23, desc: '바위로 무리를 한꺼번에 때립니다' },
  storm:    { name: '번개탑',    cost: 160, range: 16, desc: '번개가 적 사이를 옮겨 다니며 갑옷을 절반 뚫습니다' },
};
export const baseRange = (type) => TOWERS[type].range ?? UPGRADES[type].range.value(0);
// 강화 횟수가 이만큼 쌓이면 탑의 모습이 바뀐다
export const TOWER_LOOKS = [0, 3, 7];

export const WALLS = [
  { name: '목책',   cost: 40,  hp: 160 },
  { name: '돌벽',   cost: 80,  hp: 400 },
  { name: '철갑벽', cost: 160, hp: 900 },
  { name: '흑철벽', cost: 380, hp: 2200 },
  { name: '왕의 성벽', cost: 1000, hp: 6000 },
];
export const GATES = [
  { name: '나무 성문', cost: 0,   hp: 300 },
  { name: '철띠 성문', cost: 120, hp: 650 },
  { name: '강철 성문', cost: 260, hp: 1300 },
  { name: '흑철 성문', cost: 650, hp: 3200 },
  { name: '왕의 성문', cost: 1800, hp: 9000 },
  { name: '용비늘 성문', cost: 5000, hp: 24000 },
];
export const REPAIR_COST_PER_HP = 0.12;
export const SELL_RATE = 0.6;

// 바위 굴리기: 누른 곳부터 길을 따라 length만큼 굴러 내려간다. 피해는 최대 체력의 비율이라 뒤로 가도 약해지지 않는다.
export const ROLL = { cooldown: 30, length: 130, radius: 3.1, from: 16, to: 44, share: 0.3, bossShare: 0.1, push: 14, bossPush: 5, stun: 0.7 };

// 건설 규칙: 탑은 길과 다른 탑에서 떨어진 산비탈 어디든, 방벽은 길 위 어디든
export const BUILD = { pathGap: 3.9, towerGap: 4.3, wallGap: 14, wallFrom: 45, wallToGate: 9, maxWalls: 6, costGrowth: 0.14 };

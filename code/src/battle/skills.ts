import { ALL_DIRS, dirTo, dist, getUnit, inBounds, isFloor, isOpen, onBoard, propAt, sides, step, terrainAt, unitAt } from './board';
import { josa } from '../ui/josa';
import { shapeTiles } from './enemy';
import {
  Ctx,
  critFor,
  damage,
  goAway,
  knockDown,
  LUCK,
  loseMorale,
  pullUnit,
  pushProp,
  pushUnit,
  removeProp,
  damageProp,
  syncCarried,
  tokenBonus,
} from './rules';
import { PROPS, type BattleState, type Dir, type Pos, type Prop, type SkillId, type Unit } from './types';
import { checkMaou, maouTargets, resolveMaou } from './maou';

export interface SkillMeta {
  name: string;
  desc: string;
  /** 장갑 기술: 문양의 떨림(20%)이 붙는다 */
  glove?: boolean;
  /** 행동을 쓰지 않는다(턴마다 한 번) */
  free?: boolean;
  /** 쓰고 나서 쉬는 턴 */
  cooldown?: number;
  /** 대상을 고른 뒤 한 칸을 더 고른다(던질 곳·세울 곳·흘릴 쪽) */
  second?: string;
  /** 필살기: 기세가 가득 찼을 때만 쓴다(컷인) */
  ult?: boolean;
  /** 마력(소환 지휘전) */
  cost?: number;
}

export const SKILLS: Record<SkillId, SkillMeta> = {
  push: { name: '밀기', desc: '곁의 적을 2칸 밀어낸다. 통나무·바퀴·통은 막힐 때까지 굴러간다. 무언가에 부딪히면 넘어진다.', glove: true },
  throw: {
    name: '던지기',
    desc: '곁의 사물을 들어 2~3칸 앞으로 던진다. 맞은 적은 1 피해 + 넘어짐. 나무판·통나무는 물에 떨어지면 다리가 된다.',
    glove: true,
    second: '던질 곳',
  },
  raise: { name: '세우기', desc: '곁의 사물을 2칸 안 빈칸에 옮겨 세운다. 세운 사물은 더 단단한 막이가 된다.', second: '세울 곳' },
  shout: {
    name: '「흘려요!」',
    desc: '사라이에게 외쳐, 사라이 곁의 적을 옆으로 2칸 흘려보내게 한다. 행동을 쓰지 않는다(턴마다 한 번).',
    free: true,
    second: '흘려보낼 쪽',
  },
  carry: { name: '업기', desc: '곁의 소엔을 업는다. 업은 채로 탈출 칸에 들어서면 함께 빠져나간다. 업은 동안은 손을 못 쓴다.' },
  drop: { name: '내려놓기', desc: '업은 사람을 곁의 빈칸에 내려놓는다.' },
  lasso: { name: '밧줄', desc: '3칸 안 한 줄에 선 적의 발목을 감아 1칸 끌어당기고 넘어뜨린다.', glove: true, cooldown: 1 },
  trip: { name: '곡괭이 걸기', desc: '곁의 적을 곡괭이 자루로 걸어 넘어뜨리고 1 피해.' },
  ult: {
    name: '헤라클레스의 일손',
    desc: '곁의 사물을 들어 한 줄을 통째로 쓸어 낸다. 맞은 적은 죽지 않고 1 피해 + 넘어짐 + 버팀 -2. 기세가 가득 찼을 때만.',
    second: '쓸어 낼 쪽',
    ult: true,
  },
  whip: { name: '빛의 채찍', desc: '곁의 적의 공격을 받아 옆으로 2칸 흘려보낸다. 무언가에 부딪히면 넘어진다.', second: '흘려보낼 쪽' },
  bind: { name: '묶기', desc: '2칸 안의 넘어진 적을 빛으로 묶는다. 다음 턴을 통째로 쉬고 버팀 -2.', cooldown: 1 },
  heal: { name: '치유', desc: '2칸 안의 아군(자신 포함) 체력 +1.', cooldown: 1 },
  thicket: { name: '덤불 벽', desc: '2칸 안 빈칸에 덤불을 키운다. 길을 막고, 밀린 적이 부딪힌다.', cooldown: 1 },
  roots: { name: '뿌리 묶기', desc: '2칸 안의 적은 다음 턴에 움직이지 못한다(버팀 -1). 넘어진 적이면 아예 묶는다.', cooldown: 1 },
  birds: { name: '그림자 새', desc: '3칸 안 적의 눈을 가린다. 이번 공격이 빗나갈 확률 +50%.', cooldown: 1 },
  pull: { name: '끌어당기기', desc: '3칸 안 한 줄에 선 적을 2칸 끌어당긴다. 사이에 물이 있으면 빠진다.' },
  wind: { name: '바람 밀기', desc: '곁의 적을 1칸 밀어낸다. 무언가에 부딪히면 넘어진다.' },
  spear: { name: '창 찌르기', desc: '한 줄 2칸 안의 적에게 1 피해.' },
  bash: { name: '방패 밀치기', desc: '곁의 적을 1칸 밀어낸다. 무언가에 부딪히면 넘어진다.' },
  slash: { name: '일격', desc: '곁의 적을 벤다. 2 피해. 전공 증표가 쌓일수록 세진다(3개부터 +1, 6개부터 +2).' },
  mark: {
    name: '증표의 일격',
    desc: '둘레 8칸을 한꺼번에 벤다. 2 피해(증표만큼 더). 쓰러뜨린 수만큼 전공 증표가 쌓인다. 기세가 가득 찼을 때만.',
    ult: true,
  },
  shoot: { name: '활쏘기', desc: '한 줄 4칸 안, 처음 닿는 적에게 1 피해.' },
  hook: {
    name: '도르래 갈고리',
    desc: '곁의 도르래 밧줄을 세게 당긴다. 갈고리가 금빛 점선 줄을 휩쓸어, 그 줄의 적은 1 피해 + 넘어짐. 2턴 쉰다.',
    cooldown: 2,
  },
  scatter: {
    name: '돌 흩뿌리기',
    desc: '한 줄 2~3칸 앞에 둥근 돌을 흩뿌린다. 그 칸과 양옆에 돌이 깔리고, 그 자리의 적은 넘어진다(가운데는 1 피해 더). 돌 깔린 칸에 들어선 적은 걸려 넘어진다.',
    glove: true,
    cooldown: 1,
  },
  grab: { name: '허리띠 잡아채기', desc: '곁의 적의 허리띠를 붙잡아 옆으로 잡아채 넘어뜨린다. 무언가에 부딪히면 1 피해 더.', glove: true, second: '넘어뜨릴 쪽' },
  tow: { name: '밧줄 던지기', desc: '3칸 안 한 줄에 선, 업을 수 있는 동료에게 밧줄을 던져 2칸 끌어온다. 사이의 물은 끌려서 건넌다.', cooldown: 1 },
  roll: { name: '굴리기', desc: '곁의 통나무 · 통 · 바퀴를 굴린다(막힐 때까지). 물에 빠진 통나무는 다리가 된다.' },
  chop: { name: '도끼 자루', desc: '곁의 적을 도끼 자루로 후려 넘어뜨린다. 1 피해.' },
  blade: { name: '검', desc: '곁의 적을 벤다. 2 피해(「벼린 날」이면 +1). 체력이 0이 되면 쓰러지고 증표가 하나 쌓인다.' },
  combo: { name: '연속 베기', desc: '곁의 적을 베고, 그 뒤 칸의 적까지 이어 벤다(각 2 피해, 「벼린 날」이면 +1). 2턴 쉰다.', cooldown: 2 },
  taunt: { name: '도발', desc: '둘레 2칸 적의 이번 공격을 루카에게로 돌린다. 루카를 칠 수 없는 자리의 적은 공격을 거둔다. 3턴 쉰다.', cooldown: 3 },
  trap: { name: '덫 놓기', desc: '2칸 안 빈칸에 덫을 놓는다. 그 칸에 들어선 적은 걸려 넘어진다. 3턴 쉰다.', cooldown: 3 },
  firstaid: { name: '응급 주문', desc: '곁의 동료(자신 포함) 체력 +2. 2턴 쉰다.', cooldown: 2 },
  cleave: { name: '휩쓸기', desc: '곁의 적과 그 양옆 칸을 한꺼번에 벤다(각 1 피해). 1턴 쉰다.', cooldown: 1 },
  shove: { name: '방패 치기', desc: '곁의 적을 방패로 쳐 1칸 밀고 넘어뜨린다.' },
  flame: { name: '불꽃 검', desc: '한 줄 3칸 안, 처음 닿는 적에게 2 피해. 1턴 쉰다.', cooldown: 1 },
  polesweep: { name: '창 자루 걸기', desc: '한 줄 2칸 안의 적을 창 자루로 걸어 넘어뜨린다(피해 없음). 1턴 쉰다.', cooldown: 1 },
  snare: { name: '발 묶는 주문', desc: '3칸 안의 적은 다음 턴에 움직이지 못한다(버팀 -1). 1턴 쉰다.', cooldown: 1 },
  cut: { name: '뿌리 끊기', desc: '곁의 묶인 동료를 감은 뿌리를 한 줄 끊는다. 다 끊으면 풀려나 다음 턴부터 움직인다.' },
  pin: { name: '짓누르기', desc: '곁의 적에게 몸을 던진다. 넘어진 적이면 깔아 묶고(1 피해, 다음 턴을 통째로 쉰다), 서 있으면 1칸 밀어낸다(부딪히면 넘어진다).' },
  // 3막 후반(막별/3막후반.md 5절)
  sword: { name: '검', desc: '곁의 적을 벤다. 2 피해.' },
  sluice: { name: '수문 돌리기', desc: '곁의 녹슨 수문 손잡이를 장갑으로 돌린다. 금빛 점선의 물길이 쏟아져, 그 줄의 적은 물살에 실려 판 밖으로 나간다(죽지 않는다).', glove: true },
  ring: { name: '반지', desc: '판마다 한 번. 반지를 끼고 3칸 안 빈칸으로 보이지 않게 건너간다(사이에 적이 있어도 지난다).' },
  catch: { name: '칼날 붙잡기', desc: '곁의 적의 칼날을 장갑으로 움켜쥔다 — 그 적은 이번 턴에 치지 못한다. 잿빛 칼이면 한기가 스며 차일이 1 피해를 입고, 붙잡힌 그 칼은 도끼 자루에 맞으면 부러진다.', glove: true, cooldown: 1 },
  pry: { name: '돌 빼기', desc: '곁의 핵심 돌(드위크가 짚어 준 돌) 이음새에 쇠못을 꽂아 비틀어 뺀다. 붉은 테 칸이 무너져, 그 자리의 적은 돌더미에 묶인다.', glove: true },
  // 4막(막별/4막.md 6.1)
  clang: { name: '쇠 두드리기', desc: '4칸 안 빈칸 하나에 쇠를 두드린다. 그 칸에서 6칸 안의 눈 없는 것들은 이번에 칠 것을 거두고, 다음 차례에 그 칸 쪽으로 걷기만 한다. 1턴 쉰다.', cooldown: 1 },
  shackle: { name: '사슬 묶기', desc: '곁의 눈 없는 것을 사슬로 묶는다(3턴 움직이지 못함). 곁에 수레 · 바퀴 · 짐 더미가 있으면 거기에 옭아매어 영영 움직이지 못한다. 2턴 쉰다.', cooldown: 2 },
  lull: { name: '잠재우기', desc: '곁의 눈 없는 것 하나를 잠재운다 — 다시 일어나지 않는다. 소엔은 체력이 1 준다(「이야기」 난이도는 대가 없음). 1턴 쉰다.', cooldown: 1 },
  bolt: { name: '빗장 비틀기', desc: '문 자리(금빛 칸)가 모두 막혔을 때, 2칸 안의 문에 붙어 수레와 짐 더미의 쇠 이음쇠를 맨손으로 비틀어 빗장을 건다. 문이 닫힌다.', glove: true },
  swing: { name: '문짝 돌려세우기', desc: '곁의 수레 · 통 · 헐거운 짐 더미의 무게중심을 들어, 3칸 안의 빈 문 자리(금빛 칸)로 돌려 앉힌다.', glove: true },
  haul: { name: '끌어내기', desc: '곁의, 진창에 빠진 동료를 잡아끈다. 다 끌어내면 다음 턴부터 움직인다.' },
  // 5막(막별/5막.md 7절)
  unbar: { name: '빗장 풀기', desc: '곁의 굵은 빗장을 장갑으로 비틀어 뺀다. 빗장 셋이 다 빠지면 수문이 젖혀지고 물이 옛 물길로 빠진다.', glove: true },
  winch: { name: '사슬 풀기', desc: '곁의 성문 도르래의 사슬을 거꾸로 감아 푼다. 닫힌 성문이 올라간다.', glove: true },
  // 6막(막별/6막.md 7절 · 용사6막.md 5 · 6절 · 마왕6막.md 5절)
  axle: { name: '축 풀기', desc: '곁의 보급 수레 바퀴 축과 굄목을 장갑으로 살짝 풀어 둔다. 협로에 들어서면 수레가 엉긴다.', glove: true },
  climb: { name: '넘어 오르기', desc: '곁의 돌벽을 손끝으로 짚어 기어올라, 돌벽 너머 빈칸으로 내려선다.', glove: true },
  fling: { name: '「나를 던져!」', desc: '곁의 드위크를 들어 2 ~ 4칸 앞 한 줄의 빈칸으로 던진다. 내려선 자리 둘레 8칸의 적이 모두 넘어진다. 판마다 한 번.', glove: true, second: '던질 곳' },
  uncover: { name: '천을 걷는다', desc: '곁의 서리 낀 수레의 천을 걷는다. 되세운 병사 넷이 일어나 목을 메운다. 되돌릴 수 없다.' },
  pierce: { name: '장막을 뚫는 칼', desc: '곁의 마왕을 벤다. 장막이 이 칼만은 세지 않는다. 2 피해.' },
  rally: { name: '대열 세우기', desc: '곁의 동료(자신 포함)를 노린 이번 적 차례의 공격이 1 약해진다. 3턴 쉰다.', cooldown: 3 },
  unravel: { name: '실 끊기', desc: '3칸 안 눈 없는 것 하나의 실을 끊어 눕힌다 — 다시 일어나지 않는다. 2턴 쉰다.', cooldown: 2 },
  wave: { name: '검은 파도', desc: '마력 4. 마왕 곁 한쪽으로 다섯 칸, 그 줄의 센 적을 모두 2칸 쓸어 밀고 넘어뜨린다. 셈 밖의 약한 손은 비껴간다. 2턴 쉰다.', cooldown: 2, cost: 4 },
  unveil: { name: '장막을 거둔다', desc: '장막을 거둔다. 칼도, 마법도 없이. 셈 목록이 「어린 손」까지 닿아 그 아이가 보이고, 4칸 안까지 다가왔을 때만.' },
  // 마왕 루트 소환 지휘전(막별/마왕1-4막.md 6절). 소환은 행동을 쓰지 않는다(마력만큼 여러 번)
  sm_guard: { name: '근위 정예', desc: '마력 3. 소환진이나 마왕 곁 빈칸에 근위 정예를 부른다(체력 4 · 이동 3 · 창 찌르기 2칸 피해 2). 부른 차례에는 움직이지 못한다.', free: true, cost: 3 },
  sm_hound: { name: '그림자 사냥개', desc: '마력 2. 그림자 사냥개를 부른다(체력 2 · 이동 5 · 곁의 적을 물어 넘어뜨린다). 셈 밖의 약한 손을 쫓기 좋다.', free: true, cost: 2 },
  sm_gargoyle: { name: '돌 가고일', desc: '마력 4. 돌 가고일을 부른다(체력 7 · 이동 2 · 곁의 적을 돌 주먹으로 1칸 밀쳐 넘어뜨린다). 길을 막아선다.', free: true, cost: 4 },
  sm_wyvern: { name: '와이번', desc: '마력 5. 와이번을 부른다(체력 3 · 이동 5 · 벽 · 물 · 사람 위를 날아 넘는다 · 곁의 적에게 피해 2).', free: true, cost: 5 },
  gravity: { name: '중력 짓누르기', desc: '마력 3. 4칸 안 3×3을 짓누른다. 그 안의 센 적은 모두 넘어지고 1 피해. 셈 밖의 약한 손은 비껴간다. 1턴 쉰다.', cooldown: 1, cost: 3 },
  veil: { name: '어둠의 장막', desc: '마력 2. 이번 적 차례에 마왕 둘레 2칸에 떨어지는 센 적의 공격을 튕긴다(버팀이 다할 때까지). 셈 밖의 약한 손은 그냥 지나간다.', cost: 2 },
  lance: { name: '어둠의 창', desc: '마력 2. 5칸 안의 센 적 하나에 피해 2(갑옷이면 4).', cost: 2 },
  wardwall: { name: '결계 벽', desc: '마력 3. 4칸 안에 세 칸짜리 결계 벽을 세운다. 3턴 동안 센 적은 그 칸에 들어서지 못한다(약한 손은 지나간다).', cost: 3 },
  shadow: { name: '그림자 사슬', desc: '마력 2. 4칸 안의 센 적 하나를 2턴 묶는다(이번 공격도 거둔다).', cost: 2 },
  pike: { name: '창 찌르기', desc: '한 줄 2칸 안의 적에게 2 피해.' },
  bite: { name: '물어 넘어뜨리기', desc: '곁의 적을 물어 넘어뜨린다. 1 피해.' },
  smash: { name: '돌 주먹', desc: '곁의 적을 1칸 밀쳐 넘어뜨린다(부딪히면 1 피해).' },
  swoop: { name: '내리꽂기', desc: '곁의 적에게 2 피해.' },
  'item.pickaxe': { name: '곡괭이', desc: '(주운 것, 한 번) 곁의 적을 걸어 넘어뜨리고 1 피해.' },
  'item.rope': { name: '밧줄', desc: '(주운 것, 한 번) 3칸 안 한 줄의 적을 1칸 끌어당기고 넘어뜨린다.' },
  'item.shovel': { name: '삽', desc: '(주운 것, 한 번) 곁의 적에게 흙을 끼얹어 이번 공격을 막는다.' },
  'item.crowbar': { name: '쇠지레', desc: '(주운 것, 한 번) 곁의 적이나 사물을 3칸 밀어낸다. 바위도 움직인다.' },
};

export interface Target {
  at: Pos;
  /** 두 번째로 고를 칸(던질 곳 등). 없으면 at 하나로 끝 */
  to?: Pos[];
}

const ITEM_SKILLS: Partial<Record<SkillId, Unit['item']>> = {
  'item.pickaxe': 'pickaxe',
  'item.rope': 'rope',
  'item.shovel': 'shovel',
  'item.crowbar': 'crowbar',
};

/** 인물이 지금 쓸 수 있는 기술 목록(가진 물건의 기술 포함) */
export function skillsOf(u: Unit): SkillId[] {
  const list = [...u.skills];
  if (u.item) {
    const id = Object.entries(ITEM_SKILLS).find(([, k]) => k === u.item)?.[0] as SkillId | undefined;
    if (id) list.push(id);
  }
  return list;
}

const adjacent = (s: BattleState, p: Pos): Pos[] => ALL_DIRS.map((d) => step(p, d)).filter((q) => inBounds(s, q));
const enemyAt = (s: BattleState, p: Pos): Unit | null => {
  const u = unitAt(s, p);
  // 칠 수 없는 상대(차일 · 정령)는 기술의 대상이 되지 않는다
  return u && u.side === 'enemy' && !u.untouchable ? u : null;
};
/** 눈 없는 것(아직 영영 묶이지 않은) */
const undeadAt = (s: BattleState, p: Pos): Unit | null => {
  const u = enemyAt(s, p);
  return u?.undead && u.bound < 50 ? u : null;
};
/** 사슬을 옭아맬 수 있는 것 */
const ANCHORS = new Set(['cart', 'wheel', 'stack', 'crates', 'frostcart', 'orecart', 'barrel', 'minecart']);
/** 문 자리(금빛 칸): B17 의 닫을 문 */
const gateTiles = (s: BattleState): Pos[] => {
  const out: Pos[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.marks[y * s.w + x] === 'target') out.push({ x, y });
  return out;
};
/** 문짝으로 돌려 앉힐 수 있는 것(헐거운 짐 더미 · 수레 · 통) */
const SWINGS = new Set(['cart', 'barrel', 'stack']);
/** 사물 p 에서 3칸 안의 가장 가까운 빈 문 자리 */
const swingSpot = (s: BattleState, p: Pos): Pos | null =>
  gateTiles(s)
    .filter((g) => isOpen(s, g) && dist(g, p) <= 3)
    .sort((a, b) => dist(a, p) - dist(b, p) || a.y * s.w + a.x - (b.y * s.w + b.x))[0] ?? null;
const within = (s: BattleState, p: Pos, r: number): Pos[] => {
  const out: Pos[] = [];
  for (let y = p.y - r; y <= p.y + r; y++)
    for (let x = p.x - r; x <= p.x + r; x++) {
      const q = { x, y };
      if (inBounds(s, q) && dist(p, q) <= r) out.push(q);
    }
  return out;
};

/** p 에서 한 줄로 r칸 안, 사이가 비어 있는(물은 괜찮음) 적 */
function lineEnemies(s: BattleState, p: Pos, r: number, minDist = 1): Pos[] {
  const out: Pos[] = [];
  for (const d of ALL_DIRS) {
    for (let k = 1; k <= r; k++) {
      const q = step(p, d, k);
      if (!inBounds(s, q) || terrainAt(s, q) === 'wall' || propAt(s, q)) break;
      const u = unitAt(s, q);
      if (u) {
        if (u.side === 'enemy' && !u.untouchable && k >= minDist) out.push(q);
        break;
      }
    }
  }
  return out;
}

const liftables = (s: BattleState, p: Pos): Pos[] => adjacent(s, p).filter((q) => PROPS[propAt(s, q)?.kind ?? 'rock'].lift && !!propAt(s, q));

/** 도르래 갈고리가 휩쓰는 줄(판의 hook 표시) */
export function hookTiles(s: BattleState): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.marks[y * s.w + x] === 'hook') out.push({ x, y });
  return out;
}

/** 밧줄로 끌려와 내려설 칸: back 쪽 2칸(안 되면 1칸) 중 설 수 있는 빈칸. 사이의 물은 끌려서 건넌다 */
function towLanding(s: BattleState, from: Pos, back: Dir): Pos | null {
  const one = step(from, back);
  const two = step(from, back, 2);
  const passable = (p: Pos) => inBounds(s, p) && terrainAt(s, p) !== 'wall' && !propAt(s, p) && !unitAt(s, p);
  if (passable(one) && isOpen(s, two)) return two;
  return isOpen(s, one) ? one : null;
}

/** 둘레 8칸(벽은 빼고) */
export const ring8 = (s: BattleState, p: Pos): Pos[] => {
  const out: Pos[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const q = { x: p.x + dx, y: p.y + dy };
      if (inBounds(s, q) && terrainAt(s, q) !== 'wall') out.push(q);
    }
  return out;
};

/** 옆으로 흘릴 두 칸(돕는 사람 → 적 방향의 양옆) */
function deflectSpots(s: BattleState, helper: Pos, foe: Pos): Pos[] {
  const d = dirTo(helper, foe);
  if (d === null) return [];
  return sides(d)
    .map((sd) => step(foe, sd))
    .filter((q) => inBounds(s, q));
}

/** 「흘려요!」를 받아 줄 사람(빛의 채찍을 가진 아군, 외치는 사람에게서 4칸 안) */
function deflectors(s: BattleState, caller: Unit): Unit[] {
  return s.units.filter((a) => a.side === 'ally' && onBoard(a) && a.skills.includes('whip') && dist(a.pos, caller.pos) <= 4);
}

export interface SkillCheck {
  ok: boolean;
  why?: string;
}

export function checkSkill(s: BattleState, u: Unit, skill: SkillId): SkillCheck {
  const meta = SKILLS[skill];
  if (s.phase !== 'player' || u.side !== 'ally' || !onBoard(u)) return { ok: false, why: '지금은 못 한다' };
  if (u.tied) return { ok: false, why: '뿌리에 묶여 있다' };
  if (meta.free) {
    if (skill === 'shout' && s.shoutUsed) return { ok: false, why: '이번 턴에 이미 외쳤다' };
  } else if (u.acted) return { ok: false, why: '이미 행동했다' };
  const cd = u.cd[skill] ?? 0;
  if (cd > 0) return { ok: false, why: `${cd}턴 뒤에 다시 쓸 수 있다` };
  if (u.carrying && skill !== 'drop' && skill !== 'shout') return { ok: false, why: '업은 채로는 손을 못 쓴다' };
  if (meta.ult && s.momentum < LUCK.momentumMax) return { ok: false, why: '기세가 아직 덜 찼다' };
  const itemKind = ITEM_SKILLS[skill];
  if (itemKind && u.item !== itemKind) return { ok: false, why: '가진 물건이 아니다' };
  if (skill === 'ring' && s.flags?.ring) return { ok: false, why: '반지는 판마다 한 번만' };
  if (skill === 'pry' && !s.flags?.seen) return { ok: false, why: '어느 돌인지 모른다 — 드위크가 돌담 곁에 서야 한다' };
  if (skill === 'bolt' && (s.flags?.phase ?? 1) < 2) return { ok: false, why: '아직 때가 아니다 — 창병 대오가 문 밖으로 나가야 한다' };
  const maouWhy = checkMaou(s, skill);
  if (maouWhy) return { ok: false, why: maouWhy };
  if (!targetsFor(s, u, skill).length) return { ok: false, why: '닿는 대상이 없다' };
  return { ok: true };
}

export function targetsFor(s: BattleState, u: Unit, skill: SkillId): Target[] {
  const here = u.pos;
  const T = (list: Pos[]): Target[] => list.map((at) => ({ at }));
  switch (skill) {
    case 'push':
      return T(
        adjacent(s, here).filter((q) => {
          const o = propAt(s, q);
          return !!enemyAt(s, q) || (!!o && PROPS[o.kind].pushable);
        }),
      );
    case 'throw': {
      const to: Pos[] = [];
      for (const d of ALL_DIRS) {
        for (let k = 1; k <= 3; k++) {
          const q = step(here, d, k);
          if (!inBounds(s, q) || terrainAt(s, q) === 'wall') break;
          if (k >= 2 && unitAt(s, q)?.side !== 'ally') to.push(q);
        }
      }
      return to.length ? liftables(s, here).map((at) => ({ at, to })) : [];
    }
    case 'raise': {
      const to = within(s, here, 2).filter((q) => isOpen(s, q));
      return to.length ? liftables(s, here).map((at) => ({ at, to })) : [];
    }
    case 'ult': {
      const to = adjacent(s, here).filter((q) => terrainAt(s, q) !== 'wall');
      return liftables(s, here).map((at) => ({ at, to }));
    }
    case 'shout': {
      const out: Target[] = [];
      for (const a of deflectors(s, u)) {
        for (const q of adjacent(s, a.pos)) {
          if (!enemyAt(s, q)) continue;
          const to = deflectSpots(s, a.pos, q);
          const prev = out.find((t) => t.at.x === q.x && t.at.y === q.y);
          if (prev) prev.to = [...(prev.to ?? []), ...to];
          else if (to.length) out.push({ at: q, to });
        }
      }
      return out;
    }
    case 'whip':
      return adjacent(s, here)
        .filter((q) => !!enemyAt(s, q))
        .map((at) => ({ at, to: deflectSpots(s, here, at) }))
        .filter((t) => t.to.length > 0);
    case 'carry':
      if (u.carrying) return [];
      return T(adjacent(s, here).filter((q) => !!unitAt(s, q)?.carryable && unitAt(s, q)?.side === 'ally'));
    case 'drop':
      return u.carrying ? T(adjacent(s, here).filter((q) => isOpen(s, q))) : [];
    case 'lasso':
    case 'item.rope':
      return T(lineEnemies(s, here, 3, 2));
    case 'pull':
      return T(lineEnemies(s, here, 3, 2));
    case 'trip':
    case 'chop':
    case 'item.pickaxe':
    case 'wind':
    case 'bash':
    case 'slash':
    case 'blade':
    case 'combo':
    case 'cleave':
    case 'shove':
    case 'pin':
    case 'sword':
      return T(adjacent(s, here).filter((q) => !!enemyAt(s, q)));
    case 'flame':
      return T(lineEnemies(s, here, 3));
    case 'polesweep':
      return T(lineEnemies(s, here, 2).filter((q) => !enemyAt(s, q)?.down));
    case 'snare':
      return T(within(s, here, 3).filter((q) => !!enemyAt(s, q) && !enemyAt(s, q)!.rooted));
    case 'taunt': {
      const near = s.units.some((e) => e.side === 'enemy' && onBoard(e) && !e.untouchable && dist(e.pos, here) <= 2 && s.intents.some((i) => i.by === e.id && i.target !== u.id));
      return near ? [{ at: { ...here } }] : [];
    }
    case 'trap':
      return T(within(s, here, 2).filter((q) => isOpen(s, q) && !(s.stones ?? []).some((t) => t.x === q.x && t.y === q.y)));
    case 'firstaid':
      return T(
        [here, ...adjacent(s, here)].filter((q) => {
          const a = unitAt(s, q);
          return !!a && a.side === 'ally' && a.hp < a.maxHp;
        }),
      );
    case 'cut':
      return T(adjacent(s, here).filter((q) => (unitAt(s, q)?.tied ?? 0) > 0));
    case 'mark':
      return ring8(s, here).some((q) => !!enemyAt(s, q)) ? [{ at: { ...here } }] : [];
    case 'shoot':
      return T(lineEnemies(s, here, 4));
    case 'hook': {
      const pulley = adjacent(s, here).find((q) => propAt(s, q)?.kind === 'pulley');
      return pulley && hookTiles(s).length ? T([pulley]) : [];
    }
    case 'scatter': {
      const out: Pos[] = [];
      for (const d of ALL_DIRS) {
        for (let k = 1; k <= 3; k++) {
          const q = step(here, d, k);
          if (!inBounds(s, q) || terrainAt(s, q) === 'wall') break;
          if (k >= 2 && isFloor(terrainAt(s, q)) && !propAt(s, q) && unitAt(s, q)?.side !== 'ally') out.push(q);
        }
      }
      return T(out);
    }
    case 'grab':
      return adjacent(s, here)
        .filter((q) => !!enemyAt(s, q))
        .map((at) => ({ at, to: deflectSpots(s, here, at) }))
        .filter((t) => t.to.length > 0);
    case 'tow': {
      const out: Pos[] = [];
      for (const d of ALL_DIRS) {
        for (let k = 1; k <= 3; k++) {
          const q = step(here, d, k);
          if (!inBounds(s, q) || terrainAt(s, q) === 'wall' || propAt(s, q)) break;
          const a = unitAt(s, q);
          if (!a) continue;
          if (k >= 2 && a.side === 'ally' && a.carryable && towLanding(s, q, ((d + 2) % 4) as Dir)) out.push(q);
          break;
        }
      }
      return T(out);
    }
    case 'roll':
      return T(adjacent(s, here).filter((q) => !!propAt(s, q) && PROPS[propAt(s, q)!.kind].rolls));
    case 'sluice': {
      if (s.flags?.flooded) return [];
      const gate = adjacent(s, here).find((q) => propAt(s, q)?.kind === 'sluice');
      return gate && hookTiles(s).length ? T([gate]) : [];
    }
    case 'ring':
      if (s.flags?.ring) return [];
      return T(within(s, here, 3).filter((q) => isOpen(s, q)));
    case 'catch':
      return T(adjacent(s, here).filter((q) => !!enemyAt(s, q) && !enemyAt(s, q)!.down));
    case 'pry': {
      if (!s.flags?.seen) return [];
      const key = adjacent(s, here).find((q) => propAt(s, q)?.kind === 'keystone');
      const caught = s.units.some((e) => e.side === 'enemy' && onBoard(e) && !e.untouchable && s.marks[e.pos.y * s.w + e.pos.x] === 'roof');
      return key && caught ? T([key]) : [];
    }
    case 'clang': {
      // 4칸 안 빈칸 가운데, 6칸 안에 눈 없는 것이 하나라도 있는 칸
      const walkers = s.units.filter((e) => e.side === 'enemy' && e.undead && onBoard(e) && e.bound < 50);
      if (!walkers.length) return [];
      return T(within(s, here, 4).filter((q) => isOpen(s, q) && walkers.some((e) => dist(e.pos, q) <= 6)));
    }
    case 'shackle':
      return T(adjacent(s, here).filter((q) => !!undeadAt(s, q)));
    case 'lull': {
      // 물을 탄 빛(B22 · B23): 물길이 찼으면 물길 칸의 눈 없는 것에게도 닿는다
      const near = adjacent(s, here).filter((q) => !!undeadAt(s, q));
      if (!s.flags?.wetLull || !s.flags?.flooded) return T(near);
      const wet = hookTiles(s).filter((q) => !!undeadAt(s, q) && !near.some((n) => n.x === q.x && n.y === q.y));
      return T([...near, ...wet]);
    }
    case 'bolt': {
      if (s.flags?.sealed) return [];
      const gate = gateTiles(s);
      if (!gate.length || !gate.every((q) => !!propAt(s, q))) return [];
      return T(gate.filter((g) => dist(g, here) <= 2));
    }
    case 'swing':
      return T(adjacent(s, here).filter((q) => SWINGS.has(propAt(s, q)?.kind ?? '') && !!swingSpot(s, q)));
    case 'haul':
      return T(adjacent(s, here).filter((q) => (unitAt(s, q)?.tied ?? 0) > 0 && unitAt(s, q)?.side === 'ally'));
    case 'unbar':
      return T(adjacent(s, here).filter((q) => propAt(s, q)?.kind === 'bar'));
    case 'winch':
      return s.flags?.gate ? [] : T(adjacent(s, here).filter((q) => propAt(s, q)?.kind === 'pulley'));
    case 'axle':
      return T(adjacent(s, here).filter((q) => propAt(s, q)?.kind === 'supplycart'));
    case 'climb': {
      const out: Pos[] = [];
      for (const d of ALL_DIRS) {
        const a = step(here, d);
        const b = step(here, d, 2);
        if (propAt(s, a)?.kind === 'keepwall' && inBounds(s, b) && isOpen(s, b)) out.push(b);
      }
      return T(out);
    }
    case 'fling': {
      if (!s.flags?.fling || s.flags?.flung) return [];
      const dwikAt = adjacent(s, here).find((q) => unitAt(s, q)?.id === 'dwik');
      if (!dwikAt) return [];
      const to: Pos[] = [];
      for (const d of ALL_DIRS) {
        for (let k = 2; k <= 4; k++) {
          const q = step(here, d, k);
          if (!inBounds(s, q) || terrainAt(s, q) === 'wall') break;
          if (isOpen(s, q)) to.push(q);
        }
      }
      return to.length ? [{ at: dwikAt, to }] : [];
    }
    case 'uncover':
      return s.flags?.uncovered || s.round < (s.flags?.cartAt ?? 0) ? [] : T(adjacent(s, here).filter((q) => propAt(s, q)?.kind === 'frostcart'));
    case 'pierce':
      return s.flags?.pierce ? T(adjacent(s, here).filter((q) => unitAt(s, q)?.id === 'maou' && unitAt(s, q)?.side === 'enemy')) : [];
    case 'rally': {
      const guarded = [here, ...adjacent(s, here)].filter((q) => unitAt(s, q)?.side === 'ally');
      const hit = s.intents.some((i) => i.dmg > 0 && i.tiles.some((t) => guarded.some((g) => g.x === t.x && g.y === t.y)));
      return hit ? [{ at: { ...here } }] : [];
    }
    case 'unravel':
      return T(within(s, here, 3).filter((q) => !!undeadAt(s, q)));
    case 'item.shovel':
      return T(adjacent(s, here).filter((q) => {
        const e = enemyAt(s, q);
        return !!e && s.intents.some((i) => i.by === e.id);
      }));
    case 'item.crowbar':
      return T(adjacent(s, here).filter((q) => !!enemyAt(s, q) || !!propAt(s, q)));
    case 'bind':
      return T(within(s, here, 2).filter((q) => !!enemyAt(s, q)?.down));
    case 'heal':
      return T(
        within(s, here, 2).filter((q) => {
          const a = unitAt(s, q);
          return !!a && a.side === 'ally' && a.hp < a.maxHp;
        }),
      );
    case 'thicket':
      return T(within(s, here, 2).filter((q) => isOpen(s, q)));
    case 'roots':
      return T(within(s, here, 2).filter((q) => !!enemyAt(s, q)));
    case 'birds':
      return T(
        within(s, here, 3).filter((q) => {
          const e = enemyAt(s, q);
          return !!e && !e.blind && s.intents.some((i) => i.by === e.id);
        }),
      );
    case 'spear': {
      const out: Pos[] = [];
      for (const d of ALL_DIRS) {
        const a = step(here, d);
        if (enemyAt(s, a)) {
          out.push(a);
          continue;
        }
        if (!inBounds(s, a) || terrainAt(s, a) === 'wall' || propAt(s, a) || unitAt(s, a)) continue;
        const b = step(here, d, 2);
        if (enemyAt(s, b)) out.push(b);
      }
      return T(out);
    }
    case 'sm_guard':
    case 'sm_hound':
    case 'sm_gargoyle':
    case 'sm_wyvern':
    case 'gravity':
    case 'veil':
    case 'lance':
    case 'wardwall':
    case 'shadow':
    case 'pike':
    case 'bite':
    case 'smash':
    case 'swoop':
    case 'wave':
    case 'unveil':
      return T(maouTargets(s, u, skill));
  }
}

/** 고른 대상이 정말 목록에 있는가 */
export function isValidTarget(s: BattleState, u: Unit, skill: SkillId, at: Pos, to?: Pos): boolean {
  const t = targetsFor(s, u, skill).find((x) => x.at.x === at.x && x.at.y === at.y);
  if (!t) return false;
  if (!t.to) return !to;
  return !!to && t.to.some((q) => q.x === to.x && q.y === to.y);
}

/** 기술을 쓴다. 대상이 맞는지는 부르는 쪽(Battle)이 먼저 확인한다. */
export function resolveSkill(c: Ctx, u: Unit, skill: SkillId, at: Pos, to?: Pos): void {
  const s = c.s;
  const meta = SKILLS[skill];
  const crest = () => {
    if (!meta.glove) return false;
    const hit = c.chance('crest', LUCK.crest[s.difficulty]);
    if (hit) c.emit({ t: 'crest', id: u.id });
    return hit;
  };
  const foe = unitAt(s, at);
  const d = dirTo(u.pos, at);

  switch (skill) {
    case 'push': {
      if (d === null) break;
      const boost = crest();
      if (foe) pushUnit(c, foe, d, boost ? 3 : 2, 1, boost);
      else {
        const o = propAt(s, at);
        if (o?.kind === 'stack' || o?.kind === 'gravel' || o?.kind === 'mound') toppleStack(c, o, d);
        else if (o?.kind === 'crates') {
          // 단단히 쌓인 궤짝(B17): 한 번 밀면 기우뚱하고, 두 번째에 무너진다
          o.kind = 'stack';
          c.emit({ t: 'text', at: { ...at }, text: '궤짝 더미가 기우뚱한다', color: '#e0c080' });
        } else if (o?.kind === 'wedge') {
          // 둑 밑동의 굄돌(B16): 걷어차면 빠져 굴러떨어진다
          removeProp(c, o, 'break');
          s.flags = { ...s.flags, wedges: (s.flags?.wedges ?? 0) + 1 };
          c.emit({ t: 'text', at: { ...at }, text: '굄돌을 걷어찼다', color: '#e0c080' });
        } else if (o) pushProp(c, o, d, boost ? 2 : 1);
      }
      break;
    }
    case 'throw': {
      const o = propAt(s, at);
      if (!o || !to) break;
      throwProp(c, u, o, to, crest());
      break;
    }
    case 'raise': {
      const o = propAt(s, at);
      if (!o || !to) break;
      c.emit({ t: 'place', prop: o.id, from: { ...o.pos }, to: { ...to } });
      o.pos = { ...to };
      o.raised = true;
      o.hp = Math.min(PROPS[o.kind].hp + 1, o.hp + 1);
      break;
    }
    case 'ult': {
      const o = propAt(s, at);
      const dir = to ? dirTo(u.pos, to) : null;
      if (!o || dir === null) break;
      const tiles: Pos[] = [];
      for (let k = 1; ; k++) {
        const q = step(u.pos, dir, k);
        if (!inBounds(s, q) || terrainAt(s, q) === 'wall') break;
        tiles.push(q);
      }
      s.props = s.props.filter((p) => p.id !== o.id);
      c.emit({ t: 'ult', id: u.id, tiles, name: meta.name });
      for (const q of tiles) {
        const e = unitAt(s, q);
        if (!e || e.side !== 'enemy') continue;
        damage(c, e, 1, { crit: critFor(c) });
        knockDown(c, e);
        loseMorale(c, e, 2);
      }
      s.momentum = 0;
      break;
    }
    case 'shout':
    case 'whip': {
      if (!foe || !to) break;
      const helper = skill === 'whip' ? u : deflectors(s, u).find((a) => dist(a.pos, at) === 1);
      if (!helper) break;
      if (skill === 'shout') c.emit({ t: 'shout', id: u.id, ally: helper.id });
      const sd = dirTo(at, to);
      if (sd !== null) pushUnit(c, foe, sd, 2);
      break;
    }
    case 'carry': {
      if (!foe) break;
      foe.carriedBy = u.id;
      foe.moved = true;
      foe.acted = true;
      u.carrying = foe.id;
      syncCarried(s, u);
      c.emit({ t: 'carry', id: foe.id, by: u.id });
      break;
    }
    case 'drop': {
      if (!u.carrying) break;
      const carried = getUnit(s, u.carrying);
      carried.carriedBy = null;
      carried.pos = { ...at };
      u.carrying = null;
      c.emit({ t: 'drop', id: carried.id, at: { ...at } });
      break;
    }
    case 'lasso':
    case 'item.rope': {
      if (!foe) break;
      pullUnit(c, u, foe, skill === 'lasso' && crest() ? 2 : 1, true);
      break;
    }
    case 'trip':
    case 'chop':
    case 'item.pickaxe': {
      if (!foe) break;
      // 원작 42장: 장갑에 붙잡힌 잿빛 칼의 허리를 「대장간의 분노」가 내리쳐 부러뜨린다
      if (skill === 'chop' && foe.brittle && s.flags?.caught === s.round && s.units[s.flags.caughtIdx ?? -1] === foe) {
        foe.brittle = false;
        s.flags = { ...s.flags, broken: 1 };
        c.emit({ t: 'text', at: { ...foe.pos }, text: '잿빛 칼날이 부러졌다!', color: '#e0e0ea' });
      }
      damage(c, foe, 1, { crit: critFor(c) });
      knockDown(c, foe);
      break;
    }
    case 'item.shovel': {
      if (!foe) break;
      s.intents = s.intents.filter((i) => i.by !== foe.id);
      c.emit({ t: 'cancel', id: foe.id, why: '흙먼지에 눈을 감았다' });
      loseMorale(c, foe, 1);
      break;
    }
    case 'item.crowbar': {
      if (d === null) break;
      if (foe) pushUnit(c, foe, d, 3);
      else {
        const o = propAt(s, at);
        if (o) pushProp(c, o, d, 3);
      }
      break;
    }
    case 'bind': {
      if (!foe) break;
      foe.bound = 1;
      c.emit({ t: 'bind', id: foe.id });
      loseMorale(c, foe, 2);
      break;
    }
    case 'heal': {
      const a = unitAt(s, at);
      if (!a) break;
      a.hp = Math.min(a.maxHp, a.hp + 1);
      c.emit({ t: 'heal', id: a.id, amount: 1 });
      break;
    }
    case 'thicket': {
      const id = s.nextPropId++;
      s.props.push({ id, kind: 'bush', pos: { ...at }, hp: PROPS.bush.hp, raised: false });
      c.emit({ t: 'spawnProp', prop: id, at: { ...at } });
      break;
    }
    case 'roots': {
      if (!foe) break;
      if (foe.down) {
        foe.bound = 1;
        c.emit({ t: 'bind', id: foe.id });
        loseMorale(c, foe, 2);
      } else {
        foe.rooted = true;
        c.emit({ t: 'root', id: foe.id });
        loseMorale(c, foe, 1);
      }
      break;
    }
    case 'birds': {
      if (!foe) break;
      foe.blind = true;
      c.emit({ t: 'blind', id: foe.id });
      break;
    }
    case 'pull': {
      if (foe) pullUnit(c, u, foe, 2, false);
      break;
    }
    case 'wind':
    case 'bash': {
      if (foe && d !== null) pushUnit(c, foe, d, 1);
      break;
    }
    case 'spear': {
      if (foe) damage(c, foe, 1, { crit: critFor(c) });
      break;
    }
    case 'slash': {
      if (foe) damage(c, foe, 2 + tokenBonus(s), { crit: critFor(c) });
      break;
    }
    case 'shoot': {
      if (!foe) break;
      // B24 도움 기술: 소엔이 감싼 푸른 화살(눈 없는 것이 다시 일어나지 않는다) · 창을 떨구는 화살(이번 공격을 거둔다)
      if (s.flags?.blueArrow && foe.undead) {
        c.emit({ t: 'text', at: { ...at }, text: '푸른 화살 — 다시 일어나지 않는다', color: '#9fd0ff' });
        goAway(c, foe, 'rest');
        break;
      }
      damage(c, foe, 1, { crit: critFor(c) });
      if (s.flags?.dropArrow && !foe.gone && s.intents.some((i) => i.by === foe.id)) {
        s.intents = s.intents.filter((i) => i.by !== foe.id);
        c.emit({ t: 'cancel', id: foe.id, why: '창을 떨궜다' });
      }
      break;
    }
    case 'mark': {
      const tiles = ring8(s, u.pos);
      c.emit({ t: 'ult', id: u.id, tiles, name: meta.name });
      const dmg = 2 + tokenBonus(s);
      for (const q of tiles) {
        const e = unitAt(s, q);
        if (e && e.side === 'enemy') damage(c, e, dmg, { crit: critFor(c) });
      }
      s.momentum = 0;
      break;
    }
    case 'hook': {
      // 원작 13장: 소엔이 밧줄을 당기고, 갈고리가 정해진 줄을 휩쓴다
      const tiles = hookTiles(s);
      c.emit({ t: 'sweep', id: u.id, tiles });
      for (const q of tiles) {
        const e = enemyAt(s, q);
        if (!e) continue;
        damage(c, e, 1, { crit: critFor(c) });
        knockDown(c, e);
      }
      break;
    }
    case 'scatter': {
      if (d === null) break;
      const boost = crest();
      const tiles = [at, ...sides(d).map((sd) => step(at, sd))].filter((q) => inBounds(s, q) && isFloor(terrainAt(s, q)) && !propAt(s, q));
      s.stones = [...(s.stones ?? []).filter((q) => !tiles.some((t) => t.x === q.x && t.y === q.y)), ...tiles.map((q) => ({ ...q }))];
      c.emit({ t: 'stones', id: u.id, tiles: tiles.map((q) => ({ ...q })) });
      for (const q of tiles) {
        const e = enemyAt(s, q);
        if (!e) continue;
        if (q === at) damage(c, e, 1 + (boost ? 1 : 0), { crit: critFor(c) });
        knockDown(c, e);
      }
      break;
    }
    case 'grab': {
      if (!foe || !to) break;
      const sd = dirTo(at, to);
      if (sd !== null) pushUnit(c, foe, sd, crest() ? 2 : 1, 1, true);
      break;
    }
    case 'tow': {
      const a = unitAt(s, at);
      if (!a || d === null) break;
      const land = towLanding(s, a.pos, ((d + 2) % 4) as Dir);
      if (!land) break;
      const from = { ...a.pos };
      a.pos = land;
      c.emit({ t: 'tow', id: a.id, from, to: { ...land } });
      break;
    }
    case 'roll': {
      const o = propAt(s, at);
      if (o && d !== null) pushProp(c, o, d, 1);
      break;
    }
    case 'sluice': {
      // 원작 38장: 차일이 녹슨 수문을 돌리고, 소엔이 물살을 갈라 사냥꾼 쪽으로만 보낸다
      const tiles = hookTiles(s);
      s.flags = { ...s.flags, flooded: 1 };
      c.emit({ t: 'sweep', id: u.id, tiles });
      c.emit({ t: 'text', at: { ...at }, text: '물이 온다!', color: '#9fd0ff' });
      // 6막(B22 · B23): 마른 고랑에 얕게 번질 뿐 쓸어 가지 않는다 — 소엔의 빛이 그 물을 탄다
      if (s.flags?.wetLull) break;
      for (const q of tiles) {
        const e = enemyAt(s, q);
        if (!e) continue;
        c.emit({ t: 'text', at: { ...q }, text: '물살에 쓸려 간다', color: '#9fd0ff' });
        goAway(c, e, 'fell');
      }
      break;
    }
    case 'ring': {
      // 원작 37 · 48장: 호빗의 은신 반지. 끼고 싶은 마음이 자꾸 커진다 — 판마다 한 번
      const from = { ...u.pos };
      u.pos = { ...at };
      s.flags = { ...s.flags, ring: 1 };
      c.emit({ t: 'move', id: u.id, path: [from, { ...at }] });
      c.emit({ t: 'text', at: { ...at }, text: '보이지 않게 건너갔다', color: '#d8c8a0' });
      break;
    }
    case 'catch': {
      if (!foe) break;
      s.intents = s.intents.filter((i) => i.by !== foe.id);
      s.flags = { ...s.flags, caught: s.round, caughtIdx: s.units.indexOf(foe) };
      c.emit({ t: 'cancel', id: foe.id, why: '칼날이 장갑에 붙잡혔다' });
      if (foe.brittle) {
        c.emit({ t: 'text', at: { ...u.pos }, text: '한기가 스민다', color: '#b8b8c4' });
        damage(c, u, 1);
      }
      break;
    }
    case 'pry': {
      // 원작 45장: 「왼쪽 아래서 셋째!」 — 맞물린 돌 하나가 어긋나자 담이 무너진다
      const o = propAt(s, at);
      if (o) removeProp(c, o, 'break');
      const tiles: Pos[] = [];
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.marks[y * s.w + x] === 'roof') tiles.push({ x, y });
      s.flags = { ...s.flags, pried: 1 };
      c.emit({ t: 'sweep', id: u.id, tiles });
      for (const q of tiles) {
        s.marks[q.y * s.w + q.x] = null;
        const e = enemyAt(s, q);
        if (e) {
          knockDown(c, e);
          e.bound = 99;
          s.intents = s.intents.filter((i) => i.by !== e.id);
          c.emit({ t: 'bind', id: e.id });
          c.emit({ t: 'text', at: { ...q }, text: '돌더미에 묶였다', color: '#d8c8a0' });
        } else if (isOpen(s, q)) {
          const id = s.nextPropId++;
          s.props.push({ id, kind: 'debris', pos: { ...q }, hp: PROPS.debris.hp, raised: false });
          c.emit({ t: 'spawnProp', prop: id, at: { ...q } });
        }
      }
      break;
    }
    case 'blade': {
      if (foe) damage(c, foe, 2 + (u.bonus ?? 0), { crit: critFor(c) });
      break;
    }
    case 'clang': {
      // 원작 56장 「…그래. 너희는, 소리를 좇는구나.」 — 채석장 · 갱도에서 쇠를 두드려 신호하던 버릇
      s.flags = { ...s.flags, noiseX: at.x, noiseY: at.y };
      c.emit({ t: 'text', at: { ...at }, text: '쨍—!', color: '#e8e0c8' });
      for (const e of s.units) {
        if (e.side !== 'enemy' || !e.undead || !onBoard(e) || e.bound >= 50 || dist(e.pos, at) > 6) continue;
        e.lured = true;
        if (s.intents.some((i) => i.by === e.id)) {
          s.intents = s.intents.filter((i) => i.by !== e.id);
          c.emit({ t: 'cancel', id: e.id, why: '소리 쪽으로 고개를 돌렸다' });
        }
      }
      break;
    }
    case 'shackle': {
      // 원작 56장: 포로를 묶던 쇠사슬로 발목과 창자루를 감아 수레바퀴 살에 옭아맨다
      if (!foe) break;
      const anchored = ring8(s, foe.pos).some((q) => ANCHORS.has(propAt(s, q)?.kind ?? ''));
      foe.bound = anchored ? 99 : 3;
      foe.lured = false;
      s.intents = s.intents.filter((i) => i.by !== foe.id);
      c.emit({ t: 'bind', id: foe.id });
      c.emit({ t: 'text', at: { ...at }, text: anchored ? '수레에 옭아맸다 — 영영 못 움직인다' : '사슬에 묶였다(3턴)', color: '#d8c8a0' });
      break;
    }
    case 'lull': {
      // 원작 57장 「무너뜨린 게 아니에요. 잠재운 거예요.」
      if (!foe) break;
      const hooks = hookTiles(s);
      const wet = !!s.flags?.wetLull && !!s.flags?.flooded && hooks.some((q) => q.x === at.x && q.y === at.y);
      if (wet) {
        // 물을 탄 빛(원작 87 · 89장): 물길에 든 눈 없는 것이 모두 눕는다
        c.emit({ t: 'sweep', id: u.id, tiles: hooks });
        c.emit({ t: 'text', at: { ...at }, text: '빛이 물을 탄다 — 물길의 것들이 눕는다', color: '#9fd0ff' });
        for (const q of hooks) {
          const e = undeadAt(s, q);
          if (e) goAway(c, e, 'rest');
        }
      } else {
        c.emit({ t: 'text', at: { ...at }, text: '잠들었다', color: '#9fd0ff' });
        goAway(c, foe, 'rest');
      }
      if ((s.flags?.shares ?? 0) > 0) {
        // 젊은 정령들이 짐을 나눠 진다(원작 87장)
        s.flags = { ...s.flags, shares: (s.flags?.shares ?? 0) - 1 };
        c.emit({ t: 'text', at: { ...u.pos }, text: '젊은 정령들이 짐을 나눠 졌다', color: '#8ec8ea' });
      } else if (s.difficulty !== 'story') {
        c.emit({ t: 'text', at: { ...u.pos }, text: '물빛이 흐려진다', color: '#b8b8c4' });
        damage(c, u, 1);
      }
      break;
    }
    case 'swing': {
      // 원작 62장: 가장 무거운 보급 수레의 바퀴 축을 받쳐 들어, 어귀를 가로질러 문짝처럼 돌려 앉힌다
      const o = propAt(s, at);
      const spot = o ? swingSpot(s, at) : null;
      if (!o || !spot) break;
      c.emit({ t: 'place', prop: o.id, from: { ...o.pos }, to: { ...spot } });
      o.pos = { ...spot };
      c.emit({ t: 'text', at: { ...spot }, text: o.kind === 'cart' ? '수레가 문짝처럼 돌아 앉았다' : '짐이 어귀로 쏟아졌다', color: '#e0c080' });
      break;
    }
    case 'bolt': {
      // 원작 62장: 수레와 궤짝 더미의 쇠 이음쇠를 맨손으로 비틀어 옭아 빗장을 건다
      s.flags = { ...s.flags, sealed: 1 };
      for (const q of gateTiles(s)) {
        const o = propAt(s, q);
        if (o) o.kind = 'stack';
      }
      c.emit({ t: 'text', at: { ...at }, text: '빗장을 걸었다 — 문이 닫혔다', color: '#f0c56c' });
      break;
    }
    case 'haul': {
      const a = unitAt(s, at);
      if (!a?.tied) break;
      a.tied -= 1;
      c.emit({ t: 'text', at: { ...a.pos }, text: a.tied ? `끌어낸다(남은 ${a.tied})` : '빠져나왔다!', color: '#9fd68a' });
      if (!a.tied) {
        a.moved = true;
        a.acted = true;
      }
      break;
    }
    case 'unbar': {
      // 원작 78장: 닫으라는 수문의 빗장을 풀어 젖힌다
      const o = propAt(s, at);
      if (o?.kind !== 'bar') break;
      s.props = s.props.filter((p) => p.id !== o.id);
      s.flags = { ...s.flags, bars: (s.flags?.bars ?? 0) + 1 };
      c.emit({ t: 'breakProp', prop: o.id, at: { ...at } });
      c.emit({ t: 'text', at: { ...at }, text: '빗장이 빠졌다', color: '#f0c56c' });
      break;
    }
    case 'winch': {
      // 원작 79장: 성문의 사슬을 거꾸로 풀어 문을 올린다
      s.flags = { ...s.flags, gate: 1 };
      c.emit({ t: 'text', at: { ...at }, text: '사슬이 풀린다 — 성문이 오른다', color: '#f0c56c' });
      break;
    }
    case 'axle': {
      // 원작 85장: 짐꾼으로 스며들어 굄목과 바퀴 축을 아주 조금 풀어 둔다
      const o = propAt(s, at);
      if (o?.kind !== 'supplycart') break;
      o.kind = 'loosecart';
      s.flags = { ...s.flags, axles: (s.flags?.axles ?? 0) + 1 };
      c.emit({ t: 'text', at: { ...at }, text: '축이 헐거워졌다', color: '#f0c56c' });
      break;
    }
    case 'climb': {
      // 원작 91장: 돌벽을 손끝으로 짚고 기어오른다(2장 절벽의 그 손)
      const from = { ...u.pos };
      u.pos = { ...at };
      c.emit({ t: 'move', id: u.id, path: [from, { ...at }] });
      c.emit({ t: 'text', at: { ...at }, text: '돌벽을 넘었다', color: '#f0c56c' });
      break;
    }
    case 'fling': {
      // 원작 91장 「차일! 나를 저 한복판에 던져!」
      const dw = unitAt(s, at);
      if (!dw || !to) break;
      const from = { ...dw.pos };
      dw.pos = { ...to };
      s.flags = { ...s.flags, flung: 1 };
      c.emit({ t: 'move', id: dw.id, path: [from, { ...to }] });
      c.emit({ t: 'text', at: { ...to }, text: '「이 몸이 가신다아아!」', color: '#e0a070' });
      for (const q of ring8(s, to)) {
        const e = enemyAt(s, q);
        if (e) knockDown(c, e);
      }
      break;
    }
    case 'uncover': {
      // 발데릭 외전: 천 덮인 수레의 천을 걷는다(되세운 병사들은 전투판이 세운다)
      s.flags = { ...s.flags, uncovered: s.round };
      c.emit({ t: 'text', at: { ...at }, text: '천을 걷었다 — 서리 낀 얼굴들이 일어선다', color: '#b8c8d8' });
      break;
    }
    case 'pierce': {
      // 용사 24장: 장막이 세지 않는 손(「약한 손」 · 잿빛 칼)
      const k = unitAt(s, at);
      if (!k) break;
      const dmg = Math.min(k.hp, 2);
      k.hp -= dmg;
      c.emit({ t: 'hit', id: k.id, dmg, crit: false });
      c.emit({ t: 'text', at: { ...at }, text: '장막이 이 칼을 세지 않았다', color: '#ffd27a' });
      s.flags = { ...s.flags, pierced: (s.flags?.pierced ?? 0) + 1 };
      break;
    }
    case 'rally': {
      // 자플랜 「검」 3단: 방패를 맞대어 대열을 세운다
      const guarded = [u.pos, ...adjacent(s, u.pos)].filter((q) => unitAt(s, q)?.side === 'ally');
      c.emit({ t: 'text', at: { ...u.pos }, text: '대열을 세워라!', color: '#ffd27a' });
      for (const i of s.intents) {
        if (i.dmg > 0 && i.tiles.some((t) => guarded.some((g) => g.x === t.x && g.y === t.y))) i.dmg -= 1;
      }
      break;
    }
    case 'unravel': {
      // 벨류엔 「값」 3단: 실잡이의 실을 읽고 끊는다
      if (!foe) break;
      c.emit({ t: 'text', at: { ...at }, text: '실이 끊겼다 — 눕는다', color: '#b89ad8' });
      goAway(c, foe, 'rest');
      break;
    }
    case 'sword': {
      if (foe) damage(c, foe, 2, { crit: critFor(c) });
      break;
    }
    case 'combo': {
      if (!foe || d === null) break;
      const dmg = 2 + (u.bonus ?? 0);
      damage(c, foe, dmg, { crit: critFor(c) });
      const behind = enemyAt(s, step(at, d));
      if (behind) damage(c, behind, dmg, { crit: critFor(c) });
      break;
    }
    case 'cleave': {
      if (d === null) break;
      const tiles = [at, ...sides(d).map((sd) => step(at, sd))].filter((q) => inBounds(s, q));
      c.emit({ t: 'sweep', id: u.id, tiles });
      for (const q of tiles) {
        const e = enemyAt(s, q);
        if (e) damage(c, e, 1, { crit: critFor(c) });
      }
      break;
    }
    case 'shove': {
      if (foe && d !== null) pushUnit(c, foe, d, 1, 1, true);
      break;
    }
    case 'flame': {
      if (foe) damage(c, foe, 2, { crit: critFor(c) });
      break;
    }
    case 'polesweep': {
      if (foe) knockDown(c, foe);
      break;
    }
    case 'snare': {
      if (!foe) break;
      foe.rooted = true;
      c.emit({ t: 'root', id: foe.id });
      loseMorale(c, foe, 1);
      break;
    }
    case 'trap': {
      s.stones = [...(s.stones ?? []), { ...at }];
      c.emit({ t: 'stones', id: u.id, tiles: [{ ...at }] });
      break;
    }
    case 'firstaid': {
      const a = unitAt(s, at);
      if (!a) break;
      const amount = Math.min(2, a.maxHp - a.hp);
      a.hp += amount;
      c.emit({ t: 'heal', id: a.id, amount });
      break;
    }
    case 'taunt': {
      // 둘레 2칸 적의 이번 예고를 쓴 사람에게로 돌린다(닿지 않으면 거둔다)
      c.emit({ t: 'text', at: { ...u.pos }, text: '도발!', color: '#ffd27a' });
      for (const e of s.units) {
        if (e.side !== 'enemy' || !onBoard(e) || e.untouchable || dist(e.pos, u.pos) > 2) continue;
        const i = s.intents.find((x) => x.by === e.id);
        if (!i || i.target === u.id) continue;
        const dir = ALL_DIRS.find((dd) => shapeTiles(s, e.pos, dd, i.shape).some((p) => p.x === u.pos.x && p.y === u.pos.y));
        if (dir !== undefined) {
          i.dir = dir;
          i.tiles = shapeTiles(s, e.pos, dir, i.shape);
          i.target = u.id;
          c.emit({ t: 'text', at: { ...e.pos }, text: `${josa(u.name, '을')} 노린다`, color: '#ffb080' });
        } else {
          s.intents = s.intents.filter((x) => x !== i);
          c.emit({ t: 'cancel', id: e.id, why: '도발에 걸려 자리를 놓쳤다' });
        }
      }
      break;
    }
    case 'cut': {
      const a = unitAt(s, at);
      if (!a?.tied) break;
      a.tied -= 1;
      c.emit({ t: 'text', at: { ...a.pos }, text: a.tied ? `뿌리를 끊었다(남은 ${a.tied})` : '풀려났다!', color: '#9fd68a' });
      // 풀려난 사람은 다음 턴부터 움직인다
      if (!a.tied) {
        a.moved = true;
        a.acted = true;
      }
      break;
    }
    case 'pin': {
      // 원작 26장: 바퀴에 걸려 비틀거린 호위를 그르가 몸을 던져 짓눌렀다
      if (!foe) break;
      if (foe.down) {
        damage(c, foe, 1, { crit: critFor(c) });
        if (foe.gone) break;
        foe.bound = 1;
        c.emit({ t: 'bind', id: foe.id });
        loseMorale(c, foe, 2);
      } else if (d !== null) pushUnit(c, foe, d, 1);
      break;
    }
    case 'sm_guard':
    case 'sm_hound':
    case 'sm_gargoyle':
    case 'sm_wyvern':
    case 'gravity':
    case 'veil':
    case 'lance':
    case 'wardwall':
    case 'shadow':
    case 'pike':
    case 'bite':
    case 'smash':
    case 'swoop':
    case 'wave':
    case 'unveil':
      resolveMaou(c, u, skill, at);
      break;
  }

  if (meta.free) {
    if (skill === 'shout') s.shoutUsed = true;
  } else {
    u.acted = true;
    u.moved = true;
  }
  if (meta.cooldown) u.cd[skill] = meta.cooldown + 1;
  if (ITEM_SKILLS[skill]) u.item = null;
}

/**
 * 짐 더미 무너뜨리기(원작 48장): 맨 아래 통을 밀어 빼면 더미가 미는 쪽으로 무너져, 그 자리와 앞 두 칸이 나뒹구는 통으로 막힌다.
 * 그 칸의 적은 1 피해 + 넘어짐, 눈 없는 것은 파묻혀 다시 일어나지 못한다(4막). 아군이 선 칸에는 통이 떨어지지 않는다.
 * 자갈 비탈(B15)도 같다 — 통 대신 자갈 더미(잔해)가 남는다.
 */
function toppleStack(c: Ctx, o: Prop, d: Dir): void {
  const s = c.s;
  const base = { ...o.pos };
  const gravel = o.kind === 'gravel' || o.kind === 'mound';
  removeProp(c, o, 'break');
  c.emit({ t: 'text', at: base, text: o.kind === 'mound' ? '흙더미가 무너졌다!' : gravel ? '자갈 비탈이 무너졌다!' : '짐 더미가 무너졌다!', color: '#e0c080' });
  if (gravel) s.flags = { ...s.flags, gravel: (s.flags?.gravel ?? 0) + 1 };
  for (let k = 0; k < 3; k++) {
    const q = step(base, d, k);
    if (!inBounds(s, q) || terrainAt(s, q) === 'wall' || !isFloor(terrainAt(s, q))) break;
    const e = unitAt(s, q);
    if (e) {
      if (e.side === 'enemy' && e.undead && !e.untouchable) {
        c.emit({ t: 'text', at: { ...q }, text: '파묻혔다', color: '#c8a878' });
        goAway(c, e, 'rest');
      } else if (e.side === 'enemy') {
        damage(c, e, 1, { crit: critFor(c) });
        knockDown(c, e);
        continue;
      } else continue;
    }
    if (propAt(s, q)) continue;
    const kind = gravel ? 'debris' : 'barrel';
    const id = s.nextPropId++;
    s.props.push({ id, kind, pos: { ...q }, hp: PROPS[kind].hp, raised: false });
    c.emit({ t: 'spawnProp', prop: id, at: { ...q } });
  }
}

/**
 * 던지기: 포물선으로 날아가 사이의 것은 넘는다. 떨어진 칸에
 *  - 적: 1 피해(문양 +1) + 넘어짐, 사물은 한 칸 앞에 떨어진다(자리가 없으면 부서진다)
 *  - 사물: 서로 1 피해, 한 칸 앞에 떨어진다
 *  - 물·구덩이: 나무판·통나무는 다리, 나머지는 가라앉음
 */
function throwProp(c: Ctx, u: Unit, o: Prop, to: Pos, boost: boolean): void {
  const s = c.s;
  const from = { ...o.pos };
  const d = dirTo(u.pos, to);
  c.emit({ t: 'throw', prop: o.id, from, to: { ...to } });
  o.raised = false;
  const victim = unitAt(s, to);
  const blocker = s.props.find((p) => p.id !== o.id && p.pos.x === to.x && p.pos.y === to.y) ?? null;
  const landBack = () => {
    const back = d === null ? null : step(to, ((d + 2) % 4) as Dir);
    o.pos = { x: -1, y: -1 };
    if (back && isOpen(s, back)) {
      o.pos = back;
      c.emit({ t: 'place', prop: o.id, from: { ...to }, to: back });
      damageProp(c, o, 1);
    } else removeProp(c, o, 'break');
  };
  if (victim) {
    damage(c, victim, 1 + (boost ? 1 : 0), { crit: critFor(c) });
    knockDown(c, victim);
    landBack();
    return;
  }
  if (blocker) {
    damageProp(c, blocker, 1);
    landBack();
    return;
  }
  o.pos = { ...to };
  const t = terrainAt(s, to);
  if (t === 'water' || t === 'pit') {
    if (PROPS[o.kind].bridge) {
      s.terrain[to.y * s.w + to.x] = 'bridge';
      s.props = s.props.filter((p) => p.id !== o.id);
      c.emit({ t: 'bridge', at: { ...to }, prop: o.id });
    } else removeProp(c, o, 'sink');
  }
}

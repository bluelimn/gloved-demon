/**
 * 격자 전투(설계서 6장)의 자료형. 상태(BattleState)는 JSON 으로 그대로 복사할 수 있어야 한다(되돌리기).
 * 엔진은 화면(Phaser)을 모르고, 화면은 엔진이 내놓는 Fx 목록을 차례로 그린다.
 */
export interface Pos {
  x: number;
  y: number;
}

/** 0 북 · 1 동 · 2 남 · 3 서 */
export type Dir = 0 | 1 | 2 | 3;

export type Terrain = 'ground' | 'grass' | 'stone' | 'water' | 'pit' | 'wall' | 'bridge';
/**
 * exit = 탈출 칸 · target = 할당 자리(T01) · roof = 지붕 아래(무너질 수 있는 칸) · tent = 불이 옮겨붙을 수 있는 칸 · hook = 도르래 갈고리가 휩쓰는 줄(B04)
 * mud = 진창(4막: 적이 여기서 걸음을 마치면 다음 턴 움직이지 못한다) · ward = 빛의 결계 칸(B15: 소엔이 결계 자리에 서 있으면 켜진다)
 */
export type Mark = 'exit' | 'target' | 'roof' | 'tent' | 'hook' | 'mud' | 'ward' | 'circle';

export type Difficulty = 'story' | 'normal' | 'hard';
export type BattleKind = 'tutorial' | 'puzzle' | 'breakthrough';
export type Side = 'ally' | 'enemy';

export type PropKind =
  | 'cart'
  | 'log'
  | 'plank'
  | 'wheel'
  | 'firewood'
  | 'barrel'
  | 'rock'
  | 'debris'
  | 'bush'
  | 'tent'
  | 'pulley'
  | 'orecart'
  | 'crowd'
  | 'dais'
  | 'sluice'
  | 'minecart'
  | 'keystone'
  | 'stack'
  | 'wedge'
  | 'frostcart'
  | 'crates'
  | 'gravel'
  | 'bar'
  | 'door'
  // 6막: 보급 수레(B21, 축을 풀면 축이 풀린 수레) · 실잡이 보루의 돌벽(B24, 차일만 넘어 오른다) · 흙더미(B23, 밀면 무너져 묻는다)
  | 'supplycart'
  | 'loosecart'
  | 'keepwall'
  | 'mound';

export interface PropDef {
  name: string;
  hp: number;
  /** 들 수 있다(던지기·세우기·필살기) */
  lift: boolean;
  /** 밀면 막힐 때까지 굴러간다 */
  rolls: boolean;
  /** 밀 수 있다 */
  pushable: boolean;
  /** 물·구덩이에 빠지면 다리가 된다 */
  bridge: boolean;
}

export const PROPS: Record<PropKind, PropDef> = {
  cart: { name: '손수레', hp: 2, lift: true, rolls: false, pushable: true, bridge: false },
  log: { name: '통나무', hp: 3, lift: true, rolls: true, pushable: true, bridge: true },
  plank: { name: '나무판', hp: 1, lift: true, rolls: false, pushable: true, bridge: true },
  wheel: { name: '수레바퀴', hp: 2, lift: true, rolls: true, pushable: true, bridge: false },
  firewood: { name: '장작', hp: 1, lift: true, rolls: false, pushable: true, bridge: false },
  barrel: { name: '나무통', hp: 2, lift: true, rolls: true, pushable: true, bridge: false },
  rock: { name: '바위', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  debris: { name: '잔해', hp: 1, lift: false, rolls: false, pushable: true, bridge: false },
  bush: { name: '덤불', hp: 1, lift: false, rolls: false, pushable: false, bridge: false },
  tent: { name: '무너진 천막', hp: 2, lift: false, rolls: false, pushable: false, bridge: false },
  pulley: { name: '도르래', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  // 3막 전반: 회색 광석 짐마차(B06, 곁에서 차례를 마친 소엔이 상한다) · 인정식 군중(B07, 밀면 물러선다) · 단상(B07)
  orecart: { name: '광석 짐마차', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  crowd: { name: '군중', hp: 99, lift: false, rolls: false, pushable: true, bridge: false },
  dais: { name: '단상', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  // 3막 후반: 녹슨 수문 손잡이(B10, 장갑으로 돌린다) · 궤도 위 광차(B12, 굴리면 막힐 때까지) · 맞물린 돌담의 핵심 돌(B12) · 쌓인 짐 더미(B13, 밀면 무너진다)
  sluice: { name: '녹슨 수문', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  minecart: { name: '광차', hp: 99, lift: false, rolls: true, pushable: true, bridge: false },
  keystone: { name: '맞물린 돌', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  stack: { name: '짐 더미', hp: 99, lift: false, rolls: false, pushable: true, bridge: false },
  // 4막: 둑 밑동의 굄돌(B16, 밀면 빠진다) · 서리 낀 수레(B14, 사슬을 옭아맬 곳) · 단단히 쌓인 궤짝 더미(B17, 두 번 밀어야 무너진다) · 자갈 비탈(B15, 밀면 무너져 묻는다)
  wedge: { name: '굄돌', hp: 99, lift: false, rolls: false, pushable: true, bridge: false },
  frostcart: { name: '서리 낀 수레', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  crates: { name: '궤짝 더미', hp: 99, lift: false, rolls: false, pushable: true, bridge: false },
  gravel: { name: '자갈 비탈', hp: 99, lift: false, rolls: false, pushable: true, bridge: false },
  // 5막: 지하 수문의 굵은 빗장(B19, 장갑으로 비틀어 푼다) · 무쇠 문짝(B20, 들어서 방패로 세운다)
  bar: { name: '굵은 빗장', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  door: { name: '무쇠 문짝', hp: 4, lift: true, rolls: false, pushable: true, bridge: true },
  supplycart: { name: '보급 수레', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  loosecart: { name: '축이 풀린 수레', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  keepwall: { name: '보루의 돌벽', hp: 99, lift: false, rolls: false, pushable: false, bridge: false },
  mound: { name: '흙더미', hp: 99, lift: false, rolls: false, pushable: true, bridge: false },
};

export interface Prop {
  id: number;
  kind: PropKind;
  pos: Pos;
  hp: number;
  /** 세우기로 세운 막이(버팀 +1) */
  raised: boolean;
}

/** 손에 닿는 것(설계서 6.3): 줍는 칸에 서면 한 번 쓸 수 있는 행동이 하나 는다 */
export type ItemKind = 'pickaxe' | 'rope' | 'shovel' | 'crowbar';

export interface Item {
  kind: ItemKind;
  pos: Pos;
}

export type SkillId =
  | 'push'
  | 'throw'
  | 'raise'
  | 'shout'
  | 'carry'
  | 'drop'
  | 'lasso'
  | 'trip'
  | 'ult'
  | 'whip'
  | 'bind'
  | 'heal'
  | 'thicket'
  | 'roots'
  | 'birds'
  | 'pull'
  | 'wind'
  | 'spear'
  | 'bash'
  | 'slash'
  | 'mark'
  | 'shoot'
  | 'hook'
  | 'scatter'
  | 'grab'
  | 'tow'
  | 'roll'
  | 'chop'
  | 'blade'
  | 'combo'
  | 'taunt'
  | 'trap'
  | 'firstaid'
  | 'cleave'
  | 'shove'
  | 'flame'
  | 'polesweep'
  | 'snare'
  | 'cut'
  | 'pin'
  | 'sword'
  | 'sluice'
  | 'ring'
  | 'catch'
  | 'pry'
  | 'clang'
  | 'shackle'
  | 'lull'
  | 'bolt'
  | 'swing'
  | 'haul'
  // 5막: 빗장 풀기(B19) · 사슬 풀기(B20, 성문 도르래)
  | 'unbar'
  | 'winch'
  // 6막: 축 풀기(B21) · 넘어 오르기(B24 보루의 돌벽) · 드위크 던지기(B24 도움 기술) · 천을 걷는다(BD1 서리 낀 수레) · 장막을 뚫는 칼(H15)
  //      대열 세우기 · 실 끊기(용사 3단) · 검은 파도 · 장막을 거둔다(마왕 6막)
  | 'axle'
  | 'climb'
  | 'fling'
  | 'uncover'
  | 'pierce'
  | 'rally'
  | 'unravel'
  | 'wave'
  | 'unveil'
  // 마왕 루트 소환 지휘전(막별/마왕1-4막.md 6절): 소환(행동을 쓰지 않음) · 마법 · 소환수의 손
  | 'sm_guard'
  | 'sm_hound'
  | 'sm_gargoyle'
  | 'sm_wyvern'
  | 'gravity'
  | 'veil'
  | 'lance'
  | 'wardwall'
  | 'shadow'
  | 'pike'
  | 'bite'
  | 'smash'
  | 'swoop'
  | 'item.pickaxe'
  | 'item.rope'
  | 'item.shovel'
  | 'item.crowbar';

export const ITEMS: Record<ItemKind, { name: string; skill: SkillId }> = {
  pickaxe: { name: '곡괭이', skill: 'item.pickaxe' },
  rope: { name: '밧줄', skill: 'item.rope' },
  shovel: { name: '삽', skill: 'item.shovel' },
  crowbar: { name: '쇠지레', skill: 'item.crowbar' },
};

/** 적의 공격 모양: melee 앞 1칸 · lunge 앞 2칸(꿰뚫음) · line 앞 3칸(처음 맞는 것까지) · sweep 앞 1칸과 그 양옆 */
export type AttackShape = 'melee' | 'lunge' | 'line' | 'sweep';

export interface EnemyAi {
  shape: AttackShape;
  dmg: number;
  /** 먼저 노리는 인물(없으면 가까운 아군) */
  targets?: string[];
  /** 등 뒤로 돈다(B04 단검): 다른 적이 맞서는 반대편, 노린 사람의 등 뒤에서 치려 한다 */
  flank?: boolean;
  /** targets 에 든 사람만 노린다. 그들이 보이지 않으면 제자리에 있다(B17 언덕 발치의 경비) */
  only?: boolean;
  /** 마법 공격(벨류엔의 마법사): 삼키는 장막이 튕기면 마력이 된다(마왕 루트) */
  magic?: boolean;
}

/** rest = 잠듦(4막의 눈 없는 것: 잠재우기 · 결계 · 파묻힘) */
export type GoneReason = 'ko' | 'retreat' | 'fell' | 'escaped' | 'rest';

/**
 * 판을 뒤집는 상대(설계서 6.13 · 6.14, 용사 루트): 원작에서 살아남는 이들이라 칠 수 없고, 차례마다 판을 흔든다.
 * chail 수레 · 바퀴 · 밧줄, soen 뿌리를 다시 키움, dorin 발을 묶는 뿌리 자리, pei 그림자 새, sarai 빛의 채찍
 * blade 잿빛 칼(S01): 예고 없이 지나가기만 한다. 무엇을 하는지는 전투판(check)이 정한다
 * gr 그르(H08): 곁의 하나를 짓누른다 · eiris 어둠 속의 마비 화살(H09) · ring 반지를 낀 보이지 않는 칼(G01): 노리는 사람 곁에 나타난다
 * axe 도끼 자루의 드워프(H11): 곁의 하나를 후려 넘어뜨린다 · general 장군(B16 · B17 발데릭): 치지 않고 턴마다 명령을 하나 내린다(명령은 전투판이 정한다)
 */
export type GimmickKind = 'chail' | 'soen' | 'dorin' | 'pei' | 'sarai' | 'blade' | 'gr' | 'eiris' | 'ring' | 'axe' | 'general' | 'trapper';

export interface Unit {
  id: string;
  name: string;
  side: Side;
  /** 말 그림: token.<token> (없으면 임시 말) */
  token: string;
  /** 임시 말 색·이름표 색 */
  color: string;
  pos: Pos;
  hp: number;
  maxHp: number;
  move: number;
  skills: SkillId[];
  ai?: EnemyAi;
  /** 버팀(돌파전). 0이 되면 물러난다 */
  morale?: number;
  maxMorale?: number;
  /** 업을 수 있는 인물(B01 소엔) */
  carryable?: boolean;
  /** 이 인물이 쓰러지면 진다 */
  vip?: boolean;
  down: boolean;
  /** 넘어진 채로 남은 턴(「이야기」 난이도의 B04처럼 넘어짐이 2턴 가는 판) */
  downLeft?: number;
  /** 남은 묶임 턴(그동안 움직이지도 예고하지도 못한다) */
  bound: number;
  /** 다음 턴에 움직이지 못한다 */
  rooted: boolean;
  /** 그림자 새: 이번 공격이 빗나갈 확률 +50% */
  blind: boolean;
  /** 버팀이 꺾여 달아나는 중(B03): 공격하지 않고 판 가장자리로 간다. 쫓아 벨 수도, 보내 줄 수도 있다 */
  fleeing?: boolean;
  /** 칠 수 없는 상대(차일 · 정령): 피해 · 넘어짐 · 밀림을 받지 않고, 기술의 대상이 되지 않는다 */
  untouchable?: boolean;
  /** 판을 뒤집는 기믹(untouchable 과 함께) */
  gimmick?: GimmickKind;
  /** 뿌리에 묶인 동료(H04): 남은 뿌리. 0이 될 때까지 움직이지도 행동하지도 못한다 */
  tied?: number;
  /** 셈 밖의 약한 손(마왕 루트): 1 징집병 · 2 짐꾼 · 길잡이 · 정찰병 · 3 소년병. 셈 목록(MaouState.sem)이 그 단계에 닿아야 마왕이 센다 */
  weak?: number;
  /** 마왕이 불러낸 소환수 */
  summoned?: boolean;
  /** 날개(와이번): 벽 · 물 · 구덩이 · 사람 위를 날아 넘는다(내려앉는 칸만 비어 있으면 된다) */
  flier?: boolean;
  /** 두꺼운 갑옷(기사 · 용사): 어둠의 창이 2 더 아프다 */
  armored?: boolean;
  /** 잿빛 칼을 쥔 소년병(MB5): 이 칼에 다친 마왕은 상처가 아물지 않는다 */
  scarring?: boolean;
  /** 검 · 연속 베기의 피해 보정(용사의 「벼린 날」) */
  bonus?: number;
  /** 사멸정 합금 칼(B11): 장갑에 붙잡힌 채 도끼 자루에 맞으면 부러진다 */
  brittle?: boolean;
  /** 눈 없는 것(4막): 체력이 0이 되어도 쓰러졌다가 다음 턴 다시 일어난다. 버팀이 없다 */
  undead?: boolean;
  /** 쇠 소리를 들었다: 다음 차례에 치지 않고 소리 난 칸 쪽으로 걷기만 한다 */
  lured?: boolean;
  /** 두건(B17): 적이 노리지 않는다 */
  hidden?: boolean;
  /** 큰 말(2×2, 보스): 오른쪽 · 아래 세 칸은 언덕(벽)이고 말만 두 배로 그린다 */
  big?: boolean;
  item: ItemKind | null;
  carrying: string | null;
  carriedBy: string | null;
  moved: boolean;
  acted: boolean;
  /** 기술별 남은 쉬는 턴 */
  cd: Partial<Record<SkillId, number>>;
  gone: GoneReason | null;
}

export interface Intent {
  by: string;
  shape: AttackShape;
  dir: Dir;
  /** 예고된 칸(바뀌지 않는다). line 은 가까운 칸부터 */
  tiles: Pos[];
  dmg: number;
  /** 노리는 인물(설명용) */
  target: string | null;
  /** 기믹의 말(「손수레 던지기 — …」). 있으면 공격 모양 대신 이것을 보여 준다 */
  label?: string;
  /**
   * 기믹: stagger = 맞은 아군이 다음 턴에 움직이지 못한다 · block = 빈칸이면 사물이 떨어져 길을 막는다 · regrow = 묶인 동료의 뿌리가 다시 자란다
   * command = 장군의 명령(cmd, 무엇이 일어나는지는 전투판이 정한다)
   */
  gimmick?: { effect: 'stagger' | 'block' | 'regrow' | 'command'; prop?: PropKind; first?: boolean; cmd?: string };
}

/** collapse 지붕 · fire 불길(운) · flood 물이 차오름(T03, 판에 정해진 대로) */
export type BoardEventKind = 'collapse' | 'fire' | 'flood';

export interface BoardEvent {
  kind: BoardEventKind;
  tiles: Pos[];
}

export interface BattleStats {
  maxChain: number;
  allyDamage: number;
  knockdowns: number;
  fell: number;
  /** 아군이 쓰러뜨린 적(목숨을 앗은 판에서만) */
  slain: number;
  /** 달아나다 판 밖으로 빠져나간 적(보내 줌) */
  spared: number;
  /** 달아나는 적을 쫓아 벤 수 */
  cutFleeing: number;
  /** 되돌리기를 쓴 수(도전 과제) */
  undos: number;
}

/** 물결 증원(B03): 이 턴이 시작될 때 이 자리에 나타난다(한 턴 전에 예고) */
export interface WaveSpawn {
  round: number;
  at: Pos;
  name: string;
}

/** 전투 평가(설계서 16.6, 결정 2026-12-13): 이기면 별 1 + 도전 과제마다 1 */
export interface ChallengeCheck {
  text: string;
  ok: boolean;
}

export interface BattleResult {
  win: boolean;
  /** 대본 변수로 넘어가는 값(이기면 1 이상, 지면 0) */
  code: number;
  title: string;
  text: string;
  /** 별(1~3). 이겼을 때만 */
  stars?: number;
  checks?: ChallengeCheck[];
}

export interface BattleState {
  mapId: string;
  kind: BattleKind;
  w: number;
  h: number;
  terrain: Terrain[];
  marks: Array<Mark | null>;
  units: Unit[];
  props: Prop[];
  items: Item[];
  round: number;
  phase: 'player' | 'done';
  intents: Intent[];
  nextEvent: BoardEvent | null;
  seed: number;
  difficulty: Difficulty;
  undoLeft: number;
  shoutUsed: boolean;
  momentum: number;
  /** 전공 증표(아서 외전): 아군이 적을 쓰러뜨릴 때마다 하나 */
  tokens: number;
  /** 버팀이 꺾인 적이 물러나지 않고 달아난다 */
  flee: boolean;
  /** 체력이 0이 된 적은 물러나지 않고 쓰러진다(목숨을 앗는 싸움) */
  lethal: boolean;
  /** 아직 나오지 않은 증원 물결의 순번(map.waves) */
  wavesLeft: number[];
  /** 흩뿌린 돌이 깔린 칸(B04): 적이 들어서면 걸려 넘어지고 돌은 흩어진다 */
  stones: Pos[];
  /** 넘어진 적이 일어나기까지의 턴(보통 1) */
  downTurns: number;
  /** 이 턴까지는 적이 칠 칸이 보이지 않는다(설계서 6.11 「칸 숨김」, 0 = 늘 보임). 누구를 노리는지만 보인다 */
  hideIntentsUntil: number;
  /** 전투판이 따로 세는 것(B06 회색에 닿은 수 등). 엔진은 읽지 않는다 */
  flags?: Record<string, number>;
  /** 소환 지휘전(마왕 루트)의 마왕: 마력 · 셈 · 장막 · 결계 벽 */
  maou?: MaouState;
  stats: BattleStats;
  result: BattleResult | null;
  nextPropId: number;
}

/**
 * 소환 지휘전(막별/마왕1-4막.md 5 · 6절). 마력은 턴마다 차고(income), 소환과 마법에 쓴다.
 * 셈하는 결계: 장막 · 결계 벽 · 마법은 센 적에게만 닿는다. 셈 밖(Unit.weak)은 sem 단계가 닿아야 센다.
 */
export interface MaouState {
  mana: number;
  /** 마력 상한(아물지 않는 상처만큼 준다) */
  max: number;
  /** 턴마다 차는 마력 */
  income: number;
  /** 셈 목록 단계(0 ~ 3) */
  sem: number;
  /** 이번 적 차례에 남은 장막의 버팀(0 = 장막 없음) */
  veil: number;
  /** 장막을 칠 때의 버팀(6 − 셈 단계, 적어도 3) */
  veilMax: number;
  /** 장막이 둘레 몇 칸을 덮나 */
  veilR: number;
  /** 삼키는 장막: 튕긴 마법 공격 하나마다 마력 +1 */
  devour: boolean;
  /** 결계 벽 칸(until 턴이 끝날 때까지 센 적이 들어서지 못한다) */
  walls: Array<{ x: number; y: number; until: number }>;
  /** 아물지 않는 상처(잿빛 칼): 그만큼 마력 상한이 준다 */
  scar: number;
  /** 판 위 소환수의 수 상한 */
  cap: number;
  /** 지금까지 불러낸 수(이름 붙이기) */
  summoned: number;
  /** 장막을 친 쪽. enemy 면 마왕이 적 쪽이다(용사 5막 H12 마족의 망루): 결계 벽이 아군을 막고, 셈 밖의 아군(신병)은 지나간다 */
  owner?: 'ally' | 'enemy';
}

/** 한 행동이나 한 턴이 일으킨 일들. 화면은 이 순서대로 움직임을 그린다. */
export type Fx =
  | { t: 'move'; id: string; path: Pos[] }
  | { t: 'push'; id: string; from: Pos; to: Pos; roll?: boolean }
  | { t: 'pushProp'; prop: number; from: Pos; to: Pos; roll?: boolean }
  | { t: 'throw'; prop: number; from: Pos; to: Pos }
  | { t: 'place'; prop: number; from: Pos; to: Pos }
  | { t: 'bump'; at: Pos }
  | { t: 'hit'; id: string; dmg: number; crit: boolean }
  | { t: 'hitProp'; prop: number; dmg: number }
  | { t: 'breakProp'; prop: number; at: Pos }
  | { t: 'miss'; id: string }
  | { t: 'down'; id: string }
  | { t: 'standup'; id: string }
  | { t: 'bind'; id: string }
  | { t: 'root'; id: string }
  | { t: 'blind'; id: string }
  | { t: 'fall'; id: string; at: Pos }
  | { t: 'sink'; prop: number; at: Pos }
  | { t: 'bridge'; at: Pos; prop: number }
  | { t: 'chain'; n: number }
  | { t: 'crest'; id: string }
  | { t: 'gone'; id: string; why: GoneReason }
  | { t: 'heal'; id: string; amount: number }
  | { t: 'pickup'; id: string; item: ItemKind; at: Pos }
  | { t: 'spawn'; item: ItemKind; at: Pos }
  | { t: 'carry'; id: string; by: string }
  | { t: 'drop'; id: string; at: Pos }
  | { t: 'attack'; id: string; intent: Intent }
  | { t: 'cancel'; id: string; why: string }
  | { t: 'event'; event: BoardEvent }
  | { t: 'warn'; event: BoardEvent }
  | { t: 'morale'; id: string; amount: number }
  | { t: 'ult'; id: string; tiles: Pos[]; name?: string }
  | { t: 'flee'; id: string }
  | { t: 'reinforce'; ids: string[] }
  | { t: 'summon'; id: string }
  | { t: 'veil'; id: string; at: Pos; magic: boolean }
  | { t: 'token'; id: string; total: number }
  | { t: 'shout'; id: string; ally: string }
  | { t: 'spawnProp'; prop: number; at: Pos }
  | { t: 'text'; at: Pos; text: string; color?: string }
  | { t: 'sweep'; id: string; tiles: Pos[] }
  | { t: 'stones'; id: string; tiles: Pos[] }
  | { t: 'trip'; id: string; at: Pos }
  | { t: 'tow'; id: string; from: Pos; to: Pos }
  | { t: 'plan'; intents: Intent[] }
  | { t: 'round'; round: number };

/**
 * 「다시 해 보기」(흐름도 · 모음에서): 이긴 전투 · 디펜스전과 해 본 미니게임을 이야기와 상관없이 다시 한다.
 * 별 · 미니게임 최고 결과만 갱신하고 저장본은 건드리지 않는다.
 * 조건(구한 전사 수 · 용사 레벨 등)은 이야기에서 마지막으로 싸웠을 때의 값을 쓰고(책장의 BattleRecord.extra),
 * 그 기록이 없으면 base 를 쓴다. variants 가 있으면 그 값만 바꿔 고를 수 있다.
 */
export type ReplayScene = 'Battle' | 'Defense' | 'Quota' | 'Bell' | 'Camp' | 'Lift' | 'Cart' | 'Names' | 'Gate' | 'Ledger' | 'Forest';

export interface ReplayVariant {
  label: string;
  extra: Record<string, number>;
}

export interface ReplayEntry {
  id: string;
  scene: ReplayScene;
  /** 이야기에서 싸운 기록이 없을 때의 조건 */
  base?: Record<string, number>;
  variants?: ReplayVariant[];
}

export interface ReplayGroup {
  title: string;
  entries: ReplayEntry[];
}

const battle = (id: string, base?: Record<string, number>, variants?: ReplayVariant[]): ReplayEntry => ({ id, scene: 'Battle', base, variants });
const vary = (key: string, labels: string[], value: (n: number) => number = (n) => n): ReplayVariant[] => labels.map((label, n) => ({ label, extra: { [key]: value(n) } }));
const glove = { skill: 1 };
const hero = (lv: number) => ({ lv, sk: 0 });

/** 미니게임 ID → 화면 */
export const MINIGAME_SCENES: Record<string, ReplayScene> = { MG01: 'Quota', MG03: 'Bell', MG04: 'Camp', MG05: 'Lift', MG06: 'Cart', MG07: 'Names', MG08: 'Ledger', MG09: 'Gate', MG10: 'Forest' };
const minigame = (id: string, variants?: ReplayVariant[]): ReplayEntry => ({ id, scene: MINIGAME_SCENES[id], variants });

/** 이야기 순서. 막 이름은 ROUTES 의 span 과 같다 */
export const REPLAY_GROUPS: ReplayGroup[] = [
  {
    title: '차일 1막 「장갑」',
    entries: [minigame('MG01'), battle('T01'), minigame('MG03'), { id: 'D01', scene: 'Defense', variants: vary('warriors', ['전사 0', '전사 1', '전사 2']) }, battle('B01'), battle('B02', undefined, vary('warriors', ['전사 0', '전사 1', '전사 2'])), battle('T02')],
  },
  {
    title: '차일 2막 「다섯의 그림자」',
    entries: [battle('B04', undefined, vary('read', ['뛰어듦', '읽음'])), battle('B05', undefined, vary('skill', ['돌', '허리띠'], (n) => n + 1)), minigame('MG05'), battle('T03'), minigame('MG04')],
  },
  {
    title: '차일 3막 「강해지는 길」',
    entries: [
      battle('B07', glove, vary('key', ['수문 없이', '수문'])),
      battle('B06', glove, vary('drill', ['연습 없이', '연습함'])),
      battle('B08', glove),
      battle('B09', glove),
      battle('B10', glove, vary('sluice', ['그냥', '물길'])),
      // 38장 차일의 젖은 장부 · 용사 5장 서기의 장부(같은 놀이, 다른 장부)
      minigame('MG08', vary('book', ['차일', '루카'])),
      battle('B11', glove),
      battle('B12', glove),
      battle('B13', glove),
      battle('B13w', glove),
    ],
  },
  { title: '차일 4막 「더 큰 손」', entries: [battle('B14'), battle('B15'), battle('B16'), battle('B17', undefined, vary('traps', ['덫 1', '덫 2', '덫 3'], (n) => n + 1)), minigame('MG06'), battle('B18')] },
  { title: '차일 5막 「왕이 아닌 손」', entries: [battle('B19', undefined, vary('sam', ['샘과', '혼자'], (n) => 1 - n)), battle('B20', glove)] },
  {
    title: '차일 6막 「일하는 손」',
    entries: [
      minigame('MG07'),
      battle('B21', glove),
      battle('B22', glove),
      battle('B23', glove, [
        { label: '그냥', extra: { sluice: 0, mound: 0 } },
        { label: '밤새 심어 둠', extra: { sluice: 1, mound: 1 } },
      ]),
      battle('B24', glove, [
        { label: '도움 없이', extra: { help: 0, axle: 0 } },
        { label: '도움 다섯', extra: { help: 31, axle: 1 } },
      ]),
      minigame('MG10'),
    ],
  },
  {
    title: '용사 1 ~ 3막 「막내」 · 「증표의 값」 · 「세 나라의 저울」',
    entries: [battle('H01', hero(1)), battle('H02', hero(2)), battle('H03', hero(3)), battle('H04', hero(3)), battle('H05', hero(4)), battle('H06', hero(4)), battle('H07', hero(4)), battle('H08', hero(5)), battle('H09', hero(5))],
  },
  {
    title: '용사 4 ~ 6막 「톱니바퀴」 · 「방벽」 · 「마지막 밤」',
    entries: [battle('H10', hero(6)), battle('H11', hero(6)), battle('H12', hero(6)), battle('H13', hero(7)), battle('H14', hero(7)), battle('H15', hero(8), vary('weak', ['보통', '약한 손']))],
  },
  {
    title: '마왕',
    entries: [
      { id: 'D02', scene: 'Defense', variants: vary('linden', ['후방', '곁', '선봉']) },
      battle('MB1'),
      battle('MB2'),
      battle('MB3'),
      battle('MB4'),
      battle('MB5', undefined, vary('demons', ['모두', '마족만'])),
      battle('MB6'),
      minigame('MG09'),
      battle('MB7'),
      battle('MB8', undefined, vary('sem', ['셈 좁음', '셈 넓음'], (n) => (n ? 3 : 0))),
    ],
  },
  { title: '외전', entries: ['B03', 'S01', 'K01', 'G01', 'SM1', 'DW1', 'EI1', 'BD1', 'TE1'].map((id) => battle(id)) },
];

/** 여는 조건: 이야기 기록(있으면) 위에 고른 변형을 얹는다 */
export function replayExtra(entry: ReplayEntry, recorded: Record<string, number> | undefined, variant?: ReplayVariant): Record<string, number> {
  return { ...(recorded ?? entry.base ?? {}), ...(variant?.extra ?? {}) };
}

/** 이야기에서 싸운 조건과 같은 변형인가(그 단추를 밝힌다) */
export function isRecordedVariant(recorded: Record<string, number> | undefined, variant: ReplayVariant): boolean {
  return !!recorded && Object.entries(variant.extra).every(([k, v]) => recorded[k] === v);
}

/**
 * MG10 「경계에 심는 숲」(97장, 원작 「벽 대신, 숲을 심으면 어떨까요」): 옛 전선의 벌판에 네 손이 건넨 묘목을 심어
 * 왼쪽(인간의 땅)에서 오른쪽(마족의 땅)까지 이어지는 그늘 길을 낸다. 실패 · 제한 시간이 없다.
 *  - 묘목마다 맞는 땅이 하나: 정령(소엔)의 물빛 버들은 물길 · 엘프의 그늘나무는 맨흙 · 오크의 잿빛 가시나무는 잿빛 흙 · 드워프의 돌틈 소나무는 돌밭.
 *  - 맞는 땅에 심으면 싹이 트고, 아니면 시든다(묘목만 잃고, 그 자리에는 다시 심을 수 있다).
 *  - 묘목 수가 정해져 있어, 가장 짧은 길이 아니라 묘목이 닿는 길을 골라야 한다.
 * 「계절을 보낸다」를 누르거나 묘목이 다 떨어지면 끝. 결과: 0 이어지지 않았다 · 1 이어졌다 · 2 이어진 숲에 네 손의 나무가 다 있다.
 */
export type Ground = 'ash' | 'water' | 'stone' | 'soil';
export type Giver = 'soen' | 'elf' | 'orc' | 'dwarf';

export const GIVERS: Record<Giver, { name: string; tree: string; ground: Ground; count: number }> = {
  soen: { name: '소엔', tree: '물빛 버들', ground: 'water', count: 2 },
  elf: { name: '엘프', tree: '그늘나무', ground: 'soil', count: 3 },
  orc: { name: '오크', tree: '잿빛 가시나무', ground: 'ash', count: 4 },
  dwarf: { name: '드워프', tree: '돌틈 소나무', ground: 'stone', count: 3 },
};

export const GROUND_NAME: Record<Ground, string> = { ash: '잿빛 흙', water: '물길', stone: '돌밭', soil: '맨흙' };

const CODE: Record<string, Ground> = { A: 'ash', W: 'water', S: 'stone', O: 'soil' };

/** 벌판(5줄 × 7칸). 왼쪽 끝이 인간의 땅, 오른쪽 끝이 마족의 땅 */
export const FOREST_LAYOUTS: string[][] = [
  ['AASWSSO', 'OASWASO', 'AAAWAAA', 'OSASOAS', 'OOSWOOS'],
  ['SOWWAAS', 'AOOWASS', 'ASOWWOA', 'OSAASOA', 'OAASWWO'],
  ['OWASSWO', 'OSAASWA', 'SWSAOWA', 'SASOOSW', 'AAOOSAW'],
];

export const FOREST = { rows: 5, cols: 7 } as const;

export type PlantResult = 'sprout' | 'wither';

export class ForestGame {
  readonly grid: Ground[][];
  readonly trees: Array<Array<Giver | null>>;
  readonly left: Record<Giver, number>;
  withered = 0;
  ended = false;

  constructor(layout = 0) {
    const rows = FOREST_LAYOUTS[layout % FOREST_LAYOUTS.length];
    this.grid = rows.map((r) => [...r].map((ch) => CODE[ch]));
    this.trees = rows.map((r) => [...r].map(() => null));
    this.left = { soen: GIVERS.soen.count, elf: GIVERS.elf.count, orc: GIVERS.orc.count, dwarf: GIVERS.dwarf.count };
  }

  get saplings(): number {
    return Object.values(this.left).reduce((a, b) => a + b, 0);
  }

  get done(): boolean {
    return this.ended || this.saplings === 0;
  }

  /** 그 칸에 심는다(빈 칸 · 남은 묘목만) */
  plant(r: number, c: number, giver: Giver): PlantResult | null {
    if (this.done || this.trees[r]?.[c] !== null || this.left[giver] <= 0) return null;
    this.left[giver] -= 1;
    if (GIVERS[giver].ground !== this.grid[r][c]) {
      this.withered += 1;
      return 'wither';
    }
    this.trees[r][c] = giver;
    return 'sprout';
  }

  /** 「계절을 보낸다」 */
  finish(): void {
    this.ended = true;
  }

  /** 왼쪽 끝과 오른쪽 끝에 함께 닿은 숲(칸 「줄,칸」). 없으면 null */
  get bridge(): Set<string> | null {
    const seen = new Set<string>();
    for (let r = 0; r < FOREST.rows; r++) {
      const start = `${r},0`;
      if (!this.trees[r][0] || seen.has(start)) continue;
      const comp = new Set<string>([start]);
      const stack: Array<[number, number]> = [[r, 0]];
      while (stack.length) {
        const [y, x] = stack.pop()!;
        for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ny = y + dy;
          const nx = x + dx;
          const k = `${ny},${nx}`;
          if (ny < 0 || nx < 0 || ny >= FOREST.rows || nx >= FOREST.cols || comp.has(k) || !this.trees[ny][nx]) continue;
          comp.add(k);
          stack.push([ny, nx]);
        }
      }
      comp.forEach((k) => seen.add(k));
      if ([...comp].some((k) => k.endsWith(`,${FOREST.cols - 1}`))) return comp;
    }
    return null;
  }

  /** 이어진 숲에 든 손들 */
  get handsInBridge(): Set<Giver> {
    const out = new Set<Giver>();
    for (const k of this.bridge ?? []) {
      const [r, c] = k.split(',').map(Number);
      out.add(this.trees[r][c]!);
    }
    return out;
  }

  /** 0 듬성듬성한 숲 · 1 이어진 그늘 길 · 2 네 손이 함께 심은 숲 */
  get result(): 0 | 1 | 2 {
    if (!this.bridge) return 0;
    return this.handsInBridge.size === Object.keys(GIVERS).length ? 2 : 1;
  }
}

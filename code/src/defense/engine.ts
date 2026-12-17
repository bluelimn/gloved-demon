import { roll } from '../battle/board';
import { LUCK } from '../battle/rules';
import type { Difficulty } from '../battle/types';
import { josa } from '../ui/josa';
import {
  ABILITIES,
  FOES,
  TOWERS,
  type AbilityId,
  type Ally,
  type Barricade,
  type DefenseMapDef,
  type DefenseResult,
  type DefFx,
  type Foe,
  type Pt,
  type Spawn,
  type SpotDef,
  type Tower,
  type TowerKind,
  type Zone,
} from './types';

/** 디펜스전 수치(설계서 6.12) */
export const DEF = {
  /** 적이 막이 앞 이만큼에서 멈춘다 */
  block: 14,
  /** 필살기에 드는 기세(쓰러뜨린 수) */
  momentumMax: 10,
  /** 「린덴차인을 미끼로」: 강자(기사 · 용사)만 늦추고 끌고 간다 — 다가오던 강자 물결 늦춤(초) · 멈춤(초) · 길의 이만큼 뒤로 */
  baitDelay: 14,
  baitStun: 5,
  baitPush: 0.5,
  /** 정찰(린덴차인 곁)이 있으면 얻는 자원 배수 */
  scoutBounty: 1.3,
  /** 팔면 돌려받는 비율 */
  refund: 0.5,
  /** 지킬 곳에 닿은 적의 피해 배수 */
  goalMult: 2,
  storySpeed: 0.78,
  storyGoal: 4,
  storyGold: 1.5,
  /** 「이야기」: 탑 · 아군의 피해에서 이만큼의 갑옷을 무시한다 */
  storyArmor: 1,
  /** 「어려움」: 적의 체력 배수 */
  hardHp: 1.3,
} as const;

export interface DefenseOptions {
  difficulty: Difficulty;
  seed?: number;
  extra?: Record<string, number>;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 실시간 디펜스전 한 판(타워 디펜스). 화면은 매 프레임 step(dt)을 부르고 돌려받은 DefFx 를 그린다.
 *  - 적을 쓰러뜨리면 자원(D01 자재 · D02 마력)이 들어오고, 몇 초마다 조금씩도 들어온다.
 *  - build(자리, 탑) · upgrade(탑) · sell(탑). 길 위 자리에는 막이 · 결계, 길가 자리에는 치는 탑.
 *  - cast(손, 자리): 탭한 곳 둘레에 미치는 주인공의 손. 필살기는 기세가 차야 한다. 미끼는 자리를 고르지 않는다.
 */
export class Defense {
  t = 0;
  goalHp: number;
  readonly goalMax: number;
  gold: number;
  foes: Foe[] = [];
  barricades: Barricade[] = [];
  towers: Tower[] = [];
  allies: Ally[];
  spawns: Spawn[] = [];
  zones: Zone[] = [];
  readonly cds: Partial<Record<AbilityId, number>> = {};
  momentum = 0;
  baitUsed = false;
  /** 우두머리를 꺾었다(마법으로 꺾어도 다음 step 에서 승리가 정해진다) */
  bossDefeated = false;
  /** 쓰러진 아군 id */
  readonly lost: string[] = [];
  result: DefenseResult | null = null;
  readonly stats = { built: 0, upgrades: 0, sold: 0, through: 0, kills: 0, casts: 0, earned: 0 };
  readonly totalSpawns: number;
  readonly spots: SpotDef[];
  private uid = 1;
  private seq = 0;
  private trickleAt: number;
  private readonly lens: Record<string, number> = {};
  private readonly seed: number;

  constructor(
    readonly map: DefenseMapDef,
    readonly opts: DefenseOptions,
  ) {
    this.seed = (opts.seed ?? 1) >>> 0;
    const story = opts.difficulty === 'story';
    this.goalMax = map.goal.hp + (story ? DEF.storyGoal : 0);
    this.goalHp = this.goalMax;
    this.gold = Math.round(map.currency.start * (story ? DEF.storyGold : 1));
    this.trickleAt = map.currency.trickle.every;
    for (const l of map.lanes) {
      let len = 0;
      for (let i = 1; i < l.points.length; i++) len += dist(l.points[i - 1], l.points[i]);
      this.lens[l.id] = len;
    }
    for (const w of map.waves) w.foes.forEach((kind, i) => this.spawns.push({ at: w.at + i * w.gap, lane: w.lane, kind, tough: w.tough ?? 1 }));
    this.spawns.sort((a, b) => a.at - b.at);
    this.totalSpawns = this.spawns.length;
    this.spots = [
      ...map.spots,
      ...map.lanes.flatMap((l) => l.slots.map((k, i): SpotDef => ({ id: `${l.id}:${i}`, at: this.pointAt(l.id, k * this.lens[l.id]), road: { lane: l.id, k } }))),
    ];
    this.allies = map.allies(opts.extra ?? {}).map((a) => ({ ...a, at: { ...a.at }, cd: 0, down: false }));
    if (map.heroAttack) {
      const h = map.heroAttack;
      this.allies.unshift({ id: 'hero', name: h.name, token: map.hero.token, color: map.hero.color, at: { ...h.at }, range: h.range, dmg: h.dmg, rate: h.rate, magic: h.magic, cd: 0, down: false });
    }
    for (const a of this.allies) {
      if (!a.block) continue;
      this.barricades.push({ uid: this.uid++, lane: a.block.lane, d: a.block.at * this.laneLen(a.block.lane), hp: a.block.hp, maxHp: a.block.hp, allyId: a.id });
    }
    for (const p of map.preset(opts.extra ?? {})) this.place(p.kind, p.spot, p.level, 0, p.name);
  }

  private rnd(...key: Array<string | number>): number {
    return roll(this.seed, ...key);
  }

  laneLen(id: string): number {
    return this.lens[id];
  }

  /** 길 위 거리 d 의 판 좌표 */
  pointAt(laneId: string, d: number): Pt {
    const lane = this.map.lanes.find((l) => l.id === laneId)!;
    let left = Math.max(0, d);
    for (let i = 1; i < lane.points.length; i++) {
      const a = lane.points[i - 1];
      const b = lane.points[i];
      const seg = dist(a, b);
      if (left <= seg) {
        const k = seg ? left / seg : 0;
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
      left -= seg;
    }
    return { ...lane.points[lane.points.length - 1] };
  }

  foeAt(f: Foe): Pt {
    return this.pointAt(f.lane, f.d);
  }

  get done(): boolean {
    return !!this.result;
  }

  /** 위쪽 진행 막대: 버티는 판은 시간, 우두머리 판은 나온 적의 비율 */
  get progress(): number {
    if (this.map.win === 'time') return Math.min(1, this.t / this.map.duration);
    return this.totalSpawns ? (this.totalSpawns - this.spawns.length) / this.totalSpawns : 1;
  }

  get boss(): Foe | null {
    return this.foes.find((f) => !f.gone && FOES[f.kind].boss) ?? null;
  }

  liveFoes(lane?: string): Foe[] {
    return this.foes.filter((f) => !f.gone && (!lane || f.lane === lane));
  }

  liveAllies(): Ally[] {
    return this.allies.filter((a) => !a.down);
  }

  /** 정찰이 곁에 있으면 물결을 더 멀리까지 안다 */
  get forecast(): number {
    return this.liveAllies().some((a) => a.scout) ? 3 : 2;
  }

  /** 다가오는 물결: 길마다 다음에 나올 시각과 수, 강자 수 */
  upcoming(): Array<{ lane: string; at: number; count: number; strong: number; boss: boolean }> {
    const out: Array<{ lane: string; at: number; count: number; strong: number; boss: boolean }> = [];
    for (const l of this.map.lanes) {
      const next = this.spawns.filter((s) => s.lane === l.id);
      if (!next.length) continue;
      const first = next[0].at;
      const group = next.filter((s) => s.at <= first + 12);
      out.push({
        lane: l.id,
        at: first,
        count: group.length,
        strong: group.filter((s) => FOES[s.kind].strong).length,
        boss: group.some((s) => FOES[s.kind].boss),
      });
    }
    return out.sort((a, b) => a.at - b.at);
  }

  private crest(tag: string): boolean {
    return this.rnd('crest', tag, this.seq++) < LUCK.crest[this.opts.difficulty];
  }

  // ───────── 탑 ─────────

  spot(id: string): SpotDef | undefined {
    return this.spots.find((s) => s.id === id);
  }

  towerAt(spotId: string): Tower | undefined {
    return this.towers.find((t) => t.spot === spotId);
  }

  tower(uid: number): Tower | undefined {
    return this.towers.find((t) => t.uid === uid);
  }

  /** 이 자리에 세울 수 있는 탑들(자원이 모자라도 목록에는 든다) */
  buildable(spotId: string): TowerKind[] {
    const s = this.spot(spotId);
    if (!s || this.towerAt(spotId)) return [];
    return this.map.towers.filter((k) => TOWERS[k].road === !!s.road);
  }

  canBuild(spotId: string, kind: TowerKind): boolean {
    return !this.done && this.buildable(spotId).includes(kind) && this.gold >= TOWERS[kind].levels[0].cost;
  }

  build(spotId: string, kind: TowerKind, fx: DefFx[] = []): boolean {
    if (!this.canBuild(spotId, kind)) return false;
    const cost = TOWERS[kind].levels[0].cost;
    this.gold -= cost;
    const t = this.place(kind, spotId, 0, cost);
    this.stats.built += 1;
    fx.push({ t: 'build', uid: t.uid });
    return true;
  }

  private place(kind: TowerKind, spotId: string, level: number, spent: number, name?: string): Tower {
    const s = this.spot(spotId)!;
    const t: Tower = { uid: this.uid++, kind, spot: spotId, level, spent, cd: 0, name };
    const lv = TOWERS[kind].levels[level];
    if (s.road && lv.hp) {
      const b: Barricade = { uid: this.uid++, lane: s.road.lane, d: s.road.k * this.laneLen(s.road.lane), hp: lv.hp, maxHp: lv.hp, strongOnly: TOWERS[kind].strongOnly, towerUid: t.uid };
      this.barricades.push(b);
      t.wall = b.uid;
    }
    this.towers.push(t);
    return t;
  }

  upgradeCost(uid: number): number | null {
    const t = this.tower(uid);
    if (!t || t.level >= 2) return null;
    return TOWERS[t.kind].levels[t.level + 1].cost;
  }

  canUpgrade(uid: number): boolean {
    const cost = this.upgradeCost(uid);
    return !this.done && cost !== null && this.gold >= cost;
  }

  /** 강화: 한 단계 오른다. 막이 · 결계는 버팀이 늘고 다 고쳐진다 */
  upgrade(uid: number, fx: DefFx[] = []): boolean {
    if (!this.canUpgrade(uid)) return false;
    const t = this.tower(uid)!;
    const cost = this.upgradeCost(uid)!;
    this.gold -= cost;
    t.spent += cost;
    t.level += 1;
    const hp = TOWERS[t.kind].levels[t.level].hp;
    const wall = this.barricades.find((b) => b.uid === t.wall);
    if (wall && hp) {
      wall.maxHp = hp;
      wall.hp = hp;
    }
    this.stats.upgrades += 1;
    fx.push({ t: 'upgrade', uid });
    return true;
  }

  refundOf(uid: number): number {
    const t = this.tower(uid);
    return t ? Math.floor(t.spent * DEF.refund) : 0;
  }

  sell(uid: number, fx: DefFx[] = []): boolean {
    const t = this.tower(uid);
    if (!t || this.done) return false;
    const refund = this.refundOf(uid);
    this.gold += refund;
    this.towers = this.towers.filter((x) => x !== t);
    this.barricades = this.barricades.filter((b) => b.uid !== t.wall);
    this.stats.sold += 1;
    fx.push({ t: 'sell', uid, refund });
    return true;
  }

  // ───────── 주인공의 손 ─────────

  has(id: AbilityId): boolean {
    return this.map.abilities.includes(id);
  }

  canCast(id: AbilityId): boolean {
    if (this.done || !this.has(id)) return false;
    const a = ABILITIES[id];
    if (id === 'bait') return !this.baitUsed && this.liveAllies().some((x) => x.bait);
    if (a.ult) return this.momentum >= DEF.momentumMax;
    return (this.cds[id] ?? 0) <= 0;
  }

  /** 탭한 곳 둘레에 손을 쓴다(미끼는 자리와 상관없다) */
  cast(id: AbilityId, at: Pt, fx: DefFx[] = []): boolean {
    if (!this.canCast(id)) return false;
    if (id === 'bait') return this.bait(fx);
    const a = ABILITIES[id];
    const boost = !a.ult && a.dmg > 0 && this.crest(id);
    if (boost) fx.push({ t: 'crest' });
    fx.push({ t: 'cast', id, at: { ...at }, r: a.r });
    if (a.slow && a.slowTime) this.zones.push({ at: { ...at }, r: a.r, slow: a.slow, until: this.t + a.slowTime });
    if (a.dmg > 0 || a.stun > 0) {
      for (const f of this.liveFoes()) {
        if (dist(this.foeAt(f), at) > a.r) continue;
        f.stun = Math.max(f.stun, a.stun);
        if (a.dmg > 0) this.hurt(f, a.dmg + (boost ? 1 : 0), id === 'crush' || id === 'collapse' ? 'magic' : 'hand', fx, boost);
      }
    }
    if (a.ult) this.momentum = 0;
    else this.cds[id] = a.cd;
    this.stats.casts += 1;
    return true;
  }

  /** 린덴차인을 미끼로: 인간의 얼굴을 한 정찰 부부를 적진 앞으로 내보낸다. 기사 · 용사 같은 강자만 그들을 쫓아 뒤로 끌려가고,
   * 다가오던 강자도 늦어진다. 징집병은 그대로 와서 마력이 된다. 대신 그들은 돌아오지 못한다 */
  private bait(fx: DefFx[]): boolean {
    this.baitUsed = true;
    for (const a of this.liveAllies().filter((x) => x.bait)) this.fall(a, 'bait', fx);
    const lured = (kind: Foe['kind']) => !!FOES[kind].strong && !FOES[kind].boss;
    // 곧 올 강자만 늦춘다(뒤 물결까지 늦추면 마지막 물결에 한꺼번에 몰린다)
    const soon = this.t + DEF.baitDelay;
    for (const s of this.spawns) if (lured(s.kind) && s.at <= soon) s.at += DEF.baitDelay;
    this.spawns.sort((a, b) => a.at - b.at);
    for (const f of this.liveFoes()) {
      if (!lured(f.kind)) continue;
      f.stun = Math.max(f.stun, DEF.baitStun);
      f.d = Math.max(0, f.d - this.laneLen(f.lane) * DEF.baitPush);
    }
    fx.push({ t: 'bait', delay: DEF.baitDelay });
    this.stats.casts += 1;
    return true;
  }

  private fall(a: Ally, why: 'block' | 'fate' | 'bait', fx: DefFx[]): void {
    if (a.down) return;
    a.down = true;
    this.lost.push(a.id);
    this.barricades = this.barricades.filter((b) => b.allyId !== a.id);
    fx.push({ t: 'allyDown', id: a.id, why });
  }

  private hurt(f: Foe, dmg: number, by: 'tower' | 'ally' | 'hand' | 'magic', fx: DefFx[], crit = false): void {
    if (f.gone) return;
    // 갑옷은 탑 · 아군의 한 번 피해에서 막는다(주인공의 손 · 마법은 그대로 들어간다). 「이야기」에서는 조금 덜 막는다
    const armor = Math.max(0, (FOES[f.kind].armor ?? 0) - (this.opts.difficulty === 'story' ? DEF.storyArmor : 0));
    if (by === 'tower' || by === 'ally') dmg = Math.max(0, dmg - armor);
    if (dmg <= 0) {
      fx.push({ t: 'hit', uid: f.uid, dmg: 0, by, blocked: true });
      return;
    }
    f.hp -= dmg;
    fx.push({ t: 'hit', uid: f.uid, dmg, by, crit });
    if (f.hp <= 0) {
      f.gone = true;
      this.stats.kills += 1;
      this.momentum = Math.min(DEF.momentumMax, this.momentum + 1);
      const scout = this.liveAllies().some((a) => a.scout);
      const bounty = Math.round(FOES[f.kind].bounty * (scout ? DEF.scoutBounty : 1));
      this.gold += bounty;
      this.stats.earned += bounty;
      if (FOES[f.kind].boss) this.bossDefeated = true;
      fx.push(FOES[f.kind].boss ? { t: 'bossDown', uid: f.uid } : { t: 'kill', uid: f.uid, bounty, at: this.foeAt(f) });
    }
  }

  /** 사거리 안에서 지킬 곳에 가장 가까이 온 적(우두머리가 있으면 우두머리부터) */
  private target(at: Pt, range: number): Foe | null {
    let best: Foe | null = null;
    let bestKey = -1;
    for (const f of this.foes) {
      if (f.gone || dist(at, this.foeAt(f)) > range) continue;
      const key = (FOES[f.kind].boss ? 2 : 0) + f.d / this.laneLen(f.lane);
      if (key > bestKey) {
        best = f;
        bestKey = key;
      }
    }
    return best;
  }

  /** 이 적의 걷는 빠르기 배수(도랑 · 오벨리스크 중 가장 느린 것) */
  private slowOf(f: Foe): number {
    const p = this.foeAt(f);
    let k = 1;
    for (const z of this.zones) if (dist(p, z.at) <= z.r) k = Math.min(k, z.slow);
    for (const t of this.towers) {
      const lv = TOWERS[t.kind].levels[t.level];
      if (lv.slow && dist(p, this.spot(t.spot)!.at) <= lv.range) k = Math.min(k, lv.slow);
    }
    return k;
  }

  // ───────── 시간 ─────────

  step(dt: number): DefFx[] {
    const fx: DefFx[] = [];
    if (this.done || dt <= 0) return fx;
    this.t += dt;
    for (const id of Object.keys(this.cds) as AbilityId[]) this.cds[id] = Math.max(0, (this.cds[id] ?? 0) - dt);
    this.zones = this.zones.filter((z) => z.until > this.t);
    while (this.t >= this.trickleAt) {
      this.gold += this.map.currency.trickle.amount;
      this.trickleAt += this.map.currency.trickle.every;
    }

    for (const a of this.allies) if (!a.down && a.fallAt !== undefined && this.t >= a.fallAt) this.fall(a, 'fate', fx);

    // 물결: 같은 길에 한꺼번에 나오면 한 번만 알린다
    const announced = new Set<string>();
    const hpMul = this.opts.difficulty === 'hard' ? DEF.hardHp : 1;
    while (this.spawns.length && this.spawns[0].at <= this.t) {
      const s = this.spawns.shift()!;
      const def = FOES[s.kind];
      const hp = Math.ceil(def.hp * hpMul * s.tough);
      const f: Foe = { uid: this.uid++, kind: s.kind, lane: s.lane, d: 0, hp, maxHp: hp, stun: 0, atkCd: 1 / def.rate, gone: false };
      this.foes.push(f);
      fx.push({ t: 'spawn', uid: f.uid });
      if (!announced.has(s.lane)) {
        announced.add(s.lane);
        const group = [s, ...this.spawns.filter((x) => x.lane === s.lane && x.at <= s.at + 12)];
        fx.push({ t: 'wave', lane: s.lane, count: group.length, boss: group.some((x) => FOES[x.kind].boss) });
      }
    }

    const speedMul = this.opts.difficulty === 'story' ? DEF.storySpeed : 1;
    for (const f of this.foes) {
      if (f.gone) continue;
      if (f.stun > 0) {
        f.stun -= dt;
        continue;
      }
      const def = FOES[f.kind];
      const len = this.laneLen(f.lane);
      const block = this.barricades
        .filter((b) => b.lane === f.lane && b.d > f.d - 1 && (!b.strongOnly || def.strong))
        .sort((a, b) => a.d - b.d)[0];
      const stopAt = block ? block.d - DEF.block : Infinity;
      if (block && f.d >= stopAt - 0.01) {
        f.atkCd -= dt;
        if (f.atkCd <= 0) {
          f.atkCd += 1 / def.rate;
          block.hp -= def.dmg;
          fx.push({ t: 'barricadeHit', uid: block.uid });
          if (block.hp <= 0) this.breakWall(block, fx);
        }
        continue;
      }
      if (def.siege && f.d >= len) {
        // 성문 앞에 버티고 서서 계속 친다
        f.atkCd -= dt;
        if (f.atkCd <= 0) {
          f.atkCd += 1 / def.rate;
          this.goalHp = Math.max(0, this.goalHp - def.dmg);
          fx.push({ t: 'goalHit', dmg: def.dmg, lane: f.lane });
        }
        continue;
      }
      f.d = Math.min(stopAt, f.d + def.speed * speedMul * this.slowOf(f) * dt);
      if (f.d >= len) {
        f.d = len;
        if (def.siege) continue;
        f.gone = true;
        const dmg = def.dmg * DEF.goalMult;
        this.goalHp = Math.max(0, this.goalHp - dmg);
        this.stats.through += 1;
        fx.push({ t: 'goalHit', dmg, lane: f.lane });
      }
    }

    // 탑이 친다
    for (const t of this.towers) {
      const lv = TOWERS[t.kind].levels[t.level];
      if (!lv.rate) continue;
      t.cd = Math.max(0, t.cd - dt);
      if (t.cd > 0) continue;
      const from = this.spot(t.spot)!.at;
      const foe = this.target(from, lv.range);
      if (!foe) continue;
      t.cd = 1 / lv.rate;
      const at = this.foeAt(foe);
      fx.push({ t: 'shot', from, to: at, kind: t.kind });
      const bonus = FOES[foe.kind].strong ? (lv.strongBonus ?? 0) : 0;
      if (lv.stun) foe.stun = Math.max(foe.stun, lv.stun);
      this.hurt(foe, lv.dmg + bonus, 'tower', fx);
      if (lv.splash) {
        for (const g of this.foes) {
          if (g === foe || g.gone || dist(this.foeAt(g), at) > lv.splash) continue;
          this.hurt(g, lv.dmg, 'tower', fx);
        }
      }
    }

    // 이야기가 정한 아군(린덴차인 · 마왕의 어둠의 창)도 친다
    for (const a of this.allies) {
      if (a.down) continue;
      a.cd = Math.max(0, a.cd - dt);
      if (a.cd > 0) continue;
      const foe = this.target(a.at, a.range);
      if (!foe) continue;
      a.cd = 1 / a.rate;
      fx.push({ t: 'shot', from: a.at, to: this.foeAt(foe), kind: a.id === 'hero' ? 'hero' : 'ally' });
      this.hurt(foe, a.dmg, a.magic ? 'magic' : 'ally', fx);
    }
    this.foes = this.foes.filter((f) => !f.gone);

    if (this.goalHp <= 0) {
      this.result = { win: false, code: 0, title: `${josa(this.map.goal.name, '이')} 뚫렸다`, text: '처음부터 다시 해 보자.' };
      return fx;
    }
    const won = this.map.win === 'time' ? this.t >= this.map.duration : this.bossDefeated;
    if (won) {
      // 우두머리가 꺾이면 남은 적은 무너져 물러난다
      if (this.map.win === 'boss') for (const f of this.foes) f.gone = true;
      this.foes = this.foes.filter((f) => !f.gone);
      const look = { goalHp: this.goalHp, goalMax: this.goalMax, through: this.stats.through, extra: this.opts.extra ?? {}, lost: this.lost };
      const checks = this.map.challenges.map((ch) => ({ text: ch.text, ok: ch.ok(look) }));
      const code = this.map.resultCode?.({ lost: this.lost, baitUsed: this.baitUsed }) ?? 1;
      this.result = {
        win: true,
        code,
        title: this.map.results[code],
        text: this.map.winText,
        stars: 1 + checks.filter((c) => c.ok).length,
        checks,
      };
    }
    return fx;
  }

  private breakWall(block: Barricade, fx: DefFx[]): void {
    this.barricades = this.barricades.filter((b) => b !== block);
    fx.push({ t: 'barricadeBreak', uid: block.uid, lane: block.lane, d: block.d });
    if (block.towerUid) this.towers = this.towers.filter((t) => t.uid !== block.towerUid);
    const holder = block.allyId ? this.allies.find((a) => a.id === block.allyId) : null;
    if (holder) this.fall(holder, 'block', fx);
  }
}

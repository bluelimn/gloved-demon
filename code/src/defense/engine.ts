import { roll } from '../battle/board';
import { LUCK } from '../battle/rules';
import type { Difficulty } from '../battle/types';
import { josa } from '../ui/josa';
import {
  FOES,
  MATERIALS,
  type Ally,
  type Barricade,
  type DefenseMapDef,
  type DefenseResult,
  type DefFx,
  type Ditch,
  type Foe,
  type Material,
  type MaterialKind,
  type Pt,
  type Spawn,
} from './types';

/** 디펜스전 수치(설계서 6.12) */
export const DEF = {
  /** 적이 막이 앞 이만큼에서 멈춘다 */
  block: 14,
  rollDmg: 2,
  rollStun: 2.5,
  ditchDelay: 6,
  ditchDelayCrest: 9,
  /** 도랑은 길 입구 쪽 이 비율까지 */
  ditchZone: 0.32,
  ditchSlow: 0.45,
  ditchTime: 14,
  ditchCd: 22,
  ultDmg: 2,
  ultStun: 3,
  ultPush: 0.15,
  momentumMax: 8,
  busyPlace: 1.6,
  busyRoll: 1.0,
  busyDitch: 1.8,
  /** 마왕의 손: 결계 · 짓누르기 · 붕괴 · 미끼 */
  busyCast: 0.5,
  barrierHp: 14,
  barrierCd: 15,
  crushR: 95,
  crushDmg: 1,
  crushStun: 2.5,
  crushCd: 9,
  collapseR: 150,
  collapseDmg: 4,
  collapseStun: 4,
  baitDelay: 14,
  baitStun: 3,
  baitPush: 0.2,
  dropMin: 16,
  dropMax: 22,
  /** 지킬 곳에 닿은 적의 피해 배수 */
  goalMult: 2,
  storySpeed: 0.78,
  storyGoal: 4,
} as const;

export interface DefenseOptions {
  difficulty: Difficulty;
  seed?: number;
  extra?: Record<string, number>;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 실시간 디펜스전 한 판. 화면은 매 프레임 step(dt)을 부르고 돌려받은 DefFx 를 그린다.
 * 차일의 손: place(막이 세우기) · roll(굴리기) · ditch(도랑 파기: 물결 늦추기) · ult(헤라클레스의 일손).
 * 마왕의 손: barrier(결계: 강자만 막음) · crush(중력 짓누르기) · collapse(중력 붕괴, 필살기) · bait(린덴차인을 미끼로).
 */
export class Defense {
  t = 0;
  goalHp: number;
  readonly goalMax: number;
  foes: Foe[] = [];
  barricades: Barricade[] = [];
  materials: Material[] = [];
  allies: Ally[];
  spawns: Spawn[] = [];
  ditches: Ditch[] = [];
  ditchCd = 0;
  barrierCd = 0;
  crushCd = 0;
  momentum = 0;
  busyUntil = 0;
  baitUsed = false;
  /** 우두머리를 꺾었다(마법으로 꺾어도 다음 step 에서 승리가 정해진다) */
  bossDefeated = false;
  /** 쓰러진 아군 id */
  readonly lost: string[] = [];
  result: DefenseResult | null = null;
  readonly stats = { ditches: 0, rolls: 0, placed: 0, through: 0, kills: 0, casts: 0 };
  readonly totalSpawns: number;
  private uid = 1;
  private nextDrop: number;
  private seq = 0;
  private readonly lens: Record<string, number> = {};
  private readonly seed: number;

  constructor(
    readonly map: DefenseMapDef,
    readonly opts: DefenseOptions,
  ) {
    this.seed = (opts.seed ?? 1) >>> 0;
    this.goalMax = map.goal.hp + (opts.difficulty === 'story' ? DEF.storyGoal : 0);
    this.goalHp = this.goalMax;
    for (const l of map.lanes) {
      let len = 0;
      for (let i = 1; i < l.points.length; i++) len += dist(l.points[i - 1], l.points[i]);
      this.lens[l.id] = len;
    }
    for (const w of map.waves) w.foes.forEach((kind, i) => this.spawns.push({ at: w.at + i * w.gap, lane: w.lane, kind }));
    this.spawns.sort((a, b) => a.at - b.at);
    this.totalSpawns = this.spawns.length;
    this.materials = map.materials.map((m) => ({ uid: this.uid++, kind: m.kind, at: { ...m.at } }));
    this.allies = map.allies(opts.extra ?? {}).map((a) => ({ ...a, at: { ...a.at }, cd: 0, down: false }));
    if (map.heroAttack) {
      const h = map.heroAttack;
      this.allies.unshift({ id: 'hero', name: h.name, token: map.hero.token, color: map.hero.color, at: { ...h.at }, range: h.range, dmg: h.dmg, rate: h.rate, cd: 0, down: false });
    }
    for (const a of this.allies) {
      if (!a.block) continue;
      this.barricades.push({ uid: this.uid++, kind: 'ally', lane: a.block.lane, d: a.block.at * this.laneLen(a.block.lane), hp: a.block.hp, maxHp: a.block.hp, allyId: a.id });
    }
    this.nextDrop = DEF.dropMin + this.rnd('drop0') * (DEF.dropMax - DEF.dropMin);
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

  get busy(): boolean {
    return this.t < this.busyUntil;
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

  slotFree(lane: string, slot: number): boolean {
    const d = this.map.lanes.find((l) => l.id === lane)!.slots[slot] * this.laneLen(lane);
    return !this.barricades.some((b) => b.lane === lane && Math.abs(b.d - d) < 30);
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

  private takeMaterial(uid: number): Material | null {
    const m = this.materials.find((x) => x.uid === uid);
    if (!m) return null;
    this.materials = this.materials.filter((x) => x !== m);
    return m;
  }

  private has(id: DefenseMapDef['abilities'][number]): boolean {
    return this.map.abilities.includes(id);
  }

  // ───────── 차일의 손 ─────────

  /** 막이 세우기(수레로 막기): 판에 놓인 재료를 길의 자리에 세운다 */
  place(materialUid: number, lane: string, slot: number, fx: DefFx[] = []): boolean {
    if (this.done || this.busy || !this.slotFree(lane, slot)) return false;
    const m = this.takeMaterial(materialUid);
    if (!m) return false;
    const def = this.map.lanes.find((l) => l.id === lane)!;
    const b: Barricade = { uid: this.uid++, kind: m.kind, lane, d: def.slots[slot] * this.laneLen(lane), hp: MATERIALS[m.kind].hp, maxHp: MATERIALS[m.kind].hp };
    this.barricades.push(b);
    this.busyUntil = this.t + DEF.busyPlace;
    this.stats.placed += 1;
    fx.push({ t: 'barricade', uid: b.uid });
    return true;
  }

  /** 굴리기: 통나무·바퀴를 지킬 곳 쪽에서 길을 따라 굴려, 길 위의 적을 모두 친다 */
  roll(materialUid: number, lane: string, fx: DefFx[] = []): boolean {
    if (this.done || this.busy) return false;
    const m = this.materials.find((x) => x.uid === materialUid);
    if (!m || !MATERIALS[m.kind].rolls) return false;
    this.takeMaterial(materialUid);
    const boost = this.crest('roll');
    if (boost) fx.push({ t: 'crest' });
    fx.push({ t: 'roll', lane, kind: m.kind });
    for (const f of this.liveFoes(lane)) {
      f.stun = Math.max(f.stun, DEF.rollStun);
      this.hurt(f, DEF.rollDmg + (boost ? 1 : 0), 'roll', fx, boost);
      this.gainMomentum(1);
    }
    this.busyUntil = this.t + DEF.busyRoll;
    this.stats.rolls += 1;
    return true;
  }

  canDitch(): boolean {
    return !this.done && !this.busy && this.ditchCd <= 0 && this.has('ditch');
  }

  /** 도랑 파기(물결 늦추기): 그 길로 올 적이 늦게 오고, 입구 쪽에서 느려진다(원작 1장의 도랑) */
  ditch(lane: string, fx: DefFx[] = []): boolean {
    if (!this.canDitch()) return false;
    const boost = this.crest('ditch');
    if (boost) fx.push({ t: 'crest' });
    const delay = boost ? DEF.ditchDelayCrest : DEF.ditchDelay;
    for (const s of this.spawns) if (s.lane === lane) s.at += delay;
    this.spawns.sort((a, b) => a.at - b.at);
    this.ditches.push({ lane, until: this.t + DEF.ditchTime });
    this.ditchCd = DEF.ditchCd;
    this.busyUntil = this.t + DEF.busyDitch;
    this.stats.ditches += 1;
    fx.push({ t: 'ditch', lane, delay });
    return true;
  }

  canUlt(): boolean {
    return !this.done && !this.busy && this.momentum >= DEF.momentumMax && this.has('ult');
  }

  /** 헤라클레스의 일손: 한 갈래를 통째로 쓸어 낸다 */
  ult(lane: string, fx: DefFx[] = []): boolean {
    if (!this.canUlt()) return false;
    fx.push({ t: 'ult', lane });
    const push = this.laneLen(lane) * DEF.ultPush;
    for (const f of this.liveFoes(lane)) {
      f.stun = Math.max(f.stun, DEF.ultStun);
      f.d = Math.max(0, f.d - push);
      this.hurt(f, DEF.ultDmg, 'ult', fx);
    }
    this.momentum = 0;
    this.busyUntil = this.t + DEF.busyRoll;
    return true;
  }

  // ───────── 마왕의 손 ─────────

  canBarrier(): boolean {
    return !this.done && !this.busy && this.barrierCd <= 0 && this.has('barrier');
  }

  /** 결계: 길의 자리에 세운다. 위협이 되는 강자(기사·용사)만 막고, 약한 징집병은 그대로 지나간다 */
  barrier(lane: string, slot: number, fx: DefFx[] = []): boolean {
    if (!this.canBarrier() || !this.slotFree(lane, slot)) return false;
    const def = this.map.lanes.find((l) => l.id === lane)!;
    const b: Barricade = { uid: this.uid++, kind: 'barrier', lane, d: def.slots[slot] * this.laneLen(lane), hp: DEF.barrierHp, maxHp: DEF.barrierHp, strongOnly: true };
    this.barricades.push(b);
    this.barrierCd = DEF.barrierCd;
    this.busyUntil = this.t + DEF.busyCast;
    this.stats.casts += 1;
    fx.push({ t: 'barricade', uid: b.uid });
    return true;
  }

  canCrush(): boolean {
    return !this.done && !this.busy && this.crushCd <= 0 && this.has('crush');
  }

  /** 중력 짓누르기: 고른 곳 둘레의 적을 짓눌러 잠시 멈춘다 */
  crush(at: Pt, fx: DefFx[] = []): boolean {
    if (!this.canCrush()) return false;
    const boost = this.crest('crush');
    if (boost) fx.push({ t: 'crest' });
    fx.push({ t: 'crush', at: { ...at }, r: DEF.crushR });
    this.press(at, DEF.crushR, DEF.crushDmg + (boost ? 1 : 0), DEF.crushStun, fx, true);
    this.crushCd = DEF.crushCd;
    this.busyUntil = this.t + DEF.busyCast;
    this.stats.casts += 1;
    return true;
  }

  canCollapse(): boolean {
    return !this.done && !this.busy && this.momentum >= DEF.momentumMax && this.has('collapse');
  }

  /** 중력 붕괴(필살기): 넓은 곳을 통째로 짓누른다 */
  collapse(at: Pt, fx: DefFx[] = []): boolean {
    if (!this.canCollapse()) return false;
    fx.push({ t: 'collapse', at: { ...at }, r: DEF.collapseR });
    this.press(at, DEF.collapseR, DEF.collapseDmg, DEF.collapseStun, fx, false);
    this.momentum = 0;
    this.busyUntil = this.t + DEF.busyCast;
    this.stats.casts += 1;
    return true;
  }

  private press(at: Pt, r: number, dmg: number, stun: number, fx: DefFx[], momentum: boolean): void {
    for (const f of this.liveFoes()) {
      if (dist(this.pointAt(f.lane, f.d), at) > r) continue;
      f.stun = Math.max(f.stun, stun);
      this.hurt(f, dmg, 'magic', fx);
      if (momentum) this.gainMomentum(1);
    }
  }

  canBait(): boolean {
    return !this.done && !this.baitUsed && this.has('bait') && this.liveAllies().some((a) => a.bait);
  }

  /** 린덴차인을 미끼로: 정찰 부부를 적진 앞으로 내보낸다. 물결이 크게 늦어지고 적이 뒤로 끌려가지만, 그들은 돌아오지 못한다 */
  bait(fx: DefFx[] = []): boolean {
    if (!this.canBait()) return false;
    this.baitUsed = true;
    for (const a of this.liveAllies().filter((x) => x.bait)) this.fall(a, 'bait', fx);
    for (const s of this.spawns) s.at += DEF.baitDelay;
    for (const f of this.liveFoes()) {
      if (FOES[f.kind].boss) continue;
      f.stun = Math.max(f.stun, DEF.baitStun);
      f.d = Math.max(0, f.d - this.laneLen(f.lane) * DEF.baitPush);
    }
    fx.push({ t: 'bait', delay: DEF.baitDelay });
    return true;
  }

  private fall(a: Ally, why: 'block' | 'fate' | 'bait', fx: DefFx[]): void {
    if (a.down) return;
    a.down = true;
    this.lost.push(a.id);
    this.barricades = this.barricades.filter((b) => b.allyId !== a.id);
    fx.push({ t: 'allyDown', id: a.id, why });
  }

  private gainMomentum(n: number): void {
    this.momentum = Math.min(DEF.momentumMax, this.momentum + n);
  }

  private hurt(f: Foe, dmg: number, by: 'ally' | 'roll' | 'ult' | 'magic', fx: DefFx[], crit = false): void {
    f.hp -= dmg;
    fx.push({ t: 'hit', uid: f.uid, dmg, by, crit });
    if (f.hp <= 0 && !f.gone) {
      f.gone = true;
      this.stats.kills += 1;
      this.gainMomentum(1);
      if (FOES[f.kind].boss) this.bossDefeated = true;
      fx.push(FOES[f.kind].boss ? { t: 'bossDown', uid: f.uid } : { t: 'kill', uid: f.uid });
    }
  }

  // ───────── 시간 ─────────

  step(dt: number): DefFx[] {
    const fx: DefFx[] = [];
    if (this.done || dt <= 0) return fx;
    this.t += dt;
    this.ditchCd = Math.max(0, this.ditchCd - dt);
    this.barrierCd = Math.max(0, this.barrierCd - dt);
    this.crushCd = Math.max(0, this.crushCd - dt);
    this.ditches = this.ditches.filter((d) => d.until > this.t);

    for (const a of this.allies) if (!a.down && a.fallAt !== undefined && this.t >= a.fallAt) this.fall(a, 'fate', fx);

    // 물결: 같은 길에 한꺼번에 나오면 한 번만 알린다
    const announced = new Set<string>();
    while (this.spawns.length && this.spawns[0].at <= this.t) {
      const s = this.spawns.shift()!;
      const def = FOES[s.kind];
      const f: Foe = { uid: this.uid++, kind: s.kind, lane: s.lane, d: 0, hp: def.hp, maxHp: def.hp, stun: 0, atkCd: 1 / def.rate, gone: false };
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
      const slow = this.ditches.some((d) => d.lane === f.lane) && f.d < len * DEF.ditchZone ? DEF.ditchSlow : 1;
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
          if (block.hp <= 0) {
            this.barricades = this.barricades.filter((b) => b !== block);
            fx.push({ t: 'barricadeBreak', uid: block.uid, lane: block.lane, d: block.d });
            const holder = block.allyId ? this.allies.find((a) => a.id === block.allyId) : null;
            if (holder) this.fall(holder, 'block', fx);
          }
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
      f.d = Math.min(stopAt, f.d + def.speed * speedMul * slow * dt);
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

    for (const a of this.allies) {
      if (a.down) continue;
      a.cd = Math.max(0, a.cd - dt);
      if (a.cd > 0) continue;
      // 사거리 안에서 지킬 곳에 가장 가까이 온 적부터(우두머리가 있으면 우두머리부터)
      let best: Foe | null = null;
      for (const f of this.foes) {
        if (f.gone || dist(a.at, this.pointAt(f.lane, f.d)) > a.range) continue;
        const key = (x: Foe) => (FOES[x.kind].boss ? 2 : 0) + x.d / this.laneLen(x.lane);
        if (!best || key(f) > key(best)) best = f;
      }
      if (best) {
        a.cd = 1 / a.rate;
        this.hurt(best, a.dmg, 'ally', fx);
      }
    }
    this.foes = this.foes.filter((f) => !f.gone);

    // 손에 닿는 것: 지킬 곳 가까이에 재료가 하나 떨어진다
    if (this.map.drops.length && this.t >= this.nextDrop) {
      const free = this.map.drops.filter((p) => !this.materials.some((m) => dist(m.at, p) < 40));
      if (free.length) {
        const at = free[Math.floor(this.rnd('drop-at', Math.floor(this.t)) * free.length)];
        const kinds: MaterialKind[] = ['cart', 'door', 'log', 'wheel'];
        const kind = kinds[Math.floor(this.rnd('drop-kind', Math.floor(this.t)) * kinds.length)];
        const m: Material = { uid: this.uid++, kind, at: { ...at } };
        this.materials.push(m);
        fx.push({ t: 'drop', uid: m.uid });
      }
      this.nextDrop = this.t + DEF.dropMin + this.rnd('drop', Math.floor(this.t)) * (DEF.dropMax - DEF.dropMin);
    }

    if (this.goalHp <= 0) {
      this.result = { win: false, code: 0, title: `${josa(this.map.goal.name, '이')} 뚫렸다`, text: '처음부터 다시 해 보자.' };
      return fx;
    }
    const won = this.map.win === 'time' ? this.t >= this.map.duration : this.bossDefeated;
    if (won) {
      // 우두머리가 꺾이면 남은 적은 무너져 물러난다
      if (this.map.win === 'boss') for (const f of this.foes) f.gone = true;
      this.foes = this.foes.filter((f) => !f.gone);
      let pts = 0;
      if (this.goalHp / this.goalMax >= 0.7) pts += 1;
      if (this.stats.through <= 2) pts += 1;
      if (this.map.rankBonus({ extra: this.opts.extra ?? {}, lost: this.lost })) pts += 1;
      const code = this.map.resultCode?.({ lost: this.lost, baitUsed: this.baitUsed }) ?? 1;
      this.result = {
        win: true,
        code,
        title: this.map.results[code],
        text: this.map.winText,
        rank: pts >= 3 ? 'S' : pts === 2 ? 'A' : 'B',
      };
    }
    return fx;
  }
}

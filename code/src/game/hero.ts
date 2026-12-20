import type { SkillId } from '../battle/types';

/**
 * 용사 루트의 RPG 층(설계서 6.14, 막별/용사1막.md 7절). 상태는 대본(ink) 변수에 있다 — 저장 · 장 다시 하기 · 흐름도 되감기가 그대로 된다.
 *  - 증표: 파티 전투에서 체력을 0으로 만든 적 하나 = 1. 막사에서 정산하면 레벨이 된다.
 *  - 레벨: 오를 때마다 최대 체력 +1, 스킬 점수 +1. 막마다 상한이 있다(살려 줘도 끝까지 갈 수 있게).
 *  - 스킬 트리: 세 나라 = 세 가지. 스킬 점수 1 + 그 나라 평판 1 이상이어야 연다. 연 스킬은 되돌리지 않는다.
 *  - 3국 평판: 대본의 선택이 움직인다(숫자는 막사에서 보인다).
 */
export type Nation = 'zaflan' | 'karso' | 'belluen';

export interface NationDef {
  name: string;
  /** 스킬 가지 이름 */
  branch: string;
  crest: string;
  /** 문장 아이콘(화면 그림 U11) */
  icon: string;
  /** 대본 변수 */
  rep: string;
  color: string;
}

export const NATIONS: Record<Nation, NationDef> = {
  zaflan: { name: '자플랜', branch: '검', crest: '쌍두 매', icon: 'icon.crest_zaflan', rep: 'rep_z', color: '#aab4c2' },
  karso: { name: '카르소', branch: '쇠', crest: '검은 모루', icon: 'icon.crest_karso', rep: 'rep_k', color: '#c9765c' },
  belluen: { name: '벨류엔', branch: '값', crest: '금빛 저울', icon: 'icon.crest_belluen', rep: 'rep_b', color: '#dcb85c' },
};

export const NATION_ORDER: Nation[] = ['zaflan', 'karso', 'belluen'];

export type HeroSkillId =
  | 'combo'
  | 'taunt'
  | 'honed'
  | 'trap'
  | 'firstaid'
  | 'appraise'
  | 'cleave'
  | 'shove'
  | 'chain'
  | 'temper'
  | 'snare'
  | 'armor'
  | 'ashblade'
  | 'rally'
  | 'unravel';

export interface HeroSkillDef {
  id: HeroSkillId;
  nation: Nation;
  /** 단(1막 = 1단, 2막부터 2단, 4막부터 3단 · 막별/용사2-3막.md 6.2, 용사4막.md 5절) */
  tier: 1 | 2 | 3;
  /** 이 단보다 늦게 열리는 스킬: 막사의 단이 이 값 이상이어야 익힌다(자플랜 · 벨류엔 3단은 6막 막사 = 4, 용사6막.md 5절) */
  opens?: number;
  /** 대본 변수 h_skills 의 비트 */
  bit: number;
  name: string;
  /** 기술 = 전투 단추, 늘 켜짐 = 그냥 붙는다 */
  kind: '기술' | '늘 켜짐';
  desc: string;
  /** 전투 단추가 되는 기술 */
  battle?: SkillId;
  /** 아이콘(화면 그림 U12 · U18) */
  icon: string;
}

export const HERO_SKILLS: HeroSkillDef[] = [
  { id: 'combo', nation: 'zaflan', tier: 1, bit: 1, name: '연속 베기', kind: '기술', desc: '곁의 적과 그 뒤의 적을 차례로 벤다(각 피해 2). 2턴 쉰다.', battle: 'combo', icon: 'icon.sk_combo' },
  { id: 'taunt', nation: 'zaflan', tier: 1, bit: 2, name: '도발', kind: '기술', desc: '둘레 2칸 적의 이번 공격을 루카에게로 돌린다. 루카를 칠 수 없는 자리면 공격을 거둔다. 3턴 쉰다.', battle: 'taunt', icon: 'icon.sk_taunt' },
  { id: 'honed', nation: 'karso', tier: 1, bit: 4, name: '벼린 날', kind: '늘 켜짐', desc: '검 · 연속 베기의 피해 +1.', icon: 'icon.sk_honed' },
  { id: 'trap', nation: 'karso', tier: 1, bit: 8, name: '덫 놓기', kind: '기술', desc: '2칸 안 빈칸에 덫을 놓는다. 들어선 적은 걸려 넘어진다. 3턴 쉰다.', battle: 'trap', icon: 'icon.sk_trap' },
  { id: 'firstaid', nation: 'belluen', tier: 1, bit: 16, name: '응급 주문', kind: '기술', desc: '곁의 동료(자신 포함) 체력 +2. 2턴 쉰다.', battle: 'firstaid', icon: 'icon.sk_firstaid' },
  { id: 'appraise', nation: 'belluen', tier: 1, bit: 32, name: '값을 아는 눈', kind: '늘 켜짐', desc: '적이 칠 칸이 가려진 판(밤 · 연기)에서도 칠 칸이 보인다.', icon: 'icon.sk_appraise' },
  // 2단(2막부터): 이미 있는 전투 기술을 루카에게 붙인다
  { id: 'cleave', nation: 'zaflan', tier: 2, bit: 64, name: '휩쓸기', kind: '기술', desc: '곁의 적과 그 양옆 칸을 한꺼번에 벤다(각 피해 1). 1턴 쉰다.', battle: 'cleave', icon: 'icon.sk_cleave' },
  { id: 'shove', nation: 'zaflan', tier: 2, bit: 128, name: '방패 치기', kind: '기술', desc: '곁의 적을 방패로 쳐 1칸 밀고 넘어뜨린다.', battle: 'shove', icon: 'icon.sk_shove' },
  { id: 'chain', nation: 'karso', tier: 2, bit: 256, name: '쇠사슬', kind: '기술', desc: '3칸 안 한 줄에 선 적을 2칸 끌어당긴다.', battle: 'pull', icon: 'icon.sk_chain' },
  { id: 'temper', nation: 'karso', tier: 2, bit: 512, name: '담금질', kind: '늘 켜짐', desc: '검 · 연속 베기의 피해 +1 더(벼린 날과 겹친다).', icon: 'icon.sk_temper' },
  { id: 'snare', nation: 'belluen', tier: 2, bit: 1024, name: '발 묶는 주문', kind: '기술', desc: '3칸 안의 적은 다음 턴에 움직이지 못한다. 1턴 쉰다.', battle: 'snare', icon: 'icon.sk_snare' },
  { id: 'armor', nation: 'belluen', tier: 2, bit: 2048, name: '값비싼 갑옷', kind: '늘 켜짐', desc: '최대 체력 +2.', icon: 'icon.sk_armor' },
  // 3단(4막): 카르소 「???」 자리 — HC5 에서 잿빛 칼을 쥐었을 때만(용사4막.md 5절)
  { id: 'ashblade', nation: 'karso', tier: 3, bit: 4096, name: '사멸정 바르기', kind: '늘 켜짐', desc: '검 · 연속 베기의 피해 +2(벼린 날 · 담금질과 겹친다). 헤스의 잿빛 칼을 쥐었을 때만 열린다.', icon: 'icon.sk_ashblade' },
  // 3단(6막): 자플랜 · 벨류엔의 남은 자리(용사6막.md 5절)
  { id: 'rally', nation: 'zaflan', tier: 3, opens: 4, bit: 8192, name: '대열 세우기', kind: '기술', desc: '곁의 동료 모두 이번 적 차례에 받는 피해 -1. 3턴 쉰다.', battle: 'rally', icon: 'icon.sk_rally' },
  { id: 'unravel', nation: 'belluen', tier: 3, opens: 4, bit: 16384, name: '실 끊기', kind: '기술', desc: '3칸 안 눈 없는 것 하나를 눕힌다 — 다시 일어나지 않는다. 2턴 쉰다.', battle: 'unravel', icon: 'icon.sk_unravel' },
];

/** 레벨 n 이 되는 데 필요한 증표 수(LEVELS[n - 1]) */
export const LEVELS = [0, 2, 5, 9, 14, 20, 27, 35];
/** 막마다의 레벨 상한(1막 Lv3 · 2막 Lv4 · 3막 Lv5 · 4막 Lv6 · 5막 Lv7 · 6막 Lv8) */
export const ACT1_CAP = 3;
export const ACT2_CAP = 4;
export const ACT3_CAP = 5;
export const ACT4_CAP = 6;
export const ACT5_CAP = 7;
export const ACT6_CAP = 8;
/** 2단을 여는 그 나라 평판 */
export const TIER2_REP = 3;

/** 대본 변수 이름 */
export const HERO_VARS = { tokens: 'h_tokens', settled: 'h_settled', level: 'h_level', sp: 'h_sp', skills: 'h_skills', badge: 'h_badge', ash: 'h_ash' } as const;

export interface HeroState {
  /** 지금까지 모은 증표 */
  tokens: number;
  /** 막사에서 정산한 증표 */
  settled: number;
  level: number;
  /** 쓰지 않은 스킬 점수 */
  sp: number;
  /** 연 스킬(비트 합) */
  skills: number;
  rep: Record<Nation, number>;
  /** 인정식에서 받은 황금 표식(용사 3막 h09, 최대 체력 +1) */
  badge: boolean;
  /** 헤스의 잿빛 칼을 쥐었다(용사 4막 HC5) — 카르소 3단이 열린다 */
  ash?: boolean;
}

export const HERO_START: HeroState = { tokens: 0, settled: 0, level: 1, sp: 1, skills: 0, rep: { zaflan: 1, karso: 0, belluen: 0 }, badge: false };

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function readHero(get: (name: string) => unknown): HeroState {
  return {
    tokens: num(get(HERO_VARS.tokens), HERO_START.tokens),
    settled: num(get(HERO_VARS.settled), HERO_START.settled),
    level: num(get(HERO_VARS.level), HERO_START.level),
    sp: num(get(HERO_VARS.sp), HERO_START.sp),
    skills: num(get(HERO_VARS.skills), HERO_START.skills),
    rep: {
      zaflan: num(get(NATIONS.zaflan.rep), HERO_START.rep.zaflan),
      karso: num(get(NATIONS.karso.rep), HERO_START.rep.karso),
      belluen: num(get(NATIONS.belluen.rep), HERO_START.rep.belluen),
    },
    badge: get(HERO_VARS.badge) === true,
    ash: get(HERO_VARS.ash) === true,
  };
}

/** 막사가 대본에 돌려주는 값(평판은 대본만 움직인다) */
export function heroVars(h: HeroState): Record<string, number> {
  return { [HERO_VARS.settled]: h.settled, [HERO_VARS.level]: h.level, [HERO_VARS.sp]: h.sp, [HERO_VARS.skills]: h.skills };
}

export function levelFor(tokens: number, cap: number): number {
  let lv = 1;
  for (let i = 1; i < LEVELS.length && i < cap; i++) if (tokens >= LEVELS[i]) lv = i + 1;
  return lv;
}

/** 다음 레벨까지 남은 증표(상한이면 null) */
export function nextLevelAt(level: number, cap: number): number | null {
  return level >= cap || level >= LEVELS.length ? null : LEVELS[level];
}

/** 정산: 모은 증표로 레벨을 올린다(내려가지는 않는다). 오른 만큼 스킬 점수가 생긴다 */
export function settle(h: HeroState, cap: number): { hero: HeroState; levels: number } {
  const level = Math.max(h.level, levelFor(h.tokens, cap));
  const levels = level - h.level;
  return { hero: { ...h, rep: { ...h.rep }, settled: h.tokens, level, sp: h.sp + levels }, levels };
}

export const hasSkill = (mask: number, id: HeroSkillId): boolean => (mask & skillDef(id).bit) !== 0;

export function skillDef(id: HeroSkillId): HeroSkillDef {
  return HERO_SKILLS.find((s) => s.id === id)!;
}

export function canLearn(h: HeroState, id: HeroSkillId, tier = 1): { ok: boolean; why?: string } {
  const def = skillDef(id);
  if (hasSkill(h.skills, id)) return { ok: false, why: '이미 익혔다' };
  if (def.tier > tier) return { ok: false, why: `${def.tier}단은 다음 막에 열린다` };
  if (def.opens && def.opens > tier) return { ok: false, why: `${NATIONS[def.nation].name} 3단은 마지막 막에 열린다` };
  if (def.id === 'ashblade' && !h.ash) return { ok: false, why: '잿빛 칼을 쥐지 않았다' };
  const need = def.tier >= 2 ? TIER2_REP : 1;
  if (h.rep[def.nation] < need) return { ok: false, why: `${NATIONS[def.nation].name} 평판이 ${need} 이상이어야 한다` };
  if (def.tier === 2 && !HERO_SKILLS.some((s) => s.nation === def.nation && s.tier === 1 && hasSkill(h.skills, s.id)))
    return { ok: false, why: `${NATIONS[def.nation].name} 「${NATIONS[def.nation].branch}」 1단을 하나 먼저 익혀야 한다` };
  if (def.tier === 3 && !HERO_SKILLS.some((s) => s.nation === def.nation && s.tier === 2 && hasSkill(h.skills, s.id)))
    return { ok: false, why: `${NATIONS[def.nation].name} 「${NATIONS[def.nation].branch}」 2단을 하나 먼저 익혀야 한다` };
  if (h.sp < 1) return { ok: false, why: '스킬 점수가 없다(레벨이 오르면 생긴다)' };
  return { ok: true };
}

export function learn(h: HeroState, id: HeroSkillId, tier = 1): HeroState {
  if (!canLearn(h, id, tier).ok) return h;
  return { ...h, rep: { ...h.rep }, skills: h.skills | skillDef(id).bit, sp: h.sp - 1 };
}

/** 전투에서의 루카: 최대 체력 · 기술 · 검 피해 보정 · 가려진 칸을 보는 눈 */
export function heroBattle(level: number, mask: number, badge = false): { hp: number; skills: SkillId[]; bonus: number; appraise: boolean } {
  const skills: SkillId[] = ['blade'];
  for (const def of HERO_SKILLS) if (def.battle && hasSkill(mask, def.id)) skills.push(def.battle);
  const hp = 6 + Math.max(0, level - 1) + (hasSkill(mask, 'armor') ? 2 : 0) + (badge ? 1 : 0);
  const bonus = (hasSkill(mask, 'honed') ? 1 : 0) + (hasSkill(mask, 'temper') ? 1 : 0) + (hasSkill(mask, 'ashblade') ? 2 : 0);
  return { hp, skills, bonus, appraise: hasSkill(mask, 'appraise') };
}

/** 막사(설계서 6.14): 장소마다 이름 · 뒤 그림 · 레벨 상한 · 스킬 단 · 정산할 때의 한 줄 */
export interface BarracksDef {
  name: string;
  backdrop: string;
  cap: number;
  /** 여기서 익힐 수 있는 스킬의 단(1막 1, 2막부터 2, 4막부터 3, 6막 4 = 자플랜 · 벨류엔 3단까지) */
  tier: 1 | 2 | 3 | 4;
  /** 증표를 셈하는 사람의 한 줄 */
  settleLine: string;
  /** 처음 여는 막사면 설명을 보여 준다 */
  tutorial?: boolean;
}

export const BARRACKS: Record<string, BarracksDef> = {
  fort: {
    name: '동쪽 변경 요새 · 막사',
    backdrop: 'bg.fort_barracks',
    cap: ACT1_CAP,
    tier: 1,
    settleLine: '오델: 증표는 성역이 주지만, 셈은 제가 해요.',
    tutorial: true,
  },
  camp: {
    name: '숲 야영지',
    backdrop: 'bg.forest_camp',
    cap: ACT1_CAP,
    tier: 1,
    settleLine: '오델: 증표는 돌아가서 받지만, 계단은 미리 세어 두죠.',
  },
  return: {
    name: '돌아온 요새 · 막사',
    backdrop: 'bg.fort_barracks',
    cap: ACT1_CAP,
    tier: 1,
    settleLine: '늙은 사제: 정의가 지나간 자리에 남는 발자국이다.',
  },
  // 용사 2 · 3막(막별/용사2-3막.md 6.1)
  capital: {
    name: '자플랜 도성 · 성역 서기실',
    backdrop: 'bg.clerk_hall',
    cap: ACT2_CAP,
    tier: 2,
    settleLine: '마렌: 증표는 성역이 세고, 이름은 나라가 가져가요.',
  },
  frontier: {
    name: '돌아온 요새 · 막사',
    backdrop: 'bg.fort_barracks',
    cap: ACT2_CAP,
    tier: 2,
    settleLine: '오델: 이번 막의 장부는 여기서 닫아요.',
  },
  plaza: {
    name: '인정식 전날 · 용사 숙소',
    backdrop: 'bg.zaflan_city',
    cap: ACT3_CAP,
    tier: 2,
    settleLine: '마렌: 내일 단상에서 불릴 이름은, 오늘 밤 장부에서 정해져요.',
  },
  rear: {
    name: '자플랜 뒤란 · 병영',
    backdrop: 'bg.rear_camp',
    cap: ACT3_CAP,
    tier: 2,
    settleLine: '병영 서기: 전선 증표는 여기서 먼저 센다. 금빛은 나중이다.',
  },
  // 용사 4막(막별/용사4막.md 5절)
  front: {
    name: '3국 전선 진영 · 막사',
    backdrop: 'bg.front_barracks',
    cap: ACT4_CAP,
    tier: 3,
    settleLine: '전선 서기: 여기선 증표도 명령 순서대로 센다.',
  },
  forge: {
    name: '카르소 전선 화덕',
    backdrop: 'bg.front_forge',
    cap: ACT4_CAP,
    tier: 3,
    settleLine: '헤스: 쇠는 거짓말을 안 해. 증표는 하지.',
  },
  // 용사 5막(막별/용사5막.md 5절)
  wall: {
    name: '방벽 공사장 · 막사',
    backdrop: 'bg.wall_works',
    cap: ACT5_CAP,
    tier: 3,
    settleLine: '감독: 벽돌은 몇 장인지 센다. 그 벽 위에 설 놈은 안 센다.',
  },
  // 용사 6막(막별/용사6막.md 5절)
  bastion: {
    name: '방벽 막사',
    backdrop: 'bg.storm_wall',
    cap: ACT6_CAP,
    tier: 4,
    settleLine: '방벽 서기: 산 놈 증표는 여기서 센다. 죽은 놈 것은 회수반이 센다.',
  },
  vanguard: {
    name: '왕 직속 정예 · 숙영지',
    backdrop: 'bg.snow_pass',
    cap: ACT6_CAP,
    tier: 4,
    settleLine: '협의회 서기: 마지막 장부다. 여기 적히는 이름이 노래가 된다.',
  },
};

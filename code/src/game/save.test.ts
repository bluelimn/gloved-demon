import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe('저장 슬롯·코드', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', fakeStorage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('저장본을 코드로 내보냈다가 그대로 되살린다(한글 포함)', async () => {
    const { encodeSave, decodeSave } = await import('./storage');
    const { newSave, normalize } = await import('./save');
    const save = newSave('차일의 기록', 'chail');
    save.log.push({ name: '차일', text: '그래도 무기는 무기다.', quote: true });
    const code = encodeSave(save);
    expect(code.startsWith('GLOVE1.')).toBe(true);
    expect(normalize(decodeSave(code))).toEqual(save);
    expect(decodeSave(code.slice(0, -2))).toBeNull();
  });

  it('알아볼 수 없는 저장본은 버린다', async () => {
    const { normalize } = await import('./save');
    expect(normalize(null)).toBeNull();
    expect(normalize({ route: 'nobody' })).toBeNull();
    expect(normalize({ route: 'chail' })?.chapter).toBe('ch01');
  });

  it('대본이 고쳐진 장을 처음부터 할 때, 그 장과 그 뒤에 남긴 것만 지운다', async () => {
    const { newSave, forgetChapter, normalize } = await import('./save');
    const s = newSave('기록', 'chail');
    s.choices = ['ch06', 'ch07', 'ch07'].map((chapter) => ({ chapter, options: ['a', 'b'], chosen: 0, major: false }));
    s.snaps = { ch06: {} as never, ch07: {} as never };
    s.journeys = { J07: ['gate', 'trail'], J11: ['graves'] };
    s.pending = { type: 'end' };
    forgetChapter(s, 'ch07', ['J07']);
    expect(s.choices.map((r) => r.chapter)).toEqual(['ch06']);
    expect(Object.keys(s.snaps)).toEqual(['ch06']);
    expect(s.journeys).toEqual({ J11: ['graves'] });
    expect(s.pending).toBeNull();
    // 장 시작 변수는 값이 숫자 · 글자 · 참거짓인 것만 남긴다
    expect(normalize({ route: 'chail', print: 7, start: { chapter: 'ch07', vars: { hand: 1, act1: '', seen_maou: true, bad: {} } } })?.start).toEqual({
      chapter: 'ch07',
      vars: { hand: 1, act1: '', seen_maou: true },
    });
  });

  it('슬롯에 쓰고 읽는다', async () => {
    const { newSave, storeSave, loadSave } = await import('./save');
    const { setActiveSlot, activeSlot } = await import('./storage');
    setActiveSlot(2);
    expect(activeSlot()).toBe(2);
    const s = newSave('둘째 칸', 'chail');
    expect(storeSave(s)).toBe(true);
    expect(loadSave(2)?.name).toBe('둘째 칸');
    expect(loadSave(1)).toBeNull();
  });

  it('책장은 새로 시작해도 남고, 차일은 처음부터 이름의 벽에 새겨져 있다', async () => {
    const shelf = await import('./bookshelf');
    shelf.markRead(42);
    shelf.markSeen('ch01', '오히려 반대죠.');
    shelf.markCleared('ch01');
    shelf.resetShelfCache();
    expect(shelf.isRead(42)).toBe(true);
    expect(shelf.isSeen('ch01', '오히려 반대죠.')).toBe(true);
    expect(shelf.isSeen('ch01', '다른 말')).toBe(false);
    expect(shelf.isUnlocked('chail')).toBe(true);
    expect(shelf.isUnlocked('maou')).toBe(false);
  });
});

describe('다시 해 보기 · 업적', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', fakeStorage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('이야기에서 싸운 조건과 미니게임 최고 결과는 책장에 남고, 다시 해 본 결과로 덮이지 않는다', async () => {
    const shelf = await import('./bookshelf');
    shelf.recordBattle('B02', 1, 2, { warriors: 2 });
    shelf.recordBattle('B02', 1, 3);
    shelf.recordMinigame('MG01', 1);
    shelf.recordMinigame('MG01', 0);
    expect(shelf.markAchievements(['a', 'b'])).toEqual(['a', 'b']);
    expect(shelf.markAchievements(['b', 'c'])).toEqual(['c']);
    shelf.resetShelfCache();
    expect(shelf.battleRecord('B02')).toMatchObject({ wins: 2, best: 3, extra: { warriors: 2 } });
    expect(shelf.minigameBest('MG01')).toBe(1);
    expect(shelf.totalStars()).toBe(3);
    expect(shelf.shelfSnapshot().achv).toEqual(['a', 'b', 'c']);
  });

  it('모든 전투 · 디펜스전 · 미니게임이 「다시 해 보기」 목록에 한 번씩 있다', async () => {
    const { REPLAY_GROUPS, MINIGAME_SCENES } = await import('./replay');
    const { BATTLES } = await import('../battle/maps');
    const { DEFENSES } = await import('../defense/maps');
    const ids = REPLAY_GROUPS.flatMap((g) => g.entries.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...Object.keys(BATTLES), ...Object.keys(DEFENSES), ...Object.keys(MINIGAME_SCENES)].sort());
    const { MINIGAMES } = await import('../story/routes');
    expect(Object.keys(MINIGAME_SCENES).sort()).toEqual(Object.keys(MINIGAMES).filter((id) => MINIGAMES[id].scene).sort());
    for (const [id, scene] of Object.entries(MINIGAME_SCENES)) expect(scene, id).toBe(MINIGAMES[id].scene);
  });

  it('다시 할 때의 조건: 이야기 기록 위에 고른 변형을 얹고, 기록이 없으면 기본값', async () => {
    const { REPLAY_GROUPS, replayExtra, isRecordedVariant } = await import('./replay');
    const b23 = REPLAY_GROUPS.flatMap((g) => g.entries).find((e) => e.id === 'B23')!;
    const [plain, planted] = b23.variants!;
    expect(replayExtra(b23, undefined, planted)).toEqual({ skill: 1, sluice: 1, mound: 1 });
    expect(replayExtra(b23, { skill: 2, sluice: 0, mound: 0 }, planted)).toEqual({ skill: 2, sluice: 1, mound: 1 });
    expect(isRecordedVariant({ skill: 2, sluice: 0, mound: 0 }, plain)).toBe(true);
    expect(isRecordedVariant({ skill: 2, sluice: 0, mound: 0 }, planted)).toBe(false);
  });

  it('업적과 「전장의 기록」은 책장만으로 판정한다', async () => {
    const shelf = await import('./bookshelf');
    const { earnedNow, LORE_MARK } = await import('./achievements');
    const { BATTLES } = await import('../battle/maps');
    const { DEFENSES } = await import('../defense/maps');
    expect(earnedNow(shelf.shelfSnapshot())).toEqual([]);
    const fights = [...Object.keys(BATTLES), ...Object.keys(DEFENSES)];
    fights.slice(0, 20).forEach((id) => shelf.recordBattle(id, 1, 3));
    shelf.recordMinigame('MG05', 2);
    let now = earnedNow(shelf.shelfSnapshot());
    expect(now).toEqual(expect.arrayContaining(['stars_50', 'mg_MG05', `${LORE_MARK}20`, `${LORE_MARK}40`]));
    expect(now).not.toContain('stars_100');
    expect(now).not.toContain('all_3');
    fights.slice(20).forEach((id) => shelf.recordBattle(id, 1, 3));
    now = earnedNow(shelf.shelfSnapshot());
    expect(now).toEqual(expect.arrayContaining(['stars_150', 'all_3', 'wins_all', 'defense_3', `${LORE_MARK}183`]));
    expect(now).not.toContain('first_end');
  });
});

/**
 * 말하는 사람. 대본 줄이 「이름: 대사」 꼴이면 그 이름을 여기서 찾는다.
 * id 가 있는 인물은 초상화(portrait.<id>.<표정>)를 쓰고, 단역(id 없음)은 이름만 나온다.
 * 여기 없는 이름으로 「이름: 」을 쓰면 테스트가 막는다(오타로 대사가 해설처럼 보이는 것을 막으려고).
 */
export interface Speaker {
  name: string;
  id: string | null;
  /** 이름표 색 */
  color: string;
}

const CAST: Record<string, { id: string; color: string; demon?: boolean }> = {
  차일: { id: 'chail', color: '#e0b26a', demon: true },
  소엔: { id: 'soen', color: '#8ec8ea' },
  // 이름을 듣기 전(3~4장)의 소엔. 소엔보다 뒤에 두어야 speakerNameOf('soen') 이 「소엔」이 된다.
  정령: { id: 'soen', color: '#8ec8ea' },
  사라이: { id: 'sarai', color: '#b9dcd2' },
  도린: { id: 'dorin', color: '#b99566' },
  페이: { id: 'pei', color: '#8c93d8' },
  카르단: { id: 'kardan', color: '#d98263', demon: true },
  토비: { id: 'tobi', color: '#c2a77f', demon: true },
  '군사 원로': { id: 'elder_war', color: '#c48b6a', demon: true },
  아서: { id: 'arthur', color: '#a9b7c9' },
  우두머리: { id: 'hero_captain', color: '#c9a37a' },
  '사자 문장': { id: 'hero_lion', color: '#d9b45b' },
  '불꽃 문장': { id: 'hero_flame', color: '#e08a5a' },
  '세 갈래 창': { id: 'hero_trident', color: '#c9a37a' },
  '오크 전사': { id: 'orc_warrior', color: '#8a9a5b' },
  '젊은 오크': { id: 'orc_young', color: '#9fb07a' },
  마왕: { id: 'maou', color: '#b17ad1', demon: true },
  린덴차인: { id: 'linden_father', color: '#9aa7b8', demon: true },
  '린덴차인 부인': { id: 'linden_mother', color: '#a89ab8', demon: true },
  근위대장: { id: 'demon_guard', color: '#8f7a9a', demon: true },
  '발렌 용사': { id: 'valen_elder', color: '#e6dcb8' },
  드위크: { id: 'dwik', color: '#c9a27a' },
  // 이름을 듣기 전(12~14장)의 드위크. 드위크보다 뒤에 두어야 speakerNameOf('dwik') 이 「드위크」가 된다.
  드워프: { id: 'dwik', color: '#c9a27a' },
  에이리스: { id: 'eiris', color: '#c9d8a8' },
  엘프: { id: 'eiris', color: '#c9d8a8' },
  샘: { id: 'sam', color: '#d8b27a' },
  호빗: { id: 'sam', color: '#d8b27a' },
  '까마귀 문장': { id: 'hero_crow', color: '#9aa3b8' },
  '곤봉 용사': { id: 'hero_club', color: '#b88a6a' },
  '단검 용사': { id: 'hero_dagger', color: '#a8b07a' },
  '여관 주인': { id: 'innkeeper', color: '#c2a77f' },
  // 용사 1막(막별/용사1막.md 3절). 우두머리(게르트) · 레온 · 프리츠 · 오토는 차일 루트 · 아서 외전과 같은 그림을 쓴다
  루카: { id: 'luka', color: '#9fb8d0' },
  게르트: { id: 'hero_captain', color: '#c9a37a' },
  레온: { id: 'hero_lion', color: '#d9b45b' },
  프리츠: { id: 'hero_flame', color: '#e08a5a' },
  오토: { id: 'hero_trident', color: '#c9a37a' },
  헤스: { id: 'hess', color: '#a8a49a' },
  오델: { id: 'odel', color: '#7fbfb0' },
  세른: { id: 'sern', color: '#b08a6a', demon: true },
  '젊은 정찰병': { id: 'scout_a', color: '#8fa36a', demon: true },
  '어린 정찰병': { id: 'scout_b', color: '#9fb07a', demon: true },
  '늙은 사제': { id: 'priest', color: '#e6dcb8' },
  // 용사 루트에서 이름을 모르는 차일(4장)
  '장갑 낀 꼬마': { id: 'chail', color: '#e0b26a', demon: true },
  // 3막 전반(막별/3막전반.md 9절). 이름을 듣기 전(24장)의 그르는 「오크」 — 그르보다 뒤에 두어야 speakerNameOf('gr') 이 「그르」가 된다
  그르: { id: 'gr', color: '#8f9a63' },
  오크: { id: 'gr', color: '#8f9a63' },
  베른하르트: { id: 'bernhard', color: '#8a9ab8' },
  얀: { id: 'yan', color: '#d8b48a' },
  // 3막 후반(막별/3막후반.md 8절 조연 묶음). 이름을 듣기 전의 베노는 「인부」, 바스크는 「도랑의 노인」 — 이름보다 뒤에 둔다
  감독관: { id: 'overseer', color: '#7a6f62' },
  '매 날개 용사': { id: 'wing_hero', color: '#9fb6c9' },
  베노: { id: 'beno', color: '#b0a8a0' },
  인부: { id: 'beno', color: '#b0a8a0' },
  짐마차꾼: { id: 'wagoner', color: '#b89a6a' },
  '사냥꾼 우두머리': { id: 'hunter', color: '#8a8878' },
  '피난민 노인': { id: 'refugee_elder', color: '#a89a80', demon: true },
  바스크: { id: 'bask', color: '#9a8a78', demon: true },
  '도랑의 노인': { id: 'bask', color: '#9a8a78', demon: true },
  '젊은 용사': { id: 'hero_lion', color: '#d9b45b' },
  '창의 용사': { id: 'spear_hero', color: '#c9c2b0' },
  장교: { id: 'officer', color: '#8a9ab8' },
  '감독 병사': { id: 'foreman', color: '#9aa4b0' },
  '우리의 노인': { id: 'cage_elder', color: '#9a8f86', demon: true },
  // 그르 외전(막별/3막후반.md 6절)
  카락: { id: 'karak', color: '#9a8d62' },
  우르가: { id: 'urga', color: '#9fb07a' },
  '호빗 도련님': { id: 'young_master', color: '#c0c8b0' },
  // 용사 2 · 3막(막별/용사2-3막.md 2절)
  이졸데: { id: 'isolde', color: '#dcb85c' },
  마렌: { id: 'maren', color: '#d8d0c0' },
  '마족 아이': { id: 'gleaner', color: '#a08a6a', demon: true },
  '망루 파수꾼': { id: 'tower_guard', color: '#9a8a6a', demon: true },
  '카르소 상인': { id: 'karso_dealer', color: '#a88a6a' },
  // 4막 · 용사 4막(막별/4막.md 10절 · 용사4막.md 8절). 이름을 듣기 전의 마르틴은 「탈영병」
  발데릭: { id: 'baldric', color: '#8a8a99' },
  브란트: { id: 'brandt', color: '#a89a80', demon: true },
  탈영병: { id: 'deserter', color: '#9aa4b0' },
  마르틴: { id: 'deserter', color: '#9aa4b0' },
  실잡이: { id: 'threader', color: '#b89ad8' },
  '늙은 취사병': { id: 'cook', color: '#b8a080' },
  '카르소 대장장이': { id: 'smith_karso', color: '#a88a6a' },
  // 외전 셋(막별/4막.md 7절). 도련님의 이름은 로리 — 「호빗 도련님」보다 뒤에 둔다
  로리: { id: 'young_master', color: '#c0c8b0' },
  '주인 어른': { id: 'hobbit_elder', color: '#c0b890' },
  보그문: { id: 'hag', color: '#b89a6a' },
  마르데: { id: 'marde', color: '#a8a07a' },
  헬가: { id: 'skal', color: '#c08a5a' },
  크벨: { id: 'kvel', color: '#9aa07a' },
  툰: { id: 'tun', color: '#d0a070' },
  미라: { id: 'mira', color: '#d8b090' },
  '엘프 원로': { id: 'elf_elder', color: '#b8c8a0' },
  '덫 사냥꾼': { id: 'trapper', color: '#8a7a5a' },
  // 마왕 1 ~ 5막(막별/마왕1-4막.md 2절): 모르한의 사람들 · 피란민
  하르겐: { id: 'hargen', color: '#a89ab0', demon: true },
  볼크: { id: 'volk', color: '#8f7a9a', demon: true },
  미르: { id: 'mir', color: '#7a7a9a', demon: true },
  엘름: { id: 'elm', color: '#a8a090', demon: true },
  테르: { id: 'ter', color: '#9a8a78', demon: true },
  '성문 장교': { id: 'gate_officer', color: '#8a8aa0', demon: true },
  '변경 장로': { id: 'frontier_elder', color: '#b0987a', demon: true },
  브론: { id: 'bron', color: '#b8643f' },
  가라: { id: 'gara', color: '#7d8f5a' },
  요아: { id: 'joa', color: '#b0a080' },
  // 차일 5막(막별/5막.md 8절): 흩어진 이들의 어른 · 보관소의 늙은 관리인(마왕 루트의 엘름) · 쪽문의 늙은 마족(테르) — 이름보다 뒤에 둔다
  '드워프 족장': { id: 'dwarf_chief', color: '#b8643f' },
  '오래된 정령': { id: 'oldest_spirit', color: '#9fd0e8' },
  '돌산의 노인': { id: 'orc_elder', color: '#8a8a5a' },
  '늙은 관리인': { id: 'elm', color: '#a8a090', demon: true },
  '늙은 마족': { id: 'ter', color: '#9a8a78', demon: true },
  // 용사 5막(막별/용사5막.md 8절)
  테오: { id: 'teo', color: '#a8b0b8' },
  핀: { id: 'fin', color: '#c8c0a8' },
  신병: { id: 'recruit', color: '#a8a090' },
  '방벽 감독': { id: 'wall_overseer', color: '#8a8a80' },
  // 6막 · 외전 발데릭(막별/6막.md 10절)
  요른: { id: 'jorn', color: '#9a8f7a', demon: true },
  '원로회의 사자': { id: 'elder_envoy', color: '#d8d8c8' },
};

/** 이름만 있고 얼굴이 없는 사람들 */
const EXTRAS = [
  '누군가', '사람들', '전사', '원로', '용사', '병사', '목소리', '일꾼', '사제', '궁수', '기록관', '전령', '시녀', '하샨', '경계의 정령',
  '땜장이', '아이', '빵집 노파', '농부', '순찰병', '술꾼', '대장장이', '호위',
  '감시자', '사냥꾼', '피난민', '측량꾼', '민병', '오크 아이', '어미', '서기', '병영 서기', '촌장',
  // 4막 · 외전 셋 · 용사 4막
  '늙은 오크', '파수꾼', '초병', '창병', '기병', '감독', '아내', '전선 서기', '회수반', '숲을 잃은 엘프', '홀로 남은 정령', '호빗 하인',
  // 마왕 루트
  '아이들', '늙은 포로', '수비대장', '근위병', '징집병', '관료',
  // 6막
  '고참', '늙은 드워프',
];

export function speakerByName(name: string): Speaker | null {
  const c = CAST[name];
  if (c) return { name, id: c.id, color: c.color };
  if (EXTRAS.includes(name)) return { name, id: null, color: '#bdb4a5' };
  return null;
}

/** 초상화 자리 표시(그림이 오기 전)를 마족처럼 뿔을 달아 그릴지 */
export function isDemon(id: string): boolean {
  return Object.values(CAST).some((c) => c.id === id && c.demon) || id.startsWith('linden');
}

export function speakerColor(id: string): string {
  return Object.values(CAST).find((c) => c.id === id)?.color ?? '#bdb4a5';
}

export function speakerNameOf(id: string): string {
  return Object.entries(CAST).find(([, c]) => c.id === id)?.[0] ?? id;
}

const SPEAKER_RE = /^([^:\s][^:]{0,7}?)\s*:\s+(.+)$/s;

/** 「차일: 저는 일이 먼저예요.」 → 말하는 사람 + 대사. 이름이 아니면 해설로 본다. */
export function parseSpeaker(raw: string): { speaker: Speaker | null; body: string; unknownName: string | null } {
  const m = SPEAKER_RE.exec(raw);
  if (!m) return { speaker: null, body: raw, unknownName: null };
  const speaker = speakerByName(m[1].trim());
  if (!speaker) return { speaker: null, body: raw, unknownName: m[1].trim() };
  return { speaker, body: m[2].trim(), unknownName: null };
}

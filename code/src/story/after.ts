import { bondState, closest, hasLeft, joined, type Companion } from '../game/bonds';
import type { ChoiceRecord } from '../game/save';
import { realmOf } from './council';
import { ACTS, ENDINGS, type RouteId } from './routes';

/**
 * 「그 뒤의 일」과 「걸어온 길」(설계서 4.6, 결말.md 4 · 5절). 저장본의 대본 변수를 그대로 읽는다 — 대본이 읽지 않으니 탐색이 갈라지지 않는다.
 * 카드는 위에서부터 차례로, 갈래마다 한 문단. 숫자(손 · 왕 · 인연)는 보이지 않는다(4.2).
 */
export interface AfterCard {
  title: string;
  text: string;
  /** 카드 옆에 서는 초상화(portrait.<id>.base) */
  portrait?: string;
}

export interface AfterPlan {
  cards: AfterCard[];
  /** 「걸어온 길」: 막 결산 이름 → 큰 선택 → 엔딩 이름 */
  path: Array<{ text: string; gold?: boolean; dim?: boolean }>;
}

type Get = (name: string) => unknown;

export interface AfterInput {
  route: RouteId;
  ending: string;
  get: Get;
  /** 책장: 끝낸 장 · 본 엔딩 */
  cleared: readonly string[];
  endings: readonly string[];
  choices: readonly ChoiceRecord[];
}

const num = (get: Get, k: string): number => Number(get(k)) || 0;
const bit = (m: number, b: number): boolean => (m & b) !== 0;

export function afterPlan(input: AfterInput): AfterPlan {
  const def = ENDINGS[input.ending];
  const early = def?.kind === '이른 엔딩';
  const cards =
    input.route === 'chail' ? chailCards(input, early) : input.route === 'hero' ? heroCards(input, early) : input.route === 'maou' ? maouCards(input, early) : [];
  return { cards, path: walkedPath(input) };
}

// ───────── 걸어온 길 ─────────

function walkedPath({ route, ending, get, choices, endings }: AfterInput): AfterPlan['path'] {
  const out: AfterPlan['path'] = [];
  for (const act of Object.values(ACTS).filter((a) => a.route === route && !a.final)) {
    const id = String(get(act.result) ?? '');
    if (!ENDINGS[id]) continue;
    out.push({ text: `${act.name} 「${ENDINGS[id].name}」` });
  }
  for (const c of choices.filter((r) => r.major)) {
    const opt = c.options[c.chosen] ?? '';
    out.push({ text: `◆ ${opt}`, gold: c.chosen > 0, dim: c.chosen === 0 });
  }
  const def = ENDINGS[ending];
  if (def) out.push({ text: `${def.kind} 「${def.name}」`, gold: true });
  // 다른 눈에서 본 큰 결말(최종 엔딩 · 진엔딩)
  const others = Object.entries(ENDINGS).filter(([id, e]) => e.route !== route && (e.kind === '최종 엔딩' || e.kind === '진엔딩') && endings.includes(id));
  for (const [, e] of others.slice(0, 3)) out.push({ text: `다른 눈 — ${e.route === 'chail' ? '차일' : e.route === 'hero' ? '루카' : '마왕'} 「${e.name}」`, dim: true });
  return out;
}

// ───────── 차일 ─────────

const COMPANION_AFTER: Record<Companion, { high: string; normal: string; low: string; gone: string }> = {
  soen: {
    high: '소엔은 경계의 숲에서 젊은 정령들에게 물과 바람의 결을 읽는 법을 가르친다. 지팡이를 짚고 걷지만, 차일이 오는 날이면 지팡이를 나무에 기대 두고 마중을 나온다.',
    normal: '소엔은 경계의 숲을 가꾼다. 몸은 예전으로 돌아오지 않았지만, 갓 돋은 싹의 뿌리마다 물빛 한 방울씩을 남긴다.',
    low: '소엔은 숲 깊은 곳에서 홀로 물길을 돌본다. 차일이 찾아가면 늘 반겨 주지만, 먼저 찾아오는 일은 드물다.',
    gone: '소엔은 숲을 가꾼다.',
  },
  dwik: {
    high: '드위크는 경계에 대장간을 열었다. 쟁기와 문고리를 벼리는 망치 소리 사이로, 딸이 아비의 도끼에 붙인 이름을 자랑하는 소리가 들린다. 차일이 오면 가장 좋은 연장부터 내민다.',
    normal: '드위크는 산으로 돌아가 가족 곁에서 못과 보습을 벼린다. 「편지를 부칠 손이 늘 도끼를 쥐고 있어서 말이지」 — 그래도 이제는 한 달에 한 번, 짧은 편지가 온다.',
    low: '드위크는 산으로 돌아갔다. 편지는 오지 않는다. 다만 경계의 대장간에 그가 벼린 보습이 이따금 놓여 있다.',
    gone: '드위크는 끝내 돌아오지 않았다. 산의 대장간에서, 아내와 딸 곁에서, 무기가 아닌 것만 벼린다고 한다.',
  },
  eiris: {
    high: '에이리스는 문을 걸어 잠그지 않는 숲의 문지기가 되었다. 쫓겨난 이를 들이고 다친 이를 거둔다. 차일이 숲에 들르면, 늘 먼저 알고 나무 위에서 화살 하나를 장난처럼 떨어뜨린다.',
    normal: '에이리스는 숲으로 돌아가 숲 어귀를 지킨다. 닫기 위해서가 아니라 잇기 위해. 젊은 엘프 몇이 그 뒤를 따른다.',
    low: '에이리스는 숲으로 돌아갔다. 숲은 이제 문을 닫지 않는다고 하지만, 그 문 앞에서 차일의 이름을 묻는 이는 없다.',
    gone: '에이리스는 끝내 돌아오지 않았다. 숲 어귀의 파수꾼들 사이에서, 활을 든 엘프 하나가 오래 남쪽을 본다고 한다.',
  },
  sam: {
    high: '샘은 정원사로 돌아가 소엔과 함께 경계의 숲을 가꾼다. 반지는 아직 주머니 속에 있다. 그래도 하루에 한 번 덜 만지는 날이 늘었고, 그날마다 차일에게 국 한 솥을 끓여 보낸다.',
    normal: '샘은 오크의 돌산에 고개를 숙이러 갔다가, 그곳의 화롯가에 눌러앉아 국을 끓인다. 반지와의 싸움은 끝나지 않았다. 끝내 등 돌리지 않을 뿐.',
    low: '샘은 사람들 앞에 잘 나서지 않는다. 반지 낀 손을 소맷자락에 감춘 호빗 하나가, 가끔 경계의 숲 가장자리에서 보였다가 사라진다.',
    gone: '샘은 끝내 돌아오지 않았다. 반지를 낀 채로. 아무도 그가 어디 있는지 모른다 — 그것이 그 반지의 일이었다.',
  },
  arthur: {
    high: '아서는 부러진 검을 경계의 표석으로 세운 뒤, 인간의 땅으로 돌아가 증인으로 산다. 세 나라의 회의장마다 그 낡은 갑옷이 앉아 있다. 북쪽에서 소식이 오면, 가장 먼저 차일의 이름부터 묻는다.',
    normal: '아서는 인간의 땅으로 돌아가 전령으로 산다. 표석 앞을 지날 때마다 걸음을 멈추고, 부러진 칼날의 녹을 손끝으로 털어 낸다.',
    low: '아서는 표석을 세운 날 말없이 남쪽으로 떠났다. 그 뒤로 그 낡은 갑옷을 본 사람은 많지 않다.',
    gone: '아서는 끝내 돌아오지 않았다. 부러진 검을 진 채로. 그 검이 어디에 세워졌는지, 차일은 끝내 듣지 못했다.',
  },
};

function chailCards({ ending, get, cleared, endings }: AfterInput, early: boolean): AfterCard[] {
  const hand = num(get, 'hand');
  const cards: AfterCard[] = [];
  const openHand = hand >= 6 ? ' 부수는 일은 남에게 맡기고, 열고 잇는 일만 골라 한다는 말을 듣는다.' : hand < 0 ? ' 가끔 너무 세게 쥔다. 돌이 깨지면, 말없이 다시 맞춘다.' : '';
  const first: Record<string, string> = {
    work_hands: `차일은 다시 서는 모르한의 일터에서 반장이 되었다. 명령으로가 아니라, 가장 무거운 돌 앞에 가장 먼저 서는 손으로.${openHand} 누가 「린덴차인 님」이라 부르면, 웃으며 「그냥 차일이라고 불러 주세요」라고 고친다.`,
    all_hands: `차일은 여러 손이 들어 올린 첫 자리에 잠깐 앉았다. 약속한 날, 그 자리를 다음 사람에게 넘기고 일터로 돌아갔다.${openHand} 그다음 자리에는, 절벽 굴 마을에서 전사를 부러워하던 여윈 아이가 자라 앉았다.`,
    new_king: `린덴차인 왕. 첫해에는 모두가 그 손을 사랑했다. 둘째 해에는 그 손이 바빠졌다. 셋째 해에, 누군가 그 손에 거슬리는 말을 했다는 이야기가 골목에 돌았다.${hand < 0 ? ' 그 손은 이제 돌을 맞추지 않는다.' : ' 그 손은 아직 돌을 맞춘다 — 밤에, 아무도 보지 않을 때.'}`,
    no_one_erased: `차일은 다시 서는 모르한의 일터에서 반장이 되었다. 그 일터의 맨 앞에는 늘 넓은 등 하나가 서 있다. 「맨 앞은 우리가 선다.」 그르의 말을, 이제는 산 목소리로 듣는다.${openHand}`,
  };
  if (early) {
    cards.push({ title: '차일', text: ENDINGS[ending]?.about ?? '', portrait: 'chail' });
    cards.push({ title: '세상', text: '방벽은 서 있었다. 세 나라는 더 깊이 파고, 더 많이 거두었다. 죽은 땅은 조금씩 넓어졌다. 이름을 부르던 자리는, 다시 아무도 부르지 않는 자리가 되었다.' });
    return cards;
  }
  cards.push({ title: '차일', text: first[ending] ?? first.work_hands, portrait: 'chail' });

  // 곁에 남은 사람
  const near = closest(get);
  const nearText: Record<Companion, string> = {
    soen: '해 질 녘이면 차일은 경계의 숲으로 걸어간다. 물가에 소엔이 앉아 있다. 둘은 한참 말없이 물을 본다. 늘 당연하다고 여겼던 것들이, 이제는 하나도 당연하지 않다.',
    dwik: '대장간의 화덕 앞, 드위크가 망치를 내려놓고 투덜거린다. 「또 왔나, 일꾼.」 그러고는 가장 좋은 연장을 먼저 내민다.',
    eiris: '숲 어귀에서 에이리스가 화살 하나를 떨어뜨린다. 「또 늦었네요, 반장님.」 차일이 웃는다. 그 화살촉에는 아무것도 묻어 있지 않다.',
    sam: '샘이 국 한 솥을 들고 일터로 온다. 반지 낀 손은 소맷자락 안에 있지만, 국자를 든 손은 떨리지 않는다.',
    arthur: '남쪽에서 편지가 온다. 낡은 갑옷의 필체. 「표석은 서 있다. 녹이 조금 슬었다.」 차일은 그 편지를 장갑 낀 손으로 조심스레 접는다.',
  };
  cards.push({
    title: '곁에 남은 사람',
    text: near ? nearText[near] : '다섯이 다시 한자리에 모이는 날이 있다. 누가 먼저 오자고 한 것도 아닌데, 경계의 숲 표석 앞에 저마다의 손에 무언가를 들고. 드위크와 에이리스는 오늘도 투닥거리고, 샘은 국을 나누고, 소엔은 웃고, 아서는 말없이 녹을 턴다.',
    portrait: near ?? undefined,
  });

  // 동료들
  const st = bondState(get);
  const lines = joined(get).map((c) => {
    const called = (num(get, 'called6') & { soen: 0, dwik: 1, eiris: 2, sam: 4, arthur: 8 }[c]) !== 0;
    const t = hasLeft(get, c) && !called ? COMPANION_AFTER[c].gone : COMPANION_AFTER[c][st.tiers[c]];
    return t;
  });
  cards.push({ title: '동료들', text: lines.join('\n\n') });

  // 그르 · 브란트(91장에서 살아남았나 — 진엔딩 갈래, 결말.md 6절)
  cards.push(
    get('gr_alive') === true
      ? { title: '그르 · 브란트', text: '오크의 돌산에는 처음으로 지킬 수 있는 화롯가가 생겼다. 그르는 그 맨 앞 관문에 서 있다 — 「맨 앞은 여전히 우리가 선다.」 브란트는 피란민 마을에서 아이들에게 편자 가는 법을 가르친다. 이름을 물어 오는 아이가 있으면, 꼭 제 이름부터 먼저 말해 준다.', portrait: 'gr' }
      : { title: '그르 · 브란트', text: '경계의 숲 표석 앞에서, 누군가 해마다 두 이름을 부른다. 그르, 그리고 브란트. 오크의 돌산 화롯가에서도, 피란민 마을의 대장간에서도. 이름을 불러 주는 한, 둘은 사라지지 않는다.', portrait: 'brandt' },
  );

  // 이름이 불린 사람들(이 저장본에서 구하고 물은 사람들)
  const named: string[] = [];
  const saved = num(get, 'mg_saved');
  if (bit(saved, 1) || bit(saved, 8)) named.push('두 번째 종이 울린 밤 불길에서 건져 낸 니아와 쌍둥이는, 이제 숲 마을의 대장간 일을 배운다.');
  if (get('asked_five') === true) named.push('드위크가 부르지 못하던 다섯의 이름은, 산의 비석에 새겨졌다. 차일이 물어 준 순서대로.');
  if (num(get, 'deserter') === 2) named.push('흙투성이 탈영병 마르틴은 고향 마을로 돌아가 밭을 간다. 이름을 물어 준 마족이 있었다고, 아이들에게 이야기한다.');
  if (get('asked_bask') === true) named.push('도랑에 버려졌던 늙은 바스크는 피란민 마을의 문지기가 되었다.');
  if (get('teo_back') === true) named.push('제 발로 벽 안으로 돌아갔던 테오는, 동생 핀의 이름을 품고 남쪽 마을마다 그 벽 위의 일을 이야기한다.');
  named.push('죽은 땅의 길잡이였던 요른은, 다시 파래진 골짜기 하나에 처음으로 씨앗을 뿌렸다.');
  cards.push({ title: '이름이 불린 사람들', text: named.slice(0, 3).join('\n\n') });

  // 세상
  const world: string[] = [];
  if (num(get, 'c3') === 2) world.push('사슬의 광장 단상 아래에는, 뛰어든 일꾼이 있었다는 이야기가 남았다.');
  if (get('arthur_away') === true) world.push('발렌 가문의 부러진 검은, 끝내 차일의 곁이 아닌 곳에서 그 이야기를 했다.');
  if (num(get, 'c4_cage') === 2) world.push('걸어서 능선을 넘은 스물의 이야기는, 포로 우리마다 몰래 전해졌다.');
  if (num(get, 'c8') === 2) world.push('대회전의 첫 물결에 정면으로 부딪힌 날의 상처는, 연합 사람들의 몸에 오래 남았다.');
  // 97장 MG10 「경계에 심는 숲」이 첫 문장만 바꾼다(안 했거나 건너뛰면 보통)
  const forest: Record<number, string> = {
    0: '경계의 숲은 듬성듬성 자란다. 말라 버린 묘목 자리마다, 정령들이 해마다 다시 씨앗을 묻는다.',
    2: '경계의 숲은 해마다 한 뼘씩 자라, 두 세상의 아이들이 그 그늘 아래에서 저도 모르게 마주쳐 노는 숲이 되었다.',
  };
  world.push(
    ending === 'new_king'
      ? '경계에는 숲 대신 벽을 쌓자는 말이 다시 나온다. 새 왕은 아직 고개를 젓는다. 아직은.'
      : `${forest[Number(get('mg_forest') ?? -1)] ?? '경계의 숲은 해마다 한 뼘씩 자란다.'} 세 나라의 왕들은 여전히 왕좌에 앉아 있고, 용사의 사다리는 멈추지 않았다. 다만 그 바닥에, 벽 위에서 죽음을 본 병사들의 낮은 목소리가 가느다란 금을 그어 간다.`,
  );
  cards.push({ title: '세상', text: world.join(' ') });

  // 다른 눈
  const other: string[] = [];
  if (cleared.includes('h24')) other.push(endings.includes('hero_endwar') || endings.includes('hero_witness') ? '남쪽 어딘가에, 그 밤 창을 내린 화상 자국의 용사가 있다. 짐칸의 수레를 그냥 보내 주었던 그 사람.' : '남쪽에서 「영웅」의 이야기가 들려온다. 그 밤 창끝 앞에서 차일을 보았던 용사 하나의 이야기도, 그 안에 섞여 있다.');
  if (cleared.includes('mo19')) other.push(endings.includes('maou_stepdown') ? '보관소 깊은 곳에, 지팡이를 짚은 늙은 기록관 하나가 지워진 줄들을 다시 적는다고 한다.' : '왕이 홀로 선 밤의 노래는, 이제 그 밤의 다른 이름들과 함께 불린다.');
  if (other.length) cards.push({ title: '다른 눈', text: other.join('\n\n') });
  return cards;
}

// ───────── 용사(루카) ─────────

function heroCards({ ending, get, cleared, endings }: AfterInput, early: boolean): AfterCard[] {
  const hand = num(get, 'hand');
  const cards: AfterCard[] = [];
  const first: Record<string, string> = {
    hero_witness: '루카는 그 밤의 일을 기록하는 사람이 되었다. 망토를 두른 아이의 노래가 광장마다 불릴 때, 루카는 그 노래에 없는 줄들을 장부에 적는다 — 창끝 앞에 선 셋, 숨은 이들, 내려진 창들.',
    hero_champion: '루카의 증표는 계속 늘었다. 삼국 협의회는 그를 장군의 자리에 올렸다. 다음 전쟁을 기다리는 자리. 밤이면 가끔, 그 밤 창끝 앞에서 자신을 부르던 목소리가 생각난다.',
    hero_endwar: '「마왕을 벤 용사」 루카는, 그 이름으로 받은 첫 연단에서 칼을 내려놓았다. 「이 칼로 끝낸 것은 전쟁이지, 다음 토벌의 시작이 아니다.」 세 나라의 왕들은 그 말을 오래 기억했다 — 좋아하지는 않았지만.',
    hero_endless: '왕을 벤 자의 목소리가 세 나라를 움직였다. 마족, 다음은 오크, 그다음은 엘프의 숲. 루카는 이겼고, 또 이겼다. 마지막 해에, 모든 종족이 그를 같은 이름으로 불렀다 — 「새 마왕」.',
    hero_turned: '루카는 남쪽으로 돌아가지 않았다. 경계의 숲 바깥쪽, 인간의 땅 쪽 어귀에서 파수꾼이 되었다. 그 방패는 이제 안쪽이 아니라 바깥을 향한다.',
  };
  const mood = hand >= 4 ? ' 쓰러진 이의 이름을 묻는 버릇은, 끝내 고쳐지지 않았다.' : hand < -2 ? ' 그 손은 늘 빨랐다. 너무 빨라서, 가끔 이름을 물을 틈이 없었다.' : '';
  cards.push({ title: '루카', text: (first[ending] ?? first.hero_champion) + mood, portrait: 'luka' });
  if (early) return cards;
  // 세 나라
  const reps: Array<[string, number]> = [
    ['자플랜', num(get, 'rep_z')],
    ['카르소', num(get, 'rep_k')],
    ['벨류엔', num(get, 'rep_b')],
  ];
  reps.sort((a, b) => b[1] - a[1]);
  cards.push({
    title: '세 나라',
    text: `${reps[0][0]}의 이름으로 남은 용사. ${reps[0][0] === '자플랜' ? '쌍두 매의 깃발 아래, 군율은 여전히 엄하다.' : reps[0][0] === '카르소' ? '검은 모루의 화덕은 이제 쟁기도 벼린다 — 조금은.' : '금빛 저울의 장부에는, 처음으로 「값을 매기지 않는 줄」이 생겼다.'} 삼국 협의회는 성역이라는 말을 쓰지 않는다. 용사의 사다리는 그대로다.`,
  });
  // 옛 파티
  const party: string[] = [];
  party.push(num(get, 'bond_leon') >= 2 ? '레온은 부러진 칼을 고쳐 차지 않았다. 고향의 밭으로 돌아갔다.' : '레온은 새 칼을 받고 다음 원정에 나섰다.');
  party.push(num(get, 'bond_hess') >= 2 ? '헤스의 잿빛 기침은 끝내 낫지 않았다. 마지막 겨울, 그는 루카에게 칼의 이름을 다시 한번 말해 주었다.' : '헤스는 어느 겨울 조용히 숨을 거두었다. 감싼 칼은 회수반이 거두어 갔다.');
  party.push(num(get, 'bond_odel') >= 2 ? '오델은 장부를 덮었다. 지금은 이름만 적는 장부를 새로 쓴다.' : '오델은 여전히 셈을 한다. 증표는 성역이 아니라 협의회가 준다는 것만 바뀌었다.');
  if (get('isolde_in') === true && get('isolde_left') !== true) party.push('이졸데는 벨류엔으로 돌아가 「값을 매기지 않는 줄」을 장부에 남겼다.');
  cards.push({ title: '옛 파티', text: party.join(' ') });
  // 테오와 핀
  const hc7 = num(get, 'hc7');
  cards.push({
    title: '테오와 핀',
    text:
      hc7 === 2
        ? '그날 루카가 막아선 덕에, 테오는 끌려 나가지 않았다. 그는 동생 핀의 이름을 품고 남쪽 마을로 돌아가, 그 벽 위의 일을 이야기한다. 가끔 루카에게 편지를 쓴다. 「형이 업어 줄 수 있는 날까지만이라고 했었는데.」'
        : hc7 === 3
          ? '테오는 창을 내려놓은 날 루카를 물가에서 다시 만났다. 둘은 핀의 이름을 표석 곁 나무에 새겼다.'
          : '테오는 살아남았다. 동생 핀의 이름을 품고 남쪽으로 돌아가, 그 벽 위의 일을 낮은 목소리로 옮긴다. 귀 기울이는 이는 아직 적다.',
    portrait: 'teo',
  });
  // 소년병
  const hc8 = num(get, 'hc8');
  cards.push({
    title: '소년병',
    text:
      hc8 === 2
        ? '대열 끝의 그 아이는 칼을 휘두르지 않았다. 망토도 받지 않았다. 고향으로 돌아가, 그 밤의 일을 잊으려 애쓰며 산다. 잊지 못해도 괜찮다고, 루카는 한 번 편지에 썼다.'
        : get('hc9') === 1
          ? '망토를 두른 아이는 광장마다 불려 다녔다. 어느 날 그 아이가 루카를 찾아와 물었다. 「…그 밤에, 제가 뭘 한 거예요?」 루카는 처음으로, 그 밤의 진짜 이야기를 해 주었다.'
          : '망토를 두른 아이는 광장마다 불려 다녔다. 떨림은 용맹으로, 무지는 겸손으로 다시 쓰였다. 그 아이의 진짜 이름을 묻는 사람은 없었다.',
  });
  const other: string[] = [];
  if (cleared.includes('ch97')) other.push(endings.includes('new_king') ? '북쪽에 새 왕이 섰다는 소문이 내려온다. 장갑을 낀 왕이라고.' : '북쪽 경계의 숲에서, 장갑 낀 반장 하나가 돌을 나른다는 이야기가 내려온다. 짐칸의 그 두건이라고, 루카는 안다.');
  if (cleared.includes('mo19')) other.push('그 밤 성문 앞에 홀로 선 왕이 마지막에 누구를 보았는지, 루카는 끝내 몰랐다.');
  if (other.length) cards.push({ title: '다른 눈', text: other.join('\n\n') });
  return cards;
}

// ───────── 마왕 ─────────

function maouCards({ ending, get, cleared, endings }: AfterInput, early: boolean): AfterCard[] {
  const cards: AfterCard[] = [];
  const first: Record<string, string> = {
    maou_alone: '왕은 홀로 섰고, 홀로 무너졌다. 그 그림자가 걷힌 성채에는 이튿날 아침 망치 소리가 울렸다. 노래는 남았다 — 「왕이 홀로 선 밤」. 이번에는, 거짓이 아니었다.',
    maou_stepdown: '왕은 지팡이를 짚고 보관소로 내려갔다. 엘름 곁에서, 지워진 줄들을 하나씩 다시 적는다. 이따금 선출된 이들이 찾아와 묻는다. 왕은 대답하고, 결정하지 않는다.',
    maou_eternal: '대군은 물러갔고, 왕은 살아남았다. 장막은 이제 성 안쪽을 향한다. 골목에서 이름을 부르던 이들은 하나둘 사라졌다. 왕은 여전히 자애롭게 웃는다.',
  };
  cards.push({ title: '왕', text: first[ending] ?? first.maou_alone, portrait: 'maou' });
  if (early) return cards;
  // 나라의 저울의 민심이 0이었다 — 그 밤 성문은 안에서 열렸다(mo19)
  const uprising = realmOf({ c1: num(get, 'mc1'), c2: num(get, 'mc2'), c3: num(get, 'mc3'), c4: num(get, 'mc4'), c5: num(get, 'mc5') }).people === 0;
  cards.push({
    title: '마족',
    text:
      ending === 'maou_eternal'
        ? `마족은 다시 성벽 위에 섰다.${uprising ? ' 그 밤 안에서 성문을 열었던 손들이, 이제 맨 앞줄에 선다.' : ''} 무엇을 지키는지 묻지 않는다. 묻는 법을 잊었다.`
        : `${uprising ? '그 밤 성문을 안에서 연 것은 마족 자신의 손이었다. 첫 자리에서 그 이야기는 부끄러움이 아니라 시작으로 불린다. ' : ''}마족은 새 왕을 세우지 않았다. 마을마다 가장 오래 산 이와 가장 여린 이가 한자리에 앉아, 오래 다투고 더디게 정한다. 왕이 있을 때보다 매끄럽지 않다. 그래도 이제 어떤 이름도, 한 손에 함부로 지워지지 않는다.`,
  });
  const baited = get('baited') === true;
  const erased = get('erased') === true;
  cards.push({
    title: '린덴차인 가',
    text: `${baited ? '그 밤 선봉의 미끼로 세운 이름.' : '그 밤 미끼로 쓰지 않았던 이름.'} ${erased ? '승전가에서 지웠던 그 줄은,' : '승전가에 남겼던 그 줄은,'} 이제 모르한의 첫 자리에서 모두가 함께 기억한다. 그 가문의 마지막 핏줄은 일터에서 돌을 나른다 — 「그냥 차일이라고 불러 주세요.」`,
    portrait: 'chail',
  });
  const m6 = num(get, 'm6');
  cards.push({
    title: '피란민',
    text: `${m6 === 1 ? '문 앞의 행렬에게 열었던 문으로,' : '문 앞의 행렬을 돌려보냈던 그 문으로도,'} 이제 남쪽의 피란민이 들어온다. 드워프 광부 브론은 광맥 대신 성벽의 돌을 고르고, 오크 어미 가라의 아이는 마족 아이들과 같은 화덕에서 밥을 먹는다. 징집병이던 소년 요아는, 경계의 숲에서 나무를 심는다.`,
  });
  const m8 = num(get, 'm8');
  cards.push({
    title: '늙은 신하',
    text:
      m8 === 2
        ? '하르겐은 그 밤 끝까지 말했다. 지금은 첫 자리의 가장 오래 산 이로 앉아, 말을 삼키지 않는다. 엘름은 보관소의 봉인을 모두 풀었다. 테르는 여전히 투덜거리며 쪽문을 고친다 — 이제는 잠그는 쪽이 아니라 여는 쪽으로.'
        : '하르겐은 끝내 말하지 못한 것을 첫 자리에서 처음으로 말했다. 엘름은 보관소의 봉인을 하나씩 푼다. 테르는 여전히 투덜거리며 쪽문을 고친다.',
  });
  const other: string[] = [];
  if (cleared.includes('ch97')) other.push(endings.includes('no_one_erased') ? '경계의 표석 앞에, 오크와 늙은 마족이 나란히 서 있었다는 이야기가 올라온다.' : '경계의 숲에, 발렌 가문의 부러진 검이 표석으로 섰다고 한다. 백 년 전 그 밤에 부러진 그 검이.');
  if (cleared.includes('h24')) other.push('그 밤 장막에 튕긴 칼 가운데 하나가, 북쪽 고개에서 핀을 데리고 있던 그 젊은 용사의 것이었다.');
  if (other.length) cards.push({ title: '다른 눈', text: other.join('\n\n') });
  return cards;
}

import * as Phaser from 'phaser';
import { allImageKeys, loadAssets, trimTextures } from '../assets';
import { BGM_KEYS, currentBgm, playBgm, type BgmKey } from '../audio';
import { COLORS, DEV_MODE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { ACHIEVEMENTS, starsOf } from '../game/achievements';
import { announceAchievements } from '../ui/achievementToast';
import { shelfSnapshot } from '../game/bookshelf';
import { LORE, NAMES, SONGS } from '../game/codex';
import { chapterTitle, CHAPTERS } from '../story/routes';
import { speakerNameOf } from '../story/speakers';
import { addButton } from '../ui/button';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { openReplay } from './ReplayScene';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;

type Tab = 'art' | 'music' | 'names' | 'lore' | 'achv';
const TABS: Array<[Tab, string]> = [
  ['art', '그림'],
  ['music', '음악'],
  ['names', '이름 수첩'],
  ['lore', '사전'],
  ['achv', '업적'],
];

const PER_PAGE = 8;

/** 모음에 넣는 그림: 타이틀 · 장면 · 배경 · 인물(기본 초상화). 받은 그림만, 본 적 없으면 「???」 */
export function galleryKeys(): string[] {
  const rank = (k: string) => (k === 'title.bg' ? 0 : k.startsWith('cg.') ? 1 : k.startsWith('bg.') ? 2 : 3);
  return allImageKeys()
    .filter((k) => k === 'title.bg' || k.startsWith('cg.') || k.startsWith('bg.') || (k.startsWith('portrait.') && k.endsWith('.base')))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** 장 제목으로 이름을 붙일 수 없는 그림(배경, 외전·마왕 장면) */
const ART_LABELS: Record<string, string> = {
  'bg.village_ditch': '배경 · 마을 도랑',
  'bg.village_square': '배경 · 마을 광장',
  'bg.forest_camp': '배경 · 숲길의 야영지',
  'bg.zaflan_camp': '배경 · 자플랜 용사 진영',
  'bg.zaflan_camp_b': '배경 · 자플랜 용사 진영(단상)',
  'bg.orc_forest': '배경 · 연기 낀 오크 숲',
  'bg.morhan_wall': '배경 · 모르한 성벽',
  'bg.quarry': '배경 · 버려진 채석장',
  'bg.dorenhatten': '배경 · 도렌하튼 여관 마당',
  'bg.zaflan_far': '배경 · 멀리 보이는 자플랜 도성',
  'cg.arthur_p1': '외전. 첫 증표 · 진영',
  'cg.arthur_p2': '외전. 첫 증표 · 새벽 숲',
  'cg.arthur_p3': '외전. 첫 증표 · 젊은 오크',
  'cg.maou_p1': '프롤로그 1. 성벽 위의 밤',
  'cg.maou_p1b': '프롤로그 1. 무릎 꿇은 둘',
  'cg.maou_p2': '프롤로그 1. 결계 앞의 검',
  'cg.maou_p3': '프롤로그 2. 강보의 아기',
  'cg.maou_p3b': '프롤로그 2. 아기를 안고 온 근위병',
  'bg.fort_barracks': '배경 · 동쪽 변경 요새의 막사',
  'bg.liben_ash': '배경 · 불탄 리벤 마을',
  'cg.h01': '용사 1장. 막내 · 새벽의 출정',
  'cg.h03': '용사 3장. 두 번째 종 · 떨어지는 빛',
  'cg.h04': '용사 4장. 장갑 낀 꼬마',
  'cg.h04b': '용사 4장. 장갑 낀 꼬마 · 잿빛 칼날',
  'cg.h04c': '용사 4장. 장갑 낀 꼬마 · 퇴각로의 늙은 전사',
  // 3막 전반 · 외전
  'bg.zaflan_city': '배경 · 자플랜 대장간 거리',
  'bg.zaflan_plaza': '배경 · 인정식 광장과 단상',
  'bg.old_temple': '배경 · 오래된 신전의 부조',
  'bg.ore_pit': '배경 · 베어진 숲과 채굴 구덩이',
  'bg.cart_road': '배경 · 짐마차가 지나는 진창 숲길',
  'bg.mountain_path': '배경 · 카르소 가는 산길',
  'bg.karso_gate': '배경 · 연기의 하늘과 카르소 검문소',
  'bg.spirit_grove': '배경 · 정령 마을',
  'bg.border_village': '배경 · 숲 너머 마족 마을',
  'cg.end_chain': '이른 엔딩 · 사슬의 광장',
  // 3막 후반 · 그르 외전 · 용사 2~3막
  'bg.west_valley': '배경 · 잿빛 구릉의 정제 마을',
  'bg.refinery': '배경 · 정제소 안(도가니 · 화로)',
  'bg.mill_inn': '배경 · 물레방아 주막',
  'bg.belluen_canal': '배경 · 벨류엔의 물길',
  'bg.cistern': '배경 · 마른 저수칸 은신처',
  'bg.grey_canyon': '배경 · 두 돌산 사이 협곡',
  'bg.dwarf_ruin': '배경 · 버려진 드워프 마을',
  'bg.snow_pass': '배경 · 눈 고개와 얼음 균열',
  'bg.rear_camp': '배경 · 자플랜 뒤란의 병영',
  'bg.cage': '배경 · 통나무 목책의 포로 우리',
  'bg.stone_mountain': '배경 · 돌산의 오크 마을',
  'bg.clerk_hall': '배경 · 성역 서기실',
  'bg.burnt_field': '배경 · 불탄 밭과 변경 마을',
  'bg.ruined_tower': '배경 · 무너진 망루',
  'bg.old_mine': '배경 · 돌산의 옛 갱도',
  'cg.ch42b': '42장. 잿빛 칼날 · 사슬의 행렬',
  'cg.ch44b': '44장. 쇠에 새긴 말 · 쇠갑의 집안 표식',
  'cg.end_ledger': '이른 엔딩 · 장부의 한 줄',
  // 4막 · 외전 셋 · 용사 4막
  'bg.fork_valley': '배경 · 두 갈래 골짜기',
  'bg.mine_refuge': '배경 · 그르의 갱도 은신처',
  'bg.ash_field': '배경 · 재의 들판과 불탄 다리',
  'bg.supply_post': '배경 · 보급선의 버려진 초소',
  'bg.three_banners': '배경 · 세 깃발의 진영',
  'bg.frost_yard': '배경 · 서리 낀 수레가 선 밤의 마당',
  'bg.dry_marsh': '배경 · 안개 낀 마른 늪',
  'bg.quarry_cliff': '배경 · 옛 채석장 절벽',
  'bg.dry_dam': '배경 · 마른 저수지의 석축 둑',
  'bg.baldric_camp': '배경 · 발데릭의 병참 진영',
  'bg.stream_camp': '배경 · 흐르는 개울가',
  'bg.ford_column': '배경 · 여울목의 피란 행렬',
  'bg.hobbit_garden': '배경 · 호빗 마을의 정원',
  'bg.dwarf_town': '배경 · 드워프 도시의 변두리',
  'bg.elf_forest': '배경 · 엘프 숲의 가장자리',
  'bg.forest_bog': '배경 · 숲속의 늪',
  'bg.front_barracks': '배경 · 3국 전선 진영의 막사',
  'bg.front_forge': '배경 · 카르소 전선 화덕',
  'cg.ch54b': '54장. 굶기지 않는 나라 · 끝이 보이지 않는 진영',
  'cg.end_risen': '이른 엔딩 · 되일어선 병사들',
  'cg.end_river': '이른 엔딩 · 흩어진 강',
  'cg.part_dwik': '4막 끝 · 남쪽 돌땅으로',
  'cg.part_eiris': '4막 끝 · 숲 쪽으로',
  'cg.part_sam': '4막 끝 · 국솥만 남은 아침',
  'cg.act4': '4막 결산 · 북녘으로 가는 첫 밤',
};

function artLabel(key: string): string {
  if (key === 'title.bg') return '타이틀';
  if (ART_LABELS[key]) return ART_LABELS[key];
  const [kind, id] = key.split('.');
  if (kind === 'portrait') return speakerNameOf(id);
  if (kind === 'cg' && CHAPTERS[id]) return chapterTitle(id);
  return kind === 'bg' ? '배경' : '장면';
}

/**
 * 모음(설계서 16.2 · 16.5 · 16.12): 게임에서 본 그림, 들어 본 곡, 이름 수첩, 사전, 업적. 오른쪽 아래에서 「다시 해 보기」.
 * 모두 책장(이 기기)에 쌓이므로 슬롯을 지워도 남는다.
 */
export class CollectionScene extends Phaser.Scene {
  private tab: Tab = 'art';
  private page = 0;
  private body: Phaser.GameObjects.Container | null = null;
  private tabBar: Phaser.GameObjects.Container | null = null;
  private count!: Phaser.GameObjects.Text;
  private drawSeq = 0;

  constructor() {
    super('Collection');
  }

  create(data?: { tab?: Tab }): void {
    fitCamera(this);
    this.tab = data?.tab ?? 'art';
    this.page = 0;
    this.body = null;
    this.tabBar = null;
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.add.image(0, 0, 'ph.stone').setOrigin(0).setDisplaySize(W, H).setAlpha(0.3);
    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(W, H);
    addText(this, 40, 24, '모음', { size: 'heading', bold: true, color: COLORS.accent });
    this.count = addText(this, W - 40, 40, '', { size: 'small', color: COLORS.silver, originX: 1 });
    addButton(this, 110, H - 44, '돌아가기', () => this.scene.start('Title'), { width: 180, height: 52, sfx: 'ui.back' });
    addButton(this, W - 130, H - 44, '다시 해 보기 ▶', () => openReplay(this, { scene: 'Collection', data: { tab: this.tab } }), { width: 220, height: 52, size: 'small' });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.tab === 'music') playBgm('title');
    });
    this.draw();
    this.cameras.main.fadeIn(400, 0, 0, 0);
    announceAchievements(this);
  }

  private draw(): void {
    this.tabBar?.destroy();
    this.tabBar = this.add.container(0, 0);
    TABS.forEach(([id, label], i) => {
      this.tabBar!.add(
        addButton(this, W / 2 + (i - (TABS.length - 1) / 2) * 200, 96, label, () => this.switchTab(id), { width: 184, height: 50, size: 'small', highlight: id === this.tab }),
      );
    });
    this.body?.destroy();
    this.body = this.add.container(0, 0);
    const seq = ++this.drawSeq;
    if (this.tab === 'art') void this.drawArt(seq);
    else if (this.tab === 'music') this.drawMusic();
    else if (this.tab === 'names') this.drawNames();
    else if (this.tab === 'lore') this.drawLore();
    else this.drawAchv();
  }

  private switchTab(tab: Tab): void {
    if (tab === this.tab) return;
    if (this.tab === 'music') playBgm('title');
    this.tab = tab;
    this.page = 0;
    this.draw();
  }

  // ───────── 그림 ─────────

  private async drawArt(seq: number): Promise<void> {
    const shelf = shelfSnapshot();
    const keys = galleryKeys();
    const seen = keys.filter((k) => shelf.art.includes(k));
    this.count.setText(`본 그림 ${seen.length} / 받은 그림 ${keys.length}`);
    const pages = Math.max(1, Math.ceil(keys.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);
    const onPage = keys.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    if (!keys.length) {
      this.body!.add(addText(this, W / 2, 360, '아직 받은 그림이 없다.', { size: 'small', color: COLORS.dim, originX: 0.5 }));
      return;
    }
    await loadAssets(this, onPage.filter((k) => shelf.art.includes(k)));
    if (seq !== this.drawSeq || !this.body) return;
    onPage.forEach((key, i) => {
      const x = 190 + (i % 4) * 300;
      const y = 250 + Math.floor(i / 4) * 220;
      const known = shelf.art.includes(key) && this.textures.exists(key);
      const frame = this.add.rectangle(x, y, 272, 158, 0x1a1612).setStrokeStyle(2, known ? COLORS.accentHex : COLORS.border);
      this.body!.add(frame);
      if (known) {
        const img = this.add.image(x, y, key);
        const k = Math.min(264 / img.width, 150 / img.height);
        img.setScale(k);
        this.body!.add(img);
        frame.setInteractive({ useHandCursor: true }).on('pointerup', () => this.viewArt(key));
      } else {
        this.body!.add(addText(this, x, y, '???', { size: 'heading', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
      }
      this.body!.add(addText(this, x, y + 96, known ? artLabel(key) : '아직 보지 못한 그림', { size: 'tiny', color: known ? COLORS.text : COLORS.dim, originX: 0.5 }));
    });
    if (pages > 1) this.pager(pages, 640);
    trimTextures(this, onPage);
  }

  /** 쪽 넘김(◀ n / m ▶) */
  private pager(pages: number, y: number): void {
    this.body!.add(addButton(this, W / 2 - 150, y, '◀', () => this.turn(-1, pages), { width: 90, height: 48, disabled: this.page === 0 }));
    this.body!.add(addText(this, W / 2, y, `${this.page + 1} / ${pages}`, { size: 'small', color: COLORS.silver, originX: 0.5, originY: 0.5 }));
    this.body!.add(addButton(this, W / 2 + 150, y, '▶', () => this.turn(1, pages), { width: 90, height: 48, disabled: this.page >= pages - 1 }));
  }

  /** 한 쪽에 per 개씩: 이 쪽에 들어갈 것과 쪽 수 */
  private slice<T>(list: T[], per: number): { items: T[]; pages: number; first: number } {
    const pages = Math.max(1, Math.ceil(list.length / per));
    this.page = Math.min(this.page, pages - 1);
    const first = this.page * per;
    return { items: list.slice(first, first + per), pages, first };
  }

  private turn(dir: -1 | 1, pages: number): void {
    this.page = Math.max(0, Math.min(pages - 1, this.page + dir));
    this.draw();
  }

  /** 누르면 화면 가득. 아무 데나 누르면 닫는다 */
  private viewArt(key: string): void {
    const root = this.add.container(0, 0).setDepth(50);
    const bg = this.add.rectangle(0, 0, W, H, 0x000000, 0.96).setOrigin(0).setInteractive();
    const img = this.add.image(W / 2, H / 2, key);
    img.setScale(Math.min((W - 40) / img.width, (H - 70) / img.height));
    root.add([bg, img, addText(this, W / 2, H - 20, `${artLabel(key)} · 누르면 닫는다`, { size: 'tiny', color: COLORS.silver, originX: 0.5, originY: 1 })]);
    bg.on('pointerup', () => root.destroy());
  }

  // ───────── 음악 ─────────

  private drawMusic(): void {
    const heard = shelfSnapshot().bgm;
    const keys = BGM_KEYS as readonly BgmKey[];
    // 개발 모드(개발 서버 · 주소 끝 ?dev)에서는 아직 못 들은 곡도 들어 볼 수 있다
    const isKnown = (k: BgmKey) => DEV_MODE || heard.includes(k);
    this.count.setText(`들어 본 곡 ${keys.filter((k) => heard.includes(k)).length} / ${keys.length}`);
    keys.forEach((key, i) => {
      // 세 줄 × 네 칸
      const x = 222 + (i % 3) * 418;
      const y = 196 + Math.floor(i / 3) * 104;
      const known = isKnown(key);
      const playing = currentBgm() === key;
      this.body!.add(this.add.rectangle(x, y, 400, 88, 0x1a1612, 0.92).setStrokeStyle(2, playing ? COLORS.majorHex : COLORS.border));
      this.body!.add(addText(this, x - 184, y - 14, known ? `「${SONGS[key].title}」` : '「???」', { size: 'small', bold: true, color: known ? COLORS.quote : COLORS.dim, originY: 0.5 }));
      this.body!.add(addText(this, x - 184, y + 20, known ? SONGS[key].where : '아직 들어 보지 못한 곡', { size: 'tiny', color: COLORS.silver, originY: 0.5 }));
      if (known) {
        this.body!.add(
          addButton(this, x + 128, y, playing ? '■ 듣는 중' : '▶ 듣기', () => (playBgm(key), this.draw()), { width: 124, height: 48, size: 'tiny', highlight: playing }),
        );
      }
    });
    this.body!.add(addText(this, W / 2, 620, '이야기에서 한 번 들은 곡만 다시 들을 수 있다.', { size: 'tiny', color: COLORS.dim, originX: 0.5 }));
  }

  // ───────── 이름 수첩 ─────────

  private drawNames(): void {
    const known = shelfSnapshot().names;
    this.count.setText(`부른 이름 ${NAMES.filter((n) => known.includes(n.id)).length} / ${NAMES.length}`);
    const { items, pages } = this.slice(NAMES, 16);
    items.forEach((n, i) => {
      const x = 175 + (i % 4) * 310;
      const y = 200 + Math.floor(i / 4) * 128;
      const has = known.includes(n.id);
      this.body!.add(this.add.rectangle(x, y, 296, 118, has ? 0x2a2621 : 0x1a1714, 0.95).setStrokeStyle(has ? 2 : 1, has ? COLORS.accentHex : 0x3a352e));
      if (has) {
        this.body!.add(addText(this, x - 134, y - 42, n.name, { size: 'body', bold: true, color: '#e6d3ad' }));
        this.body!.add(addText(this, x + 134, y - 34, n.where, { size: 'tiny', color: COLORS.dim, originX: 1 }));
        this.body!.add(addText(this, x - 134, y - 4, n.about, { size: 'tiny', color: COLORS.silver, wrap: 268, lineSpacing: 2 }));
      } else {
        const g = this.add.graphics();
        g.lineStyle(2, 0x4a443b, 0.8);
        for (let k = 0; k < 3; k++) g.lineBetween(x - 90, y - 16 + k * 14, x + 90, y - 20 + k * 14);
        this.body!.add(g);
        this.body!.add(addText(this, x, y + 38, '— 아직 부르지 못한 이름 —', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
      }
    });
    if (pages > 1) this.pager(pages, H - 44);
  }

  // ───────── 사전 ─────────

  private drawLore(): void {
    const shelf = shelfSnapshot();
    const stars = starsOf(shelf);
    const open = (l: (typeof LORE)[number]) => (l.stars ? stars >= l.stars : shelf.cleared.includes(l.chapter ?? ''));
    const next = LORE.filter((l) => l.stars && stars < l.stars).sort((a, b) => a.stars! - b.stars!)[0];
    const fields = LORE.filter((l) => l.stars);
    this.count.setText(
      `열린 항목 ${LORE.filter(open).length} / ${LORE.length} · 전장의 기록 ${fields.filter(open).length} / ${fields.length}${next ? ` — 다음은 별 ${next.stars}개` : ''}`,
    );
    const { items, pages } = this.slice(LORE, 12);
    items.forEach((l, i) => {
      const x = 230 + (i % 3) * 410;
      const y = 200 + Math.floor(i / 3) * 128;
      const has = open(l);
      this.body!.add(this.add.rectangle(x, y, 396, 118, has ? 0x2a2621 : 0x1a1714, 0.95).setStrokeStyle(has ? 2 : 1, has ? COLORS.accentHex : 0x3a352e));
      if (has) {
        this.body!.add(addText(this, x - 182, y - 44, l.title, { size: 'small', bold: true, color: COLORS.quote }));
        this.body!.add(addText(this, x - 182, y - 12, l.text, { size: 'tiny', color: COLORS.silver, wrap: 364, lineSpacing: 2 }));
      } else {
        this.body!.add(addText(this, x, y - (l.stars ? 10 : 0), '???', { size: 'heading', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
        if (l.stars) this.body!.add(addText(this, x, y + 30, `전장의 기록 — 별 ${l.stars}개에 열린다`, { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
      }
    });
    if (pages > 1) this.pager(pages, H - 44);
  }

  // ───────── 업적 ─────────

  private drawAchv(): void {
    const shelf = shelfSnapshot();
    const got = (id: string) => shelf.achv.includes(id);
    this.count.setText(`딴 업적 ${ACHIEVEMENTS.filter((a) => got(a.id)).length} / ${ACHIEVEMENTS.length}`);
    const { items, pages } = this.slice(ACHIEVEMENTS, 12);
    items.forEach((a, i) => {
      const x = 340 + (i % 2) * 600;
      const y = 172 + Math.floor(i / 2) * 78;
      const has = got(a.id);
      this.body!.add(this.add.rectangle(x, y, 580, 70, has ? 0x2a2621 : 0x1a1714, 0.95).setStrokeStyle(has ? 2 : 1, has ? COLORS.accentHex : 0x3a352e));
      this.body!.add(addText(this, x - 272, y - 26, has ? `◆ ${a.title}` : a.title, { size: 'small', bold: true, color: has ? COLORS.quote : COLORS.text }));
      this.body!.add(addText(this, x - 250, y + 6, a.how, { size: 'tiny', color: COLORS.silver, wrap: 400 }));
      const p = a.progress?.(shelf);
      const right = has ? '✓ 땄다' : p ? `${p[0]} / ${p[1]}` : '';
      if (right) this.body!.add(addText(this, x + 272, y, right, { size: 'tiny', bold: has, color: has ? COLORS.good : COLORS.dim, originX: 1, originY: 0.5 }));
    });
    if (pages > 1) this.pager(pages, H - 44);
  }
}

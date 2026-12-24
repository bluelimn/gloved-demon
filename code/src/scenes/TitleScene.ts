import * as Phaser from 'phaser';
import { artProgress, hasAsset } from '../assets';
import { playBgm } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, DEV_MODE, GAME_HEIGHT, GAME_WIDTH, VERSION } from '../config';
import { DEFENSES } from '../defense/maps';
import { battleRecord, markArtSeen, starText } from '../game/bookshelf';
import { formatPlayTime, loadSave } from '../game/save';
import { activeSlot } from '../game/storage';
import { DIFFICULTY_NAMES, fxOn, getOptions } from '../options';
import { applyUpdate, onUpdateReady, takeNewArt } from '../pwa';
import { chapterTitle } from '../story/routes';
import { speakerNameOf } from '../story/speakers';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { backdropPlaceholder } from '../ui/placeholder';
import { openSettings } from '../ui/settings';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { fitCamera } from '../viewport';

/** 새로 들어온 그림 키들 → 「카르단 · 토비 · 장면 2」 */
export function describeNewArt(keys: string[]): string {
  const counts = new Map<string, number>();
  for (const key of keys) {
    const [kind, id, face] = key.split('.');
    let label: string;
    if (kind === 'portrait') {
      const name = speakerNameOf(id);
      label = name === id ? '인물' : face && face !== 'base' ? `${name}(표정)` : name;
    } else {
      label = ({ cg: '장면', bg: '배경', prop: '소품', ui: '문양', title: '타이틀' } as Record<string, string>)[kind] ?? '그림';
    }
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const parts = [...counts].map(([label, n]) => (n > 1 ? `${label} ${n}` : label));
  return parts.length > 4 ? `${parts.slice(0, 4).join(' · ')} …` : parts.join(' · ');
}

/** 「Ken Burns」: 정지 그림을 천천히 밀고 당긴다(설계서 8.1). 그림을 화면에 꽉 차게 놓고 돌려준다. */
export function addBackdrop(scene: Phaser.Scene, key: string, depth = 0): Phaser.GameObjects.Image {
  const img = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(depth);
  const cover = Math.max(GAME_WIDTH / img.width, GAME_HEIGHT / img.height);
  img.setScale(cover);
  if (fxOn()) {
    scene.tweens.add({
      targets: img,
      scale: cover * 1.06,
      x: GAME_WIDTH / 2 - 14,
      duration: 22000,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }
  return img;
}

/** 떠오르는 불티(화면 효과가 켜져 있을 때) */
export function addEmbers(scene: Phaser.Scene, depth = 2): void {
  if (!fxOn()) return;
  scene.add
    .particles(0, 0, 'fx.mote', {
      x: { min: 0, max: GAME_WIDTH },
      y: { min: GAME_HEIGHT * 0.4, max: GAME_HEIGHT + 20 },
      lifespan: 7000,
      speedX: { min: -10, max: 6 },
      speedY: { min: -26, max: -10 },
      scale: { min: 0.4, max: 1.1 },
      alpha: { onUpdate: (_p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) => Math.sin(t * Math.PI) * 0.7 },
      tint: 0xffc27a,
      frequency: 260,
      blendMode: 'ADD',
    })
    .setDepth(depth);
}

export class TitleScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super('Title');
  }

  create(): void {
    fitCamera(this);
    // 첫 화면까지 걸린 시간을 잴 수 있게(M9 성능 측정, 개발자 도구의 Performance 에 보인다)
    if (!performance.getEntriesByName('title-ready').length) performance.mark('title-ready');
    this.leaving = false;
    addBackdrop(this, this.textures.exists('title.bg') ? 'title.bg' : backdropPlaceholder(this));
    this.add.image(0, 0, 'fx.leftshade').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(1);
    addEmbers(this);

    addText(this, 96, 150, '장갑을 낀 마족', { size: 'title', bold: true }).setDepth(3);
    addText(this, 100, 232, '— 누구의 손으로 —', { size: 'heading', color: COLORS.accent }).setDepth(3);

    const save = loadSave(activeSlot());
    const menu: Array<[string, () => void, boolean]> = [
      ['이어하기', () => this.leave(() => this.scene.start('Story')), !!save],
      ['새로 시작', () => this.leave(() => this.scene.start('NameWall')), true],
      ['불러오기 · 슬롯', () => this.leave(() => this.scene.start('Slots', { mode: 'load' })), true],
      ['설정', () => void openSettings(this).then(() => this.scene.restart()), true],
    ];
    menu.forEach(([label, onTap, enabled], i) =>
      addButton(this, 250, 330 + (i === 3 ? 4 : i) * 68, label, onTap, {
        width: 300,
        height: 56,
        size: 'body',
        disabled: !enabled,
        highlight: i === 0 && enabled,
      }).setDepth(3),
    );
    // 넷째 줄: 흐름도 · 엔딩 | 모음(그림 · 음악 · 이름 수첩 · 사전, 설계서 16.5)
    addButton(this, 174, 330 + 3 * 68, '흐름도 · 엔딩', () => this.leave(() => this.scene.start('Flow', { back: 'Title' })), { width: 148, height: 56, size: 'small' }).setDepth(3);
    addButton(this, 326, 330 + 3 * 68, '모음', () => this.leave(() => this.scene.start('Collection')), { width: 148, height: 56, size: 'small' }).setDepth(3);
    if (this.textures.exists('title.bg') && hasAsset('title.bg')) markArtSeen('title.bg');
    if (save) {
      addText(this, 420, 330, `${save.name}\n${chapterTitle(save.chapter)} · ${formatPlayTime(save.playMs)}`, {
        size: 'tiny',
        color: COLORS.silver,
        originY: 0.5,
        lineSpacing: 4,
      }).setDepth(3);
    }
    if (DEV_MODE) {
      addButton(this, 174, 330 + 5 * 68, '연습', () => this.openPractice(), { width: 148, height: 52, size: 'small' }).setDepth(3);
      addButton(this, 326, 330 + 5 * 68, '그림 점검', () => this.leave(() => this.scene.start('ArtCheck')), { width: 148, height: 52, size: 'small' }).setDepth(3);
    }

    const prog = artProgress();
    const label = prog && prog.received < prog.total ? `${VERSION} · 그림 ${prog.received}/${prog.total}` : VERSION;
    addText(this, GAME_WIDTH - 20, GAME_HEIGHT - 16, label, { size: 'tiny', color: COLORS.dim, originX: 1, originY: 1 }).setDepth(3);
    if (DEV_MODE) addText(this, GAME_WIDTH - 20, 16, '시험용 기능 켬', { size: 'tiny', color: COLORS.dim, originX: 1 }).setDepth(3);
    this.cameras.main.fadeIn(700, 0, 0, 0);
    playBgm('title');

    const fresh = takeNewArt();
    if (fresh.length) this.time.delayedCall(900, () => showToast(this, `새 그림 ${fresh.length}장: ${describeNewArt(fresh)}`, 3200));
    // 플레이 중에 받은 새 버전은 타이틀에서만 켠다(설계서 12.5)
    const stop = onUpdateReady(() => {
      this.time.delayedCall(fresh.length ? 3600 : 600, () => {
        showToast(this, '새 버전이 도착했다 — 다시 불러온다', 1400);
        this.time.delayedCall(1300, applyUpdate);
      });
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  }

  private leave(next: () => void): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, next);
  }

  /** 시험용: 이야기 없이 전투·디펜스전·미니게임만 해 본다 */
  private openPractice(): void {
    const W = GAME_WIDTH;
    const H = GAME_HEIGHT;
    const root = this.add.container(0, 0).setDepth(50);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.8).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 900, 700, { alpha: 0.97 }));
    root.add(addText(this, W / 2, H / 2 - 330, '연습 (시험용)', { size: 'heading', bold: true, color: COLORS.accent, originX: 0.5 }));
    root.add(
      addText(this, W / 2, H / 2 - 288, `난이도 「${DIFFICULTY_NAMES[getOptions().difficulty]}」 — 설정에서 바꿀 수 있다`, {
        size: 'tiny',
        color: COLORS.dim,
        originX: 0.5,
      }),
    );
    const record = (id: string) => {
      const r = battleRecord(id);
      return r ? `이김 ${r.wins}${r.best ? ` · ${starText(r.best)}` : ''}` : '';
    };
    type Go = [string, string, object];
    const go = ([, scene, data]: Go) => this.leave(() => this.scene.start(scene, data));
    const w = (n: number) => ({ warriors: n });
    const rows: Array<[string, string, Go[]]> = [
      [`T01 「${BATTLES.T01.name}」`, '2장 · 연습(밀기 · 던지기 · 세우기)', [['시작', 'Battle', { id: 'T01', from: 'practice' }]]],
      ['MG03 「두 번째 종」', '3장 · 미니게임(달리기)', [['시작', 'Bell', { from: 'practice' }]]],
      [
        `D01 「${DEFENSES.D01.name}」`,
        `3장 · 실시간 디펜스전(구한 전사 수)  ${record('D01')}`,
        [0, 1, 2].map((n): Go => [`전사 ${n}`, 'Defense', { id: 'D01', from: 'practice', extra: w(n) }]),
      ],
      [`B01 「${BATTLES.B01.name}」`, `4장 · 퍼즐전(소엔 구출)  ${record('B01')}`, [['시작', 'Battle', { id: 'B01', from: 'practice' }]]],
      [
        `B02 「${BATTLES.B02.name}」`,
        `5장 · 돌파전(늙은 전사 수)  ${record('B02')}`,
        [0, 1, 2].map((n): Go => [`전사 ${n}`, 'Battle', { id: 'B02', from: 'practice', extra: w(n) }]),
      ],
      [`T02 「${BATTLES.T02.name}」`, `8장 · 퍼즐(도린을 업고)  ${record('T02')}`, [['시작', 'Battle', { id: 'T02', from: 'practice' }]]],
      ['MG01 「할당량」', '1장 · 미니게임(도랑 파기)', [['시작', 'Quota', { from: 'practice' }]]],
      [`B03 「${BATTLES.B03.name}」`, `아서 외전 · 돌파전(물결 · 달아나는 오크)  ${record('B03')}`, [['시작', 'Battle', { id: 'B03', from: 'practice' }]]],
      [
        `D02 「${DEFENSES.D02.name}」`,
        `마왕 프롤로그 · 디펜스전(린덴차인의 자리)  ${record('D02')}`,
        (['후방', '곁', '선봉'] as const).map((label, n): Go => [label, 'Defense', { id: 'D02', from: 'practice', extra: { linden: n } }]),
      ],
      [
        `B04 「${BATTLES.B04.name}」`,
        `13장 · 퍼즐전(세 용사를 한꺼번에)  ${record('B04')}`,
        (['뛰어듦', '읽음'] as const).map((label, n): Go => [label, 'Battle', { id: 'B04', from: 'practice', extra: { read: n } }]),
      ],
      [
        `B05 「${BATTLES.B05.name}」`,
        `만약 · 돌파전(고른 장갑 기술)  ${record('B05')}`,
        (['돌', '허리띠'] as const).map((label, n): Go => [label, 'Battle', { id: 'B05', from: 'practice', extra: { skill: n + 1 } }]),
      ],
      [`T03 「${BATTLES.T03.name}」`, `만약 · 퍼즐(차오르는 물)  ${record('T03')}`, [['시작', 'Battle', { id: 'T03', from: 'practice' }]]],
      ['MG04 「야영지 고르기」', '17장 · 미니게임(동료의 말)', [['시작', 'Camp', { from: 'practice' }]]],
      ['MG05 「바퀴 들기」', '15장 · 미니게임(힘 조절)', [['시작', 'Lift', { from: 'practice' }]]],
      [
        `B06 「${BATTLES.B06.name}」`,
        `26장 · 큰 판 돌파전(막간의 장갑 연습)  ${record('B06')}`,
        (['연습 없이', '연습함'] as const).map((label, n): Go => [label, 'Battle', { id: 'B06', from: 'practice', extra: { skill: 1, drill: n } }]),
      ],
      [
        `B07 「${BATTLES.B07.name}」`,
        `만약 · 큰 판 빠져나가기(카르단 외전의 수문)  ${record('B07')}`,
        (['수문 없이', '수문'] as const).map((label, n): Go => [label, 'Battle', { id: 'B07', from: 'practice', extra: { skill: 1, key: n } }]),
      ],
      [`B08 「${BATTLES.B08.name}」`, `만약 · 버티기(4턴)  ${record('B08')}`, [['시작', 'Battle', { id: 'B08', from: 'practice', extra: { skill: 1 } }]]],
      [`S01 「${BATTLES.S01.name}」`, `소엔 외전 · 돌파전(잿빛 칼)  ${record('S01')}`, [['시작', 'Battle', { id: 'S01', from: 'practice' }]]],
      [`K01 「${BATTLES.K01.name}」`, `카르단 외전 · 빼내기(피난민)  ${record('K01')}`, [['시작', 'Battle', { id: 'K01', from: 'practice' }]]],
      [`B09 「${BATTLES.B09.name}」`, `만약 · 업고 빠져나가기  ${record('B09')}`, [['시작', 'Battle', { id: 'B09', from: 'practice', extra: { skill: 1 } }]]],
      [
        `B10 「${BATTLES.B10.name}」`,
        `38장 · 수문 퍼즐전(막간에서 물길을 익혔나)  ${record('B10')}`,
        (['그냥', '물길'] as const).map((label, n): Go => [label, 'Battle', { id: 'B10', from: 'practice', extra: { skill: 1, sluice: n } }]),
      ],
      ['MG08 「장부 읽기」', '38장 · 용사 5장 · 미니게임(틀린 줄 찾기)', (['차일', '루카'] as const).map((label, n): Go => [label, 'Ledger', { from: 'practice', extra: { book: n } }])],
      [`B11 「${BATTLES.B11.name}」`, `42장 · 붙잡고 꺾기  ${record('B11')}`, [['시작', 'Battle', { id: 'B11', from: 'practice', extra: { skill: 1 } }]]],
      [`B12 「${BATTLES.B12.name}」`, `44장 · 지붕 받침돌  ${record('B12')}`, [['시작', 'Battle', { id: 'B12', from: 'practice', extra: { skill: 1 } }]]],
      [`B13 「${BATTLES.B13.name}」`, `48장 · 큰 판 빼내기(짐수레)  ${record('B13')}`, [['시작', 'Battle', { id: 'B13', from: 'practice', extra: { skill: 1 } }]]],
      [`B13w 「${BATTLES.B13w.name}」`, `만약 · 걸어서 넘는 스물  ${record('B13w')}`, [['시작', 'Battle', { id: 'B13w', from: 'practice', extra: { skill: 1 } }]]],
      [`G01 「${BATTLES.G01.name}」`, `그르 외전 · 빼내기(가족들)  ${record('G01')}`, [['시작', 'Battle', { id: 'G01', from: 'practice' }]]],
      // 4막 · 외전 셋(막별/4막.md 6 · 7절)
      [`B14 「${BATTLES.B14.name}」`, `56장 · 눈 없는 것에게서 빠져나가기  ${record('B14')}`, [['시작', 'Battle', { id: 'B14', from: 'practice' }]]],
      [`B15 「${BATTLES.B15.name}」`, `58장 · 큰 판(결계 · 진창 · 자갈 비탈)  ${record('B15')}`, [['시작', 'Battle', { id: 'B15', from: 'practice' }]]],
      [`B16 「${BATTLES.B16.name}」`, `60장 · 둑 위의 창벽(굄돌 셋)  ${record('B16')}`, [['시작', 'Battle', { id: 'B16', from: 'practice' }]]],
      [
        `B17 「${BATTLES.B17.name}」`,
        `62장 · 보스전(심어 둔 일)  ${record('B17')}`,
        ([1, 2, 3] as const).map((n): Go => [`덫 ${n}`, 'Battle', { id: 'B17', from: 'practice', extra: { traps: n } }]),
      ],
      ['MG06 「수레 맞추기」', '66장 · 미니게임(두드려 보고 여미기)', [['시작', 'Cart', { from: 'practice' }]]],
      [`B18 「${BATTLES.B18.name}」`, `만약 · 여울목 지키기(행렬 넷)  ${record('B18')}`, [['시작', 'Battle', { id: 'B18', from: 'practice' }]]],
      [`SM1 「${BATTLES.SM1.name}」`, `샘 외전 · 업고 돌아가기  ${record('SM1')}`, [['시작', 'Battle', { id: 'SM1', from: 'practice' }]]],
      [`DW1 「${BATTLES.DW1.name}」`, `드위크 외전 · 광맥 읽기  ${record('DW1')}`, [['시작', 'Battle', { id: 'DW1', from: 'practice' }]]],
      [`EI1 「${BATTLES.EI1.name}」`, `에이리스 외전 · 늪 빠져나가기  ${record('EI1')}`, [['시작', 'Battle', { id: 'EI1', from: 'practice' }]]],
      // 5막(M7): 차일 · 용사
      [`B19 「${BATTLES.B19.name}」`, `77장 · 퍼즐(차오르는 물 · 빗장 셋)  ${record('B19')}`, (['샘과', '혼자'] as const).map((label, n): Go => [label, 'Battle', { id: 'B19', from: 'practice', extra: { sam: 1 - n } }])],
      [`B20 「${BATTLES.B20.name}」`, `79장 · 큰 판(죽이지 않는 탈출)  ${record('B20')}`, [['시작', 'Battle', { id: 'B20', from: 'practice', extra: { skill: 1 } }]]],
      [`H12 「${BATTLES.H12.name}」`, `용사 18장 · 마족의 장막  ${record('H12')}`, [['시작', 'Battle', { id: 'H12', from: 'practice', extra: { lv: 6, sk: 0 } }]]],
      [`H13 「${BATTLES.H13.name}」`, `용사 20장 · 신병을 계단으로  ${record('H13')}`, [['시작', 'Battle', { id: 'H13', from: 'practice', extra: { lv: 6, sk: 0 } }]]],
      // 마왕 루트(M7): 소환 지휘전 · 통치 결재
      ['통치 결재 C1 ~ C4', '마왕 루트 · 청원 셋을 결재(나라의 저울)', (['C1', 'C2', 'C3', 'C4'] as const).map((id): Go => [id, 'Council', { id, from: 'practice' }])],
      [`MB1 「${BATTLES.MB1.name}」`, `마왕 1막 · 첫 소환 지휘전  ${record('MB1')}`, [['시작', 'Battle', { id: 'MB1', from: 'practice' }]]],
      [`MB2 「${BATTLES.MB2.name}」`, `마왕 2막 · 다리를 건네기  ${record('MB2')}`, [['시작', 'Battle', { id: 'MB2', from: 'practice' }]]],
      [`MB3 「${BATTLES.MB3.name}」`, `마왕 3막 · 큰 판(사슬 풀기)  ${record('MB3')}`, [['시작', 'Battle', { id: 'MB3', from: 'practice' }]]],
      [`MB4 「${BATTLES.MB4.name}」`, `마왕 4막 · 성문 지키기(눈 없는 것)  ${record('MB4')}`, [['시작', 'Battle', { id: 'MB4', from: 'practice' }]]],
      [
        `MB5 「${BATTLES.MB5.name}」`,
        `마왕 4막 · 큰 판(행렬 · 잿빛 칼)  ${record('MB5')}`,
        (['모두', '마족만'] as const).map((label, n): Go => [label, 'Battle', { id: 'MB5', from: 'practice', extra: { demons: n } }]),
      ],
      [`MB6 「${BATTLES.MB6.name}」`, `마왕 5막 · 큰 판(외성 · 공성 망치)  ${record('MB6')}`, [['시작', 'Battle', { id: 'MB6', from: 'practice' }]]],
      ['MG09 「결계 긋기」', '마왕 5막 · 미니게임(둘러 그어 셈하기)', [['시작', 'Gate', { from: 'practice' }]]],
      // 6막(M8): 차일 · 외전 둘 · 용사 · 마왕
      ['MG07 「이름 부르기」', '81장 · 미니게임(이름과 얼굴)', [['시작', 'Names', { from: 'practice' }]]],
      [`B21 「${BATTLES.B21.name}」`, `85장 · 잠입(축 풀기)  ${record('B21')}`, [['시작', 'Battle', { id: 'B21', from: 'practice', extra: { skill: 1 } }]]],
      [`B22 「${BATTLES.B22.name}」`, `87장 · 돌파(수문과 물을 탄 빛)  ${record('B22')}`, [['시작', 'Battle', { id: 'B22', from: 'practice', extra: { skill: 1 } }]]],
      [
        `B23 「${BATTLES.B23.name}」`,
        `89장 · 큰 판(흙더미 · 물길)  ${record('B23')}`,
        (['그냥', '밤새 심어 둠'] as const).map((label, n): Go => [label, 'Battle', { id: 'B23', from: 'practice', extra: { skill: 1, sluice: n, mound: n } }]),
      ],
      [
        `B24 「${BATTLES.B24.name}」`,
        `91장 · 큰 판(실잡이의 보루)  ${record('B24')}`,
        (['도움 없이', '도움 다섯'] as const).map((label, n): Go => [label, 'Battle', { id: 'B24', from: 'practice', extra: { help: n ? 31 : 0, axle: n } }]),
      ],
      ['MG10 「경계에 심는 숲」', '97장 · 미니게임(묘목 심기)', [['시작', 'Forest', { from: 'practice' }]]],
      [`BD1 「${BATTLES.BD1.name}」`, `발데릭 외전 · 목 지키기(수레의 천)  ${record('BD1')}`, [['시작', 'Battle', { id: 'BD1', from: 'practice' }]]],
      [`TE1 「${BATTLES.TE1.name}」`, `테오 외전 · 업어 나르기  ${record('TE1')}`, [['시작', 'Battle', { id: 'TE1', from: 'practice' }]]],
      [`H14 「${BATTLES.H14.name}」`, `용사 22장 · 신병을 대열 뒤로  ${record('H14')}`, [['시작', 'Battle', { id: 'H14', from: 'practice', extra: { lv: 7, sk: 0 } }]]],
      [
        `H15 「${BATTLES.H15.name}」`,
        `용사 24장 · 보스전(장막)  ${record('H15')}`,
        (['보통', '약한 손'] as const).map((label, n): Go => [label, 'Battle', { id: 'H15', from: 'practice', extra: { lv: 7, sk: 0, weak: n } }]),
      ],
      ['통치 결재 C5', '마왕 6막 · 마지막 결재', [['C5', 'Council', { id: 'C5', from: 'practice' }]]],
      [`MB7 「${BATTLES.MB7.name}」`, `마왕 6막 · 피란민을 국경 문으로  ${record('MB7')}`, [['시작', 'Battle', { id: 'MB7', from: 'practice' }]]],
      [
        `MB8 「${BATTLES.MB8.name}」`,
        `마왕 6막 · 보스 쪽에서 하는 보스전  ${record('MB8')}`,
        (['셈 밖', '어린 손까지'] as const).map((label, n): Go => [label, 'Battle', { id: 'MB8', from: 'practice', extra: { sem: n ? 3 : 0 } }]),
      ],
    ];
    const PER = 9;
    const page = this.add.container(0, 0);
    root.add(page);
    let at = 0;
    const draw = () => {
      page.removeAll(true);
      rows.slice(at, at + PER).forEach(([title, note, launches], i) => {
        const y = H / 2 - 246 + i * 61;
        page.add(addText(this, W / 2 - 410, y - 16, title, { size: 'small', bold: true }));
        page.add(addText(this, W / 2 - 410, y + 12, note, { size: 'tiny', color: COLORS.silver }));
        launches.forEach((launch, k) => {
          const x = W / 2 + 410 - (launches.length - 1 - k) * 124 - 56;
          page.add(addButton(this, x, y, launch[0], () => go(launch), { width: 112, height: 50, size: 'tiny', highlight: launches.length === 1 }));
        });
      });
    };
    draw();
    if (rows.length > PER) {
      root.add(
        addButton(this, W / 2 - 260, H / 2 + 316, '◀ 앞 쪽', () => {
          at = Math.max(0, at - PER);
          draw();
        }, { width: 180, height: 50, size: 'tiny' }),
      );
      root.add(
        addButton(this, W / 2 + 260, H / 2 + 316, '다음 쪽 ▶', () => {
          if (at + PER < rows.length) at += PER;
          draw();
        }, { width: 180, height: 50, size: 'tiny' }),
      );
    }
    root.add(addButton(this, W / 2, H / 2 + 316, '닫기', () => root.destroy(), { width: 220, height: 50, sfx: 'ui.back' }));
  }
}

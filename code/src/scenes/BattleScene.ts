import * as Phaser from 'phaser';
import { hasAsset, loadAssets } from '../assets';
import { isBgmKey, playBgm, playSfx, type SfxKey } from '../audio';
import { Battle } from '../battle/battle';
import { counted, markAt, onBoard, posKey, propAt, same, unitAt } from '../battle/board';
import { BATTLES } from '../battle/maps';
import { summonsOnBoard, veilTiles } from '../battle/maou';
import { LUCK } from '../battle/rules';
import { SKILLS, type Target } from '../battle/skills';
import { ITEMS, PROPS, type AttackShape, type Fx, type Intent, type Pos, type PropKind, type SkillId, type Unit } from '../battle/types';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { announceAchievements } from '../ui/achievementToast';
import { recordBattle, starText } from '../game/bookshelf';
import { DIFFICULTY_NAMES, ENEMY_PACE, fxOn, getOptions, setOptions } from '../options';
import { addButton } from '../ui/button';
import { burst } from '../ui/ambience';
import { addPanel, hasFrame } from '../ui/frame';
import { josa } from '../ui/josa';
import { backdropPlaceholder } from '../ui/placeholder';
import { openSettings } from '../ui/settings';
import { addText } from '../ui/text';
import { delay, showToast } from '../ui/toast';
import { boardTexture, ITEM_ART, itemPlaceholder, PROP_ART, propPlaceholder, tokenPlaceholder } from '../ui/token';
import { currentZoom, fitCamera } from '../viewport';
import { offStory, returnToStory, type SubFrom } from './sub';

/** 전투 화면을 여는 값. story = 이야기에서 불림(끝나면 이야기로 돌아감), practice = 시험용 「전투 연습」, replay = 「다시 해 보기」 */
export interface BattleLaunch {
  id: string;
  extra?: Record<string, number>;
  from: SubFrom;
  /** 이번 전투에서 진 횟수(다시 하기로 이어진다) */
  losses?: number;
}

export interface BattleOutcome {
  id: string;
  code: number;
  /** 딴 별(1~3, 설계서 16.6) */
  stars?: number;
}

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const AREA = { x: 314, y: 108, w: 652, h: 520 };
const LEFT = { x: 14, y: 96, w: 288 };
const RIGHT = { x: 978, y: 96, w: 288 };
const BAR_Y = 694;
const BAR_W = 1240;
const THICK = 16;
const LONG_PRESS_MS = 450;
/**
 * 큰 판(설계서 6.11): 판을 다 넣으려면 칸이 BIG_MIN 보다 작아지는 판은 칸을 BIG_TILE 로 키우고,
 * 판 층만 비추는 카메라로 끌어서 옮기고 두 손가락(휠)으로 확대 · 축소한다. 작은 판은 지금 그대로.
 */
const BIG_MIN = 60;
const BIG_TILE = 72;
const BIG_ZOOM_MAX = 1.35;
/** 이만큼(설계 좌표) 움직이면 탭이 아니라 판 끌기 */
const DRAG_START = 12;

const SHAPE_NAMES: Record<AttackShape, string> = {
  melee: '내려치기(앞 1칸)',
  lunge: '꿰찌르기(앞 2칸을 꿰뚫음)',
  line: '불길(한 줄 3칸, 처음 맞는 것까지)',
  sweep: '휩쓸기(앞 칸과 그 양옆)',
};

/** 기술 단추의 아이콘(화면 그림 U02). 아이콘이 없는 기술은 글자만 */
const SKILL_ICONS: Partial<Record<SkillId, string>> = {
  trip: 'icon.pickaxe',
  'item.pickaxe': 'icon.pickaxe',
  push: 'icon.push',
  wind: 'icon.push',
  bash: 'icon.push',
  throw: 'icon.throw',
  raise: 'icon.stakes',
  carry: 'icon.carry',
  drop: 'icon.carry',
  ult: 'icon.ult',
  'item.shovel': 'icon.ditch',
  hook: 'icon.log',
  scatter: 'icon.throw',
  grab: 'icon.push',
  tow: 'icon.carry',
  roll: 'icon.log',
  chop: 'icon.pickaxe',
  // 용사 루트(화면 그림 U12 · 그림이 오기 전에는 글자만)
  blade: 'icon.sk_blade',
  combo: 'icon.sk_combo',
  taunt: 'icon.sk_taunt',
  trap: 'icon.sk_trap',
  firstaid: 'icon.sk_firstaid',
  shove: 'icon.push',
  pin: 'icon.push',
  // 3막 후반(화면 그림 U17 · U18)
  sword: 'icon.sk_blade',
  sluice: 'icon.sk_sluice',
  ring: 'icon.sk_ring',
  catch: 'icon.sk_catch',
  pry: 'icon.sk_pry',
  // 4막(화면 그림 U19)
  clang: 'icon.sk_clang',
  shackle: 'icon.sk_chainbind',
  lull: 'icon.sk_lull',
  bolt: 'icon.sk_bolt',
  swing: 'icon.push',
  haul: 'icon.carry',
  // 마왕 루트(화면 그림 U20)
  sm_guard: 'icon.sm_guard',
  sm_hound: 'icon.sm_hound',
  sm_gargoyle: 'icon.sm_gargoyle',
  sm_wyvern: 'icon.sm_wyvern',
  gravity: 'icon.sp_gravity',
  veil: 'icon.sp_veil',
  lance: 'icon.sp_lance',
  wardwall: 'icon.sp_wardwall',
  shadow: 'icon.sp_chains',
  pike: 'icon.sk_blade',
  bite: 'icon.push',
  smash: 'icon.push',
  swoop: 'icon.sk_blade',
  // 6막(화면 그림 M8 아이콘 묶음)
  axle: 'icon.sk_axle',
  climb: 'icon.sk_climb',
  fling: 'icon.throw',
  uncover: 'icon.sk_uncover',
  pierce: 'icon.sk_blade',
  rally: 'icon.sk_rally',
  unravel: 'icon.sk_unravel',
  wave: 'icon.sp_wave',
  unveil: 'icon.sp_unveil',
  unbar: 'icon.sk_pry',
};

type Mode = 'busy' | 'idle' | 'unit' | 'target' | 'target2' | 'confirm' | 'done';

/** 칸을 탭했을 때 따로 설명하는 사물(3막 전반) */
const PROP_NOTE: Partial<Record<PropKind, string>> = {
  orecart: '광석 짐마차: 짙은 회색 광석이 실려 있다. 둘레 1칸(대각선 포함)에서 차례를 마친 소엔은 체력이 1 준다.',
  crowd: '군중: 지나갈 수 없다. 차일이 밀면 한 칸 물러선다.',
  dais: '단상: 지나갈 수 없다.',
  sluice: '녹슨 수문: 장갑으로만 돌린다(차일의 「수문 돌리기」). 금빛 점선 물길에 선 적이 물살에 쓸려 간다.',
  minecart: '광차: 궤도 위에 서 있다. 굴리면 막힐 때까지 내려가 처음 닿는 사람을 넘어뜨린다.',
  keystone: '맞물린 돌담: 드위크가 곁에 서면 핵심 돌을 짚어 준다. 그 돌을 빼면 붉은 테 칸이 무너진다.',
  stack: '짐 더미: 통과 궤짝을 높이 쌓았다. 차일이 밀면 미는 쪽으로 세 칸이 무너져 길을 막는다. 그 자리의 눈 없는 것은 파묻힌다.',
  wedge: '굄돌: 둑 밑동을 받친 돌. 차일이 밀면(걷어차면) 빠져 굴러떨어진다.',
  frostcart: '서리 낀 수레: 천 아래 서리가 엉겨 있다. 지나갈 수 없다. 곁의 눈 없는 것은 사슬로 여기에 옭아맬 수 있다.',
  crates: '단단히 쌓인 궤짝 더미: 한 번 밀면 기우뚱하며 헐거워지고, 그다음에 무너진다.',
  gravel: '자갈 비탈: 밀면 미는 쪽으로 세 칸이 무너져, 그 자리의 눈 없는 것을 파묻는다.',
  supplycart: '보급 수레: 굄목과 바퀴 축을 장갑으로 살짝 풀어 둘 수 있다(「축 풀기」). 협로에 들어서면 엉긴다.',
  loosecart: '축이 풀린 수레: 겉으로는 멀쩡하다. 협로에 들어서면 바퀴가 빠진다.',
  keepwall: '보루의 돌벽: 지나갈 수 없다. 차일만 손끝으로 짚어 넘어 오른다(「넘어 오르기」 — 돌벽 너머가 비어 있어야 한다).',
  mound: '흙더미: 밑동을 파 두었다. 밀면 미는 쪽으로 세 칸이 무너져, 그 자리의 눈 없는 것을 파묻는다.',
};

interface UnitView {
  root: Phaser.GameObjects.Container;
  token: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Arc;
  hp: Phaser.GameObjects.Graphics;
  status: Phaser.GameObjects.Text;
  /** 달아나는 중: 말 오른쪽 위의 작은 화살표(글자 꼬리표는 윗칸의 말과 겹친다) */
  flee: Phaser.GameObjects.Container;
}

/**
 * 격자 전투 화면(설계서 6장 · 7장). 엔진(Battle)이 규칙을 맡고, 이 화면은 탭을 받아 엔진에 넘기고 돌려받은 Fx 를 그린다.
 * 조작(탭만): 말 탭 → 파란 칸 탭(이동) → 아래 기술 단추 → 대상 칸 탭 → 미리보기 → 「확정」. 길게 누르면 정보.
 */
export class BattleScene extends Phaser.Scene {
  private launch!: BattleLaunch;
  private battle!: Battle;
  private tw = 80;
  private th = 64;
  private ox = 0;
  private oy = 0;
  private r = 28;
  private boardImg: Phaser.GameObjects.Image | null = null;
  private terrainSig = '';
  private gDanger!: Phaser.GameObjects.Graphics;
  private gOver!: Phaser.GameObjects.Graphics;
  /** 흩뿌린 돌(B04) */
  private gStones!: Phaser.GameObjects.Graphics;
  private preview!: Phaser.GameObjects.Container;
  private world!: Phaser.GameObjects.Container;
  private unitViews = new Map<string, UnitView>();
  private propViews = new Map<number, Phaser.GameObjects.Image>();
  private itemViews = new Map<string, Phaser.GameObjects.Image>();
  private bar!: Phaser.GameObjects.Container;
  private leftPanel!: Phaser.GameObjects.Container;
  private rightPanel!: Phaser.GameObjects.Container;
  private hintBox!: Phaser.GameObjects.Container;
  private endBtn: Phaser.GameObjects.Container | null = null;
  private endPulse: Phaser.Tweens.Tween | null = null;

  private mode: Mode = 'busy';
  private selected: string | null = null;
  private inspected: string | null = null;
  private skill: SkillId | null = null;
  private targets: Target[] = [];
  private pickAt: Pos | null = null;
  private pickTo: Pos | null = null;
  private pressTimer: Phaser.Time.TimerEvent | null = null;
  private longPressed = false;
  /** 적 차례 연출: 탭하면 남은 연출을 빠르게 */
  private hurry = false;
  /** 지금 움직이는 적을 가리키는 것들(고리 · 칸 · 자막). 다음 적으로 넘어갈 때 지운다 */
  private focusObjs: Phaser.GameObjects.GameObject[] = [];
  /** 지난 적 차례에 일어난 일(왼쪽 판에 줄로) */
  private lastEnemyLog: string[] = [];
  /** 적 차례 연출 중: 아직 움직이지 않은 적은 출발 칸에 둔다(sync 가 끝자리로 먼저 옮기지 않게) */
  private held = new Map<string, Pos>();
  /** 적 차례 연출 중: 새 예고(붉은 칸)는 계획을 보여 줄 때까지 그리지 않는다 */
  private holdDanger = false;
  private alive = false;
  /** 큰 판: 판 층(깊이 1.5 이상, 정보판 · 창 제외)만 비추는 카메라. 작은 판에서는 없다 */
  private boardCam: Phaser.Cameras.Scene2D.Camera | null = null;
  /** 큰 판: 판 카메라보다 나중에 그려 창 · 알림(깊이 30 이상)을 판 위에 얹는 카메라. 화면 카메라와 같은 자리 · 확대 */
  private topCam: Phaser.Cameras.Scene2D.Camera | null = null;
  /** 판 카메라의 확대(1 = BIG_TILE 칸) · 보고 있는 가운데(세계 좌표) · 판 크기 */
  private boardScale = 1;
  private boardFocus = { x: 0, y: 0 };
  private boardSize = { w: 0, h: 0 };
  /** 판 위에 있지만 화면에 붙어 있어야 하는 것(자막 · 띠) */
  private uiObjs = new WeakSet<Phaser.GameObjects.GameObject>();
  /** 이번 누름이 판 끌기 · 확대였나(탭 · 길게 누르기로 치지 않는다) */
  private dragged = false;

  constructor() {
    super('Battle');
  }

  create(data: BattleLaunch): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor('#000000');
    this.launch = { ...data, losses: data.losses ?? 0 };
    this.alive = true;
    this.mode = 'busy';
    this.selected = null;
    this.inspected = null;
    this.skill = null;
    this.unitViews = new Map();
    this.propViews = new Map();
    this.itemViews = new Map();
    this.boardImg = null;
    this.terrainSig = '';
    this.endBtn = null;
    this.endPulse = null;
    this.hurry = false;
    this.focusObjs = [];
    this.lastEnemyLog = [];
    this.held = new Map();
    this.holdDanger = false;
    this.boardCam = null;
    this.topCam = null;
    this.boardScale = 1;
    this.uiObjs = new WeakSet();
    this.dragged = false;
    const map = BATTLES[data.id];
    if (!map) {
      showToast(this, `모르는 전투: ${data.id}`);
      this.time.delayedCall(800, () => this.leave(null));
      return;
    }
    const seed = (Math.random() * 0x7fffffff) >>> 0;
    this.battle = new Battle(map, { difficulty: getOptions().difficulty, seed, extra: data.extra });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());

    const ultUsers = this.battle.s.units.filter((u) => u.skills.some((k) => SKILLS[k].ult));
    const keys = [
      map.backdrop,
      ...ultUsers.map((u) => `portrait.${u.token}.base`),
      ...this.battle.s.units.map((u) => `token.${u.token}`),
      ...(map.waves ?? []).flatMap((w) => w.units.map((u) => `token.${u.token}`)),
      ...(map.tokens ?? []).map((k) => `token.${k}`),
      ...Object.values(PROP_ART).map((a) => a?.key),
      ...Object.values(ITEM_ART),
      'ui.glove_crest',
    ];
    void loadAssets(this, keys).then(() => {
      if (!this.alive) return;
      this.build();
      void this.open();
    });
  }

  // ───────── 화면 짓기 ─────────

  private build(): void {
    const map = this.battle.map;
    const s = this.battle.s;
    const back = this.textures.exists(map.backdrop) ? map.backdrop : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back).setDepth(0);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.72).setOrigin(0).setDepth(1);

    const fit = Math.floor(Math.min(AREA.w / s.w, AREA.h / s.h / 0.8));
    const big = fit < BIG_MIN;
    this.tw = big ? BIG_TILE : fit;
    this.th = Math.round(this.tw * 0.8);
    this.r = Math.round(Math.min(this.tw, this.th) * 0.42);
    const bw = s.w * this.tw;
    const bh = s.h * this.th;
    this.ox = big ? AREA.x : Math.round(AREA.x + (AREA.w - bw) / 2);
    this.oy = big ? AREA.y : Math.round(AREA.y + (AREA.h - bh - THICK) / 2);
    this.add.rectangle(this.ox + 10, this.oy + 14, bw, bh + THICK, 0x000000, 0.45).setOrigin(0).setDepth(1.5);
    this.drawBoard();

    this.gDanger = this.add.graphics().setDepth(3);
    this.gOver = this.add.graphics().setDepth(4);
    this.gStones = this.add.graphics().setDepth(2.5);
    this.world = this.add.container(0, 0).setDepth(5);
    this.preview = this.add.container(0, 0).setDepth(8);

    const zone = this.add.zone(this.ox, this.oy, bw, bh).setOrigin(0).setInteractive().setDepth(2.5);
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.longPressed = false;
      this.pressTimer?.remove();
      const tile = this.tileAt(p);
      this.pressTimer = this.time.delayedCall(LONG_PRESS_MS, () => {
        this.longPressed = true;
        if (tile) this.inspect(tile);
      });
    });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      this.pressTimer?.remove();
      this.pressTimer = null;
      if (this.longPressed || this.dragged) return;
      const tile = this.tileAt(p);
      if (tile) this.onTap(tile);
    });

    addText(this, 24, 18, map.name, { size: 'heading', bold: true, color: COLORS.accent }).setDepth(10);
    addText(this, 26, 62, map.place, { size: 'tiny', color: COLORS.silver }).setDepth(10);
    this.hintBox = this.add.container(0, 0).setDepth(9);
    this.leftPanel = this.add.container(0, 0).setDepth(10);
    this.rightPanel = this.add.container(0, 0).setDepth(10);
    this.bar = this.add.container(0, 0).setDepth(10);
    playBgm(isBgmKey(map.bgm) ? map.bgm : 'battle');
    if (big) this.setupBoardCam(bw, bh + THICK);
  }

  // ───────── 큰 판: 판 카메라 · 끌기 · 확대(설계서 6.11) ─────────

  private setupBoardCam(bw: number, bh: number): void {
    this.boardCam = this.cameras.add(0, 0, 1, 1, false, 'board');
    this.topCam = this.cameras.add(0, 0, this.scale.width, this.scale.height, false, 'top');
    this.boardSize = { w: bw, h: bh };
    this.boardScale = 1;
    // 처음에는 아군 쪽을 본다
    const allies = this.battle.s.units.filter((u) => u.side === 'ally' && !u.gone).map((u) => this.center(u.pos));
    const pts = allies.length ? allies : [{ x: this.ox + bw / 2, y: this.oy + bh / 2 }];
    this.boardFocus = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    this.layoutBoardCam();
    const assign = () => this.assignLayers();
    const relayout = () => this.time.delayedCall(0, () => this.layoutBoardCam());
    this.events.on(Phaser.Scenes.Events.PRE_RENDER, assign);
    this.scale.on(Phaser.Scale.Events.RESIZE, relayout);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.PRE_RENDER, assign);
      this.scale.off(Phaser.Scale.Events.RESIZE, relayout);
    });
    this.installBoardGestures();
  }

  /** 판 전체가 보이는 확대 ~ 가장 가까이 */
  private boardScaleRange(): [number, number] {
    return [Math.min(1, AREA.w / this.boardSize.w, AREA.h / this.boardSize.h), BIG_ZOOM_MAX];
  }

  /** 판 카메라를 판 자리(AREA)에 맞추고, 보는 곳이 판 밖으로 나가지 않게 한다 */
  private layoutBoardCam(): void {
    const cam = this.boardCam;
    if (!cam || !this.alive) return;
    const z = currentZoom();
    const sw = this.scale.width;
    const sh = this.scale.height;
    cam.setViewport(Math.round((AREA.x - W / 2) * z + sw / 2), Math.round((AREA.y - H / 2) * z + sh / 2), Math.round(AREA.w * z), Math.round(AREA.h * z));
    const [lo, hi] = this.boardScaleRange();
    this.boardScale = Phaser.Math.Clamp(this.boardScale, lo, hi);
    cam.setZoom(z * this.boardScale);
    const vw = AREA.w / this.boardScale;
    const vh = AREA.h / this.boardScale;
    const fit = (v: number, start: number, size: number, view: number) => (size <= view ? start + size / 2 : Phaser.Math.Clamp(v, start + view / 2, start + size - view / 2));
    this.boardFocus.x = fit(this.boardFocus.x, this.ox, this.boardSize.w, vw);
    this.boardFocus.y = fit(this.boardFocus.y, this.oy, this.boardSize.h, vh);
    cam.centerOn(this.boardFocus.x, this.boardFocus.y);
  }

  /**
   * 판 층(말 · 칸 · 판 위 효과)은 판 카메라만, 바탕 · 정보판 · 단추 줄 · 자막은 화면 카메라만,
   * 결과 · 메뉴 · 도움말 · 필살기 창과 알림(깊이 30 이상)은 맨 위 카메라만 비춘다.
   * 카메라는 화면 → 판 → 맨 위 순서로 그려져, 창이 떠도 판을 감추지 않고 그 위에 얹는다.
   */
  private assignLayers(): void {
    const board = this.boardCam;
    const top = this.topCam;
    if (!board || !top) return;
    const main = this.cameras.main;
    top.setViewport(main.x, main.y, main.width, main.height);
    top.setZoom(main.zoom);
    top.setScroll(main.scrollX, main.scrollY);
    for (const o of this.children.list) {
      const d = (o as unknown as { depth: number }).depth;
      if (d >= 30) o.cameraFilter = board.id | main.id;
      else if (d < 1.5 || d === 9 || d === 10 || this.uiObjs.has(o)) o.cameraFilter = board.id | top.id;
      else o.cameraFilter = main.id | top.id;
    }
  }

  /** 판 위에 놓지만 판과 함께 움직이지 않는 것(자막 · 띠)으로 표시한다 */
  private ui<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.uiObjs.add(o);
    return o;
  }

  private installBoardGestures(): void {
    let start: { x: number; y: number; fx: number; fy: number } | null = null;
    let pinch: { d: number; s: number } | null = null;
    const p1 = this.input.pointer1;
    const p2 = this.input.pointer2;
    const inArea = (p: Phaser.Input.Pointer) => {
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      return w.x >= AREA.x && w.x <= AREA.x + AREA.w && w.y >= AREA.y && w.y <= AREA.y + AREA.h;
    };
    const twoDown = () => !!p1 && !!p2 && p1.isDown && p2.isDown;
    const dist = () => Math.max(1, Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y));
    const blocked = () => !this.boardCam?.inputEnabled;
    const down = (p: Phaser.Input.Pointer) => {
      if (blocked() || !inArea(p)) return;
      if (twoDown()) {
        pinch = { d: dist(), s: this.boardScale };
        start = null;
        this.beginDrag();
        return;
      }
      this.dragged = false;
      start = { x: p.x, y: p.y, fx: this.boardFocus.x, fy: this.boardFocus.y };
    };
    const move = (p: Phaser.Input.Pointer) => {
      if (blocked()) return;
      if (pinch && twoDown()) {
        this.zoomBoard((pinch.s * dist()) / pinch.d);
        return;
      }
      if (!start || !p.isDown) return;
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      const z = currentZoom();
      if (!this.dragged && Math.hypot(dx, dy) < DRAG_START * z) return;
      this.beginDrag();
      this.tweens.killTweensOf(this.boardFocus);
      this.boardFocus.x = start.fx - dx / (z * this.boardScale);
      this.boardFocus.y = start.fy - dy / (z * this.boardScale);
      this.layoutBoardCam();
    };
    const up = () => {
      pinch = null;
      start = null;
    };
    const wheel = (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      if (!blocked() && inArea(p)) this.zoomBoard(this.boardScale * (dy > 0 ? 0.9 : 1.1));
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, down);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, move);
    this.input.on(Phaser.Input.Events.POINTER_UP, up);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, wheel);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_DOWN, down);
      this.input.off(Phaser.Input.Events.POINTER_MOVE, move);
      this.input.off(Phaser.Input.Events.POINTER_UP, up);
      this.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
      this.input.off(Phaser.Input.Events.POINTER_WHEEL, wheel);
    });
  }

  private beginDrag(): void {
    if (this.dragged) return;
    this.dragged = true;
    this.pressTimer?.remove();
    this.pressTimer = null;
  }

  private zoomBoard(scale: number): void {
    if (!this.boardCam) return;
    this.boardScale = scale;
    this.layoutBoardCam();
  }

  /** 큰 판: 이 자리(세계 좌표)가 판 카메라에 안 보이면 그쪽으로 판을 옮긴다 */
  private follow(x: number, y: number): void {
    if (!this.boardCam) return;
    const vw = AREA.w / this.boardScale;
    const vh = AREA.h / this.boardScale;
    const m = this.tw * 0.7;
    if (Math.abs(x - this.boardFocus.x) <= vw / 2 - m && Math.abs(y - this.boardFocus.y) <= vh / 2 - m) return;
    this.tweens.killTweensOf(this.boardFocus);
    this.tweens.add({ targets: this.boardFocus, x, y, duration: 280, ease: 'Sine.easeInOut', onUpdate: () => this.layoutBoardCam() });
  }

  /** 창(메뉴 · 도움말 · 결과)이 떠 있는 동안 판 카메라는 탭을 받지 않는다(창의 단추가 판 아래에 깔리지 않게) */
  private setBoardInput(on: boolean): void {
    if (this.boardCam) this.boardCam.inputEnabled = on;
  }

  private drawBoard(): void {
    const s = this.battle.s;
    // 땅이 바뀌거나(다리 · 무너진 둑) 표시가 바뀌면(무너진 비탈이 출구가 됨) 다시 그린다
    const sig = `${s.terrain.join(',')}|${s.marks.join(',')}`;
    if (sig === this.terrainSig && this.boardImg) return;
    this.terrainSig = sig;
    const key = boardTexture(this, s, this.tw, this.th, THICK);
    this.boardImg?.destroy();
    this.boardImg = this.add.image(this.ox, this.oy, key).setOrigin(0).setDepth(2);
  }

  private async open(): Promise<void> {
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.boardCam?.fadeIn(400, 0, 0, 0);
    this.topCam?.fadeIn(400, 0, 0, 0);
    this.holdEnemy(this.battle.opening);
    this.sync();
    await this.playEnemy(this.battle.opening, false);
    if (!this.alive) return;
    await this.banner(this.battle.map.kind === 'tutorial' ? '연습 시작' : '전투 시작', COLORS.accent);
    this.toIdle(true);
  }

  // ───────── 좌표 ─────────

  private center(p: Pos): { x: number; y: number } {
    return { x: this.ox + p.x * this.tw + this.tw / 2, y: this.oy + p.y * this.th + this.th / 2 };
  }

  private tileAt(p: Phaser.Input.Pointer): Pos | null {
    const x = Math.floor((p.worldX - this.ox) / this.tw);
    const y = Math.floor((p.worldY - this.oy) / this.th);
    const s = this.battle.s;
    return x >= 0 && y >= 0 && x < s.w && y < s.h ? { x, y } : null;
  }

  private tokenY(p: Pos): number {
    return this.center(p).y - this.th * 0.1;
  }

  // ───────── 상태 → 화면 ─────────

  private makeUnitView(u: Unit): UnitView {
    const key = `token.${u.token}`;
    const tex = hasAsset(key) && this.textures.exists(key) ? key : tokenPlaceholder(this, u);
    const r = this.r;
    const shadow = this.add.ellipse(0, r * 0.82, r * 1.9, r * 0.6, 0x000000, 0.45);
    const ring = this.add.circle(0, 0, r + 3, 0x000000, 0).setStrokeStyle(4, u.side === 'ally' ? 0x8ec8ea : 0xe8826f);
    const token = this.add.image(0, 0, tex).setDisplaySize(r * 2, r * 2);
    const hp = this.add.graphics();
    const status = addText(this, 0, -r - 6, '', { size: 'tiny', color: COLORS.quote, originX: 0.5, originY: 1, bold: true });
    const flee = this.add
      .container(r * 0.78, -r * 0.78, [
        this.add.circle(0, 0, 11, 0x1d2a17, 0.95).setStrokeStyle(2, 0x9fd68a),
        addText(this, 0, 0, '↗', { size: 'tiny', color: '#9fd68a', bold: true, originX: 0.5, originY: 0.5, shadow: false }),
      ])
      .setVisible(false);
    const root = this.add.container(0, 0, [shadow, ring, token, hp, status, flee]);
    this.world.add(root);
    return { root, token, ring, hp, status, flee };
  }

  /** 엔진 상태를 그대로 화면에 맞춘다(움직임 연출이 끝난 뒤마다) */
  private sync(): void {
    const s = this.battle.s;
    this.drawBoard();
    const liveProps = new Set(s.props.map((o) => o.id));
    for (const [id, img] of this.propViews) {
      if (!liveProps.has(id)) {
        img.destroy();
        this.propViews.delete(id);
      }
    }
    for (const o of s.props) {
      let img = this.propViews.get(o.id);
      if (!img) {
        const art = PROP_ART[o.kind];
        const tex = art && this.textures.exists(art.key) ? art.key : propPlaceholder(this, o.kind);
        img = this.add.image(0, 0, tex);
        const k = (art && this.textures.exists(art.key) ? art.scale : 0.9) * Math.min(this.tw / img.width, (this.th * 1.15) / img.height);
        img.setScale(k);
        this.world.add(img);
        this.propViews.set(o.id, img);
      }
      const c = this.center(o.pos);
      img.setPosition(c.x, c.y - (o.raised ? 6 : 0)).setAlpha(1);
      img.setTint(o.raised ? 0xfff0d0 : 0xffffff);
    }

    const liveItems = new Set(s.items.map((i) => posKey(i.pos)));
    for (const [k, img] of this.itemViews) {
      if (!liveItems.has(k)) {
        img.destroy();
        this.itemViews.delete(k);
      }
    }
    for (const it of s.items) {
      const k = posKey(it.pos);
      if (this.itemViews.has(k)) continue;
      const art = ITEM_ART[it.kind];
      const tex = art && this.textures.exists(art) ? art : itemPlaceholder(this, it.kind);
      const c = this.center(it.pos);
      const img = this.add.image(c.x, c.y, tex);
      img.setScale((this.th * 0.62) / Math.max(img.width, img.height));
      this.world.add(img);
      this.itemViews.set(k, img);
      if (fxOn()) this.tweens.add({ targets: img, y: c.y - 5, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    for (const u of s.units) {
      let v = this.unitViews.get(u.id);
      if (!v) {
        v = this.makeUnitView(u);
        this.unitViews.set(u.id, v);
      }
      this.syncUnit(u, v);
    }
    this.world.sort('y');
    this.drawStones();
    this.drawDanger();
    this.drawOverlay();
    this.refreshPanels();
  }

  /** 흩뿌린 돌: 칸마다 둥근 돌 몇 개(들어선 적이 걸려 넘어진다) · 빛의 결계 칸(B15: 켜지면 밝게) */
  private drawStones(): void {
    const g = this.gStones;
    g.clear();
    const s = this.battle.s;
    const lit = (s.flags?.ward ?? 0) > 0;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        if (s.marks[y * s.w + x] !== 'ward') continue;
        const px = this.ox + x * this.tw;
        const py = this.oy + y * this.th;
        g.fillStyle(0x9fd0ff, lit ? 0.32 : 0.08).fillRect(px + 3, py + 3, this.tw - 6, this.th - 6);
        g.lineStyle(lit ? 3 : 2, 0x9fd0ff, lit ? 0.95 : 0.4).strokeRect(px + 3, py + 3, this.tw - 6, this.th - 6);
        g.fillStyle(0xe8f6ff, lit ? 0.6 : 0.2).fillCircle(px + this.tw / 2, py + this.th / 2, this.tw * 0.12);
      }
    for (const p of this.battle.s.stones ?? []) {
      const x = this.ox + p.x * this.tw;
      const y = this.oy + p.y * this.th;
      g.fillStyle(0xe0d4c0, 0.12).fillRect(x + 3, y + 3, this.tw - 6, this.th - 6);
      for (let k = 0; k < 5; k++) {
        const rx = x + this.tw * (0.2 + ((k * 37 + p.x * 11) % 60) / 100);
        const ry = y + this.th * (0.25 + ((k * 53 + p.y * 7) % 55) / 100);
        g.fillStyle(0x1a140f, 0.5).fillEllipse(rx + 2, ry + 3, this.tw * 0.14, this.th * 0.08);
        g.fillStyle(k % 2 ? 0xb8ac98 : 0xd8ccb4, 1).fillEllipse(rx, ry, this.tw * 0.13, this.th * 0.1);
      }
    }
    // 마왕 루트: 어둠의 장막이 덮는 칸(옅은 보라) · 결계 벽(짙은 보라 테와 빗살)
    for (const p of veilTiles(s)) {
      const x = this.ox + p.x * this.tw;
      const y = this.oy + p.y * this.th;
      g.fillStyle(0x6a4aa8, 0.2).fillRect(x + 2, y + 2, this.tw - 4, this.th - 4);
      g.lineStyle(1, 0xb48ae8, 0.5).strokeRect(x + 2, y + 2, this.tw - 4, this.th - 4);
    }
    for (const w of s.maou?.walls ?? []) {
      const x = this.ox + w.x * this.tw;
      const y = this.oy + w.y * this.th;
      g.fillStyle(0x8a5ad8, 0.32).fillRect(x + 3, y + 3, this.tw - 6, this.th - 6);
      g.lineStyle(3, 0xd8b8ff, 0.95).strokeRect(x + 3, y + 3, this.tw - 6, this.th - 6);
      for (let k = 1; k < 4; k++) g.lineStyle(2, 0xd8b8ff, 0.6).lineBetween(x + (this.tw * k) / 4, y + 6, x + (this.tw * k) / 4, y + this.th - 6);
    }
  }

  private syncUnit(u: Unit, v: UnitView): void {
    if (u.gone) {
      v.root.setVisible(false);
      return;
    }
    v.root.setVisible(true);
    if (u.carriedBy) {
      const carrier = this.battle.unit(u.carriedBy);
      const c = this.center(carrier.pos);
      v.root.setPosition(c.x + this.r * 0.7, this.tokenY(carrier.pos) - this.r * 0.75).setScale(0.55);
    } else {
      const at = this.held.get(u.id) ?? u.pos;
      const c = this.center(at);
      // 큰 말(2×2, 보스): 네 칸의 가운데에 두 배로
      if (u.big) v.root.setPosition(c.x + this.tw / 2, this.tokenY(at) + this.th / 2).setScale(2);
      else v.root.setPosition(c.x, this.tokenY(at)).setScale(1);
    }
    v.token.setAngle(u.down ? 80 : 0);
    const dim = u.side === 'ally' && u.acted && this.battle.s.phase === 'player';
    v.token.setTint(u.down ? 0x9a8f86 : dim ? 0x8a8480 : 0xffffff);
    v.token.setAlpha(u.hidden ? 0.72 : 1);
    const maouMap = !!this.battle.s.maou && this.battle.s.maou.owner !== 'enemy';
    const enemyRing = u.untouchable
      ? 0xf0c56c
      : u.fleeing
        ? 0x9fd68a
        : u.undead
          ? 0xb8b8c4
          : maouMap && u.side === 'enemy'
            ? counted(this.battle.s, u)
              ? 0xb48ae8
              : 0x9a9aa6
            : 0xe8826f;
    const allyRing = u.summoned ? 0xb48ae8 : 0x8ec8ea;
    v.ring.setStrokeStyle(u.id === this.selected ? 5 : 4, u.id === this.selected ? 0xffffff : u.side === 'ally' ? (dim ? 0x4f6a7a : allyRing) : enemyRing);
    const tags: string[] = [];
    v.flee.setVisible(!!u.fleeing);
    if (u.hidden) tags.push('두건');
    // 셈하는 결계(마왕 루트): 셈 밖의 약한 손은 회색 테와 표지로
    if (maouMap && u.side === 'enemy' && u.weak && !counted(this.battle.s, u)) tags.push('셈 밖');
    // 눈 없는 것은 회색 테로 알아본다 — 무리 지어 서면 표지가 겹치므로 쓰러졌을 때만 적는다
    if (u.undead && u.down) tags.push('다시 일어난다');
    if (u.down && !u.undead) tags.push('넘어짐');
    if (u.bound) tags.push(u.bound >= 50 ? '옭아맴' : '묶임');
    if (u.lured) tags.push('소리를 좇는다');
    if (u.tied) tags.push(u.tied >= 50 ? '사슬' : `뿌리 ${u.tied}`);
    if (u.rooted) tags.push(u.side === 'ally' ? '멈칫' : markAt(this.battle.s, u.pos) === 'mud' ? '진창' : '뿌리');
    if (u.blind) tags.push('눈가림');
    if (u.untouchable) tags.push('칠 수 없음');
    if (u.item) tags.push(ITEMS[u.item].name);
    v.status.setText(tags.join(' · '));
    const g = v.hp;
    g.clear();
    // 칠 수 없는 상대는 체력 막대가 없다
    if (u.untouchable) return;
    const bw = this.r * 1.7;
    const y = this.r + 6;
    g.fillStyle(0x000000, 0.65).fillRect(-bw / 2 - 2, y - 2, bw + 4, u.maxMorale ? 14 : 9);
    g.fillStyle(u.side === 'ally' ? 0x7fd08a : 0xe0705a, 1).fillRect(-bw / 2, y, (bw * u.hp) / u.maxHp, 5);
    if (u.maxMorale) g.fillStyle(0x8fb6ff, 1).fillRect(-bw / 2, y + 7, (bw * (u.morale ?? 0)) / u.maxMorale, 4);
  }

  /** 적이 칠 칸을 숨기는 턴인가(설계서 6.11 「칸 숨김」) */
  private intentsHidden(): boolean {
    const s = this.battle.s;
    return s.phase === 'player' && s.round <= (s.hideIntentsUntil ?? 0);
  }

  /** 적의 예고(붉은 칸 + 화살표 + 피해)와 다음 판 사건(주황 칸), 다음 턴의 증원(점선) */
  private drawDanger(): void {
    // 적 차례 연출 중에는 지난 예고를 그대로 두고, 새 예고는 계획을 보여 줄 때 그린다
    if (this.holdDanger) return;
    const g = this.gDanger;
    g.clear();
    const s = this.battle.s;
    for (const w of this.battle.incoming()) {
      const x = this.ox + w.at.x * this.tw;
      const y = this.oy + w.at.y * this.th;
      g.fillStyle(0xe8826f, 0.14).fillRect(x + 3, y + 3, this.tw - 6, this.th - 6);
      for (let k = 0; k < 4; k++) {
        const t = (k + 0.5) / 4;
        g.lineStyle(2, 0xe8826f, 0.85);
        g.lineBetween(x + 3 + (this.tw - 6) * (t - 0.1), y + 3, x + 3 + (this.tw - 6) * (t + 0.1), y + 3);
        g.lineBetween(x + 3 + (this.tw - 6) * (t - 0.1), y + this.th - 3, x + 3 + (this.tw - 6) * (t + 0.1), y + this.th - 3);
      }
    }
    for (const ev of s.nextEvent ? [s.nextEvent] : []) {
      const col = ev.kind === 'flood' ? 0x5aa8e0 : 0xf0a040;
      for (const p of ev.tiles) {
        const x = this.ox + p.x * this.tw;
        const y = this.oy + p.y * this.th;
        g.fillStyle(col, 0.28).fillRect(x + 3, y + 3, this.tw - 6, this.th - 6);
        g.lineStyle(2, col, 0.9).strokeRect(x + 3, y + 3, this.tw - 6, this.th - 6);
      }
    }
    const hidden = this.intentsHidden();
    for (const i of s.intents) {
      const e = s.units.find((u) => u.id === i.by);
      if (!e || e.gone) continue;
      const off = e.down || e.bound > 0;
      if (hidden) {
        // 칸 숨김(설계서 6.11): 칠 칸 대신 적 머리 위에 「?」만
        const c = { x: this.center(e.pos).x, y: this.tokenY(e.pos) - this.th * 0.42 };
        g.fillStyle(off ? 0x777777 : 0xd2402c, 0.9).fillCircle(c.x, c.y, 13);
        continue;
      }
      const focus = this.inspected === e.id;
      for (const p of i.tiles) {
        const x = this.ox + p.x * this.tw;
        const y = this.oy + p.y * this.th;
        g.fillStyle(off ? 0x777777 : 0xd2402c, off ? 0.16 : focus ? 0.45 : 0.3).fillRect(x + 2, y + 2, this.tw - 4, this.th - 4);
        g.lineStyle(focus ? 3 : 2, off ? 0x999999 : 0xff6a50, 0.9).strokeRect(x + 2, y + 2, this.tw - 4, this.th - 4);
      }
      const from = { x: this.center(e.pos).x, y: this.tokenY(e.pos) };
      const first = i.tiles[0];
      if (!first) continue;
      const to = this.center(first);
      g.lineStyle(3, off ? 0x999999 : 0xff8a70, 0.85).lineBetween(from.x, from.y, to.x, to.y);
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      g.fillStyle(off ? 0x999999 : 0xff8a70, 0.95).fillTriangle(
        to.x,
        to.y,
        to.x - Math.cos(ang - 0.45) * 14,
        to.y - Math.sin(ang - 0.45) * 14,
        to.x - Math.cos(ang + 0.45) * 14,
        to.y - Math.sin(ang + 0.45) * 14,
      );
    }
  }

  /** 고른 인물이 갈 칸(파랑)과 기술 대상(노랑) */
  private drawOverlay(): void {
    const g = this.gOver;
    g.clear();
    this.preview.removeAll(true);
    this.addDangerNumbers();
    const fill = (p: Pos, color: number, alpha: number, stroke = true) => {
      const x = this.ox + p.x * this.tw;
      const y = this.oy + p.y * this.th;
      g.fillStyle(color, alpha).fillRect(x + 4, y + 4, this.tw - 8, this.th - 8);
      if (stroke) g.lineStyle(2, color, 0.95).strokeRect(x + 4, y + 4, this.tw - 8, this.th - 8);
    };
    if (this.selected && (this.mode === 'unit' || this.mode === 'idle')) {
      for (const path of this.battle.moves(this.selected).values()) fill(path[path.length - 1], 0x4aa3e0, 0.3);
    }
    if (this.mode === 'target' || this.mode === 'confirm' || this.mode === 'target2') {
      for (const t of this.targets) fill(t.at, 0xf0c56c, this.pickAt && same(this.pickAt, t.at) ? 0.45 : 0.24);
    }
    if ((this.mode === 'target2' || (this.mode === 'confirm' && this.pickTo)) && this.pickAt) {
      const t = this.targets.find((x) => same(x.at, this.pickAt!));
      for (const p of t?.to ?? []) fill(p, 0xffe9a8, this.pickTo && same(this.pickTo, p) ? 0.5 : 0.22);
    }
    if (this.selected) {
      const u = this.battle.unit(this.selected);
      if (onBoard(u)) {
        const x = this.ox + u.pos.x * this.tw;
        const y = this.oy + u.pos.y * this.th;
        g.lineStyle(3, 0xffffff, 0.9).strokeRect(x + 1, y + 1, this.tw - 2, this.th - 2);
      }
    }
  }

  private addDangerNumbers(): void {
    const s = this.battle.s;
    const hidden = this.intentsHidden();
    const sums = new Map<string, { p: Pos; dmg: number; n: number }>();
    for (const i of s.intents) {
      const e = s.units.find((u) => u.id === i.by);
      if (!e || e.gone) continue;
      if (hidden) {
        const c = { x: this.center(e.pos).x, y: this.tokenY(e.pos) - this.th * 0.42 };
        this.preview.add(addText(this, c.x, c.y, '?', { size: 'small', bold: true, color: '#ffffff', originX: 0.5, originY: 0.5 }));
        continue;
      }
      if (e.down || e.bound > 0) continue;
      for (const p of i.tiles) {
        const k = `${p.x},${p.y}`;
        const t = sums.get(k);
        if (t) {
          t.dmg += i.dmg;
          t.n += 1;
        } else sums.set(k, { p, dmg: i.dmg, n: 1 });
      }
    }
    // 같은 칸을 여럿이 노리면 피해를 합쳐 하나로(겹쳐 찍으면 숫자 하나로 읽힌다)
    for (const { p, dmg, n } of sums.values()) {
      const x = this.ox + (p.x + 1) * this.tw - 6;
      const y = this.oy + p.y * this.th + 4;
      this.preview.add(addText(this, x, y, `${dmg}`, { size: n > 1 ? 'small' : 'tiny', bold: true, color: n > 1 ? '#ff8f7a' : '#ffd0c4', originX: 1 }));
    }
    if (s.nextEvent) {
      for (const p of s.nextEvent.tiles) {
        const c = this.center(p);
        this.preview.add(addText(this, c.x, c.y, '!', { size: 'heading', bold: true, color: '#ffc070', originX: 0.5, originY: 0.5 }).setAlpha(0.8));
      }
    }
    for (const w of this.battle.incoming()) {
      const c = this.center(w.at);
      this.preview.add(addText(this, c.x, c.y, '증원', { size: 'tiny', bold: true, color: '#ffb0a0', originX: 0.5, originY: 0.5 }));
    }
  }

  // ───────── 오른쪽 · 왼쪽 판 ─────────

  private refreshPanels(): void {
    this.refreshRight();
    this.refreshLeft();
    this.refreshBar();
    this.refreshHint();
  }

  private refreshHint(): void {
    this.hintBox.removeAll(true);
    const hint = this.battle.hint();
    if (!hint || this.battle.done) return;
    const t = addText(this, AREA.x + AREA.w / 2, 66, hint, { size: 'small', color: COLORS.quote, originX: 0.5, originY: 0.5, wrap: AREA.w + 40, align: 'center' });
    const bg = this.add.rectangle(t.x, t.y, Math.max(t.width + 36, 300), t.height + 16, 0x1d1710, 0.92).setStrokeStyle(2, COLORS.accentHex);
    this.hintBox.add([bg, t]);
  }

  /** 옆 정보판 바탕. 틀 그림이 있으면 모서리 장식이 글자를 덮지 않게 조금 바깥으로 넓힌다 */
  private sidePanel(x: number, y: number, w: number): Phaser.GameObjects.GameObject {
    const o = hasFrame(this, 'panel') ? 6 : 0;
    return addPanel(this, x - o, y - 6 - o, w + o * 2, 486 + o * 2, { originX: 0, originY: 0, alpha: 0.88, stroke: COLORS.border, strokeWidth: 1, scale: 0.22 });
  }

  private refreshRight(): void {
    const p = this.rightPanel;
    p.removeAll(true);
    const s = this.battle.s;
    const map = this.battle.map;
    const x = RIGHT.x;
    let y = RIGHT.y;
    p.add(this.sidePanel(x, y, RIGHT.w));
    p.add(addText(this, x + 14, y + 4, '목표', { size: 'tiny', color: COLORS.accent, bold: true }));
    const obj = addText(this, x + 14, y + 26, map.objective, { size: 'small', wrap: RIGHT.w - 28, lineSpacing: 4 });
    p.add(obj);
    y += 34 + obj.height;
    const prog = this.battle.progress();
    if (prog) {
      const t = addText(this, x + 14, y, prog, { size: 'tiny', color: COLORS.good, wrap: RIGHT.w - 28 });
      p.add(t);
      y += t.height + 10;
    }
    const roundText = map.maxRounds ? `턴 ${Math.min(s.round, map.maxRounds)} / ${map.maxRounds}` : `턴 ${s.round}`;
    p.add(addText(this, x + 14, y, roundText, { size: 'body', bold: true }));
    p.add(addText(this, x + RIGHT.w - 14, y + 6, `난이도 ${DIFFICULTY_NAMES[s.difficulty]}`, { size: 'tiny', color: COLORS.silver, originX: 1 }));
    y += 42;
    if (s.maou && s.maou.owner !== 'enemy') {
      // 소환 지휘전: 기세 대신 마력 · 장막
      const m = s.maou;
      p.add(addText(this, x + 14, y, '마력', { size: 'tiny', color: '#c8a8f0', bold: true }));
      const seg = (RIGHT.w - 80) / m.max;
      for (let i = 0; i < m.max; i++) p.add(this.add.rectangle(x + 60 + i * seg, y + 10, seg - 3, 14, i < m.mana ? 0xb48ae8 : 0x2e2638).setOrigin(0, 0.5));
      y += 24;
      const scar = m.scar ? ` · 상처로 최대 ${m.max}` : '';
      const veil = m.veil > 0 ? ` · 장막 ${m.veil}` : '';
      const t = addText(this, x + 14, y, `${m.mana} / ${m.max} · 턴마다 +${m.income}${veil}${scar}\n셈 ${['좁음', '징집병까지', '짐꾼까지', '어린 손까지'][m.sem] ?? m.sem} · 소환수 ${summonsOnBoard(s).length} / ${m.cap}`, {
        size: 'tiny',
        color: COLORS.silver,
        wrap: RIGHT.w - 28,
      });
      p.add(t);
      y += t.height + 8;
    } else if (s.kind === 'breakthrough') {
      p.add(addText(this, x + 14, y, '기세', { size: 'tiny', color: COLORS.accent, bold: true }));
      const seg = (RIGHT.w - 80) / LUCK.momentumMax;
      for (let i = 0; i < LUCK.momentumMax; i++) {
        const on = i < s.momentum;
        p.add(this.add.rectangle(x + 60 + i * seg, y + 10, seg - 4, 14, on ? 0xf0c56c : 0x3a3128).setOrigin(0, 0.5));
      }
      y += 26;
      if (s.momentum >= LUCK.momentumMax) {
        const ultName = s.units.flatMap((u) => (u.side === 'ally' && !u.gone ? u.skills : [])).find((k) => SKILLS[k].ult);
        p.add(addText(this, x + 14, y, `필살기 「${ultName ? SKILLS[ultName].name : '필살기'}」을 쓸 수 있다`, { size: 'tiny', color: COLORS.quote, wrap: RIGHT.w - 28 }));
        y += 24;
      }
    }
    if (s.lethal) {
      const t = addText(this, x + 14, y, map.tokenText ? `전공 증표 ${s.tokens}\n${map.tokenText}` : `전공 증표 ${s.tokens} — 3개부터 일격 +1, 6개부터 +2`, { size: 'tiny', color: '#f0d080', wrap: RIGHT.w - 28 });
      p.add(t);
      y += t.height + 6;
    }
    const inc = this.battle.incoming();
    if (inc.length) {
      const t = addText(this, x + 14, y, `⚠ 다음 턴: 증원 ${inc.length}(붉은 점선 칸)`, { size: 'tiny', color: '#ffb0a0', wrap: RIGHT.w - 28 });
      p.add(t);
      y += t.height + 6;
    }
    if (s.nextEvent) {
      const flood = s.nextEvent.kind === 'flood';
      const what = flood ? '물이 차오른다' : (this.battle.map.events?.words?.next ?? (s.nextEvent.kind === 'collapse' ? '지붕이 무너진다' : '불길이 번진다'));
      const warn = addText(this, x + 14, y, `⚠ 이번 턴 끝: ${what}(${flood ? '파란' : '주황'} 칸)`, { size: 'tiny', color: flood ? '#9fd0ff' : '#ffc070', wrap: RIGHT.w - 28 });
      p.add(warn);
      y += Math.max(26, warn.height + 6);
    }
    const crest = Math.round(LUCK.crest[s.difficulty] * 100);
    const luck = `운: 문양의 떨림 ${crest}% · 강타 ${Math.round(LUCK.crit * 100)}% · 적이 빗나감 ${Math.round(LUCK.miss * 100)}%`;
    const by = RIGHT.y + 330;
    const luckText = addText(this, x + 14, y, luck, { size: 'tiny', color: COLORS.dim, wrap: RIGHT.w - 28 });
    // 칸이 모자라면(목표·증원 안내가 길 때) 운 설명은 뺀다 — 도움말에 같은 내용이 있다
    if (y + luckText.height > by - 34) luckText.destroy();
    else p.add(luckText);

    const undoLabel = s.undoLeft >= 99 ? '되돌리기' : `되돌리기 (${s.undoLeft})`;
    p.add(
      addButton(this, x + RIGHT.w / 2, by, undoLabel, () => this.undo(), {
        width: RIGHT.w - 28,
        height: 56,
        disabled: !this.battle.canUndo() || this.mode === 'busy' || this.mode === 'done',
        icon: 'icon.undo',
        onDisabledTap: () => showToast(this, s.undoLeft <= 0 ? '이번 턴에는 더 되돌릴 수 없다' : '되돌릴 것이 없다'),
      }),
    );
    const noneLeft = this.battle.ready().length === 0;
    this.endBtn = addButton(this, x + RIGHT.w / 2, by + 72, '턴 끝', () => void this.endTurn(), {
      width: RIGHT.w - 28,
      height: 64,
      size: 'body',
      highlight: noneLeft,
      major: noneLeft,
      disabled: this.mode === 'busy' || this.mode === 'done',
    });
    p.add(this.endBtn);
    this.endPulse?.stop();
    this.endPulse = null;
    if (noneLeft && this.mode !== 'busy' && this.mode !== 'done') {
      this.endPulse = this.tweens.add({ targets: this.endBtn, scale: 1.04, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    p.add(addButton(this, x + RIGHT.w / 2, by + 140, '메뉴', () => this.openMenu(), { width: RIGHT.w - 28, height: 48, size: 'small', icon: 'icon.menu' }));
    if (this.boardCam) {
      // 큰 판: 끌기 · 두 손가락 확대 말고도 단추 하나로 전체 ↔ 가까이
      const [lo] = this.boardScaleRange();
      const whole = this.boardScale <= lo + 0.01;
      p.add(
        addButton(this, x + RIGHT.w / 2, by + 198, whole ? '가까이 보기' : '판 전체 보기', () => {
          const [min] = this.boardScaleRange();
          this.tweens.killTweensOf(this.boardFocus);
          this.zoomBoard(this.boardScale <= min + 0.01 ? 1 : min);
          this.refreshRight();
        }, { width: RIGHT.w - 28, height: 42, size: 'tiny' }),
      );
    }
  }

  private refreshLeft(): void {
    const p = this.leftPanel;
    p.removeAll(true);
    const x = LEFT.x;
    const y = LEFT.y;
    p.add(this.sidePanel(x, y, LEFT.w));
    const id = this.inspected ?? this.selected;
    if (!id) {
      const ready = this.battle.ready();
      const msg = this.battle.done
        ? ''
        : ready.length
          ? `움직일 수 있는 아군: ${ready.map((u) => u.name).join(', ')}\n\n말을 탭하면 갈 칸이 파랗게 보인다.\n적이나 칸을 길게 누르면 정보가 나온다.\n\n붉은 칸 = 적이 이번 턴 끝에 칠 곳.\n적을 넘어뜨리면 그 공격은 취소된다.`
          : '모두 행동했다. 「턴 끝」을 누르면 적이 예고대로 움직인다.';
      const t = addText(this, x + 14, y + 8, msg, { size: 'small', color: COLORS.silver, wrap: LEFT.w - 28, lineSpacing: 6 });
      p.add(t);
      // 지난 적 차례에 일어난 일: 빨리 지나가도 다시 읽을 수 있게(판 아래쪽, 남는 칸만큼)
      if (!this.battle.done && this.lastEnemyLog.length) {
        const bottom = y - 6 + 486 - 12;
        let ly = y + 8 + t.height + 22;
        if (ly + 60 < bottom) {
          p.add(addText(this, x + 14, ly, '지난 적 차례', { size: 'tiny', bold: true, color: '#ffb0a0' }));
          ly += 30;
          for (const line of this.lastEnemyLog) {
            const lt = addText(this, x + 14, ly, `· ${line}`, { size: 'tiny', color: COLORS.text, wrap: LEFT.w - 28, lineSpacing: 2 });
            if (ly + lt.height > bottom) {
              lt.destroy();
              break;
            }
            p.add(lt);
            ly += lt.height + 6;
          }
        }
      }
      return;
    }
    const u = this.battle.unit(id);
    const tex = `token.${u.token}`;
    p.add(this.add.image(x + 54, y + 50, hasAsset(tex) && this.textures.exists(tex) ? tex : tokenPlaceholder(this, u)).setDisplaySize(80, 80));
    p.add(addText(this, x + 104, y + 18, u.name, { size: 'body', bold: true, color: u.side === 'ally' ? COLORS.text : COLORS.bad }));
    let stat = `체력 ${u.hp} / ${u.maxHp}`;
    if (u.maxMorale) stat += ` · 버팀 ${u.morale} / ${u.maxMorale}`;
    p.add(addText(this, x + 104, y + 56, stat, { size: 'tiny', color: COLORS.silver }));
    let ty = y + 104;
    const line = (text: string, color: string = COLORS.text, size: 'tiny' | 'small' = 'small') => {
      const t = addText(this, x + 14, ty, text, { size, color, wrap: LEFT.w - 28, lineSpacing: 4 });
      p.add(t);
      ty += t.height + 10;
    };
    if (u.side === 'enemy') {
      if (u.untouchable) {
        line('칠 수 없다 — 싸워 이길 상대가 아니라, 판을 뒤집는 상대다.', COLORS.quote);
        const gi = this.battle.s.intents.find((it) => it.by === u.id);
        if (gi?.label) line(gi.label, COLORS.bad);
        else line('이번 차례에는 아무것도 하지 않는다.', COLORS.silver);
        line('붉은 칸을 비우면 피할 수 있다.', COLORS.dim, 'tiny');
        return;
      }
      if (u.fleeing) {
        line('버팀이 꺾여 달아나는 중. 공격하지 않는다.', '#9fd68a');
        line('판 가장자리에 닿으면 다음 턴에 빠져나간다. 쫓아가 벨 수도, 보내 줄 수도 있다.', COLORS.silver, 'tiny');
        return;
      }
      const i = this.battle.s.intents.find((it) => it.by === u.id);
      if (i && this.intentsHidden()) {
        const target = i.target ? this.battle.unit(i.target).name : '누군가';
        line(`${josa(target, '을')} 노린다 — 어디를 칠지는 보이지 않는다`, COLORS.bad);
        line('진형을 읽지 않고 뛰어들었다. 다음 턴부터는 칠 곳이 보인다.', COLORS.dim, 'tiny');
        if (u.down || u.bound) line('넘어졌거나 묶여서 이번 공격은 취소된다.', COLORS.good, 'tiny');
      } else if (i) {
        const target = i.target ? this.battle.unit(i.target).name : '누군가';
        line(`${josa(target, '을')} 노린다 — ${SHAPE_NAMES[i.shape]}, 피해 ${i.dmg}`, COLORS.bad);
        if (u.down || u.bound) line('넘어졌거나 묶여서 이번 공격은 취소된다.', COLORS.good, 'tiny');
      } else line(u.bound ? '묶여서 이번 턴은 아무것도 못 한다.' : '이번 턴에는 공격하지 않는다(다가오기만).', COLORS.silver);
      if (u.ai) line(`공격: ${SHAPE_NAMES[u.ai.shape]}`, COLORS.dim, 'tiny');
      if (u.undead) line('눈 없는 것 — 쓰러뜨려도 다음 턴에 다시 일어난다. 잠재우기 · 파묻기 · 수레 곁에 옭아매기 · 판 밖으로만 영영 멈춘다.', COLORS.quote, 'tiny');
      if (this.battle.s.maou && this.battle.s.maou.owner !== 'enemy') {
        const seen = counted(this.battle.s, u);
        const steps = ['', '징집병', '짐꾼 · 길잡이 · 정찰병', '어린 손'];
        line(
          seen ? '센 적 — 장막이 이 손의 공격을 튕기고, 마법 · 결계 벽이 닿는다.' : `셈 밖(${steps[u.weak ?? 0] ?? ''}) — 장막도 마법도 결계 벽도 닿지 않는다. 소환수로 막는다.`,
          seen ? '#c8a8f0' : COLORS.silver,
          'tiny',
        );
        const traits = [u.armored ? '갑옷(어둠의 창 +2)' : '', u.ai?.magic ? '마법 공격' : '', u.scarring ? '잿빛 칼 — 다친 마왕은 상처가 아물지 않는다' : ''].filter(Boolean);
        if (traits.length) line(traits.join(' · '), COLORS.quote, 'tiny');
      }
      if (u.maxMorale) line(this.battle.s.flee ? '버팀이 0이 되면 달아난다. 맞거나 넘어지면 준다.' : '버팀이 0이 되면 물러난다. 맞거나 넘어지거나 묶이면 준다.', COLORS.dim, 'tiny');
      return;
    }
    if (this.skill) {
      const meta = SKILLS[this.skill];
      line(meta.name, COLORS.accent);
      line(meta.desc, COLORS.text, 'tiny');
      if (meta.glove) line(`문양의 떨림 ${Math.round(LUCK.crest[this.battle.s.difficulty] * 100)}%: 효과가 커진다(더 멀리 · 피해 +1 · 넘어짐 확정)`, COLORS.quote, 'tiny');
      if (this.mode === 'confirm') line('미리보기는 운을 뺀 결과다. 「확정」을 누르거나 같은 칸을 한 번 더 탭.', COLORS.dim, 'tiny');
      return;
    }
    if (u.acted) line(this.battle.hasFree(u.id) ? '이미 행동했다. 소환은 마력이 남은 만큼 더 부를 수 있다.' : '이번 턴에는 이미 행동했다.', COLORS.dim);
    else if (u.tied) line(`뿌리에 묶여 있다(남은 뿌리 ${u.tied}). 곁에서 「뿌리 끊기」로 풀어 줘야 한다.`, COLORS.quote);
    else if (u.moved && u.rooted) line('멈칫했다 — 이번 턴에는 움직일 수 없다. 기술은 쓸 수 있다.', COLORS.quote);
    else if (u.moved) line('이동했다. 아래에서 기술을 고르거나 「대기」.', COLORS.silver);
    else line('파란 칸을 탭해 움직이거나, 아래에서 바로 기술을 고른다.', COLORS.silver);
    if (u.carrying) line(`${josa(this.battle.unit(u.carrying).name, '을')} 업고 있다.`, COLORS.quote, 'tiny');
  }

  private refreshBar(): void {
    const b = this.bar;
    b.removeAll(true);
    if (this.mode === 'busy' || this.mode === 'done') return;
    const cx = W / 2;
    if (this.mode === 'target' || this.mode === 'target2') {
      const meta = SKILLS[this.skill!];
      const what = this.mode === 'target2' ? (meta.second ?? '칸') : '대상';
      b.add(addText(this, cx - 120, BAR_Y, `${meta.name}: ${josa(what, '을')} 고르세요(노란 칸)`, { size: 'small', color: COLORS.quote, originX: 0.5, originY: 0.5 }));
      b.add(addButton(this, cx + 260, BAR_Y, '취소', () => this.cancelSkill(), { width: 180, height: 76, sfx: 'ui.back' }));
      return;
    }
    if (this.mode === 'confirm') {
      b.add(addButton(this, cx - 120, BAR_Y, '확정', () => void this.confirm(), { width: 280, height: 84, size: 'body', highlight: true, major: true }));
      b.add(addButton(this, cx + 120, BAR_Y, '취소', () => this.cancelSkill(), { width: 180, height: 76, sfx: 'ui.back' }));
      return;
    }
    if (!this.selected) return;
    const u = this.battle.unit(this.selected);
    const views = this.battle.skills(u.id);
    const items: Array<{ label: string; ok: boolean; why?: string; tap: () => void; hi?: boolean; icon?: string }> = views.map((v) => ({
      label: v.meta.cost ? `${v.meta.name} ${v.meta.cost}` : v.meta.name,
      ok: v.check.ok,
      why: v.check.why,
      tap: () => this.pickSkill(v.id),
      hi: v.meta.ult && v.check.ok,
      icon: SKILL_ICONS[v.id],
    }));
    if (!u.acted) items.push({ label: '대기', ok: true, tap: () => this.waitUnit(), icon: 'icon.wait' });
    const n = items.length;
    const gap = 8;
    // 기술이 많으면(용사 후반) 한 줄에 다 넣으면 단추가 좁아져 이름이 세 줄로 쪼개진다 — 두 줄로 놓는다
    const rows = n >= 9 ? 2 : 1;
    const perRow = Math.ceil(n / rows);
    const bh = rows === 2 ? 56 : 84;
    const bw = Math.min(180, (BAR_W - gap * (perRow - 1)) / perRow);
    items.forEach((it, i) => {
      const row = Math.floor(i / perRow);
      const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
      const total = inRow * bw + (inRow - 1) * gap;
      const x = cx - total / 2 + bw / 2 + (i - row * perRow) * (bw + gap);
      const y = rows === 2 ? BAR_Y + (row === 0 ? -31 : 31) : BAR_Y;
      b.add(
        addButton(this, x, y, it.label, it.tap, {
          width: bw,
          height: bh,
          size: it.label.length > 7 ? 'tiny' : 'small',
          disabled: !it.ok,
          highlight: it.hi,
          major: it.hi,
          icon: it.icon,
          onDisabledTap: () => showToast(this, it.why ?? '지금은 못 한다'),
        }),
      );
    });
  }

  // ───────── 탭 ─────────

  private onTap(p: Pos): void {
    if (this.mode === 'busy' || this.mode === 'done') return;
    const s = this.battle.s;
    if (this.mode === 'target' || this.mode === 'target2' || this.mode === 'confirm') {
      this.onTargetTap(p);
      return;
    }
    const u = unitAt(s, p);
    if (this.selected && this.mode === 'unit') {
      const path = this.battle.moves(this.selected).get(posKey(p));
      if (path && !u) {
        void this.doMove(this.selected, p);
        return;
      }
    }
    if (u && u.side === 'ally' && (!u.acted || this.battle.hasFree(u.id))) {
      this.select(u.id);
      return;
    }
    if (u) {
      this.inspect(p);
      return;
    }
    this.selected = null;
    this.inspected = null;
    this.mode = 'idle';
    this.sync();
  }

  private onTargetTap(p: Pos): void {
    const firstHit = this.targets.find((t) => same(t.at, p));
    if (this.mode === 'confirm') {
      const final = this.pickTo ?? this.pickAt;
      if (final && same(final, p)) {
        void this.confirm();
        return;
      }
    }
    if (this.mode === 'target2' || (this.mode === 'confirm' && this.pickTo)) {
      const t = this.targets.find((x) => same(x.at, this.pickAt!));
      if (t?.to?.some((q) => same(q, p))) {
        this.pickTo = p;
        this.showPreview();
        return;
      }
    }
    if (firstHit) {
      this.pickAt = p;
      this.pickTo = null;
      if (firstHit.to) {
        this.mode = 'target2';
        playSfx('ui.tap');
        this.sync();
      } else this.showPreview();
      return;
    }
    this.cancelSkill();
  }

  private select(id: string): void {
    this.selected = id;
    this.inspected = null;
    this.skill = null;
    this.mode = 'unit';
    playSfx('ui.tap');
    const v = this.unitViews.get(id);
    if (v && fxOn()) this.tweens.add({ targets: v.token, scale: v.token.scale * 1.12, duration: 90, yoyo: true });
    if (v) this.follow(v.root.x, v.root.y);
    this.sync();
  }

  private inspect(p: Pos): void {
    const s = this.battle.s;
    const u = unitAt(s, p);
    if (u) {
      this.inspected = u.id;
      this.sync();
      return;
    }
    const o = propAt(s, p);
    const item = s.items.find((i) => same(i.pos, p));
    const mark = this.battle.markAt(p);
    const what = o
      ? (PROP_NOTE[o.kind] ??
        `${PROPS[o.kind].name}${o.raised ? '(세운 막이)' : ''}: 버팀 ${o.hp}. ${PROPS[o.kind].rolls ? '밀면 굴러간다.' : PROPS[o.kind].lift ? '들어서 던지거나 세울 수 있다.' : '움직이기 어렵다.'}`)
      : item
        ? `${ITEMS[item.kind].name}: 이 칸에 서면 줍는다. ${SKILLS[ITEMS[item.kind].skill].desc}`
        : mark === 'exit'
          ? this.battle.s.flee
            ? '출구: 달아나는 적이 여기에 서면 다음 턴에 빠져나간다.'
            : this.battle.map.id === 'B01'
              ? '탈출 칸: 소엔이 여기에 들어서면 빠져나간다.'
              : this.battle.map.id === 'K01'
                ? '서쪽 숲길: 피난민이 여기에 들어서면 빠져나간다.'
                : '출구: 여기에 들어서면 빠져나간다(업힌 사람도 함께).'
          : mark === 'target'
            ? this.battle.map.id === 'T01'
              ? '할당 자리: 여기에 통나무를 옮긴다.'
              : this.battle.map.id === 'B17'
                ? '문 자리: 두 칸을 다 막은 뒤 「빗장 비틀기」로 문을 닫는다.'
                : this.battle.map.id === 'B15'
                  ? '결계 자리: 소엔이 여기에 서 있으면 좁은 목의 빛 칸이 켜진다.'
                  : '목표 칸: 여기에 들어선다.'
            : mark === 'mud'
              ? '진창: 겉은 단단해 보인다. 적이 여기서 걸음을 마치면 발이 빠져 다음 턴 움직이지 못한다(아군은 빠지지 않는다).'
              : mark === 'ward'
                ? '빛의 결계 칸: 소엔이 결계 자리에 서 있는 동안 켜진다. 여기서 아군 턴 끝을 맞은 눈 없는 것은 잠든다(소엔 체력 -1).'
                : null;
    if (what) showToast(this, what, 3200);
  }

  private async doMove(id: string, to: Pos): Promise<void> {
    this.mode = 'busy';
    this.refreshBar();
    const fx = this.battle.move(id, to);
    await this.playFx(fx);
    if (!this.alive) return;
    this.sync();
    if (this.battle.done) return this.showResult();
    // 출구로 빠져나간 사람(B07 · K01)은 더 할 일이 없다
    if (this.battle.unit(id).gone) return this.toIdle(false);
    this.mode = 'unit';
    this.sync();
  }

  private pickSkill(id: SkillId): void {
    if (!this.selected) return;
    this.skill = id;
    this.targets = this.battle.targets(this.selected, id);
    this.pickAt = null;
    this.pickTo = null;
    this.mode = 'target';
    playSfx('ui.tap');
    // 대상이 하나뿐이고 두 번째 칸이 없으면 바로 미리보기
    if (this.targets.length === 1 && !this.targets[0].to) {
      this.pickAt = this.targets[0].at;
      this.showPreview();
      return;
    }
    this.sync();
  }

  private cancelSkill(): void {
    this.skill = null;
    this.targets = [];
    this.pickAt = null;
    this.pickTo = null;
    this.mode = this.selected ? 'unit' : 'idle';
    this.sync();
  }

  private waitUnit(): void {
    if (!this.selected) return;
    this.battle.wait(this.selected);
    playSfx('ui.toggle');
    this.toIdle(false);
  }

  private undo(): void {
    if (this.mode === 'busy' || this.mode === 'done') return;
    if (!this.battle.undo()) return;
    playSfx('ui.back');
    this.selected = null;
    this.skill = null;
    this.inspected = null;
    this.mode = 'idle';
    this.rebuildViews();
    showToast(this, '마지막 행동을 되돌렸다');
  }

  /** 되돌리기 뒤에는 말과 사물을 새로 세운다(사라졌던 것이 돌아올 수 있으므로) */
  private rebuildViews(): void {
    for (const v of this.unitViews.values()) v.root.destroy();
    for (const v of this.propViews.values()) v.destroy();
    for (const v of this.itemViews.values()) v.destroy();
    this.unitViews.clear();
    this.propViews.clear();
    this.itemViews.clear();
    this.sync();
  }

  /** 다음에 움직일 아군을 고르고 손을 기다린다 */
  private toIdle(autoSelect: boolean): void {
    this.skill = null;
    this.targets = [];
    this.pickAt = null;
    this.pickTo = null;
    this.inspected = null;
    const ready = this.battle.ready();
    if (autoSelect || (this.selected && this.battle.unit(this.selected).acted)) this.selected = ready[0]?.id ?? null;
    this.mode = this.selected ? 'unit' : 'idle';
    this.sync();
  }

  // ───────── 미리보기 · 확정 ─────────

  private showPreview(): void {
    if (!this.selected || !this.skill || !this.pickAt) return;
    const t = this.targets.find((x) => same(x.at, this.pickAt!));
    if (t?.to && !this.pickTo) {
      this.mode = 'target2';
      this.sync();
      return;
    }
    this.mode = 'confirm';
    playSfx('ui.tap');
    this.sync();
    const fx = this.battle.preview(this.selected, this.skill, this.pickAt, this.pickTo ?? undefined);
    this.drawPreview(fx);
  }

  private drawPreview(fx: Fx[]): void {
    const s = this.battle.s;
    const pos = new Map<string, Pos>(s.units.map((u) => [u.id, { ...u.pos }]));
    const stack = new Map<string, number>();
    let last: Pos = this.pickAt ?? { x: 0, y: 0 };
    const at = (id: string): Pos => {
      last = pos.get(id) ?? last;
      return last;
    };
    const label = (p: Pos, text: string, color: string) => {
      const k = posKey(p);
      const n = stack.get(k) ?? 0;
      stack.set(k, n + 1);
      const c = this.center(p);
      const t = addText(this, c.x, c.y - this.th * 0.55 - n * 22, text, { size: 'tiny', bold: true, color, originX: 0.5, originY: 0.5 });
      // 가장자리 칸의 글자는 판 안으로 밀어 넣는다(판 밖은 정보판 밑에 깔린다)
      const half = (t.width + 12) / 2;
      t.setX(Phaser.Math.Clamp(c.x, this.ox + half, this.ox + s.w * this.tw - half));
      const bg = this.add.rectangle(t.x, t.y, t.width + 12, t.height + 4, 0x000000, 0.7);
      this.preview.add([bg, t]);
    };
    const arrow = (a: Pos, b: Pos, color: number) => {
      const g = this.add.graphics();
      const p1 = this.center(a);
      const p2 = this.center(b);
      g.lineStyle(4, color, 0.9).lineBetween(p1.x, p1.y, p2.x, p2.y);
      g.fillStyle(color, 0.9).fillCircle(p2.x, p2.y, 7);
      this.preview.add(g);
    };
    for (const f of fx) {
      switch (f.t) {
        case 'push':
          arrow(f.from, f.to, 0xffffff);
          pos.set(f.id, f.to);
          last = f.to;
          break;
        case 'pushProp':
        case 'place':
          arrow(f.from, f.to, 0xf0d9a8);
          last = f.to;
          break;
        case 'throw':
          arrow(f.from, f.to, 0xf0c56c);
          last = f.to;
          break;
        case 'hit':
          label(at(f.id), `-${f.dmg}`, '#ff9c8a');
          break;
        case 'down':
          label(at(f.id), '넘어짐 · 공격 취소', '#ffd27a');
          break;
        case 'fall':
          label(f.at, '빠짐!', '#9fd0ff');
          break;
        case 'bridge':
          label(f.at, '다리가 된다', '#f0d9a8');
          break;
        case 'sink':
          label(f.at, '가라앉음', '#9fd0ff');
          break;
        case 'breakProp':
          label(f.at, '부서짐', '#c8b8a0');
          break;
        case 'chain':
          label(last, `연쇄 ×${f.n}`, '#ffe08a');
          break;
        case 'gone':
          label(at(f.id), f.why === 'retreat' ? '물러남' : f.why === 'escaped' ? '탈출' : f.why === 'rest' ? '잠듦' : '쓰러짐', '#9fd68a');
          break;
        case 'flee':
          label(at(f.id), '달아난다', '#9fd68a');
          break;
        case 'token':
          label(last, `전공 증표 +1`, '#f0d080');
          break;
        case 'bind':
          label(at(f.id), '묶임', '#b9dcd2');
          break;
        case 'summon':
          label(this.pickAt ?? last, '소환', '#d8b8ff');
          break;
        case 'root':
          label(at(f.id), '뿌리: 다음 턴 못 움직임', '#c9b07a');
          break;
        case 'blind':
          label(at(f.id), '눈가림: 빗나감 +50%', '#b0b4f0');
          break;
        case 'heal':
          label(at(f.id), '+1', '#9fd68a');
          break;
        case 'cancel':
          label(at(f.id), '공격 취소', '#ffd27a');
          break;
        case 'carry':
          label(at(f.by), '업는다', '#9fd68a');
          break;
        case 'drop':
          label(f.at, '내려놓는다', '#9fd68a');
          break;
        case 'spawnProp':
          label(f.at, '덤불', '#9fd68a');
          break;
        case 'ult': {
          const g = this.add.graphics();
          for (const p of f.tiles) {
            const x = this.ox + p.x * this.tw;
            const y = this.oy + p.y * this.th;
            g.fillStyle(0xf0c56c, 0.35).fillRect(x + 2, y + 2, this.tw - 4, this.th - 4);
          }
          this.preview.add(g);
          break;
        }
        case 'sweep':
        case 'stones': {
          const g = this.add.graphics();
          for (const p of f.tiles) {
            const x = this.ox + p.x * this.tw;
            const y = this.oy + p.y * this.th;
            g.fillStyle(f.t === 'sweep' ? 0xf0c56c : 0xc8b8a0, 0.35).fillRect(x + 2, y + 2, this.tw - 4, this.th - 4);
          }
          this.preview.add(g);
          if (f.t === 'stones') label(f.tiles[0], '돌이 깔린다', '#e0d4c0');
          break;
        }
        case 'tow':
          arrow(f.from, f.to, 0x9fd68a);
          label(f.to, '끌어온다', '#9fd68a');
          break;
        default:
          break;
      }
    }
    if (!fx.length) label(this.pickAt!, '아무 일도 없다', '#c8c0b0');
  }

  private async confirm(): Promise<void> {
    if (this.mode !== 'confirm' || !this.selected || !this.skill || !this.pickAt) return;
    const id = this.selected;
    const skill = this.skill;
    const at = this.pickAt;
    const to = this.pickTo ?? undefined;
    this.mode = 'busy';
    this.preview.removeAll(true);
    this.gOver.clear();
    this.refreshBar();
    let fx: Fx[];
    try {
      fx = this.battle.act(id, skill, at, to);
    } catch (e) {
      console.error(e);
      showToast(this, '지금은 쓸 수 없다');
      this.cancelSkill();
      return;
    }
    await this.playFx(fx);
    if (!this.alive) return;
    if (this.battle.done) {
      this.sync();
      return this.showResult();
    }
    this.toIdle(false);
  }

  private async endTurn(): Promise<void> {
    if (this.mode === 'busy' || this.mode === 'done') return;
    this.mode = 'busy';
    this.selected = null;
    this.inspected = null;
    this.skill = null;
    this.preview.removeAll(true);
    this.gOver.clear();
    this.refreshPanels();
    playSfx('ui.page');
    const fx = this.battle.endTurn();
    await this.playEnemy(fx, true);
    if (!this.alive) return;
    this.sync();
    if (this.battle.done) return this.showResult();
    this.toIdle(true);
  }

  /**
   * 적 차례 연출(사용자 피드백 2026-12-13: 너무 빨라 무엇을 했는지 알아보기 어렵다).
   * 적 하나씩: 고리로 가리키고 위에 자막(누가 · 무엇을 · 누구에게), 칠 칸을 잠깐 보여 준 뒤 친다.
   * 움직임은 지나는 길을 점으로 남기고, 움직인 뒤 다음 차례에 칠 곳을 바로 보여 준다.
   * 빠르기는 설정 「적 차례 속도」, 연출 중에 화면을 탭하면 남은 연출을 빠르게 넘긴다.
   */
  private async playEnemy(fx: Fx[], banner: boolean): Promise<void> {
    const acts = fx.some((f) => f.t === 'attack' || f.t === 'cancel' || f.t === 'move' || f.t === 'plan');
    if (!acts) return this.playFx(fx);
    this.hurry = false;
    this.holdEnemy(fx);
    const onTap = () => (this.hurry = true);
    this.input.on('pointerdown', onTap);
    const hint = addText(this, W / 2, BAR_Y, '적의 차례 — 화면을 탭하면 빠르게 넘긴다', { size: 'small', color: COLORS.dim, originX: 0.5, originY: 0.5 }).setDepth(10);
    try {
      if (banner) await this.banner('적의 차례', '#ffb0a0');
      await this.playFx(fx, true);
    } finally {
      this.input.off('pointerdown', onTap);
      hint.destroy();
      this.clearFocus();
      this.held.clear();
      this.holdDanger = false;
    }
  }

  /** 연출이 끝날 때까지: 움직일 적은 출발 칸에, 새 예고는 감춘다 */
  private holdEnemy(fx: Fx[]): void {
    this.held.clear();
    for (const f of fx) if (f.t === 'move' && f.path.length && !this.held.has(f.id)) this.held.set(f.id, { ...f.path[0] });
    this.holdDanger = fx.some((f) => f.t === 'plan');
  }

  private pace(ms: number): number {
    return Math.round(ms * ENEMY_PACE[getOptions().enemySpeed] * (this.hurry ? 0.3 : 1));
  }

  private clearFocus(): void {
    for (const o of this.focusObjs) o.destroy();
    this.focusObjs = [];
  }

  /** 적 하나를 가리킨다: 말 둘레의 고리와 판 위쪽의 자막. 칸(tiles)을 주면 그 칸도 칠한다 */
  private focusOn(id: string, caption: string, color: number, tiles: Pos[] = [], alpha = 0.5): void {
    this.clearFocus();
    const v = this.unitViews.get(id);
    if (v) {
      const ring = this.add.circle(0, 0, this.r + 8, color, 0).setStrokeStyle(5, color);
      v.root.add(ring);
      this.focusObjs.push(ring);
      if (fxOn()) this.tweens.add({ targets: ring, scale: 1.18, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.follow(v.root.x, v.root.y);
    } else if (tiles[0]) {
      const c = this.center(tiles[0]);
      this.follow(c.x, c.y);
    }
    if (tiles.length) {
      const g = this.add.graphics().setDepth(6);
      for (const p of tiles) {
        if (p.x < 0 || p.y < 0 || p.x >= this.battle.s.w || p.y >= this.battle.s.h) continue;
        const x = this.ox + p.x * this.tw;
        const y = this.oy + p.y * this.th;
        g.fillStyle(color, alpha).fillRect(x + 2, y + 2, this.tw - 4, this.th - 4);
        g.lineStyle(3, color, 0.95).strokeRect(x + 2, y + 2, this.tw - 4, this.th - 4);
      }
      this.focusObjs.push(g);
    }
    const t = this.ui(addText(this, AREA.x + AREA.w / 2, Math.max(84, this.oy - 20), caption, { size: 'small', bold: true, color: '#fff2e0', originX: 0.5, originY: 0.5 }).setDepth(16));
    const bg = this.ui(this.add.rectangle(t.x, t.y, Math.min(AREA.w + 40, t.width + 40), t.height + 14, 0x000000, 0.72).setStrokeStyle(2, color).setDepth(15));
    this.focusObjs.push(bg, t);
  }

  /** 다음 차례의 예고 자막(칸을 숨기는 턴에는 누구를 노리는지만) */
  private planWords(i: Pick<Intent, 'by' | 'shape' | 'target' | 'label'>): string {
    if (!this.intentsHidden()) return `다음 차례에 — ${this.intentWords(i)}`;
    const by = this.battle.unit(i.by).name;
    const target = i.target ? this.battle.s.units.find((u) => u.id === i.target)?.name : null;
    return `다음 차례에 — ${by} → ${target ?? '누군가'}: 어디를 칠지 보이지 않는다`;
  }

  /** 적의 공격을 한 줄로: 「사자 문장 → 차일: 내려치기」. 기믹은 그 이름(「손수레 던지기」)으로 */
  private intentWords(i: Pick<Intent, 'by' | 'shape' | 'target' | 'label'>): string {
    const by = this.battle.unit(i.by).name;
    const shape = i.label ? i.label.replace(/ — .*$/, '') : SHAPE_NAMES[i.shape].replace(/\(.*$/, '');
    const target = i.target ? this.battle.s.units.find((u) => u.id === i.target)?.name : null;
    return target ? `${by} → ${target}: ${shape}` : `${by}: ${shape}`;
  }

  // ───────── 움직임 연출 ─────────

  private tween(targets: object, props: Record<string, unknown>, duration: number, ease = 'Sine.easeOut'): Promise<void> {
    return new Promise((resolve) => this.tweens.add({ targets, ...props, duration, ease, onComplete: () => resolve() }));
  }

  private float(p: Pos, text: string, color: string, size: 'small' | 'body' | 'heading' = 'small'): void {
    const c = this.center(p);
    this.floatXY(c.x, c.y - this.th * 0.4, text, color, size);
  }

  /** 떠올랐다 사라지는 글자. ui = 판이 아니라 화면에 붙은 자리(오른쪽 판의 증표 등) */
  private floatXY(x: number, y: number, text: string, color: string, size: 'small' | 'body' | 'heading' = 'small', ui = false): void {
    const t = addText(this, x, y, text, { size, bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(12);
    if (ui) this.ui(t);
    this.tweens.add({ targets: t, y: t.y - 42, alpha: 0, delay: 380, duration: 700, onComplete: () => t.destroy() });
  }

  private sfx(key: SfxKey, pitch = 1): void {
    playSfx(key, { pitch });
  }

  private shake(ms: number, power: number): void {
    if (!fxOn()) return;
    this.cameras.main.shake(ms, power);
    this.boardCam?.shake(ms, power);
    this.topCam?.shake(ms, power);
  }

  /** 흙먼지(부딪힘 · 떨어짐 · 쓰러짐) */
  private dust(x: number, y: number, count = 10): void {
    burst(this, x, y + this.r * 0.5, { tint: [0xc8b896, 0xa89878, 0x8a7a64], count, speed: 90, life: 520, add: false, gravity: 160, scale: 1.8 });
  }

  private unitPos(id: string): Pos {
    return this.battle.unit(id).pos;
  }

  /** 엔진이 돌려준 일을 차례로 그린다. 끝나면 sync 가 화면을 상태에 정확히 맞춘다. enemy = 적 차례(천천히, 하나씩 설명) */
  private async playFx(list: Fx[], enemy = false): Promise<void> {
    const fast = !enemy && list.length > 30;
    const wait = (ms: number, fastMs = ms) => delay(this, enemy ? this.pace(ms) : fast ? fastMs : ms);
    // 다음 차례 계획: 움직인 적마다 그 자리에서 칠 곳을 보여 주려고 미리 꺼내 둔다
    const planned = new Map((enemy ? list.find((f): f is Extract<Fx, { t: 'plan' }> => f.t === 'plan')?.intents ?? [] : []).map((i) => [i.by, i]));
    const shownPlan = new Set<string>();
    const log: string[] = [];
    let entry: { head: string; results: string[] } | null = null;
    const closeEntry = () => {
      if (entry) log.push(entry.results.length ? `${entry.head} — ${entry.results.join(', ')}` : entry.head);
      entry = null;
    };
    const result = (text: string) => entry?.results.push(text);
    const isEnemy = (id: string) => this.battle.s.units.find((u) => u.id === id)?.side === 'enemy';
    // 앞 적의 결과를 잠깐 보여 준 뒤 다음 적으로
    const nextActor = async () => {
      if (this.focusObjs.length) await wait(320);
      closeEntry();
    };
    for (const f of list) {
      if (!this.alive) return;
      switch (f.t) {
        case 'move': {
          const v = this.unitViews.get(f.id);
          if (!v || f.path.length < 2) break;
          const foe = enemy && isEnemy(f.id);
          const name = this.battle.unit(f.id).name;
          let trail: Phaser.GameObjects.Graphics | null = null;
          if (foe) {
            this.focusOn(f.id, `${name} 이동`, 0xffb070);
            // 지나는 길을 점으로 남긴다(어디서 어디로 왔는지)
            trail = this.add.graphics().setDepth(5.5);
            for (const p of f.path.slice(1)) {
              const c = this.center(p);
              trail.fillStyle(0xffb070, 0.85).fillCircle(c.x, c.y + this.th * 0.18, Math.max(4, this.r * 0.16));
            }
            this.focusObjs.push(trail);
          }
          const start = this.center(f.path[0]);
          this.held.delete(f.id);
          v.root.setPosition(start.x, this.tokenY(f.path[0]));
          for (const p of f.path.slice(1)) {
            this.sfx('step');
            await this.tween(v.root, { x: this.center(p).x, y: this.tokenY(p) }, foe ? this.pace(170) : fast ? 50 : 85, 'Linear');
          }
          const carried = this.battle.s.units.find((u) => u.carriedBy === f.id);
          if (carried) this.syncUnit(carried, this.unitViews.get(carried.id)!);
          if (foe) {
            const next = planned.get(f.id);
            if (next) {
              shownPlan.add(f.id);
              this.focusObjs = this.focusObjs.filter((o) => o !== trail);
              this.focusOn(f.id, this.planWords(next), 0xff8a50, this.intentsHidden() ? [] : next.tiles, 0.32);
              if (trail) this.focusObjs.push(trail);
            }
            await wait(next ? 650 : 300);
          }
          break;
        }
        case 'push': {
          const v = this.unitViews.get(f.id);
          if (!v) break;
          v.root.setPosition(this.center(f.from).x, this.tokenY(f.from));
          this.sfx('whoosh');
          const steps = Math.abs(f.to.x - f.from.x) + Math.abs(f.to.y - f.from.y);
          await this.tween(v.root, { x: this.center(f.to).x, y: this.tokenY(f.to) }, 90 * steps, 'Cubic.easeOut');
          break;
        }
        case 'tow': {
          // 밧줄 던지기(T03): 물 위로 끌려온다
          const v = this.unitViews.get(f.id);
          if (!v) break;
          this.sfx('catch');
          const rope = this.add.graphics().setDepth(5.5);
          const by = this.battle.s.units.find((u) => u.skills.includes('tow') && onBoard(u));
          if (by) rope.lineStyle(3, 0xd8c08a, 0.9).lineBetween(this.center(by.pos).x, this.tokenY(by.pos), this.center(f.from).x, this.tokenY(f.from));
          v.root.setPosition(this.center(f.from).x, this.tokenY(f.from));
          const steps = Math.abs(f.to.x - f.from.x) + Math.abs(f.to.y - f.from.y);
          await this.tween(v.root, { x: this.center(f.to).x, y: this.tokenY(f.to) }, 160 * steps, 'Cubic.easeOut');
          rope.destroy();
          this.float(f.to, '끌어냈다', '#9fd68a');
          break;
        }
        case 'sweep': {
          // 도르래 갈고리(B04): 금빛 줄이 한 번에 휩쓸고 지나간다
          this.sfx('whoosh', 0.8);
          const g = this.add.graphics().setDepth(6);
          for (const p of f.tiles) g.fillStyle(0xf0c56c, 0.5).fillRect(this.ox + p.x * this.tw, this.oy + p.y * this.th + this.th * 0.35, this.tw, this.th * 0.3);
          this.shake(180, 0.006);
          this.tweens.add({ targets: g, alpha: 0, duration: 500, onComplete: () => g.destroy() });
          this.float(f.tiles[Math.floor(f.tiles.length / 2)] ?? f.tiles[0], '갈고리!', COLORS.quote, 'body');
          await wait(260);
          break;
        }
        case 'stones':
          this.sfx('thud', 1.4);
          this.drawStones();
          for (const p of f.tiles) {
            const c = this.center(p);
            burst(this, c.x, c.y, { tint: [0xc8b8a0, 0x8a7a66], count: 6, speed: 90, life: 320 });
          }
          await wait(160);
          break;
        case 'trip':
          this.sfx('thud', 1.1);
          this.drawStones();
          this.float(f.at, '돌에 걸렸다!', '#e0d4c0');
          if (enemy) result(`${this.battle.unit(f.id).name} 돌에 걸림`);
          await wait(enemy ? 380 : 120);
          break;
        case 'pushProp': {
          const img = this.propViews.get(f.prop);
          if (!img) break;
          const steps = Math.abs(f.to.x - f.from.x) + Math.abs(f.to.y - f.from.y);
          this.sfx(f.roll ? 'dig' : 'whoosh');
          const c = this.center(f.to);
          const spin = f.roll ? { angle: img.angle + (f.to.x >= f.from.x && f.to.y >= f.from.y ? 360 : -360) * Math.min(2, steps / 2) } : {};
          await this.tween(img, { x: c.x, y: c.y, ...spin }, (f.roll ? 110 : 90) * steps, 'Cubic.easeOut');
          img.setAngle(0);
          break;
        }
        case 'throw': {
          const img = this.propViews.get(f.prop);
          if (!img) break;
          this.sfx('glove');
          const a = this.center(f.from);
          const b = this.center(f.to);
          const t = { k: 0 };
          await new Promise<void>((resolve) =>
            this.tweens.add({
              targets: t,
              k: 1,
              duration: 320,
              ease: 'Sine.easeIn',
              onUpdate: () => img.setPosition(a.x + (b.x - a.x) * t.k, a.y + (b.y - a.y) * t.k - Math.sin(t.k * Math.PI) * 70),
              onComplete: () => resolve(),
            }),
          );
          this.sfx('thud');
          this.shake(90, 0.004);
          this.dust(b.x, b.y);
          break;
        }
        case 'place': {
          const img = this.propViews.get(f.prop);
          if (!img) break;
          const c = this.center(f.to);
          await this.tween(img, { x: c.x, y: c.y }, 170);
          break;
        }
        case 'bump': {
          this.sfx('thud');
          this.shake(80, 0.004);
          const c = this.center(f.at);
          this.dust(c.x, c.y);
          break;
        }
        case 'hit': {
          const v = this.unitViews.get(f.id);
          const u = this.battle.unit(f.id);
          this.sfx(f.crit ? 'crit' : 'hit');
          const text = f.crit ? `강타! -${f.dmg}` : `-${f.dmg}`;
          const color = u.side === 'ally' ? '#ff8a7a' : '#ffe08a';
          const at = v ? { x: v.root.x, y: v.root.y } : this.center(u.pos);
          const sparks = u.side === 'ally' ? [0xff6a5a, 0xff9a80] : [0xffd27a, 0xff9a52, 0xfff0c0];
          burst(this, at.x, at.y, { tint: sparks, count: f.crit ? 26 : 12, speed: f.crit ? 230 : 140, life: f.crit ? 520 : 380 });
          if (v) {
            v.token.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
            this.time.delayedCall(70, () => v.token.clearTint().setTintMode(Phaser.TintModes.MULTIPLY));
            this.floatXY(v.root.x, v.root.y - this.r, text, color, f.crit ? 'body' : 'small');
          } else this.float(u.pos, text, color, f.crit ? 'body' : 'small');
          this.shake(f.crit ? 140 : 70, f.crit ? 0.008 : 0.004);
          if (f.crit && fxOn()) {
            // 강타: 잠깐 멈췄다 가는 손맛 + 하얀 고리
            const ring = this.add.circle(at.x, at.y, this.r * 0.8, 0xffffff, 0).setStrokeStyle(4, 0xfff4d8).setDepth(14);
            this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
            this.cameras.main.flash(70, 255, 236, 200);
            this.boardCam?.flash(70, 255, 236, 200);
            await delay(this, 70);
          }
          if (enemy) result(`${u.name} -${f.dmg}${f.crit ? '(강타)' : ''}`);
          await wait(enemy ? 320 : 90, 40);
          break;
        }
        case 'hitProp':
          break;
        case 'breakProp': {
          const img = this.propViews.get(f.prop);
          if (img) {
            this.propViews.delete(f.prop);
            this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.6, angle: 25, duration: 260, onComplete: () => img.destroy() });
          }
          break;
        }
        case 'miss':
          this.sfx('miss');
          this.float(this.unitPos(f.id), '빗나감', '#cfd8e0');
          if (enemy) result(`${this.battle.unit(f.id).name} 빗나감`);
          await wait(enemy ? 320 : 120);
          break;
        case 'down': {
          const v = this.unitViews.get(f.id);
          this.sfx('thud', 0.8);
          this.shake(100, 0.004);
          if (v) await this.tween(v.token, { angle: 80 }, 150, 'Back.easeOut');
          this.float(this.unitPos(f.id), '넘어짐', '#ffd27a');
          if (enemy) result(`${this.battle.unit(f.id).name} 넘어짐`);
          break;
        }
        case 'standup': {
          const v = this.unitViews.get(f.id);
          if (v) this.tweens.add({ targets: v.token, angle: 0, duration: 200 });
          break;
        }
        case 'bind':
          this.sfx('crest', 0.7);
          this.float(this.unitPos(f.id), '묶임', '#b9dcd2');
          await delay(this, 120);
          break;
        case 'root': {
          this.sfx('dig', 0.8);
          const ally = this.battle.s.units.find((u) => u.id === f.id)?.side === 'ally';
          this.float(this.unitPos(f.id), ally ? '멈칫' : '뿌리', '#c9b07a');
          await delay(this, 100);
          break;
        }
        case 'blind':
          this.sfx('whoosh', 1.4);
          this.float(this.unitPos(f.id), '그림자 새', '#b0b4f0');
          await delay(this, 100);
          break;
        case 'fall': {
          const v = this.unitViews.get(f.id);
          this.sfx('splash');
          if (v) await this.tween(v.root, { scale: 0.2, alpha: 0 }, 320, 'Cubic.easeIn');
          this.float(f.at, '풍덩!', '#9fd0ff', 'body');
          break;
        }
        case 'sink': {
          const img = this.propViews.get(f.prop);
          this.sfx('splash', 1.3);
          if (img) {
            this.propViews.delete(f.prop);
            await this.tween(img, { scale: img.scale * 0.3, alpha: 0 }, 260);
            img.destroy();
          }
          break;
        }
        case 'bridge': {
          const img = this.propViews.get(f.prop);
          this.sfx('thud', 1.2);
          if (img) {
            this.propViews.delete(f.prop);
            img.destroy();
          }
          this.drawBoard();
          this.float(f.at, '다리!', '#f0d9a8');
          break;
        }
        case 'chain': {
          this.sfx('chain', 1 + (f.n - 2) * 0.25);
          const t = this.ui(addText(this, AREA.x + AREA.w / 2, AREA.y + 40, `연쇄 ×${f.n}`, { size: 'title', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 }).setDepth(14));
          t.setScale(0.6);
          this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
          this.tweens.add({ targets: t, alpha: 0, delay: 600, duration: 400, onComplete: () => t.destroy() });
          this.shake(120, 0.006);
          await delay(this, 140);
          break;
        }
        case 'crest': {
          this.sfx('crest');
          this.shake(100, 0.003);
          const v = this.unitViews.get(f.id);
          if (v) {
            const ring = this.add.circle(v.root.x, v.root.y, this.r, 0xf0c56c, 0).setStrokeStyle(5, 0xf0c56c).setDepth(13);
            this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 520, onComplete: () => ring.destroy() });
            burst(this, v.root.x, v.root.y, { tint: [0xf0c56c, 0xffe8a8], count: 16, speed: 120, life: 560, scale: 1.1 });
            if (this.textures.exists('ui.glove_crest') && fxOn()) {
              // 장갑 손등 문양(그림이 오면): 말 위로 떠올랐다 사라진다
              const crest = this.add.image(v.root.x, v.root.y - this.r, 'ui.glove_crest').setDepth(14).setBlendMode(Phaser.BlendModes.ADD);
              crest.setScale((this.r * 1.6) / crest.width).setAlpha(0);
              this.tweens.add({ targets: crest, alpha: 0.95, y: crest.y - 14, duration: 180 });
              this.tweens.add({ targets: crest, alpha: 0, scale: crest.scale * 1.5, delay: 360, duration: 360, onComplete: () => crest.destroy() });
            }
          }
          this.float(this.unitPos(f.id), '문양의 떨림!', COLORS.quote, 'body');
          await delay(this, 260);
          break;
        }
        case 'gone': {
          const v = this.unitViews.get(f.id);
          const u = this.battle.unit(f.id);
          const word =
            f.why === 'retreat' ? '물러남' : f.why === 'escaped' ? (u.side === 'enemy' ? '' : '탈출!') : f.why === 'fell' || f.why === 'rest' ? '' : '쓰러짐';
          if (word) this.float(u.pos, word, f.why === 'ko' ? '#ff8a7a' : '#9fd68a', 'body');
          if (enemy && f.why === 'ko') result(`${u.name} 쓰러짐`);
          if (v && f.why === 'ko') this.dust(v.root.x, v.root.y, 18);
          if (v && f.why !== 'fell') await this.tween(v.root, { alpha: 0, y: v.root.y - 20 }, 360);
          if (v) v.root.setVisible(false).setAlpha(1);
          break;
        }
        case 'flee':
          this.sfx('whoosh', 1.2);
          this.float(this.unitPos(f.id), '달아난다!', '#9fd68a', 'body');
          this.sync();
          await delay(this, fast ? 60 : 200);
          break;
        case 'token':
          this.sfx('pickup', 0.9);
          this.floatXY(RIGHT.x + RIGHT.w / 2, RIGHT.y + 150, `전공 증표 ${f.total}`, '#f0d080', 'body', true);
          break;
        case 'reinforce':
          this.sfx('warn');
          this.sync();
          await this.banner(`증원 ${f.ids.length}`, '#ffb0a0');
          break;
        case 'summon': {
          this.sfx('whoosh', 0.8);
          this.sync();
          const v = this.unitViews.get(f.id);
          if (v) {
            const c = this.center(this.battle.unit(f.id).pos);
            this.dust(c.x, c.y, 14);
            v.root.setAlpha(0);
            await this.tween(v.root, { alpha: 1 }, fast ? 120 : 320);
          }
          this.float(this.unitPos(f.id), '소환', '#d8b8ff', 'body');
          break;
        }
        case 'veil':
          this.sfx('crest', 1.3);
          this.float(f.at, f.magic ? '장막이 삼켰다 · 마력 +1' : '장막에 튕김', '#d8b8ff', 'body');
          if (enemy) result(`${this.battle.unit(f.id).name}의 공격이 장막에 튕김`);
          await delay(this, fast ? 60 : 180);
          break;
        case 'heal':
          this.sfx('pickup', 0.8);
          this.float(this.unitPos(f.id), `+${f.amount}`, '#9fd68a');
          break;
        case 'pickup': {
          this.sfx('pickup');
          const img = this.itemViews.get(posKey(f.at));
          if (img) {
            this.itemViews.delete(posKey(f.at));
            this.tweens.killTweensOf(img);
            this.tweens.add({ targets: img, y: img.y - 30, alpha: 0, duration: 300, onComplete: () => img.destroy() });
          }
          this.float(f.at, `${ITEMS[f.item].name}을 주웠다`, '#ffe08a');
          break;
        }
        case 'spawn':
          this.sfx('pickup', 1.3);
          this.sync();
          this.float(f.at, `손에 닿는 것: ${ITEMS[f.item].name}`, '#ffe08a');
          await delay(this, 200);
          break;
        case 'carry':
        case 'drop':
          this.sfx('step', 0.7);
          this.sync();
          await delay(this, 150);
          break;
        case 'attack': {
          const v = this.unitViews.get(f.id);
          const first = f.intent.tiles[0];
          if (!v || !first) break;
          if (enemy) {
            await nextActor();
            const words = this.intentWords(f.intent);
            this.focusOn(f.id, words, 0xff5030, f.intent.tiles, 0.5);
            entry = { head: words, results: [] };
            // 칠 칸을 먼저 보여 주고 친다
            await wait(480);
          }
          const c = this.center(first);
          const dx = (c.x - v.root.x) * 0.3;
          const dy = (c.y - v.root.y) * 0.3;
          this.sfx('whoosh', 0.8);
          if (!enemy) {
            const g = this.add.graphics().setDepth(6);
            for (const p of f.intent.tiles) {
              g.fillStyle(0xff5030, 0.5).fillRect(this.ox + p.x * this.tw + 2, this.oy + p.y * this.th + 2, this.tw - 4, this.th - 4);
            }
            this.tweens.add({ targets: g, alpha: 0, duration: 380, onComplete: () => g.destroy() });
          }
          await this.tween(v.root, { x: v.root.x + dx, y: v.root.y + dy }, enemy ? this.pace(170) : 110, 'Cubic.easeIn');
          await this.tween(v.root, { x: v.root.x - dx, y: v.root.y - dy }, enemy ? this.pace(210) : 140);
          break;
        }
        case 'cancel': {
          const name = this.battle.unit(f.id).name;
          if (enemy && isEnemy(f.id)) {
            await nextActor();
            this.focusOn(f.id, `${name}: ${f.why}`, 0xa8a8a8);
            log.push(`${name}: ${f.why}`);
          }
          this.float(this.unitPos(f.id), f.why, '#ffd27a');
          await wait(enemy ? 650 : 180, 80);
          break;
        }
        case 'event': {
          const hitWord =
            f.event.kind === 'flood' ? '물이 차올랐다!' : (this.battle.map.events?.words?.hit ?? (f.event.kind === 'collapse' ? '지붕이 무너졌다!' : '불길!'));
          if (enemy) {
            await nextActor();
            this.clearFocus();
            log.push(`판 사건: ${hitWord}`);
          }
          this.sfx(f.event.kind === 'collapse' ? 'thud' : f.event.kind === 'flood' ? 'splash' : 'whoosh', 0.6);
          this.shake(220, f.event.kind === 'flood' ? 0.003 : 0.008);
          const g = this.add.graphics().setDepth(6);
          for (const p of f.event.tiles) {
            g.fillStyle(f.event.kind === 'fire' ? 0xff7a20 : f.event.kind === 'flood' ? 0x5aa8e0 : 0x8a7a66, 0.7).fillRect(this.ox + p.x * this.tw, this.oy + p.y * this.th, this.tw, this.th);
          }
          this.tweens.add({ targets: g, alpha: 0, duration: 600, onComplete: () => g.destroy() });
          this.float(f.event.tiles[0], hitWord, f.event.kind === 'flood' ? '#9fd0ff' : '#ffc070', 'body');
          if (f.event.kind === 'flood') this.drawBoard();
          await wait(enemy ? 600 : 260);
          break;
        }
        case 'warn':
          this.sfx('warn');
          this.float(
            f.event.tiles[0],
            f.event.kind === 'flood' ? '물이 차오른다(파란 칸)' : (this.battle.map.events?.words?.warn ?? (f.event.kind === 'collapse' ? '지붕이 흔들린다' : '불길이 번질 것 같다')),
            f.event.kind === 'flood' ? '#9fd0ff' : '#ffc070',
          );
          break;
        case 'morale':
          break;
        case 'ult': {
          await this.cutIn(f.name ?? '헤라클레스의 일손', `portrait.${this.battle.unit(f.id).token}.base`);
          this.sfx('ult');
          this.shake(300, 0.012);
          for (const p of f.tiles.slice(0, 16)) {
            const c = this.center(p);
            burst(this, c.x, c.y, { tint: [0xf0c56c, 0xffe8a8, 0xffffff], count: 8, speed: 160, life: 500 });
          }
          break;
        }
        case 'shout':
          this.sfx('catch');
          this.float(this.unitPos(f.id), '흘려요!', COLORS.quote, 'body');
          await delay(this, 220);
          break;
        case 'spawnProp':
          this.sfx('dig', 1.2);
          this.sync();
          break;
        case 'text':
          this.float(f.at, f.text, f.color ?? '#e8dcc8');
          if (enemy) await wait(320);
          break;
        case 'plan':
          if (enemy) {
            await nextActor();
            // 움직이지 않고 그 자리에서 노리는 적도 하나씩 보여 준다
            for (const i of f.intents) {
              if (shownPlan.has(i.by)) continue;
              const u = this.battle.s.units.find((x) => x.id === i.by);
              if (!u || u.gone) continue;
              this.focusOn(i.by, this.planWords(i), 0xff8a50, this.intentsHidden() ? [] : i.tiles, 0.32);
              await wait(550);
            }
            this.clearFocus();
            this.holdDanger = false;
          }
          this.drawDanger();
          this.drawOverlay();
          break;
        case 'round':
          if (enemy) {
            await nextActor();
            this.clearFocus();
            // 이번 차례의 공격은 끝났다: 지난 예고를 지운다
            this.gDanger.clear();
          }
          this.sync();
          await this.banner(`${f.round}턴`, COLORS.text);
          break;
      }
    }
    if (enemy) {
      closeEntry();
      if (log.length) this.lastEnemyLog = log;
    }
  }

  private banner(text: string, color: string): Promise<void> {
    return new Promise((resolve) => {
      const t = this.ui(addText(this, AREA.x + AREA.w / 2, AREA.y + AREA.h / 2, text, { size: 'title', bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(15));
      const bg = this.ui(this.add.rectangle(t.x, t.y, AREA.w + 40, 110, 0x000000, 0.55).setDepth(14));
      t.setAlpha(0);
      bg.setAlpha(0);
      this.tweens.add({ targets: [t, bg], alpha: 1, duration: 180 });
      this.time.delayedCall(700, () => {
        this.tweens.add({ targets: [t, bg], alpha: 0, duration: 220, onComplete: () => (t.destroy(), bg.destroy(), resolve()) });
      });
    });
  }

  /** 필살기 컷인: 초상화가 미끄러져 들어오고 이름이 크게 뜬다 */
  private cutIn(name: string, portrait: string): Promise<void> {
    return new Promise((resolve) => {
      const root = this.add.container(0, 0).setDepth(30);
      root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0));
      root.add(this.add.rectangle(0, H / 2 - 90, W, 180, 0x2a1a08, 0.92).setOrigin(0).setStrokeStyle(3, COLORS.majorHex));
      const key = this.textures.exists(portrait) ? portrait : null;
      if (key) {
        const img = this.add.image(-200, H / 2 + 60, key).setOrigin(0.5, 0.5);
        img.setScale(420 / img.height);
        root.add(img);
        this.tweens.add({ targets: img, x: 300, duration: 260, ease: 'Cubic.easeOut' });
      }
      const t = addText(this, W + 200, H / 2, name, { size: 'title', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 });
      root.add(t);
      this.tweens.add({ targets: t, x: W / 2 + 160, duration: 300, delay: 120, ease: 'Cubic.easeOut' });
      playSfx('glove');
      this.time.delayedCall(fxOn() ? 1000 : 500, () => {
        this.tweens.add({ targets: root, alpha: 0, duration: 200, onComplete: () => (root.destroy(), resolve()) });
      });
    });
  }

  // ───────── 끝 ─────────

  private showResult(): void {
    const s = this.battle.s;
    const r = s.result!;
    this.mode = 'done';
    this.selected = null;
    this.refreshPanels();
    if (r.win) {
      recordBattle(this.launch.id, r.code, r.stars, this.launch.from === 'story' ? (this.launch.extra ?? {}) : undefined);
      playSfx('win');
      playBgm(null);
      announceAchievements(this);
    } else {
      this.launch.losses = (this.launch.losses ?? 0) + 1;
      playSfx('lose');
    }
    const root = this.add.container(0, 0).setDepth(40).setAlpha(0);
    this.setBoardInput(false);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 760, 470, { alpha: 0.97, stroke: r.win ? COLORS.majorHex : 0xa04a3a, strokeWidth: 3, tint: r.win ? 0xffe2a8 : 0xf0a090 }));
    root.add(addText(this, W / 2, H / 2 - 190, r.win ? '승리' : '패배', { size: 'small', color: r.win ? COLORS.accent : COLORS.bad, bold: true, originX: 0.5 }));
    root.add(addText(this, W / 2, H / 2 - 150, r.title, { size: 'heading', bold: true, color: r.win ? COLORS.quote : COLORS.text, originX: 0.5 }));
    root.add(addText(this, W / 2, H / 2 - 92, r.text, { size: 'small', color: COLORS.silver, originX: 0.5, wrap: 660, align: 'center', lineSpacing: 6 }));
    const stars = r.win && r.stars ? r.stars : 0;
    if (stars) {
      // 별(설계서 16.6): 이기기 + 도전 과제 둘
      root.add(addText(this, W / 2 - 220, H / 2 + 4, starText(stars), { px: 46, bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 }));
      const lines = ['✓ 이기기', ...(r.checks ?? []).map((c) => `${c.ok ? '✓' : '·'} ${c.text}`)];
      root.add(addText(this, W / 2 - 220, H / 2 + 36, lines.join('\n'), { size: 'tiny', color: COLORS.silver, originX: 0.5, align: 'center', lineSpacing: 4 }));
    }
    const stats =
      s.kind === 'tutorial'
        ? `${s.round}턴`
        : `${s.round}턴 · 최고 연쇄 ${Math.max(1, s.stats.maxChain)} · 넘어뜨림 ${s.stats.knockdowns} · 아군 피해 ${s.stats.allyDamage}${s.lethal ? `\n전공 증표 ${s.tokens} · 보내 줌 ${s.stats.spared} · 쫓아 벰 ${s.stats.cutFleeing}` : ''}`;
    root.add(addText(this, W / 2 + (stars ? 110 : 0), H / 2 + 14, stats, { size: 'small', color: COLORS.text, originX: 0.5, originY: 0.5, align: 'center', lineSpacing: 6, wrap: stars ? 380 : 660 }));
    const buttons: Array<[string, () => void, boolean]> = [];
    if (r.win) {
      buttons.push(['계속', () => this.leave({ id: this.launch.id, code: r.code, stars: r.stars }), true]);
      if (offStory(this.launch.from)) buttons.push(['다시 하기', () => this.restart(), false]);
    } else {
      buttons.push(['처음부터 다시', () => this.restart(), true]);
      if ((this.launch.losses ?? 0) >= 2 && s.difficulty !== 'story') {
        buttons.push([
          '「이야기」 난이도로 다시',
          () => {
            setOptions({ difficulty: 'story' });
            this.restart();
          },
          false,
        ]);
      }
      if (offStory(this.launch.from)) buttons.push(['그만두기', () => this.leave(null), false]);
    }
    buttons.forEach(([label, tap, hi], i) => {
      const x = W / 2 + (i - (buttons.length - 1) / 2) * 250;
      root.add(addButton(this, x, H / 2 + 160, label, tap, { width: 230, height: 64, highlight: hi, size: label.length > 8 ? 'tiny' : 'small' }));
    });
    this.tweens.add({ targets: root, alpha: 1, duration: 400 });
  }

  private restart(): void {
    this.scene.restart({ ...this.launch });
  }

  private leave(outcome: BattleOutcome | null): void {
    if (!this.alive) return;
    this.alive = false;
    this.boardCam?.fadeOut(300, 0, 0, 0);
    this.topCam?.fadeOut(300, 0, 0, 0);
    returnToStory(this, this.launch.from, outcome);
  }

  private openMenu(): void {
    if (this.mode === 'busy' || this.mode === 'done') return;
    const prev = this.mode;
    this.mode = 'busy';
    this.setBoardInput(false);
    const root = this.add.container(0, 0).setDepth(30);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 520, 520, { alpha: 0.97 }));
    root.add(addText(this, W / 2, H / 2 - 226, this.battle.map.name, { size: 'body', bold: true, color: COLORS.accent, originX: 0.5 }));
    const close = () => {
      root.destroy();
      this.mode = prev;
      this.setBoardInput(true);
      this.sync();
    };
    const items: Array<[string, () => void]> = [
      ['도움말', () => (root.destroy(), this.openHelp(prev))],
      [
        '설정',
        () =>
          void openSettings(this).then(() => {
            const d = getOptions().difficulty;
            if (d !== this.battle.s.difficulty) {
              this.battle.s.difficulty = d;
              showToast(this, `난이도 「${DIFFICULTY_NAMES[d]}」 — 운과 되돌리기는 지금부터, 적의 피해는 다음 예고부터`);
            }
            close();
          }),
      ],
      ['처음부터 다시', () => this.restart()],
      [
        this.launch.from === 'replay' ? '그만두기' : this.launch.from === 'practice' ? '연습 그만두기' : '타이틀로(전투 전부터 이어짐)',
        () => (offStory(this.launch.from) ? this.leave(null) : this.toTitle()),
      ],
      ['닫기', close],
    ];
    items.forEach(([label, onTap], i) =>
      root.add(addButton(this, W / 2, H / 2 - 150 + i * 80, label, onTap, { width: 380, height: 62, size: label.length > 10 ? 'tiny' : 'small', highlight: i === items.length - 1 })),
    );
  }

  private toTitle(): void {
    this.alive = false;
    this.scene.stop('Story');
    this.scene.start('Title');
  }

  private openHelp(prev: Mode): void {
    this.setBoardInput(false);
    const root = this.add.container(0, 0).setDepth(30);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.85).setOrigin(0).setInteractive());
    root.add(addText(this, 60, 40, '도움말 — 격자 전투', { size: 'heading', bold: true, color: COLORS.accent }));
    const text = [
      '• 아군 말을 탭 → 파란 칸을 탭해 이동(최대 3칸) → 아래에서 기술 → 노란 칸에서 대상 → 미리보기 → 「확정」.',
      '• 한 사람은 한 턴에 「이동 + 행동 하나」. 모두 끝나면 「턴 끝」. 그때 적이 예고대로 움직인다.',
      '• 붉은 칸 = 적이 이번 턴 끝에 칠 곳(숫자 = 피해). 그 칸에 서 있으면 누구든 맞는다 — 적끼리도.',
      '• 적을 밀어 벽·사물·다른 적에 부딪히게 하면 넘어지고, 넘어진 적의 공격은 취소된다. 적을 적에게 밀면 연쇄.',
      '• 물·구덩이로 밀어낸 적은 빠져서 물러난다. 나무판·통나무를 물에 던지면 다리가 된다.',
      '• 운: 장갑 기술은 가끔 「문양의 떨림」으로 세진다. 강타·빗나감도 있다. 미리보기는 운을 뺀 결과다.',
      '• 손에 닿는 것: 판에 나타난 도구 칸에 서면 줍고, 한 번 쓸 수 있다. 주황 칸 = 이번 턴 끝의 판 사건.',
      '• 되돌리기: 마지막 한 사람의 이동·행동을 무른다(보통은 턴마다 1번). 되돌려도 같은 행동의 운은 같다.',
      '• 돌파전에서는 맞히고 넘어뜨리고 연쇄할수록 기세가 찬다. 가득 차면 필살기.',
      '• 말이나 칸을 길게 누르면 정보가 나온다.',
    ].join('\n');
    root.add(addText(this, 60, 110, text, { size: 'small', wrap: W - 140, lineSpacing: 12 }));
    root.add(
      addButton(this, W - 150, H - 60, '닫기', () => {
        root.destroy();
        this.mode = prev;
        this.setBoardInput(true);
        this.sync();
      }, { width: 200, height: 60, highlight: true, sfx: 'ui.back' }),
    );
  }

  private shutdown(): void {
    this.alive = false;
    this.pressTimer?.remove();
    this.endPulse?.stop();
  }
}

import * as Phaser from 'phaser';
import { hasAsset, loadAssets } from '../assets';
import { isBgmKey, playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { Defense, DEF } from '../defense/engine';
import { DEFENSES } from '../defense/maps';
import { FOES, MATERIALS, type AbilityId, type Ally, type Barricade, type DefFx, type Foe, type Material, type Pt } from '../defense/types';
import { recordBattle } from '../game/bookshelf';
import { DIFFICULTY_NAMES, fxOn, getOptions, setOptions } from '../options';
import { addButton } from '../ui/button';
import { burst } from '../ui/ambience';
import { josa } from '../ui/josa';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { PROP_ART, propPlaceholder, tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import type { BattleOutcome } from './BattleScene';
import { resultPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
/** 판(1000×560)을 화면에 놓는 자리 */
const BX = 140;
const BY = 112;
const BAR_Y = 722;

export interface DefenseLaunch {
  id: string;
  extra?: Record<string, number>;
  from: SubFrom;
  losses?: number;
}

type Pick = { kind: 'material'; uid: number } | { kind: 'ditch' } | { kind: 'ult' } | { kind: 'barrier' } | { kind: 'crush' } | { kind: 'collapse' } | null;

const ABILITY_NAMES: Record<AbilityId, string> = {
  ditch: '도랑 파기',
  ult: '헤라클레스의 일손',
  barrier: '결계',
  crush: '중력 짓누르기',
  collapse: '중력 붕괴',
  bait: '린덴차인을 미끼로',
};

/**
 * 실시간 디펜스전 화면(설계서 6.12). 엔진(Defense)을 매 프레임 흘리고, 탭으로 주인공의 손을 쓴다.
 * D01(차일): 재료를 탭 → 길의 자리(점선 고리)를 탭하면 막이, 통나무·바퀴는 「굴리기」. 「도랑 파기」·「헤라클레스의 일손」은 단추 → 길.
 * D02(마왕): 「결계」는 단추 → 길의 고리, 「중력 짓누르기」·「중력 붕괴」는 단추 → 판의 아무 곳, 「미끼로」는 단추 → 확인.
 * 일시정지 중에도 명령할 수 있다.
 */
export class DefenseScene extends Phaser.Scene {
  private launch!: DefenseLaunch;
  private d!: Defense;
  private paused = false;
  private speed = 1;
  private pick: Pick = null;
  private alive = false;
  private ended = false;
  private foeViews = new Map<number, Phaser.GameObjects.Container>();
  private wallViews = new Map<number, Phaser.GameObjects.Container>();
  private matViews = new Map<number, Phaser.GameObjects.Container>();
  private allyViews = new Map<string, Phaser.GameObjects.Container>();
  private hero!: Phaser.GameObjects.Container;
  private heroRing!: Phaser.GameObjects.Arc;
  private overlay!: Phaser.GameObjects.Graphics;
  private targets!: Phaser.GameObjects.Container;
  private hud!: Phaser.GameObjects.Container;
  private bar!: Phaser.GameObjects.Container;
  private hudTimer = 0;
  /** 우두머리가 꺾인 자리(검이 부러지는 연출) */
  private bossAt: Pt | null = null;

  constructor() {
    super('Defense');
  }

  create(data: DefenseLaunch): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor('#000000');
    this.launch = { ...data, losses: data.losses ?? 0 };
    this.alive = true;
    this.ended = false;
    this.paused = false;
    this.speed = 1;
    this.pick = null;
    this.foeViews = new Map();
    this.wallViews = new Map();
    this.matViews = new Map();
    this.allyViews = new Map();
    this.bossAt = null;
    const map = DEFENSES[data.id];
    if (!map) {
      showToast(this, `모르는 디펜스전: ${data.id}`);
      this.time.delayedCall(800, () => returnToStory(this, data.from, null));
      return;
    }
    this.d = new Defense(map, { difficulty: getOptions().difficulty, seed: (Math.random() * 0x7fffffff) >>> 0, extra: data.extra });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (this.alive = false));
    const kinds = new Set(map.waves.flatMap((w) => w.foes));
    const keys = [
      map.backdrop,
      `token.${map.hero.token}`,
      ...this.d.allies.map((a) => `token.${a.token}`),
      ...[...kinds].map((k) => `token.${FOES[k].token}`),
      'prop.cart',
      'prop.log',
      'prop.wheel',
    ];
    void loadAssets(this, keys).then(() => {
      if (!this.alive) return;
      this.build();
    });
  }

  private P(p: Pt): Pt {
    return { x: BX + p.x, y: BY + p.y };
  }

  /** 말 그림. 그림이 없으면 placeholder(같은 그림을 쓰는 다른 종류는 이름으로 나눈다) */
  private token(key: string, fallback: { name: string; color: string; tag?: string }, r: number): Phaser.GameObjects.Image {
    const k = `token.${key}`;
    const tex = hasAsset(k) && this.textures.exists(k) ? k : tokenPlaceholder(this, { token: fallback.tag ? `${key}.${fallback.tag}` : key, ...fallback });
    return this.add.image(0, 0, tex).setDisplaySize(r * 2, r * 2);
  }

  private heroHome(): Pt {
    const h = this.d.map.heroAttack?.at;
    return h ? this.P(h) : { x: this.P(this.d.map.goal.at).x + 70, y: this.P(this.d.map.goal.at).y };
  }

  private build(): void {
    const map = this.d.map;
    const back = this.textures.exists(map.backdrop) ? map.backdrop : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0705, 0.78).setOrigin(0);

    // 판: 어두운 땅 + 불빛 + 건물 덩어리 + 길
    const g = this.add.graphics();
    g.fillStyle(0x1d1611, 0.95).fillRect(BX, BY, 1000, 560);
    const glow = this.add.graphics();
    for (const p of map.glow) glow.fillStyle(0xd2582a, 0.16).fillCircle(BX + p.x, BY + p.y, 200);
    if (fxOn()) this.tweens.add({ targets: glow, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 });
    g.fillStyle(0x2c221b, 1);
    for (const [x, y, w, h] of map.scenery) {
      g.fillRect(BX + x, BY + y, w, h);
      g.lineStyle(2, 0x3c2e23, 1).strokeRect(BX + x, BY + y, w, h);
    }
    for (const lane of map.lanes) {
      const pts = lane.points.map((p) => this.P(p));
      g.lineStyle(64, 0x4a3828, 1);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
      g.lineStyle(2, 0x6a5038, 0.6).strokePoints(pts.map((q) => new Phaser.Math.Vector2(q.x, q.y)));
      const ent = pts[0];
      addText(this, ent.x - 14, ent.y - 44, lane.name, { size: 'tiny', color: '#ffb080', originX: 1 });
    }
    const goal = this.P(map.goal.at);
    g.fillStyle(0x2f5a3a, 0.9).fillCircle(goal.x, goal.y, 46);
    g.lineStyle(3, 0x9fd68a, 1).strokeCircle(goal.x, goal.y, 46);
    addText(this, goal.x, goal.y + 54, map.goal.name, { size: 'tiny', color: COLORS.good, originX: 0.5 });
    addText(this, goal.x, goal.y, map.goal.label, { size: 'small', bold: true, color: '#e9ffe0', originX: 0.5, originY: 0.5 });

    this.overlay = this.add.graphics().setDepth(3);
    for (const a of this.d.allies) {
      const p = a.id === 'hero' ? this.heroHome() : this.P(a.at);
      this.add.circle(p.x, p.y, a.range, a.id === 'hero' ? 0xb17ad1 : 0x8ec8ea, 0.05).setStrokeStyle(1, a.id === 'hero' ? 0xb17ad1 : 0x8ec8ea, 0.25).setDepth(2);
      if (a.id === 'hero') continue;
      const c = this.add.container(p.x, p.y, [
        this.add.ellipse(0, 22, 50, 14, 0x000000, 0.4),
        this.token(a.token, { name: a.name, color: a.color }, 24),
        this.add.circle(0, 0, 25).setStrokeStyle(3, a.block ? 0xf0c56c : 0x8ec8ea),
      ]).setDepth(6);
      this.allyViews.set(a.id, c);
    }
    const home = this.heroHome();
    this.heroRing = this.add.circle(0, 0, 29).setStrokeStyle(4, 0xf0c56c);
    this.hero = this.add.container(home.x, home.y, [
      this.add.ellipse(0, 26, 60, 16, 0x000000, 0.45),
      this.token(map.hero.token, { name: map.hero.name, color: map.hero.color }, 28),
      this.heroRing,
    ]).setDepth(7);
    this.targets = this.add.container(0, 0).setDepth(8);
    this.hud = this.add.container(0, 0).setDepth(10);
    this.bar = this.add.container(0, 0).setDepth(10);

    const zone = this.add.zone(BX, BY, 1000, 560).setOrigin(0).setInteractive().setDepth(1);
    zone.on('pointerup', (p: Phaser.Input.Pointer) => this.onBoardTap({ x: p.worldX - BX, y: p.worldY - BY }));

    playBgm(isBgmKey(map.bgm) ? map.bgm : 'tension');
    this.syncMaterials();
    this.syncWalls();
    this.drawHud();
    this.drawBar();
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.showIntro();
  }

  private showIntro(): void {
    this.paused = true;
    const map = this.d.map;
    const root = this.add.container(0, 0).setDepth(50);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
    root.add(this.add.rectangle(W / 2, H / 2, 900, 460, COLORS.panel, 0.96).setStrokeStyle(2, COLORS.accentHex));
    root.add(addText(this, W / 2, H / 2 - 196, `디펜스전 「${map.name}」`, { size: 'heading', bold: true, color: COLORS.accent, originX: 0.5 }));
    const how = [map.objective, '', ...map.how];
    if (this.d.canBait()) how.push('• 「린덴차인을 미끼로」: 물결이 크게 늦어진다. 대신 그들은 돌아오지 못한다.');
    if (this.d.allies.some((a) => a.block)) how.push('• 린덴차인 부부가 맨 앞 길을 막고 섰다(금빛 테두리).');
    root.add(addText(this, W / 2 - 410, H / 2 - 140, how.join('\n'), { size: 'small', wrap: 820, lineSpacing: 7 }));
    root.add(
      addButton(this, W / 2, H / 2 + 180, '시작', () => {
        root.destroy();
        this.paused = false;
        this.drawBar();
      }, { width: 260, height: 64, size: 'body', highlight: true }),
    );
  }

  // ───────── 흐름 ─────────

  update(_t: number, delta: number): void {
    if (!this.d || !this.hero || this.ended) return;
    if (!this.paused) {
      const dt = Math.min(0.1, delta / 1000) * this.speed;
      const fx = this.d.step(dt);
      this.react(fx);
    }
    this.syncFoes();
    this.syncWalls();
    this.heroRing.setStrokeStyle(4, this.d.busy ? 0xffe070 : 0xf0c56c);
    this.hudTimer -= delta;
    if (this.hudTimer <= 0) {
      this.hudTimer = 200;
      this.drawHud();
      this.drawBar();
    }
    if (this.d.done && !this.ended) {
      this.ended = true;
      void this.finish();
    }
  }

  private react(fx: DefFx[]): void {
    for (const f of fx) {
      switch (f.t) {
        case 'wave': {
          const lane = this.d.map.lanes.find((l) => l.id === f.lane)!;
          this.banner(f.boss ? `${lane.name}에서 — 발렌 용사가 나타났다` : `물결 — ${lane.name}에서 ${f.count}명`, f.boss ? COLORS.quote : '#ffb080');
          playSfx(f.boss ? 'bell.alarm' : 'warn');
          if (getOptions().difficulty === 'story') {
            this.paused = true;
            this.drawBar();
            showToast(this, '「이야기」 난이도: 물결마다 잠깐 멈춘다. 준비가 되면 「계속」.');
          }
          break;
        }
        case 'hit': {
          const v = this.foeViews.get(f.uid);
          if (v) {
            const color = f.by === 'magic' ? '#d7b0ff' : f.by === 'ally' ? '#ffe08a' : '#ffd27a';
            this.floatAt(v.x, v.y - 30, f.crit ? `강타 -${f.dmg}` : `-${f.dmg}`, color);
            this.tweens.add({ targets: v, scale: 1.15, duration: 60, yoyo: true });
            const tint = f.by === 'magic' ? [0xd7b0ff, 0x9a6ad8] : [0xffd27a, 0xff9a52];
            burst(this, v.x, v.y, { tint, count: f.crit ? 16 : 6, speed: f.crit ? 160 : 100, life: 320, depth: 12 });
          }
          playSfx('hit', { volume: 0.6 });
          break;
        }
        case 'kill':
        case 'bossDown': {
          const v = this.foeViews.get(f.uid);
          if (v) {
            if (f.t === 'bossDown') this.bossAt = { x: v.x, y: v.y };
            this.foeViews.delete(f.uid);
            burst(this, v.x, v.y + 10, { tint: [0xc8b896, 0xa89878], count: 10, speed: 80, life: 480, add: false, gravity: 140, scale: 1.6, depth: 12 });
            this.tweens.add({ targets: v, alpha: 0, scale: 0.5, duration: 280, onComplete: () => v.destroy() });
          }
          break;
        }
        case 'goalHit': {
          playSfx('thud');
          if (fxOn()) this.cameras.main.shake(200, 0.008);
          const goal = this.P(this.d.map.goal.at);
          this.floatAt(goal.x, goal.y - 60, `-${f.dmg}`, COLORS.bad);
          break;
        }
        case 'barricadeHit':
          playSfx('dig', { volume: 0.35, pitch: 1.3 });
          break;
        case 'barricadeBreak': {
          playSfx('thud', { pitch: 1.2 });
          const p = this.P(this.d.pointAt(f.lane, f.d));
          this.floatAt(p.x, p.y - 30, '막이가 부서졌다', '#ffc070');
          burst(this, p.x, p.y, { tint: [0x9a7a52, 0xc8a070, 0x6e5636], count: 14, speed: 130, life: 520, add: false, gravity: 200, scale: 1.7, depth: 12 });
          break;
        }
        case 'roll':
          playSfx('glove');
          this.flashLane(f.lane, 0xf0d9a8);
          break;
        case 'ditch': {
          playSfx('dig');
          const lane = this.d.map.lanes.find((l) => l.id === f.lane)!;
          this.banner(`도랑 파기 — ${lane.name} 물결 ${f.delay}초 늦춤`, COLORS.quote);
          break;
        }
        case 'ult':
          playSfx('ult');
          this.banner('헤라클레스의 일손', COLORS.quote);
          this.flashLane(f.lane, 0xf0c56c);
          if (fxOn()) this.cameras.main.shake(300, 0.012);
          break;
        case 'crush':
        case 'collapse': {
          const big = f.t === 'collapse';
          playSfx(big ? 'ult' : 'thud', { pitch: big ? 1 : 0.7 });
          if (big) this.banner('중력 붕괴', '#d7b0ff');
          const p = this.P(f.at);
          const ring = this.add.circle(p.x, p.y, f.r, 0x5a2a8a, 0.45).setStrokeStyle(4, 0xd7b0ff).setDepth(9);
          this.tweens.add({ targets: ring, scale: 0.4, alpha: 0, duration: big ? 700 : 450, ease: 'Cubic.easeIn', onComplete: () => ring.destroy() });
          burst(this, p.x, p.y, { tint: [0xd7b0ff, 0x7a4ab8, 0xffffff], count: big ? 34 : 14, speed: big ? 260 : 150, life: big ? 640 : 420, depth: 12 });
          if (fxOn()) this.cameras.main.shake(big ? 320 : 160, big ? 0.012 : 0.006);
          break;
        }
        case 'bait':
          playSfx('choice.major');
          this.banner(`린덴차인이 적진 앞으로 나섰다 — 물결 ${f.delay}초 늦춤`, '#d7b0ff');
          break;
        case 'allyDown': {
          const v = this.allyViews.get(f.id);
          const a = this.d.allies.find((x) => x.id === f.id);
          if (v) {
            const word = f.why === 'bait' ? '미끼로 나섰다' : f.why === 'fate' ? '발렌 용사 앞에서 쓰러졌다' : '쓰러졌다';
            this.floatAt(v.x, v.y - 40, `${a?.name ?? ''} — ${word}`, '#ffb0a0');
            if (f.why === 'bait') {
              const lane = this.d.map.lanes[f.id.endsWith('mother') ? this.d.map.lanes.length - 1 : 0];
              const to = this.P(lane.points[1]);
              this.tweens.add({ targets: v, x: to.x, y: to.y, duration: 900, ease: 'Sine.easeIn', onComplete: () => this.tweens.add({ targets: v, alpha: 0, duration: 600 }) });
            } else {
              this.tweens.add({ targets: v, alpha: 0.25, angle: 70, duration: 500 });
            }
          }
          playSfx('lose', { volume: 0.5 });
          break;
        }
        case 'crest':
          playSfx('crest');
          this.floatAt(this.hero.x, this.hero.y - 50, '문양의 떨림!', COLORS.quote);
          break;
        case 'drop':
          playSfx('pickup', { pitch: 1.3 });
          this.syncMaterials();
          {
            const m = this.d.materials.find((x) => x.uid === f.uid);
            if (m) this.floatAt(this.P(m.at).x, this.P(m.at).y - 30, `손에 닿는 것: ${MATERIALS[m.kind].name}`, '#ffe08a');
          }
          break;
        default:
          break;
      }
    }
  }

  // ───────── 상태 → 화면 ─────────

  private syncFoes(): void {
    const live = new Set<number>();
    for (const f of this.d.foes) {
      live.add(f.uid);
      let v = this.foeViews.get(f.uid);
      if (!v) {
        v = this.makeFoe(f);
        this.foeViews.set(f.uid, v);
      }
      const p = this.P(this.d.pointAt(f.lane, f.d));
      v.setPosition(p.x, p.y);
      const hp = v.getData('hp') as Phaser.GameObjects.Rectangle;
      hp.width = 40 * Math.max(0, f.hp / f.maxHp);
      (v.getData('body') as Phaser.GameObjects.Image).setAngle(f.stun > 0 ? 70 : 0);
    }
    for (const [uid, v] of this.foeViews) {
      if (!live.has(uid)) {
        this.foeViews.delete(uid);
        this.tweens.add({ targets: v, alpha: 0, x: v.x - 40, duration: 250, onComplete: () => v.destroy() });
      }
    }
  }

  private makeFoe(f: Foe): Phaser.GameObjects.Container {
    const def = FOES[f.kind];
    const r = def.size;
    const body = this.token(def.token, { name: def.short, color: def.color, tag: f.kind }, r);
    const hpBg = this.add.rectangle(-20, r + 6, 40, 5, 0x000000, 0.7).setOrigin(0, 0.5);
    const hp = this.add.rectangle(-20, r + 6, 40, 5, 0xe0705a).setOrigin(0, 0.5);
    const ringColor = def.boss ? 0xf0c56c : def.strong ? 0xd9d9e8 : 0xe8826f;
    const c = this.add.container(0, 0, [this.add.ellipse(0, r * 0.8, r * 2, r * 0.6, 0x000000, 0.45), body, this.add.circle(0, 0, r + 1).setStrokeStyle(def.boss ? 5 : 3, ringColor), hpBg, hp]).setDepth(5);
    c.setData('hp', hp);
    c.setData('body', body);
    return c;
  }

  private syncWalls(): void {
    const live = new Set<number>();
    for (const b of this.d.barricades) {
      live.add(b.uid);
      let v = this.wallViews.get(b.uid);
      if (!v) {
        v = this.makeWall(b);
        this.wallViews.set(b.uid, v);
      }
      (v.getData('hp') as Phaser.GameObjects.Rectangle).width = 56 * Math.max(0, b.hp / b.maxHp);
    }
    for (const [uid, v] of this.wallViews) {
      if (!live.has(uid)) {
        this.wallViews.delete(uid);
        this.tweens.add({ targets: v, alpha: 0, angle: 30, duration: 300, onComplete: () => v.destroy() });
      }
    }
  }

  private makeWall(b: Barricade): Phaser.GameObjects.Container {
    const p = this.P(this.d.pointAt(b.lane, b.d));
    const hpBg = this.add.rectangle(-28, 40, 56, 6, 0x000000, 0.7).setOrigin(0, 0.5);
    const hp = this.add.rectangle(-28, 40, 56, 6, b.kind === 'barrier' ? 0xb17ad1 : 0xd9a85b).setOrigin(0, 0.5);
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (b.kind === 'barrier') {
      const glyph = this.add.ellipse(0, 0, 30, 84, 0x6a3a9a, 0.35).setStrokeStyle(3, 0xd7b0ff);
      parts.push(glyph);
      if (fxOn()) this.tweens.add({ targets: glyph, alpha: 0.55, duration: 700, yoyo: true, repeat: -1 });
    } else if (b.kind !== 'ally') parts.push(this.propImage(b.kind, 76));
    const c = this.add.container(p.x, p.y, [...parts, hpBg, hp]).setDepth(4);
    c.setData('hp', hp);
    if (b.kind !== 'ally') {
      c.setScale(0.3);
      this.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
    return c;
  }

  private propImage(kind: Material['kind'], size: number): Phaser.GameObjects.Image {
    const art = PROP_ART[kind as keyof typeof PROP_ART];
    const tex = art && this.textures.exists(art.key) ? art.key : propPlaceholder(this, kind === 'door' ? 'debris' : 'rock');
    const img = this.add.image(0, 0, tex);
    img.setScale(size / Math.max(img.width, img.height));
    if (kind === 'door') img.setTint(0xb8916a);
    return img;
  }

  private syncMaterials(): void {
    const live = new Set(this.d.materials.map((m) => m.uid));
    for (const [uid, v] of this.matViews) {
      if (!live.has(uid)) {
        v.destroy();
        this.matViews.delete(uid);
      }
    }
    for (const m of this.d.materials) {
      if (this.matViews.has(m.uid)) continue;
      const p = this.P(m.at);
      const ring = this.add.circle(0, 0, 38, 0xf0c56c, 0.12).setStrokeStyle(2, 0xf0c56c, 0.7);
      const label = addText(this, 0, 40, MATERIALS[m.kind].name, { size: 'tiny', color: COLORS.quote, originX: 0.5 });
      const c = this.add.container(p.x, p.y, [ring, this.propImage(m.kind, 64), label]).setDepth(6);
      c.setSize(80, 80).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => this.pickMaterial(m.uid));
      c.setData('ring', ring);
      this.matViews.set(m.uid, c);
    }
    for (const [uid, v] of this.matViews) {
      const on = this.pick?.kind === 'material' && this.pick.uid === uid;
      (v.getData('ring') as Phaser.GameObjects.Arc).setFillStyle(0xf0c56c, on ? 0.45 : 0.12);
    }
  }

  // ───────── 탭 ─────────

  private pickMaterial(uid: number): void {
    if (this.ended) return;
    this.pick = this.pick?.kind === 'material' && this.pick.uid === uid ? null : { kind: 'material', uid };
    playSfx('ui.tap');
    this.syncMaterials();
    this.drawTargets();
  }

  /** 고른 손에 따라 탭할 곳(막이·결계 자리 고리, 굴리기 화살표, 길, 판)을 그린다 */
  private drawTargets(): void {
    this.targets.removeAll(true);
    this.overlay.clear();
    const p = this.pick;
    if (!p) return;
    if (p.kind === 'crush' || p.kind === 'collapse') {
      const r = p.kind === 'crush' ? DEF.crushR : DEF.collapseR;
      const t = addText(this, BX + 500, BY + 24, `판을 탭하면 그 자리(반지름 ${r})를 짓누른다`, { size: 'small', bold: true, color: '#d7b0ff', originX: 0.5 });
      const bg = this.add.rectangle(t.x, t.y + t.height / 2, t.width + 30, t.height + 12, 0x000000, 0.6);
      this.targets.add([bg, t]);
      return;
    }
    for (const lane of this.d.map.lanes) {
      const len = this.d.laneLen(lane.id);
      if (p.kind === 'material' || p.kind === 'barrier') {
        lane.slots.forEach((s, i) => {
          if (!this.d.slotFree(lane.id, i)) return;
          const at = this.P(this.d.pointAt(lane.id, s * len));
          const color = p.kind === 'barrier' ? 0xd7b0ff : 0xf0c56c;
          const ring = this.add.circle(at.x, at.y, 30, color, 0.18).setStrokeStyle(3, color);
          ring.setInteractive({ useHandCursor: true }).on('pointerup', () => (p.kind === 'barrier' ? this.raiseBarrier(lane.id, i) : this.place(lane.id, i)));
          this.targets.add(ring);
          if (fxOn()) this.tweens.add({ targets: ring, scale: 1.15, duration: 420, yoyo: true, repeat: -1 });
        });
        if (p.kind === 'material') {
          const mat = this.d.materials.find((m) => m.uid === p.uid);
          if (mat && MATERIALS[mat.kind].rolls) {
            const end = this.P(this.d.pointAt(lane.id, len * 0.93));
            const btn = addButton(this, end.x + 6, end.y - 44, '굴리기 →', () => this.rollOn(lane.id), { width: 120, height: 44, size: 'tiny', highlight: true });
            this.targets.add(btn);
          }
        }
      } else {
        const pts = lane.points.map((q) => this.P(q));
        this.overlay.lineStyle(72, p.kind === 'ult' ? 0xf0c56c : 0x8ec8ea, 0.22);
        this.overlay.beginPath();
        this.overlay.moveTo(pts[0].x, pts[0].y);
        for (const q of pts.slice(1)) this.overlay.lineTo(q.x, q.y);
        this.overlay.strokePath();
        const mid = this.P(this.d.pointAt(lane.id, len * (p.kind === 'ditch' ? 0.12 : 0.5)));
        this.targets.add(
          addButton(this, mid.x, mid.y - 50, `${lane.name}에`, () => this.useAbility(lane.id), { width: 140, height: 48, size: 'tiny', highlight: true }),
        );
      }
    }
  }

  private onBoardTap(at: Pt): void {
    if (this.ended || !this.pick) return;
    if (this.pick.kind === 'crush' || this.pick.kind === 'collapse') {
      this.castAt(at);
      return;
    }
    if (this.pick.kind === 'ditch' || this.pick.kind === 'ult') {
      const lane = this.nearestLane(at);
      if (lane) this.useAbility(lane);
      return;
    }
    this.pick = null;
    this.syncMaterials();
    this.drawTargets();
  }

  private nearestLane(at: Pt): string | null {
    let best: string | null = null;
    let bestD = 70;
    for (const lane of this.d.map.lanes) {
      const len = this.d.laneLen(lane.id);
      for (let k = 0; k <= 40; k++) {
        const p = this.d.pointAt(lane.id, (len * k) / 40);
        const dd = Math.hypot(p.x - at.x, p.y - at.y);
        if (dd < bestD) {
          bestD = dd;
          best = lane.id;
        }
      }
    }
    return best;
  }

  private busyNote(): boolean {
    if (!this.d.busy) return false;
    showToast(this, `${josa(this.d.map.hero.name, '이')} 아직 손을 쓰는 중이다(노란 고리)`);
    return true;
  }

  private clearPick(): void {
    this.pick = null;
    this.syncMaterials();
    this.drawTargets();
    this.drawBar();
  }

  private place(lane: string, slot: number): void {
    if (this.pick?.kind !== 'material' || this.busyNote()) return;
    const uid = this.pick.uid;
    const target = this.P(this.d.pointAt(lane, this.d.map.lanes.find((l) => l.id === lane)!.slots[slot] * this.d.laneLen(lane)));
    const fx: DefFx[] = [];
    if (this.d.place(uid, lane, slot, fx)) {
      playSfx('catch');
      this.runHero(target);
      this.react(fx);
      this.clearPick();
    }
  }

  private raiseBarrier(lane: string, slot: number): void {
    if (this.pick?.kind !== 'barrier' || this.busyNote()) return;
    const fx: DefFx[] = [];
    if (this.d.barrier(lane, slot, fx)) {
      playSfx('crest', { pitch: 0.7 });
      this.castLine(this.P(this.d.pointAt(lane, this.d.map.lanes.find((l) => l.id === lane)!.slots[slot] * this.d.laneLen(lane))));
      this.react(fx);
      this.clearPick();
    }
  }

  private castAt(at: Pt): void {
    if (!this.pick || this.busyNote()) return;
    const fx: DefFx[] = [];
    const ok = this.pick.kind === 'crush' ? this.d.crush(at, fx) : this.pick.kind === 'collapse' ? this.d.collapse(at, fx) : false;
    if (ok) {
      this.castLine(this.P(at));
      this.react(fx);
      this.clearPick();
    } else if (this.pick.kind === 'crush' && this.d.crushCd > 0) showToast(this, `${Math.ceil(this.d.crushCd)}초 뒤에 다시 쓸 수 있다`);
  }

  private rollOn(lane: string): void {
    if (this.pick?.kind !== 'material' || this.busyNote()) return;
    const fx: DefFx[] = [];
    if (this.d.roll(this.pick.uid, lane, fx)) {
      this.react(fx);
      this.clearPick();
    }
  }

  private useAbility(lane: string): void {
    if (!this.pick || this.busyNote()) return;
    const kind = this.pick.kind;
    const fx: DefFx[] = [];
    const ok = kind === 'ditch' ? this.d.ditch(lane, fx) : kind === 'ult' ? this.d.ult(lane, fx) : false;
    if (ok) {
      this.runHero(this.P(this.d.pointAt(lane, this.d.laneLen(lane) * (kind === 'ditch' ? 0.15 : 0.6))));
      this.react(fx);
      this.clearPick();
    }
  }

  /** 차일이 그 자리에 다녀오는 모습(엔진 시간과 상관없는 연출) */
  private runHero(to: Pt): void {
    const home = this.heroHome();
    this.tweens.killTweensOf(this.hero);
    this.hero.setPosition(home.x, home.y);
    this.tweens.add({ targets: this.hero, x: to.x, y: to.y, duration: 320, ease: 'Cubic.easeOut', yoyo: true, hold: 260 });
  }

  /** 마왕은 자리를 뜨지 않는다: 손끝에서 검은 기운이 그 자리로 뻗는다 */
  private castLine(to: Pt): void {
    const g = this.add.graphics().setDepth(9);
    g.lineStyle(4, 0xd7b0ff, 0.8).lineBetween(this.hero.x, this.hero.y, to.x, to.y);
    this.tweens.add({ targets: g, alpha: 0, duration: 400, onComplete: () => g.destroy() });
    this.tweens.add({ targets: this.hero, scale: 1.12, duration: 120, yoyo: true });
  }

  private confirmBait(): void {
    if (!this.d.canBait()) return;
    const was = this.paused;
    this.paused = true;
    const root = this.add.container(0, 0).setDepth(45);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setInteractive());
    root.add(this.add.rectangle(W / 2, H / 2, 760, 330, COLORS.panel, 0.97).setStrokeStyle(3, 0xb17ad1));
    root.add(addText(this, W / 2, H / 2 - 120, '린덴차인을 미끼로 보낸다', { size: 'heading', bold: true, color: '#d7b0ff', originX: 0.5 }));
    root.add(
      addText(this, W / 2, H / 2 - 56, `인간의 얼굴은 인간의 눈을 끈다. 모든 물결이 ${DEF.baitDelay}초 늦어지고, 다가오던 적이 뒤로 끌려간다.\n대신 그들은 돌아오지 못한다.`, {
        size: 'small',
        color: COLORS.text,
        originX: 0.5,
        wrap: 680,
        align: 'center',
        lineSpacing: 8,
      }),
    );
    const close = () => {
      root.destroy();
      this.paused = was;
      this.drawBar();
    };
    root.add(
      addButton(this, W / 2 - 140, H / 2 + 100, '보낸다', () => {
        const fx: DefFx[] = [];
        this.d.bait(fx);
        this.react(fx);
        close();
      }, { width: 220, height: 60, major: true }),
    );
    root.add(addButton(this, W / 2 + 140, H / 2 + 100, '그만둔다', close, { width: 220, height: 60, highlight: true, sfx: 'ui.back' }));
  }

  // ───────── 위 · 아래 ─────────

  private drawHud(): void {
    const h = this.hud;
    h.removeAll(true);
    const d = this.d;
    h.add(addText(this, 20, 14, `디펜스전 「${d.map.name}」`, { size: 'body', bold: true, color: COLORS.accent }));
    h.add(addText(this, 22, 52, d.map.place, { size: 'tiny', color: COLORS.silver }));
    // 진행(대피 · 밤)
    h.add(addText(this, 330, 16, d.map.progressLabel, { size: 'tiny', color: COLORS.good }));
    h.add(this.add.rectangle(380, 26, 300, 14, 0x23301f).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border));
    h.add(this.add.rectangle(380, 26, 300 * d.progress, 14, 0x7fd08a).setOrigin(0, 0.5));
    h.add(addText(this, 690, 16, `${Math.round(d.progress * 100)}%`, { size: 'tiny', color: COLORS.good }));
    // 지킬 곳(칸이 많으면 좁게)
    h.add(addText(this, 330, 50, d.map.goal.name, { size: 'tiny', color: COLORS.text }));
    const cell = Math.min(20, Math.floor(300 / d.goalMax));
    for (let i = 0; i < d.goalMax; i++) {
      h.add(this.add.rectangle(420 + i * cell, 60, cell - 4, 14, i < d.goalHp ? 0xd9a85b : 0x3a3128).setOrigin(0, 0.5));
    }
    // 다음 물결(정찰이 있으면 더 멀리), 우두머리가 판에 있으면 그 체력
    const boss = d.boss;
    if (boss) {
      h.add(addText(this, 760, 14, `${FOES[boss.kind].name}`, { size: 'tiny', color: COLORS.quote, bold: true }));
      h.add(this.add.rectangle(760, 46, 220, 14, 0x3a3128).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border));
      h.add(this.add.rectangle(760, 46, 220 * Math.max(0, boss.hp / boss.maxHp), 14, 0xf0c56c).setOrigin(0, 0.5));
    } else {
      const up = d.upcoming().slice(0, d.forecast);
      const lines = up.map((u) => {
        const lane = d.map.lanes.find((l) => l.id === u.lane)!.name;
        const extra = u.boss ? ' · 발렌 용사!' : u.strong ? ` (강자 ${u.strong})` : '';
        return `${lane} ${u.count}명${extra} · ${Math.max(0, Math.ceil(u.at - d.t))}초 뒤`;
      });
      h.add(addText(this, 760, 14, d.forecast > 2 ? '다음 물결(정찰)' : '다음 물결', { size: 'tiny', color: '#ffb080' }));
      h.add(addText(this, 760, 34, lines.join('\n') || '더 오지 않는다', { size: 'tiny', color: COLORS.text, lineSpacing: 0 }));
    }
    // 기세
    h.add(addText(this, 1010, 14, '기세', { size: 'tiny', color: COLORS.accent }));
    for (let i = 0; i < DEF.momentumMax; i++) {
      h.add(this.add.rectangle(1052 + i * 26, 24, 22, 12, i < d.momentum ? 0xf0c56c : 0x3a3128).setOrigin(0, 0.5));
    }
    h.add(addText(this, 1010, 50, `난이도 ${DIFFICULTY_NAMES[d.opts.difficulty]}`, { size: 'tiny', color: COLORS.dim }));
  }

  private drawBar(): void {
    const b = this.bar;
    b.removeAll(true);
    if (this.ended) return;
    const d = this.d;
    type Btn = { id: AbilityId; label: string; ok: boolean; why: string; major?: boolean };
    const btns: Btn[] = [];
    for (const id of d.map.abilities) {
      const name = ABILITY_NAMES[id];
      if (id === 'ditch') btns.push({ id, label: d.ditchCd > 0 ? `${name} (${Math.ceil(d.ditchCd)})` : name, ok: d.canDitch(), why: d.ditchCd > 0 ? `${Math.ceil(d.ditchCd)}초 뒤에 다시 팔 수 있다` : '지금은 못 한다' });
      if (id === 'ult') btns.push({ id, label: name, ok: d.canUlt(), why: '기세가 가득 차면 쓸 수 있다', major: d.canUlt() });
      if (id === 'barrier') btns.push({ id, label: d.barrierCd > 0 ? `${name} (${Math.ceil(d.barrierCd)})` : name, ok: d.canBarrier(), why: d.barrierCd > 0 ? `${Math.ceil(d.barrierCd)}초 뒤에 다시 세울 수 있다` : '지금은 못 한다' });
      if (id === 'crush') btns.push({ id, label: d.crushCd > 0 ? `${name} (${Math.ceil(d.crushCd)})` : name, ok: d.canCrush(), why: d.crushCd > 0 ? `${Math.ceil(d.crushCd)}초 뒤에 다시 쓸 수 있다` : '지금은 못 한다' });
      if (id === 'collapse') btns.push({ id, label: name, ok: d.canCollapse(), why: '기세가 가득 차면 쓸 수 있다', major: d.canCollapse() });
      if (id === 'bait' && (d.canBait() || d.baitUsed)) btns.push({ id, label: d.baitUsed ? '(미끼로 보냈다)' : name, ok: d.canBait(), why: '이미 보냈다' });
    }
    const n = btns.length;
    const gap = 10;
    const bw = Math.min(230, (740 - gap * (n - 1)) / n);
    const left = 30 + bw / 2;
    btns.forEach((x, i) => {
      const on = this.pick?.kind === x.id;
      b.add(
        addButton(this, left + i * (bw + gap), BAR_Y, x.label, () => (x.id === 'bait' ? this.confirmBait() : this.toggleAbility(x.id)), {
          width: bw,
          height: 72,
          size: x.label.length > 7 ? 'tiny' : 'small',
          disabled: !x.ok && !on,
          major: x.major,
          highlight: on,
          onDisabledTap: () => showToast(this, x.why),
        }),
      );
    });
    b.add(addButton(this, 860, BAR_Y, this.paused ? '▶ 계속' : 'Ⅱ 멈춤', () => this.togglePause(), { width: 160, height: 72, highlight: this.paused }));
    b.add(addButton(this, 1030, BAR_Y, `빠르기 ${this.speed}×`, () => this.toggleSpeed(), { width: 150, height: 72, size: 'small' }));
    b.add(addButton(this, 1180, BAR_Y, '메뉴', () => this.openMenu(), { width: 120, height: 72, size: 'small' }));
  }

  private toggleAbility(kind: Exclude<AbilityId, 'bait'>): void {
    this.pick = this.pick?.kind === kind ? null : { kind };
    playSfx('ui.tap');
    this.syncMaterials();
    this.drawTargets();
    this.drawBar();
  }

  private togglePause(): void {
    this.paused = !this.paused;
    playSfx('ui.toggle');
    this.drawBar();
  }

  private toggleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : 1;
    playSfx('ui.toggle');
    this.drawBar();
  }

  private openMenu(): void {
    const was = this.paused;
    this.paused = true;
    const root = this.add.container(0, 0).setDepth(40);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0).setInteractive());
    root.add(this.add.rectangle(W / 2, H / 2, 480, 360, COLORS.panel, 0.97).setStrokeStyle(2, COLORS.accentHex));
    const items: Array<[string, () => void]> = [
      ['처음부터 다시', () => this.scene.restart({ ...this.launch })],
      [this.launch.from === 'practice' ? '연습 그만두기' : '타이틀로(이 전투부터 이어짐)', () => (this.launch.from === 'practice' ? this.scene.start('Title') : (this.scene.stop('Story'), this.scene.start('Title')))],
      [
        '닫기',
        () => {
          root.destroy();
          this.paused = was;
          this.drawBar();
        },
      ],
    ];
    items.forEach(([label, tap], i) => root.add(addButton(this, W / 2, H / 2 - 90 + i * 86, label, tap, { width: 380, height: 64, size: 'small', highlight: i === 2 })));
  }

  private banner(text: string, color: string): void {
    const t = addText(this, BX + 500, BY + 280, text, { size: 'heading', bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(20);
    const bg = this.add.rectangle(t.x, t.y, t.width + 60, t.height + 24, 0x000000, 0.55).setDepth(19);
    this.tweens.add({ targets: [t, bg], alpha: 0, delay: 1100, duration: 400, onComplete: () => (t.destroy(), bg.destroy()) });
  }

  private floatAt(x: number, y: number, text: string, color: string): void {
    const t = addText(this, x, y, text, { size: 'small', bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(12);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, delay: 300, duration: 700, onComplete: () => t.destroy() });
  }

  private flashLane(lane: string, color: number): void {
    const g = this.add.graphics().setDepth(4);
    const pts = this.d.map.lanes.find((l) => l.id === lane)!.points.map((q) => this.P(q));
    g.lineStyle(70, color, 0.45);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (const q of pts.slice(1)) g.lineTo(q.x, q.y);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 500, onComplete: () => g.destroy() });
  }

  // ───────── 끝 ─────────

  private async finish(): Promise<void> {
    const r = this.d.result!;
    this.pick = null;
    this.drawTargets();
    this.bar.removeAll(true);
    const d = this.d;
    if (r.win) {
      recordBattle(this.launch.id, r.code, r.rank);
      playBgm(null);
      await (d.map.winFx === 'sword' ? this.swordBreaks() : this.spiritsFall());
      const detail =
        d.map.winFx === 'sword'
          ? `${r.text}\n평가 ${r.rank} · 남은 내구도 ${d.goalHp} / ${d.goalMax} · 마법 ${d.stats.casts}번${d.lost.length ? ` · 쓰러진 이: ${d.lost.map((id) => this.allyName(id)).join(', ')}` : ''}`
          : `${r.text}\n평가 ${r.rank} · 남은 내구도 ${d.goalHp} / ${d.goalMax} · 막이 ${d.stats.placed} · 도랑 ${d.stats.ditches}`;
      resultPanel(this, '디펜스전 승리', r.title, detail, [
        ['계속', () => returnToStory(this, this.launch.from, { id: this.launch.id, code: r.code, rank: r.rank } satisfies BattleOutcome)],
      ]);
      return;
    }
    playSfx('lose');
    this.launch.losses = (this.launch.losses ?? 0) + 1;
    const buttons: Array<[string, () => void]> = [['처음부터 다시', () => this.scene.restart({ ...this.launch })]];
    if ((this.launch.losses ?? 0) >= 2 && d.opts.difficulty !== 'story') {
      buttons.push([
        '「이야기」 난이도로 다시',
        () => {
          setOptions({ difficulty: 'story' });
          this.scene.restart({ ...this.launch });
        },
      ]);
    }
    if (this.launch.from === 'practice') buttons.push(['그만두기', () => this.scene.start('Title')]);
    resultPanel(this, '디펜스전 패배', r.title, `${josa(d.map.goal.name, '을')} 지키지 못했다. ${d.map.progressLabel} ${Math.round(d.progress * 100)}%`, buttons);
  }

  private allyName(id: string): string {
    return this.d.allies.find((a: Ally) => a.id === id)?.name ?? id;
  }

  /** 원작으로 이어지는 순간: 하늘에서 빛 넷이 떨어진다(D01) */
  private spiritsFall(): Promise<void> {
    return new Promise((resolve) => {
      const colors = [0x9fe0c8, 0x8ec8ea, 0xb99566, 0x8c93d8];
      colors.forEach((c, i) => {
        const x = BX + 560 + i * 80;
        const streak = this.add.rectangle(x, -40, 10, 120, c, 0.9).setDepth(30);
        this.tweens.add({
          targets: streak,
          y: BY + 320 + (i % 2) * 40,
          duration: 520,
          delay: i * 140,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            const ring = this.add.circle(streak.x, streak.y, 20, c, 0.5).setDepth(30);
            this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
            streak.destroy();
          },
        });
      });
      playSfx('crest');
      this.time.delayedCall(1500, () => resolve());
    });
  }

  /** 전설의 검이 결계에 부딪혀 두 동강 난다(D02) */
  private swordBreaks(): Promise<void> {
    return new Promise((resolve) => {
      const cx = this.bossAt?.x ?? BX + 300;
      const cy = this.bossAt?.y ?? BY + 280;
      this.cameras.main.flash(400, 255, 245, 220);
      if (fxOn()) this.cameras.main.shake(400, 0.014);
      playSfx('crit');
      const blade = this.add.rectangle(cx, cy, 14, 220, 0xf5f0e0, 1).setDepth(30);
      this.time.delayedCall(350, () => {
        const top = this.add.rectangle(cx, cy - 55, 14, 110, 0xf5f0e0, 1).setDepth(30);
        const bottom = this.add.rectangle(cx, cy + 55, 14, 110, 0xf5f0e0, 1).setDepth(30);
        blade.destroy();
        playSfx('thud', { pitch: 1.4 });
        this.tweens.add({ targets: top, x: cx + 160, y: cy - 200, angle: 220, alpha: 0, duration: 900, ease: 'Cubic.easeOut' });
        this.tweens.add({ targets: bottom, x: cx - 40, y: cy + 120, angle: -40, alpha: 0, duration: 900, ease: 'Cubic.easeOut' });
        for (let i = 0; i < 14; i++) {
          const s = this.add.circle(cx, cy, 3, 0xfff4c8, 1).setDepth(30);
          const a = (i / 14) * Math.PI * 2;
          this.tweens.add({ targets: s, x: cx + Math.cos(a) * 140, y: cy + Math.sin(a) * 140, alpha: 0, duration: 700, onComplete: () => s.destroy() });
        }
      });
      this.time.delayedCall(1600, () => resolve());
    });
  }
}

import * as Phaser from 'phaser';
import { hasAsset, loadAssets } from '../assets';
import { isBgmKey, playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { Defense, DEF } from '../defense/engine';
import { DEFENSES } from '../defense/maps';
import { ABILITIES, FOES, TOWERS, type AbilityId, type Ally, type Barricade, type DefFx, type Foe, type Pt, type SpotDef, type Tower, type TowerKind, type Zone } from '../defense/types';
import { announceAchievements } from '../ui/achievementToast';
import { recordBattle, starText } from '../game/bookshelf';
import { DIFFICULTY_NAMES, fxOn, getOptions, setOptions } from '../options';
import { burst } from '../ui/ambience';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { josa } from '../ui/josa';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { PROP_ART, propPlaceholder, tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import type { BattleOutcome } from './BattleScene';
import { resultPanel } from './minigameUi';
import { offStory, quitSub, returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
/** 판(1000×560)을 화면에 놓는 자리 */
const BX = 140;
const BY = 112;
const BAR_Y = 722;
/** 한 프레임에 그리는 탄 · 숫자의 상한(2배속에서 화면이 어지럽지 않게) */
const MAX_SHOTS = 14;
const MAX_FLOATS = 6;

export interface DefenseLaunch {
  id: string;
  extra?: Record<string, number>;
  from: SubFrom;
  losses?: number;
}

const SHOT_COLOR: Record<TowerKind | 'ally' | 'hero', number> = {
  sling: 0xbda57a,
  spear: 0xf0d9a8,
  oil: 0xff8a3a,
  cart: 0xffffff,
  archers: 0xdfe6f0,
  lance: 0xb88ae8,
  obelisk: 0xb17ad1,
  barrier: 0xb17ad1,
  ally: 0x8ec8ea,
  hero: 0xb17ad1,
};

/** 손 단추 · 자원 아이콘(화면 그림 U02) */
const ABILITY_ICONS: Record<AbilityId, string> = {
  throw: 'icon.throw',
  ditch: 'icon.ditch',
  ult: 'icon.ult',
  crush: 'icon.crush',
  collapse: 'icon.collapse',
  bait: 'icon.bait',
};
const CURRENCY_ICONS: Record<string, string> = { 자재: 'icon.material', 마력: 'icon.mana' };

/**
 * 실시간 디펜스전 화면(설계서 6.12): 타워 디펜스.
 *  - 길가의 ＋ 자리 · 길 위의 고리를 탭하면 세울 탑을 고른다. 세운 탑을 탭하면 강화 · 팔기.
 *  - 주인공의 손: 아래 단추를 누르고 판을 탭하면, 그 둘레에 미친다(마우스면 둘레가 따라다닌다).
 *  - 일시정지 중에도 세우고 쓸 수 있다.
 */
export class DefenseScene extends Phaser.Scene {
  private launch!: DefenseLaunch;
  private d!: Defense;
  private paused = false;
  private speed = 1;
  private pick: AbilityId | null = null;
  private alive = false;
  private ended = false;
  private foeViews = new Map<number, Phaser.GameObjects.Container>();
  private wallViews = new Map<number, Phaser.GameObjects.Container>();
  private towerViews = new Map<number, Phaser.GameObjects.Container>();
  private spotViews = new Map<string, Phaser.GameObjects.Container>();
  /** 도랑 자리의 흙 자국 그림 */
  private zoneViews = new Map<Zone, Phaser.GameObjects.Image>();
  private allyViews = new Map<string, Phaser.GameObjects.Container>();
  private hero!: Phaser.GameObjects.Container;
  private zones!: Phaser.GameObjects.Graphics;
  private aim!: Phaser.GameObjects.Arc;
  private panel: Phaser.GameObjects.Container | null = null;
  private panelSpot: string | null = null;
  /** 지금 판의 내용(바뀔 때만 다시 그린다) */
  private panelSig = '';
  /** 아래 단추 줄의 상태(바뀔 때만 다시 그린다)와 쿨타임 글자 */
  private barSig = '';
  private cdTexts = new Map<AbilityId, Phaser.GameObjects.Text>();
  private rangeRing!: Phaser.GameObjects.Arc;
  private hud!: Phaser.GameObjects.Container;
  private bar!: Phaser.GameObjects.Container;
  private hudTimer = 0;
  private shots = 0;
  private floats = 0;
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
    this.panel = null;
    this.panelSpot = null;
    this.panelSig = '';
    this.barSig = '';
    this.cdTexts = new Map();
    this.foeViews = new Map();
    this.wallViews = new Map();
    this.towerViews = new Map();
    this.spotViews = new Map();
    this.zoneViews = new Map();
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
    const keys = [map.backdrop, map.art, `token.${map.hero.token}`, 'token.elder_war', ...this.d.allies.map((a) => `token.${a.token}`), ...[...kinds].map((k) => `token.${FOES[k].token}`), 'prop.cart', 'prop.log', 'prop.slot_ring', 'prop.ditch_mark', 'prop.crack_mark'];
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
    return h ? this.P(h) : { x: this.P(this.d.map.goal.at).x + 64, y: this.P(this.d.map.goal.at).y + 70 };
  }

  private build(): void {
    const map = this.d.map;
    const back = this.textures.exists(map.backdrop) ? map.backdrop : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0705, 0.78).setOrigin(0);

    const g = this.add.graphics();
    const glow = this.add.graphics();
    const art = map.art && this.textures.exists(map.art) ? map.art : null;
    if (art) {
      // 판 그림(화면 그림 U05 · U06): 3:2 그림을 판 너비에 맞추고 위아래를 잘라 깐다(types.ts DefenseMapDef.art)
      const img = this.add.image(BX, BY, art).setOrigin(0);
      const s = 1000 / img.width;
      const top = (img.height * 82) / 1024;
      img.setScale(s).setCrop(0, top, img.width, 560 / s).setY(BY - top * s);
      for (const p of map.glow) glow.fillStyle(0xd2582a, 0.08).fillCircle(BX + p.x, BY + p.y, 160);
      // 적이 걷는 길: 그림의 흙길 위에 옅은 점선으로
      for (const lane of map.lanes) {
        const pts = lane.points.map((p) => this.P(p));
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          for (let t = 0; t < len; t += 22) {
            const k = t / len;
            const k2 = Math.min(1, (t + 10) / len);
            g.lineStyle(3, 0xffe2b0, 0.28).lineBetween(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.x + (b.x - a.x) * k2, a.y + (b.y - a.y) * k2);
          }
        }
        addText(this, pts[0].x - 14, pts[0].y - 44, lane.name, { size: 'tiny', color: '#ffb080', originX: 1 });
      }
    } else {
      // 판: 어두운 땅 + 불빛 + 건물 덩어리 + 길
      g.fillStyle(0x1d1611, 0.95).fillRect(BX, BY, 1000, 560);
      for (const p of map.glow) glow.fillStyle(0xd2582a, 0.16).fillCircle(BX + p.x, BY + p.y, 200);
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
    }
    if (fxOn()) this.tweens.add({ targets: glow, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 });
    const goal = this.P(map.goal.at);
    const gr = art ? 36 : 46;
    g.fillStyle(0x2f5a3a, art ? 0.45 : 0.9).fillCircle(goal.x, goal.y, gr);
    g.lineStyle(3, 0x9fd68a, 1).strokeCircle(goal.x, goal.y, gr);
    addText(this, goal.x, goal.y + gr + 8, map.goal.name, { size: 'tiny', color: COLORS.good, originX: 0.5 });
    addText(this, goal.x, goal.y, map.goal.label, { size: 'small', bold: true, color: '#e9ffe0', originX: 0.5, originY: 0.5 });

    this.zones = this.add.graphics().setDepth(2);
    this.rangeRing = this.add.circle(0, 0, 10, 0xffffff, 0.06).setStrokeStyle(2, 0xffffff, 0.5).setDepth(3).setVisible(false);

    // 바닥을 탭하면: 손을 고른 상태면 그 자리에 쓰고, 아니면 열린 판을 닫는다
    const zone = this.add.zone(BX, BY, 1000, 560).setOrigin(0).setInteractive().setDepth(1);
    zone.on('pointerup', (p: Phaser.Input.Pointer) => this.onBoardTap({ x: p.worldX - BX, y: p.worldY - BY }));
    zone.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.pick && ABILITIES[this.pick].r) this.aim.setPosition(p.worldX, p.worldY).setVisible(true);
    });
    this.aim = this.add.circle(0, 0, 10, 0xf0c56c, 0.12).setStrokeStyle(3, 0xf0c56c, 0.8).setDepth(9).setVisible(false);

    for (const s of this.d.spots) this.makeSpot(s);

    for (const a of this.d.allies) {
      const p = a.id === 'hero' ? this.heroHome() : this.P(a.at);
      this.add.circle(p.x, p.y, a.range, a.id === 'hero' ? 0xb17ad1 : 0x8ec8ea, 0.04).setStrokeStyle(1, a.id === 'hero' ? 0xb17ad1 : 0x8ec8ea, 0.22).setDepth(2);
      if (a.id === 'hero') continue;
      const c = this.add.container(p.x, p.y, [
        this.add.ellipse(0, 22, 50, 14, 0x000000, 0.4),
        this.token(a.token, { name: a.name, color: a.color }, 24),
        this.add.circle(0, 0, 25).setStrokeStyle(3, a.block ? 0xf0c56c : 0x8ec8ea),
      ]).setDepth(6);
      this.allyViews.set(a.id, c);
    }
    const home = this.heroHome();
    this.hero = this.add.container(home.x, home.y, [
      this.add.ellipse(0, 26, 60, 16, 0x000000, 0.45),
      this.token(map.hero.token, { name: map.hero.name, color: map.hero.color }, 28),
      this.add.circle(0, 0, 29).setStrokeStyle(4, 0xf0c56c),
    ]).setDepth(7);
    this.hud = this.add.container(0, 0).setDepth(10);
    this.bar = this.add.container(0, 0).setDepth(10);

    playBgm(isBgmKey(map.bgm) ? map.bgm : 'tension');
    this.syncTowers();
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
    root.add(addPanel(this, W / 2, H / 2, 960, 520));
    root.add(addText(this, W / 2, H / 2 - 230, `디펜스전 「${map.name}」`, { size: 'heading', bold: true, color: COLORS.accent, originX: 0.5 }));
    const how = [map.objective, '', ...map.how];
    if (this.d.canCast('bait')) how.push(`• 「린덴차인을 미끼로」: ${ABILITIES.bait.desc}`);
    if (this.d.allies.some((a) => a.scout)) how.push('• 린덴차인 부부가 곁에서 정찰한다: 물결을 더 멀리 알고, 마력을 더 얻는다.');
    if (this.d.allies.some((a) => a.block)) how.push('• 린덴차인 부부가 맨 앞 길을 막고 섰다(금빛 테두리).');
    const named = this.d.towers.filter((t) => t.name);
    if (named.length) how.push(`• 불길 속에서 구한 ${named.map((t) => t.name).join(' · ')}${josa(named[named.length - 1].name!, '이')} 창 울타리를 지킨다(2단계).`);
    const armored = [...new Set(this.d.map.waves.flatMap((w) => w.foes))].filter((k) => FOES[k].armor).map((k) => FOES[k].name);
    if (armored.length) how.push(`• 갑옷을 입은 강자(${armored.join(' · ')})에게는 약한 탑이 잘 들지 않는다 — 강화하거나 다른 탑을 섞자.`);
    const text = addText(this, W / 2 - 450, H / 2 - 174, how.join('\n'), { size: 'small', wrap: 900, lineSpacing: 6 });
    // 안내가 길면(판 · 이야기에 따라 줄이 늘어난다) 「시작」 단추에 닿지 않게 글자를 줄인다
    for (let px = 19; text.height > 350 && px >= 15; px--) text.setFontSize(px).setLineSpacing(px >= 17 ? 5 : 3);
    root.add(text);
    root.add(
      addButton(this, W / 2, H / 2 + 212, '시작', () => {
        root.destroy();
        this.paused = false;
        this.drawBar();
      }, { width: 260, height: 60, size: 'body', highlight: true }),
    );
  }

  // ───────── 흐름 ─────────

  update(_t: number, delta: number): void {
    if (!this.d || !this.hero || this.ended) return;
    this.shots = 0;
    this.floats = 0;
    if (!this.paused) {
      const dt = Math.min(0.1, delta / 1000) * this.speed;
      this.react(this.d.step(dt));
    }
    this.syncFoes();
    this.syncWalls();
    this.drawZones();
    this.hudTimer -= delta;
    if (this.hudTimer <= 0) {
      this.hudTimer = 200;
      this.drawHud();
      this.drawBar();
      if (this.panel && this.panelSpot) this.refreshPanel();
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
          break;
        }
        case 'shot':
          this.drawShot(f.from, f.to, f.kind);
          break;
        case 'hit': {
          const v = this.foeViews.get(f.uid);
          if (!v) break;
          if (f.blocked) {
            this.floatAt(v.x, v.y - 30, '막힘', '#a8a49c', true);
            break;
          }
          if (f.by !== 'tower' && f.by !== 'ally') this.floatAt(v.x, v.y - 30, f.crit ? `강타 -${f.dmg}` : `-${f.dmg}`, f.by === 'magic' ? '#d7b0ff' : '#ffd27a');
          this.tweens.add({ targets: v, scale: 1.12, duration: 60, yoyo: true });
          if (f.by !== 'tower' || f.dmg >= 3) {
            const tint = f.by === 'magic' ? [0xd7b0ff, 0x9a6ad8] : [0xffd27a, 0xff9a52];
            burst(this, v.x, v.y, { tint, count: f.crit ? 16 : 6, speed: f.crit ? 160 : 100, life: 320, depth: 12 });
          }
          if (f.by === 'tower' || f.by === 'ally') playSfx('hit', { volume: 0.25 });
          else playSfx('hit', { volume: 0.6 });
          break;
        }
        case 'kill':
        case 'bossDown': {
          const v = this.foeViews.get(f.uid);
          if (v) {
            if (f.t === 'bossDown') this.bossAt = { x: v.x, y: v.y };
            // 우두머리는 뒤이은 승리 연출이 크게 흔든다(먼저 흔들면 그것이 묻힌다)
            if (f.t === 'kill' && v.getData('strong') && fxOn()) this.cameras.main.shake(90, 0.003);
            this.foeViews.delete(f.uid);
            burst(this, v.x, v.y + 10, { tint: [0xc8b896, 0xa89878], count: 10, speed: 80, life: 480, add: false, gravity: 140, scale: 1.6, depth: 12 });
            this.tweens.add({ targets: v, alpha: 0, scale: 0.5, duration: 280, onComplete: () => v.destroy() });
          }
          if (f.t === 'kill' && f.bounty > 0) {
            const at = this.P(f.at);
            this.floatAt(at.x, at.y - 46, `+${f.bounty}`, '#f0d080', true);
          }
          break;
        }
        case 'build':
        case 'upgrade': {
          playSfx(f.t === 'build' ? 'catch' : 'pickup');
          this.syncTowers();
          this.syncWalls();
          const t = this.d.tower(f.uid);
          const v = t && (this.towerViews.get(t.uid) ?? (t.wall !== undefined ? this.wallViews.get(t.wall) : undefined));
          if (v) {
            v.setScale(0.5);
            this.tweens.add({ targets: v, scale: 1, duration: 240, ease: 'Back.easeOut' });
            burst(this, v.x, v.y, { tint: [0xf0c56c, 0xffe8a8], count: f.t === 'upgrade' ? 14 : 8, speed: 110, life: 420, depth: 12 });
          }
          break;
        }
        case 'sell':
          playSfx('ui.back');
          this.syncTowers();
          this.syncWalls();
          if (f.refund > 0) showToast(this, `${this.d.map.currency.name} +${f.refund}`);
          break;
        case 'goalHit': {
          playSfx('thud');
          if (fxOn()) this.cameras.main.shake(200, 0.008);
          const goal = this.P(this.d.map.goal.at);
          this.floatAt(goal.x, goal.y - 60, `-${f.dmg}`, COLORS.bad);
          break;
        }
        case 'barricadeHit':
          playSfx('dig', { volume: 0.3, pitch: 1.3 });
          break;
        case 'barricadeBreak': {
          playSfx('thud', { pitch: 1.2 });
          if (fxOn()) this.cameras.main.shake(100, 0.004);
          const p = this.P(this.d.pointAt(f.lane, f.d));
          this.floatAt(p.x, p.y - 30, '막이가 부서졌다', '#ffc070');
          burst(this, p.x, p.y, { tint: [0x9a7a52, 0xc8a070, 0x6e5636], count: 14, speed: 130, life: 520, add: false, gravity: 200, scale: 1.7, depth: 12 });
          this.syncTowers();
          break;
        }
        case 'cast':
          this.drawCast(f.id, this.P(f.at), f.r);
          break;
        case 'bait':
          playSfx('choice.major');
          this.banner(`린덴차인이 적진 앞으로 나섰다 — 강자들이 뒤쫓아 간다(${f.delay}초)`, '#d7b0ff');
          break;
        case 'allyDown': {
          const v = this.allyViews.get(f.id);
          const a = this.d.allies.find((x) => x.id === f.id);
          if (v) {
            this.floatAt(v.x, v.y - 40, `${a?.name ?? ''} — 쓰러졌다`, COLORS.bad);
            if (f.why === 'bait') {
              const lane = this.d.map.lanes[f.id.endsWith('mother') ? this.d.map.lanes.length - 1 : 0];
              const to = this.P(lane.points[1]);
              this.tweens.add({ targets: v, x: to.x, y: to.y, duration: 900, ease: 'Sine.easeIn', onComplete: () => this.tweens.add({ targets: v, alpha: 0, duration: 600 }) });
            } else {
              this.tweens.add({ targets: v, alpha: 0.25, angle: 70, duration: 500 });
              if (fxOn()) this.cameras.main.shake(140, 0.005);
            }
          }
          playSfx('lose', { volume: 0.5 });
          break;
        }
        case 'crest':
          playSfx('crest');
          this.floatAt(this.hero.x, this.hero.y - 50, '문양의 떨림!', COLORS.quote);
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
      const p = this.P(this.d.foeAt(f));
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
    const parts: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, r * 0.8, r * 2, r * 0.6, 0x000000, 0.45), body, this.add.circle(0, 0, r + 1).setStrokeStyle(def.boss ? 5 : 3, ringColor), hpBg, hp];
    if (def.armor) parts.push(addText(this, r - 2, -r + 2, '◆', { size: 'tiny', color: '#d9d9e8', originX: 0.5, originY: 0.5 }));
    const c = this.add.container(0, 0, parts).setDepth(5);
    c.setData('hp', hp);
    c.setData('body', body);
    c.setData('strong', !!def.strong);
    return c;
  }

  /** 탑 자리: 길가 ＋(그림이 있으면 돌로 두른 빈 탑 자리 위에), 길 위 고리 */
  private makeSpot(s: SpotDef): void {
    const p = this.P(s.at);
    const road = !!s.road;
    const slot = !road && this.textures.exists('prop.slot_ring');
    const ring = this.add.circle(0, 0, road ? 20 : 26, road ? 0xf0c56c : 0x8ec8ea, slot ? 0 : 0.08).setStrokeStyle(2, road ? 0xf0c56c : 0x8ec8ea, road ? 0.45 : slot ? 0.4 : 0.6);
    const plus = addText(this, 0, 0, '＋', { size: road ? 'tiny' : 'small', color: road ? '#f0c56c' : '#cfe8f8', originX: 0.5, originY: 0.5, shadow: true }).setAlpha(0.85);
    const parts: Phaser.GameObjects.GameObject[] = [ring, plus];
    if (slot) parts.unshift(this.add.image(0, 4, 'prop.slot_ring').setDisplaySize(74, 74));
    const c = this.add.container(p.x, p.y, parts).setDepth(4);
    c.setSize(road ? 48 : 60, road ? 48 : 60).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => this.tapSpot(s.id));
    this.spotViews.set(s.id, c);
  }

  private syncTowers(): void {
    const live = new Set(this.d.towers.map((t) => t.uid));
    for (const [uid, v] of this.towerViews) {
      if (!live.has(uid)) {
        v.destroy();
        this.towerViews.delete(uid);
      }
    }
    for (const t of this.d.towers) {
      const def = TOWERS[t.kind];
      if (def.road) continue;
      const old = this.towerViews.get(t.uid);
      if (old && old.getData('level') === t.level) continue;
      old?.destroy();
      this.towerViews.set(t.uid, this.makeTower(t));
    }
    for (const s of this.d.spots) this.spotViews.get(s.id)?.setVisible(!this.d.towerAt(s.id));
  }

  private makeTower(t: Tower): Phaser.GameObjects.Container {
    const def = TOWERS[t.kind];
    const lv = def.levels[t.level];
    const p = this.P(this.d.spot(t.spot)!.at);
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (lv.slow) {
      const aura = this.add.circle(0, 0, lv.range, 0x6a3a9a, 0.1).setStrokeStyle(2, 0xb17ad1, 0.35);
      parts.push(aura);
      if (fxOn()) this.tweens.add({ targets: aura, alpha: 0.5, duration: 900, yoyo: true, repeat: -1 });
    }
    parts.push(this.add.ellipse(0, 22, 54, 14, 0x000000, 0.45));
    const art = `tower.${t.kind}`;
    if (this.textures.exists(art)) {
      // 탑 그림(화면 그림 U04): 밑동이 그림자에 닿게 세운다. 2단계부터 발밑이 금빛으로 빛난다
      if (t.level >= 1) parts.push(this.add.ellipse(0, 22, 64, 18, 0xf0c56c, t.level >= 2 ? 0.35 : 0.18));
      parts.push(this.add.image(0, 28, art).setOrigin(0.5, 0.9).setDisplaySize(78, 78));
      if (t.name) parts.push(this.token('elder_war', { name: t.name, color: '#c48b6a' }, 14).setPosition(-30, -40));
    } else {
      if (t.name) parts.push(this.token('elder_war', { name: t.name, color: '#c48b6a' }, 25));
      else parts.push(this.add.circle(0, 0, 25, def.color, 0.9));
      parts.push(this.add.circle(0, 0, 26).setStrokeStyle(3, t.level >= 2 ? 0xf0c56c : 0x2a1d16));
      if (!t.name) parts.push(addText(this, 0, 0, def.glyph, { size: 'small', bold: true, color: '#1a120c', originX: 0.5, originY: 0.5, shadow: false }));
    }
    for (let i = 0; i < 3; i++) parts.push(this.add.circle(-12 + i * 12, 34, 4, i <= t.level ? 0xf0c56c : 0x3a3128).setStrokeStyle(1, 0x000000, 0.6));
    if (t.name) parts.push(addText(this, this.textures.exists(art) ? 6 : 0, this.textures.exists(art) ? -48 : -40, t.name, { size: 'tiny', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 }));
    const c = this.add.container(p.x, p.y, parts).setDepth(6);
    c.setData('level', t.level);
    c.setSize(60, 60).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => this.tapSpot(t.spot));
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
      const t = b.towerUid ? this.d.tower(b.towerUid) : undefined;
      const pips = v.getData('pips') as Phaser.GameObjects.Arc[] | undefined;
      pips?.forEach((pip, i) => pip.setFillStyle(t && i <= t.level ? 0xf0c56c : 0x3a3128));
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
    const hp = this.add.rectangle(-28, 40, 56, 6, b.strongOnly ? 0xb17ad1 : 0xd9a85b).setOrigin(0, 0.5);
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (b.strongOnly) {
      const glyph = this.textures.exists('tower.barrier')
        ? this.add.image(0, 30, 'tower.barrier').setOrigin(0.5, 0.9).setDisplaySize(84, 84)
        : this.add.ellipse(0, 0, 30, 84, 0x6a3a9a, 0.35).setStrokeStyle(3, 0xd7b0ff);
      parts.push(glyph);
      if (fxOn()) this.tweens.add({ targets: glyph, alpha: 0.55, duration: 700, yoyo: true, repeat: -1 });
    } else if (!b.allyId) {
      const art = PROP_ART.cart;
      const tex = this.textures.exists('tower.cart') ? 'tower.cart' : art && this.textures.exists(art.key) ? art.key : propPlaceholder(this, 'cart');
      const img = this.add.image(0, 0, tex);
      img.setScale(76 / Math.max(img.width, img.height));
      parts.push(img);
    }
    const c = this.add.container(p.x, p.y, [...parts, hpBg, hp]).setDepth(4);
    c.setData('hp', hp);
    if (b.towerUid) {
      const pips = [0, 1, 2].map((i) => this.add.circle(-12 + i * 12, 52, 4, 0x3a3128).setStrokeStyle(1, 0x000000, 0.6));
      c.add(pips);
      c.setData('pips', pips);
      const t = this.d.tower(b.towerUid);
      c.setSize(70, 90).setInteractive({ useHandCursor: true });
      if (t) c.on('pointerup', () => this.tapSpot(t.spot));
    }
    return c;
  }

  private drawZones(): void {
    const g = this.zones;
    g.clear();
    const seen = new Set<Zone>();
    for (const z of this.d.zones) {
      const p = this.P(z.at);
      const left = Math.min(1, (z.until - this.d.t) / 3);
      seen.add(z);
      if (this.textures.exists('prop.ditch_mark')) {
        // 도랑(화면 그림 U08의 파헤친 흙 자국): 남은 시간이 줄면 흐려진다
        let img = this.zoneViews.get(z);
        if (!img) {
          img = this.add.image(p.x, p.y, 'prop.ditch_mark').setDisplaySize(z.r * 2.1, z.r * 2.1).setDepth(2);
          this.zoneViews.set(z, img);
        }
        img.setAlpha(0.9 * left);
        g.lineStyle(2, 0xc8a070, 0.35 * left).strokeCircle(p.x, p.y, z.r);
        continue;
      }
      g.fillStyle(0x5a4028, 0.35 * left).fillCircle(p.x, p.y, z.r);
      g.lineStyle(2, 0xc8a070, 0.5 * left).strokeCircle(p.x, p.y, z.r);
    }
    for (const [z, img] of this.zoneViews) {
      if (seen.has(z)) continue;
      img.destroy();
      this.zoneViews.delete(z);
    }
  }

  // ───────── 탑 세우기 · 강화 ─────────

  private tapSpot(spotId: string): void {
    if (this.ended) return;
    if (this.pick) {
      // 손을 고른 상태에서 탑을 누르면 그 자리에 쓴다
      this.castAt(this.d.spot(spotId)!.at);
      return;
    }
    playSfx('ui.tap');
    if (this.panelSpot === spotId) {
      this.closePanel();
      return;
    }
    this.openPanel(spotId);
  }

  private closePanel(): void {
    this.panel?.destroy();
    this.panel = null;
    this.panelSpot = null;
    this.panelSig = '';
    this.rangeRing.setVisible(false);
  }

  private openPanel(spotId: string): void {
    this.closePanel();
    this.panelSpot = spotId;
    this.refreshPanel();
  }

  /** 자리 옆에 뜨는 판: 빈 자리면 세울 탑들, 탑이 있으면 강화 · 팔기 */
  private refreshPanel(): void {
    const spotId = this.panelSpot;
    if (!spotId) return;
    const s = this.d.spot(spotId)!;
    const at = this.P(s.at);
    const t = this.d.towerAt(spotId);
    const cur = this.d.map.currency.name;
    const pw = 330;
    const rows: Array<{ label: string; note: string; ok: boolean; why: string; tap: () => void; major?: boolean; icon?: string }> = [];
    let title: string;
    let info: string;
    if (t) {
      const def = TOWERS[t.kind];
      const lv = def.levels[t.level];
      title = `${t.name ? `${t.name}의 ` : ''}${def.name} · ${t.level + 1}단계`;
      info = this.towerInfo(t.kind, t.level);
      const cost = this.d.upgradeCost(t.uid);
      if (cost !== null) {
        rows.push({
          label: `강화 → ${t.level + 2}단계`,
          note: `${cur} ${cost}`,
          ok: this.d.canUpgrade(t.uid),
          why: `${cur}이 모자란다(${cost} 필요)`,
          tap: () => this.doUpgrade(t.uid),
          major: true,
        });
        info += `\n다음: ${this.towerInfo(t.kind, t.level + 1)}`;
      }
      const refund = this.d.refundOf(t.uid);
      rows.push({ label: '팔기', note: t.spent ? `${cur} +${refund}` : '돌려받지 못함', ok: true, why: '', tap: () => this.doSell(t.uid) });
      this.rangeRing.setPosition(at.x, at.y).setRadius(lv.range || 1).setVisible(lv.range > 0);
    } else {
      title = s.road ? '길 위 자리' : '탑 자리';
      info = s.road ? '길을 막는 것을 세운다. 부서지면 자리만 남는다.' : '사거리 안으로 오는 적을 스스로 친다.';
      for (const kind of this.d.buildable(spotId)) {
        const def = TOWERS[kind];
        const cost = def.levels[0].cost;
        rows.push({ label: def.name, note: `${cur} ${cost}`, ok: this.d.canBuild(spotId, kind), why: `${cur}이 모자란다(${cost} 필요)`, tap: () => this.doBuild(spotId, kind), icon: `tower.${kind}` });
      }
      const first = this.d.buildable(spotId).map((k) => TOWERS[k].levels[0].range).find((r) => r > 0);
      this.rangeRing.setPosition(at.x, at.y).setRadius(first ?? 1).setVisible(!!first);
    }
    const rowH = 58;
    // 내용이 그대로면 판을 다시 만들지 않는다 — 누르는 도중에 단추가 바뀌면 탭이 사라진다(0.2초마다 부른다)
    const sig = JSON.stringify([spotId, title, info, rows.map((r) => [r.label, r.note, r.ok, !!r.major])]);
    if (this.panel && this.panelSig === sig) return;
    this.panel?.destroy();
    this.panelSig = sig;
    const ph = 96 + rows.length * (rowH + 8) + (t ? 24 : 0);
    let px = at.x + 46;
    if (px + pw > BX + 1000) px = at.x - 46 - pw;
    const py = Math.max(BY + 4, Math.min(BY + 560 - ph - 4, at.y - ph / 2));
    const root = this.add.container(px, py).setDepth(30);
    root.add(addPanel(this, 0, 0, pw, ph, { originX: 0, originY: 0, interactive: true, scale: 0.24 }));
    root.add(addText(this, 20, 12, title, { size: 'small', bold: true, color: COLORS.accent }));
    root.add(addText(this, 20, 42, info, { size: 'tiny', color: COLORS.silver, wrap: pw - 40, lineSpacing: 2 }));
    const top = 96 + (t ? 24 : 0);
    rows.forEach((r, i) => {
      root.add(
        addButton(this, pw / 2, top + i * (rowH + 8) + rowH / 2 - 8, r.label, r.tap, {
          width: pw - 24,
          height: rowH,
          size: 'small',
          align: 'left',
          right: r.note,
          disabled: !r.ok,
          major: r.major && r.ok,
          icon: r.icon,
          onDisabledTap: () => showToast(this, r.why),
        }),
      );
    });
    const close = addText(this, pw - 26, 24, '✕', { size: 'small', bold: true, color: COLORS.silver, originX: 0.5, originY: 0.5 });
    close.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      playSfx('ui.back');
      this.closePanel();
    });
    root.add(close);
    this.panel = root;
  }

  private towerInfo(kind: TowerKind, level: number): string {
    const def = TOWERS[kind];
    const lv = def.levels[level];
    if (def.road) return `버팀 ${lv.hp}${def.strongOnly ? ' · 강자만 막음' : ''}`;
    if (lv.slow) return `사거리 ${lv.range} · 둘레의 적이 ${Math.round(lv.slow * 100)}% 빠르기로`;
    const extra = [lv.splash ? `둘레 ${lv.splash}도 탐` : '', lv.stun ? `${lv.stun}초 붙잡음` : '', lv.strongBonus ? `강자에게 +${lv.strongBonus}` : '', lv.pierce ? '갑옷을 뚫음' : ''].filter(Boolean).join(' · ');
    return `피해 ${lv.dmg} · 초당 ${lv.rate} · 사거리 ${lv.range}${extra ? ` · ${extra}` : ''}`;
  }

  private doBuild(spotId: string, kind: TowerKind): void {
    const fx: DefFx[] = [];
    if (this.d.build(spotId, kind, fx)) {
      this.react(fx);
      this.closePanel();
      this.drawHud();
    }
  }

  private doUpgrade(uid: number): void {
    const fx: DefFx[] = [];
    if (this.d.upgrade(uid, fx)) {
      this.react(fx);
      this.refreshPanel();
      this.drawHud();
    }
  }

  private doSell(uid: number): void {
    const fx: DefFx[] = [];
    if (this.d.sell(uid, fx)) {
      this.react(fx);
      this.closePanel();
      this.drawHud();
    }
  }

  // ───────── 주인공의 손 ─────────

  private onBoardTap(at: Pt): void {
    if (this.ended) return;
    if (this.pick) {
      this.castAt(at);
      return;
    }
    if (this.panel) this.closePanel();
  }

  private toggleAbility(id: AbilityId): void {
    if (id === 'bait') {
      this.confirmBait();
      return;
    }
    this.closePanel();
    this.pick = this.pick === id ? null : id;
    playSfx('ui.tap');
    const r = this.pick ? ABILITIES[this.pick].r : 0;
    this.aim.setRadius(r || 1).setVisible(false);
    if (this.pick) {
      const home = this.heroHome();
      this.aim.setPosition(home.x + 160, home.y).setVisible(true);
      showToast(this, `판을 탭하면 그 둘레(반지름 ${r})에 「${ABILITIES[this.pick].name}」`);
    }
    this.drawBar();
  }

  private castAt(at: Pt): void {
    const id = this.pick;
    if (!id || this.ended || this.d.done) return;
    const fx: DefFx[] = [];
    if (this.d.cast(id, at, fx)) {
      this.react(fx);
      this.pick = null;
      this.aim.setVisible(false);
      this.drawBar();
      this.drawHud();
    } else {
      const cd = this.d.cds[id] ?? 0;
      showToast(this, ABILITIES[id].ult ? '기세가 가득 차면 쓸 수 있다' : `${Math.ceil(cd)}초 뒤에 다시 쓸 수 있다`);
    }
  }

  /** 손을 쓴 자리의 연출: 차일은 달려가 던지거나 파고, 마왕은 손끝에서 검은 기운이 뻗는다 */
  private drawCast(id: AbilityId, at: Pt, r: number): void {
    const maou = this.d.map.hero.token === 'maou';
    if (maou) {
      const line = this.add.graphics().setDepth(9);
      line.lineStyle(4, 0xd7b0ff, 0.8).lineBetween(this.hero.x, this.hero.y, at.x, at.y);
      this.tweens.add({ targets: line, alpha: 0, duration: 400, onComplete: () => line.destroy() });
      this.tweens.add({ targets: this.hero, scale: 1.12, duration: 120, yoyo: true });
    } else {
      const home = this.heroHome();
      this.tweens.killTweensOf(this.hero);
      this.hero.setPosition(home.x, home.y);
      this.tweens.add({ targets: this.hero, x: home.x + (at.x - home.x) * 0.35, y: home.y + (at.y - home.y) * 0.35, duration: 220, ease: 'Cubic.easeOut', yoyo: true, hold: 200 });
    }
    const color = id === 'crush' || id === 'collapse' ? 0xd7b0ff : id === 'ditch' ? 0xc8a070 : 0xf0c56c;
    const ring = this.add.circle(at.x, at.y, r, color, 0.25).setStrokeStyle(4, color).setDepth(9);
    const implode = id === 'crush' || id === 'collapse';
    ring.setScale(implode ? 1 : 0.3);
    this.tweens.add({ targets: ring, scale: implode ? 0.3 : 1, alpha: 0, duration: id === 'ult' || id === 'collapse' ? 700 : 450, ease: implode ? 'Cubic.easeIn' : 'Cubic.easeOut', onComplete: () => ring.destroy() });
    const big = id === 'ult' || id === 'collapse';
    if (implode && this.textures.exists('prop.crack_mark')) {
      // 마왕의 중력: 갈라진 땅(화면 그림 U08)이 잠깐 남는다
      const crack = this.add.image(at.x, at.y, 'prop.crack_mark').setDisplaySize(r * 2, r * 2).setDepth(2).setAlpha(0.95);
      this.tweens.add({ targets: crack, alpha: 0, delay: big ? 1400 : 700, duration: 900, onComplete: () => crack.destroy() });
    }
    if (big) this.banner(ABILITIES[id].name, id === 'collapse' ? '#d7b0ff' : COLORS.quote);
    playSfx(big ? 'ult' : id === 'ditch' ? 'dig' : id === 'throw' ? 'thud' : 'crest', { pitch: id === 'crush' ? 0.7 : 1 });
    if (fxOn()) this.cameras.main.shake(big ? 320 : 140, big ? 0.012 : 0.005);
    burst(this, at.x, at.y, { tint: implode ? [0xd7b0ff, 0x7a4ab8, 0xffffff] : id === 'ditch' ? [0x9a7a52, 0xc8a070] : [0xf0c56c, 0xffe8a8], count: big ? 34 : 14, speed: big ? 260 : 150, life: big ? 640 : 420, depth: 12, add: id !== 'ditch' });
  }

  private confirmBait(): void {
    if (!this.d.canCast('bait')) return;
    const was = this.paused;
    this.paused = true;
    const root = this.add.container(0, 0).setDepth(45);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 760, 330, { alpha: 0.97, stroke: 0xb17ad1, strokeWidth: 3, tint: 0xd8c0ff }));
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
        this.d.cast('bait', { x: 0, y: 0 }, fx);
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
    h.add(this.add.rectangle(380, 26, 230, 14, 0x23301f).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border));
    h.add(this.add.rectangle(380, 26, 230 * d.progress, 14, 0x7fd08a).setOrigin(0, 0.5));
    h.add(addText(this, 618, 16, `${Math.round(d.progress * 100)}%`, { size: 'tiny', color: COLORS.good }));
    // 지킬 곳(칸이 많으면 좁게)
    h.add(addText(this, 330, 50, d.map.goal.name, { size: 'tiny', color: COLORS.text }));
    const cell = Math.min(16, Math.floor(220 / d.goalMax));
    for (let i = 0; i < d.goalMax; i++) {
      h.add(this.add.rectangle(430 + i * cell, 60, cell - 3, 14, i < d.goalHp ? 0xd9a85b : 0x3a3128).setOrigin(0, 0.5));
    }
    // 자원
    const coin = CURRENCY_ICONS[d.map.currency.name];
    const coinX = coin && this.textures.exists(coin) ? 736 : 690;
    if (coinX > 690) h.add(this.add.image(710, 30, coin).setDisplaySize(42, 42));
    h.add(addText(this, coinX, 10, `${d.map.currency.name} ${d.gold}`, { size: 'heading', bold: true, color: '#f0d080' }));
    h.add(addText(this, 692, 54, `쓰러뜨리면 얻는다 · ${d.map.currency.trickle.every}초마다 +${d.map.currency.trickle.amount}`, { size: 'tiny', color: COLORS.dim }));
    // 다음 물결(정찰이 있으면 더 멀리), 우두머리가 판에 있으면 그 체력
    const boss = d.boss;
    if (boss) {
      h.add(addText(this, 900, 14, `${FOES[boss.kind].name}`, { size: 'tiny', color: COLORS.quote, bold: true }));
      h.add(this.add.rectangle(900, 46, 190, 14, 0x3a3128).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border));
      h.add(this.add.rectangle(900, 46, 190 * Math.max(0, boss.hp / boss.maxHp), 14, 0xf0c56c).setOrigin(0, 0.5));
    } else {
      const up = d.upcoming().slice(0, d.forecast);
      const lines = up.map((u) => {
        const lane = d.map.lanes.find((l) => l.id === u.lane)!.name;
        const extra = u.boss ? ' · 발렌!' : u.strong ? ` (강자 ${u.strong})` : '';
        return `${lane} ${u.count}${extra} · ${Math.max(0, Math.ceil(u.at - d.t))}초`;
      });
      h.add(addText(this, 900, 8, d.forecast > 2 ? '다음 물결(정찰)' : '다음 물결', { size: 'tiny', color: '#ffb080' }));
      h.add(addText(this, 900, 28, lines.join('\n') || '더 오지 않는다', { size: 'tiny', color: COLORS.text, lineSpacing: -2 }));
    }
    // 기세
    h.add(addText(this, 1112, 10, '기세', { size: 'tiny', color: COLORS.accent }));
    for (let i = 0; i < DEF.momentumMax; i++) {
      h.add(this.add.rectangle(1112 + i * 15, 40, 12, 10, i < d.momentum ? 0xf0c56c : 0x3a3128).setOrigin(0, 0.5));
    }
    h.add(addText(this, 1112, 54, `난이도 ${DIFFICULTY_NAMES[d.opts.difficulty]}`, { size: 'tiny', color: COLORS.dim }));
  }

  /**
   * 아래 단추 줄. 단추는 상태(쓸 수 있음 · 고름 · 멈춤 · 빠르기)가 바뀔 때만 다시 만든다 —
   * 0.2초마다 다시 만들면 누르는 도중에 단추가 바뀌어 탭이 사라진다. 쿨타임 숫자는 위에 얹은 글자만 바꾼다.
   */
  private drawBar(): void {
    const b = this.bar;
    const d = this.d;
    if (this.ended) {
      b.removeAll(true);
      this.cdTexts.clear();
      this.barSig = '';
      return;
    }
    const btns = d.map.abilities
      .filter((id) => id !== 'bait' || d.canCast('bait') || d.baitUsed)
      .map((id) => {
        const a = ABILITIES[id];
        const label = id === 'bait' && d.baitUsed ? '(미끼로 보냈다)' : a.name;
        return { id, label, ok: d.canCast(id), major: !!a.ult && d.canCast(id) };
      });
    const sig = JSON.stringify([btns.map((x) => [x.id, x.label, x.ok, x.major]), this.pick, this.paused, this.speed]);
    if (sig !== this.barSig) {
      this.barSig = sig;
      b.removeAll(true);
      this.cdTexts.clear();
      const n = btns.length;
      const gap = 10;
      const bw = Math.min(240, (760 - gap * (n - 1)) / n);
      const left = 30 + bw / 2;
      btns.forEach((x, i) => {
        const on = this.pick === x.id;
        const cx = left + i * (bw + gap);
        b.add(
          addButton(this, cx, BAR_Y, x.label, () => this.toggleAbility(x.id), {
            width: bw,
            height: 72,
            size: x.label.length > 7 ? 'tiny' : 'small',
            disabled: !x.ok && !on,
            major: x.major,
            highlight: on,
            icon: ABILITY_ICONS[x.id],
            onDisabledTap: () => showToast(this, this.whyNot(x.id)),
          }),
        );
        if (!ABILITIES[x.id].ult && x.id !== 'bait') {
          const t = addText(this, cx + bw / 2 - 10, BAR_Y - 34, '', { size: 'tiny', bold: true, color: COLORS.quote, originX: 1 });
          b.add(t);
          this.cdTexts.set(x.id, t);
        }
      });
      b.add(addButton(this, 880, BAR_Y, this.paused ? '▶ 계속' : 'Ⅱ 멈춤', () => this.togglePause(), { width: 160, height: 72, highlight: this.paused }));
      b.add(addButton(this, 1045, BAR_Y, `빠르기 ${this.speed}×`, () => this.toggleSpeed(), { width: 150, height: 72, size: 'small' }));
      b.add(addButton(this, 1190, BAR_Y, '메뉴', () => this.openMenu(), { width: 110, height: 72, size: 'small', icon: 'icon.menu' }));
    }
    for (const [id, t] of this.cdTexts) {
      const cd = d.cds[id] ?? 0;
      t.setText(cd > 0 ? `${Math.ceil(cd)}초` : '');
    }
  }

  /** 손을 지금 못 쓰는 까닭(누른 그때의 값으로) */
  private whyNot(id: AbilityId): string {
    const d = this.d;
    if (id === 'bait') return '이미 보냈다';
    if (ABILITIES[id].ult) return `기세가 가득 차면 쓸 수 있다(${d.momentum}/${DEF.momentumMax})`;
    return `${Math.ceil(d.cds[id] ?? 0)}초 뒤에 다시 쓸 수 있다`;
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
    root.add(addPanel(this, W / 2, H / 2, 480, 360, { alpha: 0.97 }));
    const items: Array<[string, () => void]> = [
      ['처음부터 다시', () => this.scene.restart({ ...this.launch })],
      [
        this.launch.from === 'replay' ? '그만두기' : this.launch.from === 'practice' ? '연습 그만두기' : '타이틀로(이 전투부터 이어짐)',
        () => (offStory(this.launch.from) ? quitSub(this, this.launch.from) : (this.scene.stop('Story'), this.scene.start('Title'))),
      ],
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

  private floatAt(x: number, y: number, text: string, color: string, minor = false): void {
    if (minor && ++this.floats > MAX_FLOATS) return;
    const t = addText(this, x, y, text, { size: minor ? 'tiny' : 'small', bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(12);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, delay: 300, duration: 700, onComplete: () => t.destroy() });
  }

  /** 탑 · 아군이 치는 모습: 날아가는 돌 · 화살 · 항아리, 찌르는 창, 내리꽂는 검은 창 */
  private drawShot(fromB: Pt, toB: Pt, kind: TowerKind | 'ally' | 'hero'): void {
    if (++this.shots > MAX_SHOTS || !fxOn()) return;
    const from = kind === 'hero' ? { x: this.hero.x, y: this.hero.y } : this.P(fromB);
    const to = this.P(toB);
    const color = SHOT_COLOR[kind];
    if (kind === 'spear' || kind === 'lance' || kind === 'archers') {
      const g = this.add.graphics().setDepth(8);
      g.lineStyle(kind === 'lance' ? 5 : 2, color, 0.9).lineBetween(from.x, from.y, to.x, to.y);
      this.tweens.add({ targets: g, alpha: 0, duration: kind === 'lance' ? 260 : 140, onComplete: () => g.destroy() });
      return;
    }
    const dot = this.add.circle(from.x, from.y, kind === 'oil' ? 7 : 4, color).setDepth(8);
    const arc = kind === 'oil' || kind === 'sling' ? 40 : 0;
    const k = { t: 0 };
    this.tweens.add({
      targets: k,
      t: 1,
      duration: kind === 'oil' ? 300 : 180,
      onUpdate: () => dot.setPosition(from.x + (to.x - from.x) * k.t, from.y + (to.y - from.y) * k.t - Math.sin(k.t * Math.PI) * arc),
      onComplete: () => {
        dot.destroy();
        if (kind === 'oil') {
          const lv = TOWERS.oil.levels[0];
          const fire = this.add.circle(to.x, to.y, lv.splash ?? 60, 0xff7a2a, 0.35).setDepth(8);
          this.tweens.add({ targets: fire, alpha: 0, scale: 1.2, duration: 380, onComplete: () => fire.destroy() });
          playSfx('whoosh', { volume: 0.4, pitch: 0.7 });
        }
      },
    });
  }

  // ───────── 끝 ─────────

  private async finish(): Promise<void> {
    const r = this.d.result!;
    this.pick = null;
    this.aim.setVisible(false);
    this.closePanel();
    this.bar.removeAll(true);
    const d = this.d;
    if (r.win) {
      recordBattle(this.launch.id, r.code, r.stars, this.launch.from === 'story' ? (this.launch.extra ?? {}) : undefined);
      announceAchievements(this);
      playBgm(null);
      await (d.map.winFx === 'sword' ? this.swordBreaks() : this.spiritsFall());
      const lost = d.lost.length ? ` · 쓰러진 이: ${d.lost.map((id) => this.allyName(id)).join(', ')}` : '';
      const checks = (r.checks ?? []).map((c) => `${c.ok ? '✓' : '·'} ${c.text}`).join('   ');
      const detail = `${r.text}\n${starText(r.stars)}  ✓ 이기기   ${checks}\n남은 내구도 ${d.goalHp} / ${d.goalMax} · 세운 탑 ${d.stats.built} · 강화 ${d.stats.upgrades} · 손 ${d.stats.casts}${lost}`;
      resultPanel(this, '디펜스전 승리', r.title, detail, [
        ['계속', () => returnToStory(this, this.launch.from, { id: this.launch.id, code: r.code, stars: r.stars } satisfies BattleOutcome)],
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
    if (offStory(this.launch.from)) buttons.push(['그만두기', () => quitSub(this, this.launch.from)]);
    resultPanel(
      this,
      '디펜스전 패배',
      r.title,
      `${josa(d.map.goal.name, '을')} 지키지 못했다. ${d.map.progressLabel} ${Math.round(d.progress * 100)}%\n갑옷 입은 강자에게는 강화한 탑이나 강자에 센 탑을. 길 위를 막으면 탑이 칠 시간을 번다.`,
      buttons,
    );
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

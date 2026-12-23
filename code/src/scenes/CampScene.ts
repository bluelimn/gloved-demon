import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { ADVISORS, ASPECTS, CAMP, CAMP_LAYOUTS, CampGame, scoreOf, truthOf, type Aspect, type CampLayout, type Seen } from '../minigame/camp';
import { fxOn } from '../options';
import { MINIGAMES } from '../story/routes';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { josa } from '../ui/josa';
import { addText } from '../ui/text';
import { tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { announceAchievements } from '../ui/achievementToast';
import { recordMinigame } from '../game/bookshelf';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const MAP = { x: 32, y: 112, w: 820, h: 600 };
const SIDE = { x: 872, w: 380 };
const BADGE = { w: 40, h: 24, gap: 4 };
const SEEN_FILL: Record<Seen, number> = { good: 0x4f8a45, bad: 0x9a3f2e, '?': 0x3a342d };
const SEEN_MARK: Record<Seen, string> = { good: '○', bad: '×', '?': '?' };

interface Launch {
  from?: SubFrom;
  layout?: number;
}

/** 지도 좌표(0~1) → 화면 */
const px = (x: number) => MAP.x + 24 + x * (MAP.w - 48);
const py = (y: number) => MAP.y + 24 + y * (MAP.h - 48);

/**
 * MG04 「야영지 고르기」 화면(minigame/camp.ts).
 * 왼쪽: 지도와 자리 여섯(자리마다 물 · 땅 · 바람 · 밥 배지 — ○ 분명히 좋음, × 분명히 나쁨, ? 모름).
 * 오른쪽: 동료 넷. 두 사람에게만 「묻기」 — 그 사람 몫의 ? 가 참값으로 바뀐다. 자리를 탭해 고르고 「여기에 불을 피운다」.
 */
export class CampScene extends Phaser.Scene {
  private g!: CampGame;
  private launch: Launch = {};
  private selected: number | null = null;
  private badges: Array<Record<Aspect, Phaser.GameObjects.Container>> = [];
  private rings: Phaser.GameObjects.Arc[] = [];
  private cards = new Map<Aspect, Phaser.GameObjects.Container>();
  private speech!: Phaser.GameObjects.Container;
  private sub!: Phaser.GameObjects.Text;
  private confirm: Phaser.GameObjects.Container | null = null;
  private busy = false;

  constructor() {
    super('Camp');
  }

  create(data: Launch): void {
    fitCamera(this);
    const layout = data?.layout ?? Math.floor(Math.random() * CAMP_LAYOUTS.length);
    this.launch = { from: data?.from ?? 'story', layout };
    this.g = new CampGame(layout);
    this.selected = null;
    this.badges = [];
    this.rings = [];
    this.cards = new Map();
    this.confirm = null;
    this.busy = false;
    this.cameras.main.setBackgroundColor('#0d0b09');
    const tokens = ASPECTS.map((a) => `token.${ADVISORS[a].id}`);
    void loadAssets(this, ['bg.forest_camp', 'token.chail', ...tokens]).then(() => this.build());
  }

  private build(): void {
    if (this.textures.exists('bg.forest_camp')) {
      const bg = this.add.image(W / 2, H / 2, 'bg.forest_camp');
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.72).setOrigin(0);
    addText(this, 32, 18, `미니게임 「${MINIGAMES.MG04.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    this.sub = addText(this, 32, 66, '', { size: 'small', color: COLORS.silver });

    this.drawMap(this.g.layout);
    this.g.spots.forEach((_, i) => this.drawSpot(i));
    this.drawSide();
    this.refresh();

    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('jig');
    introPanel(
      this,
      `「${MINIGAMES.MG04.name}」`,
      `사흘 길의 첫 밤. 다섯이 쉴 자리를 고른다.\n` +
        `자리마다 물길 · 땅 · 바람 · 먹을 것 — 차일의 눈에 ○(좋음) · ×(나쁨)는 분명히 보이지만, ?는 알 수 없다.\n` +
        `동료에게 물으면 그 사람 몫의 ?가 드러난다. 단, ${CAMP.asks}사람에게만 물을 수 있다.\n` +
        `넷 다 좋은 자리는 하나뿐. 누구에게 물을지 먼저 생각해요.`,
      () => undefined,
    );
  }

  /** 지도: 풀밭 위에 물줄기 · 웅덩이 · 나무 · 바위 · 덤불 · 둔덕 · 폐허 · 표지석 */
  private drawMap(layout: CampLayout): void {
    this.add.rectangle(MAP.x, MAP.y, MAP.w, MAP.h, 0x2a3322, 0.96).setOrigin(0).setStrokeStyle(3, COLORS.border);
    const g = this.add.graphics();
    const R = (r = 0.04) => r * (MAP.w - 48);
    // 흙길 자국(얼룩)
    g.fillStyle(0x323c28, 1);
    for (let i = 0; i < 14; i++) g.fillEllipse(MAP.x + 60 + ((i * 137) % (MAP.w - 120)), MAP.y + 50 + ((i * 89) % (MAP.h - 100)), 90, 40);
    for (const d of layout.deco) {
      const r = R(d.r);
      if (d.k === 'stream') {
        g.lineStyle(26, 0x2f5a78, 1);
        g.strokePoints(d.pts.map(([x, y]) => new Phaser.Math.Vector2(px(x), py(y))), false);
        g.lineStyle(10, 0x4a8ac8, 0.8);
        g.strokePoints(d.pts.map(([x, y]) => new Phaser.Math.Vector2(px(x), py(y))), false);
        continue;
      }
      for (const [x, y] of d.pts) {
        const cx = px(x);
        const cy = py(y);
        switch (d.k) {
          case 'pool':
            g.fillStyle(0x2f5a78, 1).fillEllipse(cx, cy, r * 2.4, r * 1.6);
            g.fillStyle(0x4a8ac8, 0.7).fillEllipse(cx - r * 0.2, cy - r * 0.1, r * 1.4, r * 0.8);
            break;
          case 'tree':
            g.fillStyle(0x000000, 0.3).fillEllipse(cx + 6, cy + r * 0.7, r * 2, r * 0.8);
            g.fillStyle(0x1f3a22, 1).fillCircle(cx, cy, r);
            g.fillStyle(0x2f5530, 1).fillCircle(cx - r * 0.25, cy - r * 0.25, r * 0.65);
            break;
          case 'rock':
            g.fillStyle(0x000000, 0.3).fillEllipse(cx + 5, cy + r * 0.6, r * 2.2, r * 0.9);
            g.fillStyle(0x6b665c, 1).fillEllipse(cx, cy, r * 2.2, r * 1.5);
            g.fillStyle(0x8a8478, 1).fillEllipse(cx - r * 0.3, cy - r * 0.25, r * 1.2, r * 0.7);
            break;
          case 'bush':
            g.fillStyle(0x3d5a2a, 1).fillCircle(cx, cy, r * 1.6);
            g.fillStyle(0xb8404a, 1);
            for (let k = 0; k < 4; k++) g.fillCircle(cx + Math.cos(k * 1.7) * r * 0.9, cy + Math.sin(k * 1.7) * r * 0.9, 3);
            break;
          case 'hill':
            g.fillStyle(0x3a4630, 1).fillEllipse(cx, cy, r * 2.6, r * 1.6);
            g.lineStyle(2, 0x4a5a3c, 1).strokeEllipse(cx, cy, r * 1.6, r * 0.9);
            break;
          case 'ruin':
            g.fillStyle(0x5a4a3a, 1).fillRect(cx - r, cy - r * 0.5, r * 2, r * 0.45);
            g.fillStyle(0x6e5c48, 1).fillRect(cx - r, cy - r * 0.5, r * 0.4, r * 1.3);
            g.fillStyle(0x4a3c30, 1).fillRect(cx + r * 0.3, cy + r * 0.2, r * 0.5, r * 0.4);
            break;
          case 'stone':
            g.fillStyle(0x8a8478, 1).fillRoundedRect(cx - r * 0.5, cy - r * 1.4, r, r * 1.6, 4);
            g.fillStyle(0x000000, 0.3).fillEllipse(cx, cy + r * 0.3, r * 1.6, r * 0.5);
            break;
        }
      }
    }
    addText(this, MAP.x + MAP.w - 14, MAP.y + MAP.h - 10, `「${layout.name}」`, { size: 'tiny', color: COLORS.dim, originX: 1, originY: 1 });
  }

  private drawSpot(i: number): void {
    const s = this.g.spots[i];
    const x = px(s.x);
    const y = py(s.y);
    const ring = this.add.circle(x, y, 30).setStrokeStyle(4, COLORS.majorHex).setVisible(false);
    this.rings.push(ring);
    const pin = this.add.circle(x, y, 22, 0x2a1d14, 0.95).setStrokeStyle(3, COLORS.accentHex);
    pin.setInteractive({ useHandCursor: true });
    pin.on('pointerup', () => this.select(i));
    addText(this, x, y, String(i + 1), { size: 'small', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 });
    const label = addText(this, x, y + 28, s.name, { size: 'tiny', bold: true, color: COLORS.text, originX: 0.5 }).setStroke('#000000', 4);
    label.setInteractive({ useHandCursor: true }).on('pointerup', () => this.select(i));
    const row = {} as Record<Aspect, Phaser.GameObjects.Container>;
    const total = ASPECTS.length * BADGE.w + (ASPECTS.length - 1) * BADGE.gap;
    ASPECTS.forEach((a, k) => {
      const bx = x - total / 2 + BADGE.w / 2 + k * (BADGE.w + BADGE.gap);
      row[a] = this.add.container(bx, y + 66);
    });
    this.badges.push(row);
  }

  private paintBadge(i: number, a: Aspect): void {
    const c = this.badges[i][a];
    c.removeAll(true);
    const v = this.g.shown(i, a);
    const asked = this.g.spots[i].seen[a] === '?' && v !== '?';
    c.add(this.add.rectangle(0, 0, BADGE.w, BADGE.h, SEEN_FILL[v], v === '?' ? 0.85 : 1).setStrokeStyle(asked ? 2 : 1, asked ? COLORS.majorHex : 0x000000, asked ? 1 : 0.5));
    c.add(addText(this, 0, -1, `${ADVISORS[a].short}${SEEN_MARK[v]}`, { px: 13, bold: true, color: v === '?' ? COLORS.silver : '#ffffff', originX: 0.5, originY: 0.5 }));
  }

  private drawSide(): void {
    const x0 = SIDE.x;
    addPanel(this, x0 + SIDE.w / 2, 112 + 180, SIDE.w, 360, { alpha: 0.9 });
    ASPECTS.forEach((a, k) => {
      const v = ADVISORS[a];
      const y = 112 + 48 + k * 88;
      const key = this.textures.exists(`token.${v.id}`) ? `token.${v.id}` : tokenPlaceholder(this, { token: v.id, name: v.name, color: v.color });
      this.add.image(x0 + 50, y, key).setDisplaySize(68, 68);
      this.add.circle(x0 + 50, y, 35).setStrokeStyle(3, Phaser.Display.Color.HexStringToColor(v.color).color);
      addText(this, x0 + 96, y - 26, v.name, { size: 'small', bold: true, color: v.color });
      addText(this, x0 + 96, y + 4, `${josa(v.label, '을')} 본다`, { size: 'tiny', color: COLORS.silver });
      this.cards.set(a, this.add.container(x0 + SIDE.w - 70, y));
    });
    this.speech = this.add.container(0, 0);
  }

  private refresh(): void {
    this.g.spots.forEach((_, i) => ASPECTS.forEach((a) => this.paintBadge(i, a)));
    this.rings.forEach((r, i) => r.setVisible(i === this.selected));
    for (const a of ASPECTS) {
      const c = this.cards.get(a)!;
      c.removeAll(true);
      if (this.g.heard.includes(a)) c.add(addText(this, 0, 0, '물었다 ✓', { size: 'small', bold: true, color: COLORS.good, originX: 0.5, originY: 0.5 }));
      else
        c.add(
          addButton(this, 0, 0, '묻기', () => this.ask(a), {
            width: 110,
            height: 54,
            disabled: !this.g.canAsk || this.g.done,
            highlight: this.g.canAsk,
            onDisabledTap: () => this.say('차일', `이미 ${CAMP.asks}사람에게 물었다. 나머지는 내가 판단해야 한다.`),
          }),
        );
    }
    const n = this.g.heard.length;
    this.sub.setText(
      this.g.done
        ? '불을 피웠다.'
        : n < CAMP.asks
          ? `누구에게 물을까 — 물은 사람 ${n} / ${CAMP.asks}. 자리를 탭하면 차일의 생각이 보인다.`
          : '이제 불 피울 자리를 골라요. 자리를 탭하고 「여기에 불을 피운다」.',
    );
    this.confirm?.destroy();
    const ready = this.g.canPick && this.selected !== null;
    const label = this.selected === null ? '자리를 골라요' : `「${this.g.spots[this.selected].name}」에 불을 피운다`;
    this.confirm = addButton(this, SIDE.x + SIDE.w / 2, 682, label, () => this.pick(), {
      width: SIDE.w,
      height: 64,
      size: 'small',
      major: ready,
      disabled: !ready,
      onDisabledTap: () => this.say('차일', this.g.canPick ? '어디에 불을 피울지, 먼저 자리를 탭하자.' : `먼저 ${CAMP.asks}사람에게 물어보자. 아직 ${CAMP.asks - n}사람.`),
    });
  }

  /** 오른쪽 아래 말풍선 */
  private say(who: string, text: string, color: string = COLORS.accent): void {
    this.speech.removeAll(true);
    const x0 = SIDE.x;
    const y0 = 484;
    this.speech.add(addPanel(this, x0 + SIDE.w / 2, y0 + 80, SIDE.w, 160, { alpha: 0.95 }));
    this.speech.add(addText(this, x0 + 26, y0 + 24, who, { size: 'tiny', bold: true, color }));
    this.speech.add(addText(this, x0 + 26, y0 + 48, text, { px: 15, color: COLORS.text, wrap: SIDE.w - 52, lineSpacing: 3 }));
  }

  private select(i: number): void {
    if (this.busy || this.g.done) return;
    this.selected = i;
    playSfx('ui.tap');
    const s = this.g.spots[i];
    const known = this.g.heard.filter((a) => s.seen[a] === '?').map((a) => `${ADVISORS[a].name}: ${s.hidden[a]?.[1]}`);
    this.say(`${i + 1}. ${s.name}`, [s.look, ...known].join('\n'));
    this.refresh();
  }

  private ask(a: Aspect): void {
    if (this.busy) return;
    const told = this.g.ask(a);
    if (!told) return;
    const v = ADVISORS[a];
    playSfx('choice.minor');
    const lines = told.map((t) => `${t.good ? '○' : '×'} ${this.g.spots[t.spot].name} — ${t.why}`);
    this.say(v.name, [v.ask, ...lines].join('\n'), v.color);
    this.refresh();
    if (fxOn()) for (const t of told) this.flip(this.badges[t.spot][a]);
  }

  private flip(c: Phaser.GameObjects.Container): void {
    c.setScale(1, 0.1);
    this.tweens.add({ targets: c, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
  }

  private pick(): void {
    if (this.busy || this.selected === null || !this.g.pick(this.selected)) return;
    this.busy = true;
    const i = this.selected;
    const s = this.g.spots[i];
    playSfx('glove');
    this.refresh();
    // 남은 ? 를 모두 뒤집는다
    this.g.spots.forEach((spot, k) =>
      ASPECTS.forEach((a) => {
        if (spot.seen[a] === '?' && !this.g.heard.includes(a) && fxOn()) this.flip(this.badges[k][a]);
      }),
    );
    // 모닥불
    const fire = this.add.circle(px(s.x), py(s.y), 16, 0xff8a3a, 0.95).setBlendMode(Phaser.BlendModes.ADD);
    if (fxOn()) this.tweens.add({ targets: fire, scale: 1.5, alpha: 0.6, duration: 380, yoyo: true, repeat: -1 });

    // 밤새 일어난 일: 물어본 사람은 기뻐하거나 투덜대고, 묻지 않은 사람 몫이 나빴으면 그 일이 일어난다
    const beats: Array<[string, string, string]> = [];
    for (const a of ASPECTS) {
      const v = ADVISORS[a];
      const good = truthOf(s, a);
      if (this.g.heard.includes(a)) beats.push([v.name, good ? v.pleased : v.grumble, v.color]);
      else if (!good) beats.push(['그날 밤', v.unasked, COLORS.silver]);
    }
    if (!beats.length) beats.push(['그날 밤', '다섯 모두 깊이 잠들었다.', COLORS.silver]);
    let k = 0;
    const next = () => {
      if (k >= beats.length) return this.finish();
      const [who, text, color] = beats[k++];
      this.say(who, text, color);
      this.time.delayedCall(1900, next);
    };
    this.time.delayedCall(700, next);
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG04', r);
    announceAchievements(this);
    const s = this.g.spots[this.g.picked!];
    const goods = ASPECTS.filter((a) => truthOf(s, a)).map((a) => ADVISORS[a].label);
    const bads = ASPECTS.filter((a) => !truthOf(s, a)).map((a) => ADVISORS[a].label);
    const heard = this.g.heard.map((a) => ADVISORS[a].name);
    const heeded = this.g.heard.filter((a) => truthOf(s, a)).map((a) => ADVISORS[a].name);
    const best = this.g.spots.find((x) => scoreOf(x) === 4);
    const lines = [
      `고른 자리: 「${s.name}」 — 좋음 ${goods.join(' · ') || '없음'}${bads.length ? ` / 나쁨 ${bads.join(' · ')}` : ''}`,
      `물어본 사람: ${heard.join(' · ')}${heeded.length ? ` — ${heeded.join(' · ')}의 말을 따랐다` : ' — 누구의 말도 따르지 못했다'}`,
      r < 2 && best ? `넷 다 좋은 자리는 「${best.name}」였다.` : '',
    ].filter(Boolean);
    resultPanel(this, `「${MINIGAMES.MG04.name}」 끝`, MINIGAMES.MG04.results[r], lines.join('\n'), [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r, extra: { heeded: this.g.heeded } })],
    ]);
  }
}

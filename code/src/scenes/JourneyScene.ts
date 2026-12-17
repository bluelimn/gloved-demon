import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { isBgmKey, playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { DEFAULT_PARTY, JOURNEYS, neighbors, NODE_COLORS, NODE_TYPE_NAMES, type JourneyMap } from '../journey/maps';
import { CHAPTERS } from '../story/routes';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import { returnToStory, type SubFrom } from './sub';

const MX = 50;
const MY = 104;
const MW = 1180;
const MH = 500;
const INK = '#3a2a18';

export interface JourneyLaunch {
  id: string;
  at: string;
  visited: string[];
  from: SubFrom;
}

/**
 * 여정 지도 화면(설계서 5장, 켈리game 노드 지도를 이 게임에 맞게 줄임).
 * 양피지 위 노드: 지금 있는 곳의 이웃을 탭하면 일행이 길을 따라 걸어가고, 도착한 노드를 이야기로 돌려준다.
 */
export class JourneyScene extends Phaser.Scene {
  private launch!: JourneyLaunch;
  private map!: JourneyMap;
  private marker!: Phaser.GameObjects.Container;
  private trail!: Phaser.GameObjects.Graphics;
  private layer!: Phaser.GameObjects.Container;
  private panel!: Phaser.GameObjects.Container;
  private walking = false;

  constructor() {
    super('Journey');
  }

  create(data: JourneyLaunch): void {
    fitCamera(this);
    this.launch = data;
    this.walking = false;
    this.map = JOURNEYS[data.id];
    this.cameras.main.setBackgroundColor(0x2a2116);
    if (!this.map) {
      showToast(this, `모르는 지도: ${data.id}`);
      this.time.delayedCall(600, () => returnToStory(this, data.from, null));
      return;
    }
    void loadAssets(this, [...(this.map.party ?? DEFAULT_PARTY).map((p) => `token.${p.token}`), 'ui.parchment']).then(() => this.build());
  }

  private at(): string {
    return this.map.nodes[this.launch.at] ? this.launch.at : this.map.start;
  }

  private S(x: number, y: number): { x: number; y: number } {
    return { x: MX + x, y: MY + y };
  }

  private build(): void {
    const m = this.map;
    const paper = this.textures.exists('ui.parchment');
    // 양피지 바탕: 그림(화면 그림 U09)이 있으면 화면 가득, 없으면 켈리game 지도와 같은 결을 코드로 — 숲 덩어리와 개울은 코드로 그린다
    if (paper) this.add.image(0, 0, 'ui.parchment').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    const g = this.add.graphics();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    if (!paper) {
      g.fillStyle(0xcdb98e).fillRect(MX, MY, MW, MH);
      for (let i = 0; i < (MW * MH) / 600; i++) {
        g.fillStyle(rnd() < 0.5 ? 0xbfa978 : 0xd8c69d, 0.6).fillRect(MX + 2 + rnd() * (MW - 6), MY + 2 + rnd() * (MH - 6), 2, 1);
      }
    }
    for (const [x, y, r] of m.forest) {
      for (let k = 0; k < 14; k++) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() * r * 0.8;
        const p = this.S(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7);
        g.fillStyle(rnd() < 0.5 ? 0x7d8a58 : 0x6d7a4a, 0.55).fillCircle(p.x, p.y, 16 + rnd() * 18);
      }
    }
    for (const line of m.streams) {
      g.lineStyle(7, 0x6f93a8, 0.75);
      g.beginPath();
      line.forEach(([x, y], i) => (i ? g.lineTo(MX + x, MY + y) : g.moveTo(MX + x, MY + y)));
      g.strokePath();
    }
    if (!paper) g.lineStyle(3, 0x6b5232).strokeRect(MX, MY, MW, MH);

    addText(this, 40, 24, `여정 — ${m.name}`, { size: 'heading', bold: true, color: paper ? INK : COLORS.accent, shadow: !paper });
    addText(this, 42, 70, CHAPTERS[m.chapter]?.title ?? '', { size: 'tiny', color: paper ? '#5a4126' : COLORS.silver, shadow: !paper });
    this.trail = this.add.graphics().setDepth(3);
    this.layer = this.add.container(0, 0).setDepth(2);
    this.panel = this.add.container(0, 0).setDepth(10);

    const body: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 22, 44, 12, 0x000000, 0.35)];
    const party = m.party ?? DEFAULT_PARTY;
    party.forEach((who, i) => {
      // 뒤 사람은 조금 작게 왼쪽에, 마지막(주인공)은 크게 앞에
      const last = i === party.length - 1;
      const key = `token.${who.token}`;
      const tex = this.textures.exists(key) ? key : tokenPlaceholder(this, { token: who.token, name: who.name, color: who.color });
      const r = last ? 20 : 15;
      body.push(this.add.image(last ? 6 : -16 + i * 4, 0, tex).setDisplaySize(r * 2, r * 2));
    });
    const here = m.nodes[this.at()];
    const p = this.S(here.x, here.y);
    this.marker = this.add.container(p.x, p.y - 26, body).setDepth(5);
    this.tweens.add({ targets: this.marker, y: p.y - 30, duration: 500, yoyo: true, repeat: -1 });

    playBgm(isBgmKey(m.bgm) ? m.bgm : 'journey');
    this.redraw();
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  private redraw(): void {
    const m = this.map;
    this.layer.removeAll(true);
    const L = this.layer;
    const at = this.at();
    const visited = new Set([...this.launch.visited, at]);
    const reach = this.walking ? [] : neighbors(m, at, [...visited]);
    const g = this.add.graphics();
    L.add(g);
    const drawn = new Set<string>();
    for (const [id, n] of Object.entries(m.nodes)) {
      for (const to of n.links) {
        const key = [id, to].sort().join('-');
        if (drawn.has(key)) continue;
        drawn.add(key);
        const a = this.S(n.x, n.y);
        const b = this.S(m.nodes[to].x, m.nodes[to].y);
        // 점선 길
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        for (let t = 0; t < len; t += 14) {
          const k = t / len;
          const k2 = Math.min(1, (t + 8) / len);
          g.lineStyle(3, 0x7a5c38, 0.85).lineBetween(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.x + (b.x - a.x) * k2, a.y + (b.y - a.y) * k2);
        }
      }
    }
    for (const [id, n] of Object.entries(m.nodes)) {
      const p = this.S(n.x, n.y);
      const r = reach.find((x) => x.id === id);
      if (r && !r.locked) {
        const ring = this.add.circle(p.x, p.y, 22, 0xffffff, 0).setStrokeStyle(3, COLORS.accentHex);
        this.tweens.add({ targets: ring, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
        L.add(ring);
      }
      g.fillStyle(0x3a2a18, 1).fillCircle(p.x, p.y, 15);
      g.fillStyle(NODE_COLORS[n.type], r?.locked ? 0.45 : 1).fillCircle(p.x, p.y, 12);
      if (visited.has(id) && id !== at) L.add(addText(this, p.x, p.y, '✓', { size: 'small', bold: true, color: INK, originX: 0.5, originY: 0.5 }));
      L.add(addText(this, p.x, p.y + 20, n.name, { size: 'small', bold: true, color: INK, originX: 0.5, shadow: false }));
      L.add(addText(this, p.x, p.y + 44, NODE_TYPE_NAMES[n.type], { size: 'tiny', color: '#5a4126', originX: 0.5, shadow: false }));
      if (r) {
        const zone = this.add.zone(p.x, p.y + 10, 120, 90).setInteractive({ useHandCursor: true });
        zone.on('pointerup', () => this.go(id, r.locked));
        L.add(zone);
      }
    }
    this.drawPanel();
  }

  private drawPanel(text?: string): void {
    const P = this.panel;
    P.removeAll(true);
    const here = this.map.nodes[this.at()];
    P.add(this.add.rectangle(MX, MY + MH + 14, MW, 130, COLORS.panel, 0.94).setOrigin(0).setStrokeStyle(1, COLORS.border));
    P.add(addText(this, MX + 20, MY + MH + 28, `${here.name} — ${NODE_TYPE_NAMES[here.type]}`, { size: 'body', bold: true, color: COLORS.accent }));
    P.add(addText(this, MX + 20, MY + MH + 68, text ?? here.desc, { size: 'small', color: COLORS.text, wrap: MW - 360 }));
    P.add(
      addText(this, MX + MW - 20, MY + MH + 30, this.walking ? '걷는 중…' : '금빛 고리가 갈 수 있는 곳\n탭하면 그쪽으로 걷는다', {
        size: 'tiny',
        color: COLORS.dim,
        originX: 1,
        align: 'right',
        lineSpacing: 4,
      }),
    );
  }

  private async go(id: string, locked: boolean): Promise<void> {
    if (this.walking) return;
    const n = this.map.nodes[id];
    if (locked) {
      playSfx('ui.back');
      this.drawPanel(n.lockText ?? '아직 갈 수 없다.');
      return;
    }
    this.walking = true;
    this.redraw();
    playSfx('ui.tap');
    const from = this.map.nodes[this.at()];
    await this.walk(from.x, from.y, n.x, n.y);
    this.launch.at = id;
    this.time.delayedCall(250, () => returnToStory(this, this.launch.from, { node: id }));
  }

  /** 길을 따라 걷는다: 발자국을 남기고, 화면을 누르면 빨리 걷는다 */
  private walk(x0: number, y0: number, x1: number, y1: number): Promise<void> {
    const a = this.S(x0, y0);
    const b = this.S(x1, y1);
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    this.tweens.killTweensOf(this.marker);
    let foot = 0;
    let last = 0;
    return new Promise((resolve) => {
      const tw = this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: Math.max(600, dist * 5),
        onUpdate: (t) => {
          const k = t.getValue() ?? 1;
          const x = a.x + (b.x - a.x) * k;
          const y = a.y + (b.y - a.y) * k;
          const d = k * dist;
          this.marker.setPosition(x, y - 26 - Math.abs(Math.sin(d * 0.08)) * 4);
          if (d - last >= 12) {
            last = d;
            foot += 1;
            if (foot % 2) playSfx('step', { volume: 0.5 });
            const nx = -(b.y - a.y) / dist;
            const ny = (b.x - a.x) / dist;
            const side = foot % 2 ? 3 : -3;
            this.trail.fillStyle(0x2a1d10, 0.85).fillRect(x + nx * side - 2, y + ny * side - 2, 4, 3);
          }
        },
        onComplete: () => {
          this.input.off('pointerdown', hurry);
          resolve();
        },
      });
      const hurry = () => (tw.timeScale = 3);
      this.input.on('pointerdown', hurry);
    });
  }
}

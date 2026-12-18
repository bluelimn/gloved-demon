import * as Phaser from 'phaser';
import { GAME_HEIGHT as H, GAME_WIDTH as W } from '../config';
import { fxOn } from '../options';

/**
 * 장면의 공기(설계서 8.1 「움직임은 코드로」): 그림 키마다 떠다니는 것(불티·먼지·잎·빛가루·재)과 빛깔을 정한다.
 * 그림이 아직 임시여도 같은 공기가 깔리므로, 그림이 오기 전에도 장면의 느낌이 난다.
 */
export type Air = 'embers' | 'dust' | 'leaves' | 'glimmer' | 'ash' | 'night';

const AIR: Record<string, Air> = {
  'title.bg': 'embers',
  'cg.ch01': 'dust',
  'cg.ch02': 'dust',
  'cg.ch03': 'embers',
  'cg.ch04': 'ash',
  'cg.ch05': 'embers',
  'cg.ch06': 'dust',
  'cg.ch07': 'leaves',
  'cg.ch08': 'glimmer',
  'cg.ch09': 'leaves',
  'cg.ch10': 'leaves',
  'cg.ch11': 'leaves',
  'cg.ch06b': 'dust',
  'cg.ch10b': 'leaves',
  'cg.arthur_p1': 'dust',
  'cg.arthur_p2': 'embers',
  'cg.arthur_p3': 'embers',
  'cg.maou_p1': 'night',
  'cg.maou_p1b': 'night',
  'cg.maou_p2': 'glimmer',
  'cg.maou_p3': 'ash',
  'cg.maou_p3b': 'ash',
  'bg.village_ditch': 'dust',
  'bg.village_square': 'dust',
  'bg.forest_camp': 'embers',
  'bg.zaflan_camp': 'dust',
  'bg.zaflan_camp_b': 'dust',
  'bg.orc_forest': 'ash',
  'bg.morhan_wall': 'night',
  'bg.quarry': 'dust',
  'bg.dorenhatten': 'dust',
  'bg.zaflan_far': 'dust',
  // 용사 1막
  'bg.fort_barracks': 'dust',
  'bg.liben_ash': 'ash',
  'cg.h01': 'leaves',
  'cg.h03': 'embers',
  'cg.h04': 'embers',
  'cg.h04b': 'ash',
  'cg.h04c': 'ash',
  // 3막 전반 · 외전
  'bg.zaflan_city': 'dust',
  'bg.zaflan_plaza': 'dust',
  'bg.old_temple': 'glimmer',
  'bg.ore_pit': 'ash',
  'bg.cart_road': 'leaves',
  'bg.mountain_path': 'dust',
  'bg.karso_gate': 'ash',
  'bg.spirit_grove': 'glimmer',
  'bg.border_village': 'embers',
  'cg.ch18': 'dust',
  'cg.ch20': 'dust',
  'cg.ch20b': 'embers',
  'cg.ch22': 'dust',
  'cg.ch24': 'ash',
  'cg.ch26': 'leaves',
  'cg.ch28': 'dust',
  'cg.ch28b': 'dust',
  'cg.ch30': 'ash',
  'cg.end_chain': 'ash',
  'cg.soen_s1': 'embers',
  'cg.soen_s2': 'leaves',
  'cg.kardan_k1': 'dust',
  'cg.kardan_k2': 'ash',
  // 3막 후반 · 그르 외전 · 용사 2~3막(M5)
  'bg.west_valley': 'dust',
  'bg.refinery': 'embers',
  'bg.mill_inn': 'embers',
  'bg.belluen_canal': 'glimmer',
  'bg.cistern': 'night',
  'bg.grey_canyon': 'dust',
  'bg.dwarf_ruin': 'dust',
  'bg.snow_pass': 'night',
  'bg.rear_camp': 'ash',
  'bg.cage': 'ash',
  'bg.stone_mountain': 'dust',
  'bg.clerk_hall': 'dust',
  'bg.burnt_field': 'ash',
  'bg.ruined_tower': 'leaves',
  'bg.old_mine': 'night',
  'cg.ch32': 'embers',
  'cg.ch34': 'embers',
  'cg.ch34b': 'ash',
  'cg.ch36': 'glimmer',
  'cg.ch38': 'night',
  'cg.ch40': 'dust',
  'cg.ch42': 'dust',
  'cg.ch42b': 'ash',
  'cg.ch44': 'dust',
  'cg.ch44b': 'dust',
  'cg.ch46': 'night',
  'cg.ch48': 'ash',
  'cg.ch48b': 'night',
  'cg.end_ledger': 'ash',
  'cg.gr_g1': 'embers',
  'cg.gr_g2': 'ash',
  'cg.h05': 'dust',
  'cg.h08': 'ash',
  'cg.h09': 'glimmer',
  'cg.h10': 'night',
  'cg.h11': 'ash',
  'cg.h12': 'ash',
  // 4막 · 외전 셋 · 용사 4막(M6)
  'bg.fork_valley': 'dust',
  'bg.mine_refuge': 'night',
  'bg.ash_field': 'ash',
  'bg.supply_post': 'ash',
  'bg.three_banners': 'dust',
  'bg.frost_yard': 'night',
  'bg.dry_marsh': 'dust',
  'bg.quarry_cliff': 'dust',
  'bg.dry_dam': 'dust',
  'bg.baldric_camp': 'dust',
  'bg.stream_camp': 'glimmer',
  'bg.ford_column': 'leaves',
  'bg.hobbit_garden': 'leaves',
  'bg.dwarf_town': 'embers',
  'bg.elf_forest': 'leaves',
  'bg.forest_bog': 'night',
  'bg.front_barracks': 'embers',
  'bg.front_forge': 'embers',
  'cg.ch50': 'dust',
  'cg.ch54': 'embers',
  'cg.ch54b': 'night',
  'cg.ch56': 'night',
  'cg.ch58': 'embers',
  'cg.ch60': 'dust',
  'cg.ch62': 'dust',
  'cg.ch62b': 'dust',
  'cg.ch64': 'dust',
  'cg.ch66': 'leaves',
  'cg.ch66b': 'leaves',
  'cg.end_risen': 'ash',
  'cg.end_river': 'ash',
  'cg.part_dwik': 'dust',
  'cg.part_eiris': 'leaves',
  'cg.part_sam': 'dust',
  'cg.act4': 'embers',
  'cg.sam_s1': 'leaves',
  'cg.sam_s2': 'leaves',
  'cg.dwik_d1': 'embers',
  'cg.dwik_d2': 'dust',
  'cg.eiris_e1': 'ash',
  'cg.eiris_e2': 'leaves',
  'cg.h13': 'dust',
  'cg.h14': 'night',
  'cg.h15': 'embers',
  'cg.h16': 'dust',
};

export function airOf(key: string | null | undefined): Air | null {
  return key ? (AIR[key] ?? null) : null;
}

function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  draw(tex.getContext());
  tex.refresh();
  return key;
}

function leaf(scene: Phaser.Scene): string {
  return canvasTexture(scene, 'fx.leaf', 16, 10, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(8, 5, 7, 3.6, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.lineTo(14, 4);
    ctx.stroke();
  });
}

/** 아래에서 올라오는 불빛 · 위에서 내려앉는 밤빛 */
function grade(scene: Phaser.Scene, kind: 'warm' | 'cool'): string {
  return canvasTexture(scene, `fx.grade.${kind}`, 64, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    if (kind === 'warm') {
      g.addColorStop(0, 'rgba(255,140,60,0)');
      g.addColorStop(0.55, 'rgba(255,140,60,0.05)');
      g.addColorStop(1, 'rgba(255,120,40,0.42)');
    } else {
      g.addColorStop(0, 'rgba(30,40,90,0.5)');
      g.addColorStop(0.6, 'rgba(20,26,60,0.2)');
      g.addColorStop(1, 'rgba(10,12,30,0.05)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
  });
}

type Config = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

const fade = (peak: number) => ({
  onUpdate: (_p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) => Math.sin(t * Math.PI) * peak,
});

function emitterConfig(air: Air): { tex: 'fx.mote' | 'fx.leaf'; cfg: Config } {
  switch (air) {
    case 'embers':
      return {
        tex: 'fx.mote',
        cfg: {
          x: { min: 0, max: W },
          y: { min: H * 0.5, max: H + 20 },
          lifespan: 6500,
          speedX: { min: -12, max: 8 },
          speedY: { min: -32, max: -12 },
          scale: { min: 0.4, max: 1.1 },
          alpha: fade(0.75),
          tint: [0xffc27a, 0xff9a52, 0xffe0a0],
          frequency: 300,
          blendMode: 'ADD',
        },
      };
    case 'dust':
      return {
        tex: 'fx.mote',
        cfg: {
          x: { min: -40, max: W },
          y: { min: 40, max: H * 0.75 },
          lifespan: 9000,
          speedX: { min: 4, max: 16 },
          speedY: { min: -5, max: 4 },
          scale: { min: 0.3, max: 0.8 },
          alpha: fade(0.35),
          tint: 0xffe6b8,
          frequency: 520,
          blendMode: 'ADD',
        },
      };
    case 'leaves':
      return {
        tex: 'fx.leaf',
        cfg: {
          x: { min: -120, max: W * 0.85 },
          y: -16,
          lifespan: 11000,
          speedX: { min: 18, max: 55 },
          speedY: { min: 38, max: 72 },
          rotate: { start: 0, end: 400 },
          scale: { min: 0.8, max: 1.5 },
          alpha: { start: 0.85, end: 0.4 },
          tint: [0x8a9a5b, 0xa58a4a, 0x6f7d45, 0xb79a52],
          frequency: 1100,
        },
      };
    case 'glimmer':
      return {
        tex: 'fx.mote',
        cfg: {
          x: { min: 0, max: W },
          y: { min: 30, max: H * 0.8 },
          lifespan: 5200,
          speedX: { min: -8, max: 8 },
          speedY: { min: -12, max: 4 },
          scale: { min: 0.3, max: 0.9 },
          alpha: fade(0.7),
          tint: [0xbfe8ff, 0x9fd8f0, 0xe8f6ff],
          frequency: 260,
          blendMode: 'ADD',
        },
      };
    case 'ash':
      return {
        tex: 'fx.mote',
        cfg: {
          x: { min: -60, max: W },
          y: -10,
          lifespan: 11000,
          speedX: { min: -6, max: 16 },
          speedY: { min: 16, max: 34 },
          scale: { min: 0.4, max: 1.1 },
          alpha: { start: 0.6, end: 0.2 },
          tint: [0x9a948c, 0x7f7a73, 0xb0a99e],
          frequency: 240,
        },
      };
    case 'night':
      return {
        tex: 'fx.mote',
        cfg: {
          x: { min: 0, max: W },
          y: { min: 0, max: H * 0.7 },
          lifespan: 7000,
          speedX: { min: -4, max: 6 },
          speedY: { min: -3, max: 6 },
          scale: { min: 0.25, max: 0.6 },
          alpha: fade(0.45),
          tint: [0x9fb0d8, 0xc8d4f0],
          frequency: 700,
          blendMode: 'ADD',
        },
      };
  }
}

/** 한 장면의 공기. set(그림 키)로 바꾸면 이전 공기는 천천히 걷힌다. */
export class Ambience {
  private air: Air | null = null;
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private overlay: Phaser.GameObjects.Image | null = null;

  constructor(
    private scene: Phaser.Scene,
    private depth = 1,
  ) {}

  set(key: string | null | undefined): void {
    const air = fxOn() ? airOf(key) : null;
    if (air === this.air) return;
    this.air = air;
    this.clear();
    if (!air) return;
    const { tex, cfg } = emitterConfig(air);
    if (tex === 'fx.leaf') leaf(this.scene);
    const em = this.scene.add.particles(0, 0, tex, cfg).setDepth(this.depth + 0.5);
    // 처음부터 화면에 조금 떠 있게
    em.fastForward(Math.min(4000, Number(cfg.lifespan ?? 4000)));
    this.emitter = em;
    const g = air === 'embers' ? 'warm' : air === 'night' || air === 'ash' ? 'cool' : null;
    if (g) {
      const img = this.scene.add.image(0, 0, grade(this.scene, g)).setOrigin(0).setDisplaySize(W, H).setDepth(this.depth).setAlpha(0);
      if (g === 'warm') img.setBlendMode(Phaser.BlendModes.ADD);
      const peak = g === 'warm' ? 0.55 : air === 'ash' ? 0.45 : 0.85;
      this.scene.tweens.add({ targets: img, alpha: peak, duration: 900 });
      if (g === 'warm') {
        this.scene.tweens.add({ targets: img, alpha: peak * 0.7, delay: 900, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.overlay = img;
    }
  }

  private clear(): void {
    const em = this.emitter;
    if (em) {
      em.stop();
      this.scene.time.delayedCall(12000, () => em.destroy());
    }
    const ov = this.overlay;
    if (ov) {
      this.scene.tweens.killTweensOf(ov);
      this.scene.tweens.add({ targets: ov, alpha: 0, duration: 700, onComplete: () => ov.destroy() });
    }
    this.emitter = null;
    this.overlay = null;
  }
}

/** 동시에 터지고 있는 알갱이 묶음 수의 상한(태블릿 30fps, 설계서 6.12 「입자 수에도 상한」) */
const MAX_BURSTS = 18;
let liveBursts = 0;

/** 한 번 터지는 알갱이(타격 · 먼지 · 빛). 화면 효과가 꺼져 있거나 너무 많이 터지고 있으면 아무것도 안 한다. */
export function burst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  opts: { tint: number | number[]; count?: number; speed?: number; life?: number; scale?: number; add?: boolean; depth?: number; gravity?: number },
): void {
  if (!fxOn() || liveBursts >= MAX_BURSTS) return;
  liveBursts += 1;
  const life = opts.life ?? 420;
  const speed = opts.speed ?? 140;
  const em = scene.add
    .particles(x, y, 'fx.mote', {
      speed: { min: speed * 0.35, max: speed },
      angle: { min: 0, max: 360 },
      lifespan: { min: life * 0.6, max: life },
      scale: { start: opts.scale ?? 1.4, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: opts.tint,
      gravityY: opts.gravity ?? 0,
      blendMode: opts.add === false ? 'NORMAL' : 'ADD',
      emitting: false,
    })
    .setDepth(opts.depth ?? 15);
  em.explode(opts.count ?? 14);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    liveBursts -= 1;
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, finish);
    em.destroy();
  };
  scene.time.delayedCall(life + 100, finish);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, finish);
}

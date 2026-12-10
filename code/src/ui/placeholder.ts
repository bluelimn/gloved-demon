import * as Phaser from 'phaser';
import { FONT_FAMILY } from '../fonts';
import { isDemon, speakerColor, speakerNameOf } from '../story/speakers';

/**
 * 코드로 그리는 질감: 아직 안 그려진 그림의 임시 그림(설계서 8.1)과 화면 꾸밈(가장자리 어둡게·불티).
 * 진짜 그림이 manifest 에 들어오면 화면은 그쪽을 쓴다.
 */
function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  draw(tex.getContext());
  tex.refresh();
  return key;
}

function mix(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.round(((n >> s) & 255) * k);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

/** 초상화 임시 그림(400×600): 인물 색의 어두운 실루엣 + 이름(대화창에 가리지 않게 가슴 높이). 마족은 뿔을 단다. */
export function portraitPlaceholder(scene: Phaser.Scene, id: string): string {
  return canvasTexture(scene, `ph.portrait.${id}`, 400, 600, (ctx) => {
    const color = speakerColor(id);
    ctx.globalAlpha = 0.88;
    const g = ctx.createLinearGradient(0, 0, 0, 600);
    g.addColorStop(0, mix(color, 0.42));
    g.addColorStop(1, mix(color, 0.12));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(200, 170, 82, 98, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(40, 600);
    ctx.bezierCurveTo(50, 380, 120, 300, 200, 292);
    ctx.bezierCurveTo(280, 300, 350, 380, 360, 600);
    ctx.closePath();
    ctx.fill();
    if (isDemon(id)) {
      ctx.fillStyle = mix(color, 0.32);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(200 + s * 48, 98);
        ctx.quadraticCurveTo(200 + s * 104, 60, 200 + s * 92, 8);
        ctx.quadraticCurveTo(200 + s * 80, 66, 200 + s * 30, 92);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `700 40px ${FONT_FAMILY}, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(speakerNameOf(id), 200, 360);
    ctx.font = `400 22px ${FONT_FAMILY}, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('그림 준비 중', 200, 396);
  });
}

/** 배경 임시 그림: 어두운 흙빛 그러데이션 */
export function backdropPlaceholder(scene: Phaser.Scene): string {
  return canvasTexture(scene, 'ph.backdrop', 640, 384, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, '#2a2420');
    g.addColorStop(0.6, '#171310');
    g.addColorStop(1, '#0b0908');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 384);
  });
}

/** 화면 가장자리를 어둡게(대화창 쪽은 더 어둡게) */
export function vignette(scene: Phaser.Scene): string {
  return canvasTexture(scene, 'fx.vignette', 640, 384, (ctx) => {
    const g = ctx.createRadialGradient(320, 170, 120, 320, 192, 420);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.7)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 384);
    const b = ctx.createLinearGradient(0, 230, 0, 384);
    b.addColorStop(0, 'rgba(0,0,0,0)');
    b.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = b;
    ctx.fillRect(0, 230, 640, 154);
  });
}

/** 불티·먼지 한 알 */
export function mote(scene: Phaser.Scene): string {
  return canvasTexture(scene, 'fx.mote', 8, 8, (ctx) => {
    const g = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 8);
  });
}

/** 타이틀: 왼쪽을 어둡게(글자가 잘 보이게) */
export function leftShade(scene: Phaser.Scene): string {
  return canvasTexture(scene, 'fx.leftshade', 640, 384, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 640, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.88)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.75, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 384);
  });
}

/** 이름의 벽: 어두운 돌 */
export function stoneWall(scene: Phaser.Scene): string {
  return canvasTexture(scene, 'ph.stone', 640, 384, (ctx) => {
    ctx.fillStyle = '#1b1916';
    ctx.fillRect(0, 0, 640, 384);
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 8; row++) {
      const h = 48;
      const offset = row % 2 ? 40 : 0;
      for (let x = -offset; x < 640; x += 80) {
        const shade = 24 + Math.floor(rnd() * 14);
        ctx.fillStyle = `rgb(${shade + 4},${shade + 2},${shade})`;
        ctx.fillRect(x + 2, row * h + 2, 76, h - 4);
      }
    }
    for (let i = 0; i < 2500; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.04})`;
      ctx.fillRect(rnd() * 640, rnd() * 384, 1, 1);
    }
  });
}

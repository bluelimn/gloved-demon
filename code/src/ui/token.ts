import * as Phaser from 'phaser';
import { idx } from '../battle/board';
import type { BattleState, ItemKind, PropKind } from '../battle/types';
import { FONT_FAMILY } from '../fonts';

/**
 * 전투판을 코드로 그린다(설계서 6.1: 말은 초상화를 원형으로 잘라 쓰고, 판·사물은 그림이 없으면 코드로).
 * 판은 칸을 한 장의 캔버스에 그리고(바닥 그림 U03 이 있으면 그 결로, 다리가 생기면 다시 그림), 말·사물은 키마다 한 번 만든다.
 */
function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, redraw = false): string {
  if (scene.textures.exists(key)) {
    if (!redraw) return key;
    scene.textures.remove(key);
  }
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  draw(tex.getContext());
  tex.refresh();
  return key;
}

/** 인물 짧은 이름: 「사자 문장」→ 사자, 「세 갈래 창」→ 창, 「늙은 전사」→ 전사 */
export function shortName(name: string): string {
  return name.replace(/\s*문장$/, '').split(/\s+/).pop() ?? name;
}

/** 아직 초상화가 없는 인물의 둥근 말(256×256): 인물 색 + 짧은 이름 */
export function tokenPlaceholder(scene: Phaser.Scene, u: { token: string; name: string; color: string }): string {
  return canvasTexture(scene, `ph.token.${u.token}`, 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(110, 96, 20, 128, 128, 128);
    g.addColorStop(0, u.color);
    g.addColorStop(1, '#1a1512');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
    const label = shortName(u.name);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 ${label.length > 2 ? 64 : 86}px ${FONT_FAMILY}, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 136);
  });
}

/** 그림이 있는 사물 */
export const PROP_ART: Partial<Record<PropKind, { key: string; scale: number }>> = {
  cart: { key: 'prop.cart', scale: 1 },
  log: { key: 'prop.log', scale: 1 },
  plank: { key: 'prop.plank', scale: 0.95 },
  wheel: { key: 'prop.wheel', scale: 0.9 },
  firewood: { key: 'prop.log', scale: 0.62 },
  pulley: { key: 'prop.pulley', scale: 1.1 },
  orecart: { key: 'prop.orecart', scale: 1.1 },
  crowd: { key: 'prop.crowd', scale: 1 },
  dais: { key: 'prop.dais', scale: 1 },
  // 3막 후반(소품 묶음 PR05)
  sluice: { key: 'prop.sluice', scale: 1 },
  minecart: { key: 'prop.minecart', scale: 1 },
  stack: { key: 'prop.stack', scale: 1.1 },
  crates: { key: 'prop.stack', scale: 1.1 },
  // 4막(소품 묶음 PR06)
  wedge: { key: 'prop.wedge', scale: 0.9 },
  frostcart: { key: 'prop.frostcart', scale: 1.1 },
  // 5막(소품 묶음 PR07)
  door: { key: 'prop.iron_door', scale: 1 },
  // 6막(소품 묶음 PR08)
  supplycart: { key: 'prop.supplycart', scale: 1.1 },
  loosecart: { key: 'prop.supplycart', scale: 1.1 },
  keepwall: { key: 'prop.keepwall', scale: 1 },
  mound: { key: 'prop.mound', scale: 1 },
};

export const ITEM_ART: Partial<Record<ItemKind, string>> = { pickaxe: 'prop.pickaxe', rope: 'prop.rope' };

/** 그림이 없는 사물(128×128) */
export function propPlaceholder(scene: Phaser.Scene, kind: PropKind): string {
  return canvasTexture(scene, `ph.prop.${kind}`, 128, 128, (ctx) => {
    let seed = kind.length * 977;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const blob = (cx: number, cy: number, rx: number, ry: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const k = 0.85 + rnd() * 0.25;
        const x = cx + Math.cos(a) * rx * k;
        const y = cy + Math.sin(a) * ry * k;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };
    switch (kind) {
      case 'rock':
        blob(64, 72, 50, 40, '#5e5953');
        blob(56, 62, 34, 24, '#7a746c');
        break;
      case 'debris':
        for (let i = 0; i < 7; i++) blob(30 + rnd() * 68, 50 + rnd() * 40, 14 + rnd() * 10, 9 + rnd() * 6, i % 2 ? '#6b5440' : '#4c3d30');
        break;
      case 'gravel':
        // 자갈 비탈(4막): 잿빛 자갈이 비스듬히 쌓인 둔덕
        blob(64, 84, 56, 34, '#4f4a44');
        for (let i = 0; i < 16; i++) blob(18 + rnd() * 92, 40 + rnd() * 60, 6 + rnd() * 6, 5 + rnd() * 4, i % 3 ? '#8a847a' : '#a39c90');
        break;
      case 'wedge':
        blob(64, 76, 40, 30, '#6e6a63');
        blob(58, 68, 26, 18, '#8a857c');
        break;
      case 'bush':
        for (let i = 0; i < 6; i++) blob(34 + rnd() * 60, 46 + rnd() * 40, 20, 18, i % 2 ? '#4f6b34' : '#3d5629');
        ctx.fillStyle = '#9b4a3a';
        for (let i = 0; i < 6; i++) ctx.fillRect(30 + rnd() * 68, 40 + rnd() * 50, 4, 4);
        break;
      case 'tent':
        ctx.fillStyle = '#8c7a5c';
        ctx.beginPath();
        ctx.moveTo(10, 104);
        ctx.lineTo(60, 26);
        ctx.lineTo(118, 96);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#4a3b2a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(60, 26);
        ctx.lineTo(70, 110);
        ctx.stroke();
        break;
      case 'barrel':
        ctx.fillStyle = '#7a5532';
        ctx.fillRect(34, 22, 60, 86);
        ctx.fillStyle = '#4a4440';
        ctx.fillRect(30, 34, 68, 7);
        ctx.fillRect(30, 88, 68, 7);
        ctx.fillStyle = '#93693f';
        ctx.beginPath();
        ctx.ellipse(64, 22, 30, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'pulley':
        // 나무 기둥과 도르래 바퀴, 늘어진 밧줄
        ctx.fillStyle = '#5a4128';
        ctx.fillRect(56, 10, 14, 104);
        ctx.fillRect(30, 16, 64, 10);
        ctx.strokeStyle = '#3a2a18';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(88, 30, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#c8a870';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(100, 30);
        ctx.lineTo(104, 96);
        ctx.stroke();
        ctx.fillStyle = '#8a8a8a';
        ctx.fillRect(98, 94, 12, 14);
        break;
      case 'orecart':
        // 나무 짐칸에 짙은 회색 광석, 둘레에 옅은 잿빛 기운
        ctx.fillStyle = 'rgba(150,150,160,0.25)';
        ctx.beginPath();
        ctx.ellipse(64, 70, 60, 48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5a4128';
        ctx.fillRect(18, 54, 92, 40);
        for (let i = 0; i < 6; i++) blob(30 + i * 13, 50 - (i % 2) * 6, 12, 10, i % 2 ? '#55555c' : '#6d6d75');
        ctx.fillStyle = '#2e2418';
        ctx.beginPath();
        ctx.arc(34, 98, 13, 0, Math.PI * 2);
        ctx.arc(94, 98, 13, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'crowd':
        // 어깨를 맞댄 사람들의 뒷모습
        for (let i = 0; i < 4; i++) {
          const cx = 26 + i * 25;
          const cy = 58 + (i % 2) * 10;
          blob(cx, cy + 30, 16, 26, i % 2 ? '#6a5a48' : '#55606a');
          blob(cx, cy, 10, 10, '#c9a585');
        }
        break;
      case 'dais':
        ctx.fillStyle = '#8c8272';
        ctx.fillRect(8, 40, 112, 70);
        ctx.fillStyle = '#a89c88';
        ctx.fillRect(8, 30, 112, 16);
        ctx.strokeStyle = '#5e5648';
        ctx.lineWidth = 4;
        ctx.strokeRect(8, 30, 112, 80);
        break;
      case 'bar':
        // 굵은 빗장(5막): 돌 받침 둘 사이를 가로지른 무쇠 막대
        ctx.fillStyle = '#7a746c';
        ctx.fillRect(6, 40, 26, 56);
        ctx.fillRect(96, 40, 26, 56);
        ctx.fillStyle = '#3a3d42';
        ctx.fillRect(12, 54, 104, 26);
        ctx.fillStyle = '#6f757d';
        ctx.fillRect(12, 54, 104, 6);
        ctx.fillStyle = '#7a4a2a';
        for (let i = 0; i < 5; i++) ctx.fillRect(30 + rnd() * 64, 62 + rnd() * 12, 5, 4);
        ctx.fillStyle = '#a7adb5';
        for (const x of [19, 109]) {
          ctx.beginPath();
          ctx.arc(x, 67, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'door':
        // 무쇠 문짝(5막): 쇠 띠를 두른 두꺼운 널문과 고리
        ctx.fillStyle = '#4e3b29';
        ctx.fillRect(22, 10, 84, 108);
        ctx.strokeStyle = '#2f2318';
        ctx.lineWidth = 4;
        for (const x of [43, 64, 85]) {
          ctx.beginPath();
          ctx.moveTo(x, 12);
          ctx.lineTo(x, 116);
          ctx.stroke();
        }
        ctx.fillStyle = '#55595f';
        ctx.fillRect(18, 24, 92, 12);
        ctx.fillRect(18, 92, 92, 12);
        ctx.fillStyle = '#a7adb5';
        for (const y of [30, 98]) for (const x of [26, 50, 78, 102]) ctx.fillRect(x - 2, y - 2, 5, 5);
        ctx.strokeStyle = '#a7adb5';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(90, 64, 8, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'supplycart':
      case 'loosecart':
        // 보급 수레(6막): 짐을 높이 실은 짐칸과 굵은 바퀴 둘. 축이 풀리면 바퀴 하나가 기운다
        ctx.fillStyle = '#5a4128';
        ctx.fillRect(14, 46, 100, 40);
        for (let i = 0; i < 4; i++) blob(28 + i * 24, 40, 13, 11, i % 2 ? '#8c7a5c' : '#a08a64');
        ctx.fillStyle = '#2e2418';
        ctx.beginPath();
        ctx.arc(34, 94, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        if (kind === 'loosecart') {
          ctx.translate(94, 98);
          ctx.rotate(0.5);
          ctx.translate(-94, -98);
        }
        ctx.beginPath();
        ctx.arc(94, 98, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (kind === 'loosecart') {
          ctx.fillStyle = '#f0c56c';
          ctx.fillRect(88, 92, 12, 4);
        }
        break;
      case 'keepwall':
        // 보루의 돌벽(6막): 회반죽 없이 쌓은 낮은 돌담
        ctx.fillStyle = '#4a4640';
        ctx.fillRect(4, 18, 120, 100);
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < 4; k++) {
            const x = 6 + k * 30 + (r % 2) * 14;
            blob(Math.min(x + 13, 112), 30 + r * 24, 13, 10, (r + k) % 2 ? '#7a746c' : '#6a655e');
          }
        break;
      case 'mound':
        // 흙더미(6막): 밑동을 파 둔 둔덕과 굄목 하나
        blob(64, 82, 58, 36, '#6b5440');
        blob(60, 70, 40, 24, '#7d6448');
        ctx.fillStyle = '#c8a870';
        ctx.fillRect(84, 88, 30, 7);
        break;
      default:
        blob(64, 64, 44, 34, '#6b5440');
    }
  });
}

/** 그림이 없는 물건(삽·쇠지레) 아이콘(96×96) */
export function itemPlaceholder(scene: Phaser.Scene, kind: ItemKind): string {
  return canvasTexture(scene, `ph.item.${kind}`, 96, 96, (ctx) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a6440';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(22, 78);
    ctx.lineTo(70, 26);
    ctx.stroke();
    ctx.fillStyle = '#8f949a';
    ctx.strokeStyle = '#8f949a';
    if (kind === 'shovel') {
      ctx.beginPath();
      ctx.ellipse(76, 20, 16, 11, -0.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(70, 26);
      ctx.quadraticCurveTo(84, 10, 74, 6);
      ctx.stroke();
    }
  });
}

const TERRAIN_COLORS: Record<string, [string, string]> = {
  ground: ['#6f5c45', '#5f4e3a'],
  grass: ['#5a6540', '#4b5535'],
  stone: ['#6e6a63', '#5d5a54'],
  water: ['#2c4a5c', '#24404f'],
  pit: ['#1a1512', '#120f0c'],
  wall: ['#4a4138', '#3a332c'],
  bridge: ['#2c4a5c', '#24404f'],
};

/** 바닥 그림(화면 그림 U03). 결이 고른 바닥은 칸마다 그림의 다른 곳을 잘라 써서 줄지어도 똑같아 보이지 않게 한다 */
const TILE_ART: Record<string, { key: string; vary: boolean }> = {
  ground: { key: 'tile.ground', vary: true },
  grass: { key: 'tile.grass', vary: true },
  stone: { key: 'tile.stone', vary: true },
  water: { key: 'tile.water', vary: true },
  pit: { key: 'tile.pit', vary: false },
  wall: { key: 'tile.wall', vary: true },
  bridge: { key: 'tile.bridge', vary: false },
  roof: { key: 'tile.roof', vary: true },
  tent: { key: 'tile.tent', vary: true },
};

function tileSource(scene: Phaser.Scene, kind: string): CanvasImageSource | null {
  const art = TILE_ART[kind];
  return art && scene.textures.exists(art.key) ? (scene.textures.get(art.key).getSourceImage() as CanvasImageSource) : null;
}

function drawTile(ctx: CanvasRenderingContext2D, src: CanvasImageSource, vary: boolean, rnd: () => number, px: number, py: number, tw: number, th: number): void {
  const iw = (src as { width: number }).width;
  const ih = (src as { height: number }).height;
  const sw = iw * (vary ? 0.78 : 1);
  const sh = Math.min(ih, (sw * th) / tw);
  const sx = vary ? rnd() * (iw - sw) : 0;
  const sy = vary ? rnd() * (ih - sh) : (ih - sh) / 2;
  ctx.drawImage(src, sx, sy, sw, sh, px, py, tw, th);
}

/**
 * 판 한 장(타일 크기 tw×th). 아래쪽에 두께를 그려 보드게임 판처럼 보이게 한다.
 * 같은 판이라도 다리가 생기면 다시 그린다(redraw).
 */
export function boardTexture(scene: Phaser.Scene, s: BattleState, tw: number, th: number, thick: number): string {
  const W = s.w * tw;
  const H = s.h * th;
  return canvasTexture(
    scene,
    'battle.board',
    W,
    H + thick,
    (ctx) => {
      let seed = 9001;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      ctx.fillStyle = '#2a211a';
      ctx.fillRect(0, H, W, thick);
      const g = ctx.createLinearGradient(0, H, 0, H + thick);
      g.addColorStop(0, 'rgba(255,220,170,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0.4)');
      ctx.fillStyle = g;
      ctx.fillRect(0, H, W, thick);
      for (let y = 0; y < s.h; y++) {
        for (let x = 0; x < s.w; x++) {
          const t = s.terrain[idx(s, { x, y })];
          const [a, b] = TERRAIN_COLORS[t];
          const px = x * tw;
          const py = y * th;
          const mark = s.marks[idx(s, { x, y })];
          const tile = tileSource(scene, t);
          if (tile) {
            drawTile(ctx, tile, TILE_ART[t].vary, rnd, px, py, tw, th);
            // 지붕 아래 · 천막 칸(무너지거나 불이 번질 수 있는 곳)은 그 결을 옅게 얹어 알린다
            const over = mark === 'roof' || mark === 'tent' ? tileSource(scene, mark) : null;
            if (over) {
              ctx.globalAlpha = 0.5;
              drawTile(ctx, over, true, rnd, px, py, tw, th);
              ctx.globalAlpha = 1;
            }
            // 체스판처럼 한 칸 걸러 살짝 어둡게(칸을 세기 쉽게). 바닥 그림은 낮 빛깔이라 게임의 어두운 분위기에 맞게 전체를 조금 누른다
            ctx.fillStyle = `rgba(20,12,6,${(x + y) % 2 ? 0.3 : 0.2})`;
            ctx.fillRect(px, py, tw, th);
          } else {
            ctx.fillStyle = (x + y) % 2 ? a : b;
            ctx.fillRect(px, py, tw, th);
            for (let i = 0; i < 26; i++) {
              ctx.fillStyle = `rgba(${rnd() < 0.5 ? '255,235,200' : '0,0,0'},${0.04 + rnd() * 0.06})`;
              ctx.fillRect(px + rnd() * tw, py + rnd() * th, 2 + rnd() * 4, 2 + rnd() * 3);
            }
          }
          if (!tile && (t === 'water' || t === 'bridge')) {
            ctx.strokeStyle = 'rgba(180,220,240,0.18)';
            ctx.lineWidth = 2;
            for (let k = 0; k < 3; k++) {
              const yy = py + th * (0.25 + k * 0.25) + rnd() * 4;
              ctx.beginPath();
              ctx.moveTo(px + 6 + rnd() * 10, yy);
              ctx.quadraticCurveTo(px + tw / 2, yy - 5, px + tw - 8 - rnd() * 10, yy);
              ctx.stroke();
            }
          }
          if (!tile && t === 'bridge') {
            for (let k = 0; k < 4; k++) {
              ctx.fillStyle = k % 2 ? '#8a6a45' : '#7a5c3a';
              ctx.fillRect(px + 4, py + 6 + k * ((th - 12) / 4), tw - 8, (th - 12) / 4 - 3);
            }
          }
          if (!tile && t === 'pit') {
            const r = ctx.createRadialGradient(px + tw / 2, py + th / 2, 4, px + tw / 2, py + th / 2, tw * 0.6);
            r.addColorStop(0, 'rgba(0,0,0,0.9)');
            r.addColorStop(1, 'rgba(60,45,30,0.6)');
            ctx.fillStyle = r;
            ctx.fillRect(px + 3, py + 3, tw - 6, th - 6);
          }
          if (!tile && t === 'wall') {
            ctx.fillStyle = '#5b5045';
            ctx.fillRect(px + 2, py + 2, tw - 4, th * 0.62);
            ctx.fillStyle = 'rgba(255,230,190,0.08)';
            ctx.fillRect(px + 2, py + 2, tw - 4, 4);
            ctx.strokeStyle = 'rgba(0,0,0,0.35)';
            ctx.lineWidth = 2;
            ctx.strokeRect(px + 6, py + 8, tw * 0.42, th * 0.22);
            ctx.strokeRect(px + tw * 0.48, py + th * 0.34, tw * 0.44, th * 0.22);
          }
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, tw - 1, th - 1);
          if (mark === 'target') {
            ctx.strokeStyle = 'rgba(240,197,108,0.9)';
            ctx.setLineDash([8, 6]);
            ctx.lineWidth = 3;
            ctx.strokeRect(px + 6, py + 6, tw - 12, th - 12);
            ctx.setLineDash([]);
          }
          if (mark === 'hook') {
            // 도르래 갈고리가 휩쓰는 줄(B04): 칸 가운데를 가로지르는 금빛 점선
            ctx.strokeStyle = 'rgba(240,197,108,0.85)';
            ctx.setLineDash([10, 7]);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px, py + th / 2);
            ctx.lineTo(px + tw, py + th / 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          if (mark === 'mud') {
            // 진창(4막): 겉은 마른 흙, 군데군데 젖은 웅덩이
            ctx.fillStyle = 'rgba(58,40,22,0.42)';
            ctx.fillRect(px + 1, py + 1, tw - 2, th - 2);
            for (let k = 0; k < 3; k++) {
              ctx.fillStyle = `rgba(30,22,14,${0.35 + rnd() * 0.2})`;
              ctx.beginPath();
              ctx.ellipse(px + tw * (0.25 + rnd() * 0.5), py + th * (0.25 + rnd() * 0.5), tw * (0.1 + rnd() * 0.08), th * (0.05 + rnd() * 0.04), 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          if (mark === 'circle') {
            // 소환진(마왕 루트): 보랏빛 두 겹 원과 가운데 점
            const cx = px + tw / 2;
            const cy = py + th / 2;
            ctx.strokeStyle = 'rgba(180,138,232,0.9)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(tw, th) * 0.38, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(180,138,232,0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(tw, th) * 0.24, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(200,170,240,0.8)';
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(tw, th) * 0.05, 0, Math.PI * 2);
            ctx.fill();
          }
          if (mark === 'exit') {
            ctx.fillStyle = 'rgba(140,210,150,0.22)';
            ctx.fillRect(px + 2, py + 2, tw - 4, th - 4);
            ctx.fillStyle = 'rgba(200,255,210,0.85)';
            ctx.font = `700 ${Math.round(th * 0.26)}px ${FONT_FAMILY}, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('탈출', px + tw / 2, py + th / 2);
          }
        }
      }
    },
    true,
  );
}

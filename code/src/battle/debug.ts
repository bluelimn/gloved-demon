import { markAt, propAt, terrainAt, unitAt } from './board';
import type { BattleState } from './types';

const TERRAIN: Record<string, string> = { ground: '..', grass: ',,', stone: '::', water: '~~', pit: 'oo', wall: '##', bridge: '==' };
const PROP: Record<string, string> = {
  cart: '+c',
  log: '+l',
  plank: '+p',
  wheel: '+w',
  firewood: '+f',
  barrel: '+b',
  rock: '+R',
  debris: '+d',
  bush: '+h',
  tent: '+n',
  pulley: '+U',
  orecart: '+K',
  crowd: '+M',
  dais: '+A',
  sluice: '+S',
  minecart: '+V',
  keystone: '+Q',
  stack: '+Z',
  wedge: '+J',
  frostcart: '+X',
  crates: '+Y',
  gravel: '+g',
  bar: '+I',
  door: '+G',
  supplycart: '+k',
  loosecart: '+x',
  keepwall: '+q',
  mound: '+d',
};

/** 테스트 실패 메시지·조율용: 판을 글자로. 아군 = 이름 두 글자 대문자, 적 = 소문자(넘어지면 _), 예고 칸 = * */
export function renderAscii(s: BattleState): string {
  const danger = new Set(s.intents.flatMap((i) => i.tiles.map((p) => `${p.x},${p.y}`)));
  const lines: string[] = [];
  for (let y = 0; y < s.h; y++) {
    let row = `${y} `;
    for (let x = 0; x < s.w; x++) {
      const p = { x, y };
      const u = unitAt(s, p);
      const o = propAt(s, p);
      const mark = markAt(s, p);
      const cell = u
        ? u.side === 'ally'
          ? u.id.slice(0, 2).toUpperCase()
          : u.down
            ? `_${u.id[0]}`
            : u.id.slice(0, 2)
        : o
          ? PROP[o.kind]
          : mark === 'target'
            ? 'TT'
            : mark === 'exit'
              ? 'EE'
              : (s.stones ?? []).some((q) => q.x === x && q.y === y)
                ? 'oo'
                : TERRAIN[terrainAt(s, p)];
      row += cell + (danger.has(`${x},${y}`) ? '*' : ' ');
    }
    lines.push(row);
  }
  const header = `  ${Array.from({ length: s.w }, (_, x) => `${x}  `).join('')}`;
  const units = s.units
    .map((u) => `${u.id}@${u.pos.x},${u.pos.y} hp${u.hp}${u.morale !== undefined ? ` m${u.morale}` : ''}${u.gone ? ` (${u.gone})` : ''}${u.down ? ' down' : ''}`)
    .join(' | ');
  const intents = s.intents.map((i) => `${i.by}→${i.target}[${i.tiles.map((p) => `${p.x},${p.y}`).join(' ')}]`).join(' ');
  const items = s.items.map((i) => `${i.kind}@${i.pos.x},${i.pos.y}`).join(' ');
  const event = s.nextEvent ? `\nevent: ${s.nextEvent.kind} ${s.nextEvent.tiles.map((p) => `${p.x},${p.y}`).join(' ')}` : '';
  const result = s.result ? `\nRESULT: ${s.result.win ? 'WIN' : 'LOSE'} ${s.result.code} ${s.result.title}` : '';
  return `${header}\n${lines.join('\n')}\nround ${s.round} · ${units}\nintents: ${intents}${event}${items ? `\nitems: ${items}` : ''}${result}`;
}

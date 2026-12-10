import * as Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { formatPlayTime, newSave, normalize, storeSave, type SaveData } from '../game/save';
import { activeSlot, decodeSave, deleteSlot, encodeSave, readSlot, setActiveSlot, SLOT_COUNT, writeSlot } from '../game/storage';
import { chapterTitle, isRouteId, ROUTES, type RouteId } from '../story/routes';
import { addButton } from '../ui/button';
import { openDialog } from '../ui/dom';
import { josa } from '../ui/josa';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';

export interface SlotSceneData {
  /** new 새로 시작할 칸 고르기 / load 불러오기 / manage 이야기 중 관리 */
  mode: 'new' | 'load' | 'manage';
  route?: RouteId;
  back?: { scene: string; data?: object };
}

/**
 * 저장 슬롯 3개(켈리game 방식): 이름·장·놀이 시간을 보고 불러오거나 새로 시작한다.
 * 저장 코드로 다른 기기(PC ↔ 태블릿)에 옮긴다 — 아이디·서버 없이.
 */
export class SlotScene extends Phaser.Scene {
  private mode: SlotSceneData['mode'] = 'load';
  private route: RouteId = 'chail';
  private back: { scene: string; data?: object } = { scene: 'Title' };
  private layer!: Phaser.GameObjects.Container;
  private note = '';

  constructor() {
    super('Slots');
  }

  init(data: SlotSceneData): void {
    this.mode = data?.mode ?? 'load';
    this.route = isRouteId(data?.route) ? data.route : 'chail';
    this.back = data?.back ?? { scene: this.mode === 'new' ? 'NameWall' : 'Title' };
    this.note = '';
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.cameras.main.fadeIn(200, 0, 0, 0);
    const title = { new: `새로 시작 — ${ROUTES[this.route].name} · 칸을 고르세요`, load: '불러오기 · 슬롯', manage: '저장 · 슬롯' }[this.mode];
    addText(this, 40, 24, title, { size: 'heading', color: COLORS.accent, bold: true });
    addText(this, GAME_WIDTH - 40, 34, '자동 저장: 장이 시작될 때 · 선택한 뒤 · 몇 줄마다', { size: 'tiny', color: COLORS.dim, originX: 1 });
    this.layer = this.add.container(0, 0);
    this.redraw();
    addButton(this, 120, GAME_HEIGHT - 40, '돌아가기', () => this.scene.start(this.back.scene, this.back.data), {
      width: 180,
      height: 52,
      sfx: 'ui.back',
    });
  }

  private redraw(): void {
    this.layer.removeAll(true);
    const current = activeSlot();
    for (let n = 1; n <= SLOT_COUNT; n++) this.row(n, 90 + (n - 1) * 196, n === current);
    if (this.note) this.layer.add(addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 40, this.note, { size: 'small', color: COLORS.accent, originX: 0.5, originY: 0.5 }));
  }

  private row(n: number, y: number, current: boolean): void {
    const L = this.layer;
    const save = normalize(readSlot(n));
    const panel = this.add.rectangle(40, y, GAME_WIDTH - 80, 180, COLORS.panel, 0.95).setOrigin(0);
    panel.setStrokeStyle(2, current && save ? COLORS.accentHex : COLORS.border);
    L.add(panel);
    L.add(addText(this, 64, y + 18, `${n}번 칸`, { size: 'small', color: COLORS.dim }));
    if (save) {
      L.add(addText(this, 170, y + 14, save.name, { size: 'body', bold: true, color: current ? COLORS.accent : COLORS.text }));
      L.add(addText(this, GAME_WIDTH - 64, y + 18, new Date(save.updatedAt).toLocaleString('ko-KR'), { size: 'tiny', color: COLORS.dim, originX: 1 }));
      L.add(addText(this, 64, y + 62, this.summary(save), { size: 'small', color: COLORS.silver }));
    } else {
      L.add(addText(this, 170, y + 14, '빈 칸', { size: 'body', color: COLORS.dim }));
    }

    const buttons: Array<[string, () => void]> = [];
    if (this.mode === 'new') {
      buttons.push(['여기에 새로 시작', () => void this.startNew(n, !!save)]);
    } else {
      if (save) buttons.push([current && this.mode === 'manage' ? '이 칸으로 계속' : '불러오기', () => this.openSlot(n)]);
      if (save) buttons.push(['이름 바꾸기', () => void this.rename(n)]);
      if (save) buttons.push(['코드 내보내기', () => void this.exportCode(n)]);
      buttons.push(['코드 불러오기', () => void this.importCode(n, !!save)]);
      if (save && !(current && this.mode === 'manage')) buttons.push(['지우기', () => void this.remove(n)]);
    }
    buttons.forEach(([label, onTap], i) =>
      L.add(addButton(this, 170 + i * 230, y + 136, label, onTap, { width: 216, height: 52, highlight: i === 0 })),
    );
  }

  private summary(save: SaveData): string {
    return `${ROUTES[save.route].name} · ${chapterTitle(save.chapter)} · 놀이 ${formatPlayTime(save.playMs)}`;
  }

  private async startNew(n: number, exists: boolean): Promise<void> {
    if (exists) {
      const ok = await openDialog({ title: `${n}번 칸 덮어쓰기`, message: '이 칸의 기록이 지워집니다. 새로 시작할까요?', ok: '새로 시작' });
      if (ok === null) return;
    }
    setActiveSlot(n);
    storeSave(newSave(`${ROUTES[this.route].name}의 기록 ${n}`, this.route), n);
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Story'));
  }

  private openSlot(n: number): void {
    setActiveSlot(n);
    this.scene.start('Story');
  }

  private async rename(n: number): Promise<void> {
    const save = normalize(readSlot(n));
    if (!save) return;
    const name = await openDialog({ title: '이름 바꾸기', input: { value: save.name, maxLength: 16 } });
    if (name === null || !name.trim()) return;
    save.name = name.trim();
    writeSlot(n, save);
    this.redraw();
  }

  private async exportCode(n: number): Promise<void> {
    await openDialog({
      title: `${n}번 칸 저장 코드`,
      message: '이 글자를 복사해 다른 기기(PC ↔ 태블릿)의 「코드 불러오기」에 붙여 넣으면 그대로 이어집니다.',
      input: { value: encodeSave(readSlot(n)), multiline: true, readOnly: true },
      copy: true,
      cancel: null,
      ok: '닫기',
    });
  }

  private async importCode(n: number, exists: boolean): Promise<void> {
    const code = await openDialog({
      title: `${n}번 칸에 코드 불러오기`,
      message: exists ? '이 칸의 기록은 코드의 기록으로 바뀝니다.' : '다른 기기에서 내보낸 저장 코드를 붙여 넣으세요.',
      input: { value: '', multiline: true, placeholder: 'GLOVE1.…' },
      ok: '불러오기',
    });
    if (code === null) return;
    const save = normalize(decodeSave(code));
    if (!save) {
      this.note = '코드가 맞지 않는다 — 잘리지 않았는지 확인하세요';
      this.redraw();
      return;
    }
    writeSlot(n, save);
    this.note = `${n}번 칸에 ${josa(`「${save.name}」`, '을')} 불러왔다`;
    this.redraw();
  }

  private async remove(n: number): Promise<void> {
    const ok = await openDialog({ title: `${n}번 칸 지우기`, message: '지운 기록은 되돌릴 수 없습니다.', ok: '지우기' });
    if (ok === null) return;
    deleteSlot(n);
    this.redraw();
  }
}

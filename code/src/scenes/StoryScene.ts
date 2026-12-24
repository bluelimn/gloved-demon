import * as Phaser from 'phaser';
import { hasAsset, loadAssets, trimTextures } from '../assets';
import { isBgmKey, isSfxKey, playBgm, playJingle, playSfx } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, DEV_MODE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { DEFENSES } from '../defense/maps';
import { flushShelf, isRead, isSeen, markArtSeen, markCleared, markEnding, markName, markRead, markSeen, shelfSnapshot, starText, unlock } from '../game/bookshelf';
import { NAMES } from '../game/codex';
import { BARRACKS, readHero } from '../game/hero';
import { forgetChapter, formatPlayTime, LOG_LIMIT, loadSave, storeSave, type SaveData } from '../game/save';
import { JOURNEYS } from '../journey/maps';
import { fxOn, getOptions, TEXT_SIZES, TEXT_SPEEDS } from '../options';
import { actOf, chapterTitle, CHAPTERS, ENDINGS, MINIGAMES, ROUTES, SHELF_VARS, type ActDef } from '../story/routes';
import { DECKS, drawCard, type DeckDef } from '../story/cards';
import { defaultMask, INTERLUDES } from '../story/interlude';
import { chosenOptions, COUNCILS, defaultCouncilMask } from '../story/council';
import { deriveVars } from '../story/derived';
import { StoryRunner, type Beat, type ChoiceBeat, type ChoiceOption, type CommandBeat, type LineBeat, type Tags } from '../story/runner';
import { statDelta, type Stats } from '../story/trace';
import { chapterPrint, hasKnot, restartChapter, snapVars } from '../story/version';
import { addButton } from '../ui/button';
import { Ambience } from '../ui/ambience';
import { addCrest } from '../ui/crest';
import { addFrame, addPanel } from '../ui/frame';
import { backdropPlaceholder, portraitPlaceholder } from '../ui/placeholder';
import { openSettings } from '../ui/settings';
import { addText } from '../ui/text';
import { delay, showToast } from '../ui/toast';
import { fitCamera } from '../viewport';
import type { BarracksResult } from './BarracksScene';
import type { BattleOutcome } from './BattleScene';
import type { InterludeResult } from './InterludeScene';
import type { CouncilResult } from './CouncilScene';
import { SUB_DONE } from './sub';
import { addBackdrop } from './TitleScene';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const BOX = { x: 40, y: 548, w: 1200, h: 196 };
const PORTRAIT_H = 760;
const SIDE_X = { left: 300, right: 980 } as const;
type Side = keyof typeof SIDE_X;
/** 이만큼 대사가 지나면 자동 저장(앱이 꺼져도 거의 그 자리에서 이어지게) */
const AUTOSAVE_EVERY = 8;
const LONG_PRESS_MS = 600;

interface PortraitSlot {
  id: string;
  face: string;
  image: Phaser.GameObjects.Image;
}

type Mode = 'busy' | 'typing' | 'waiting' | 'choices' | 'overlay' | 'done';

/**
 * 이야기 화면(설계서 5·7장): 장면 그림 + 초상화(왼쪽 주인공, 오른쪽 상대) + 아래 대화창.
 * 탭 = 다음, 길게 누르기 = 자동 진행. 위쪽: 기록 · 자동 · 건너뛰기(읽은 문장만) · 메뉴.
 * 대본은 StoryRunner 가 한 박자씩 꺼내 주고, 이 화면은 그것을 보여 주기만 한다.
 */
export class StoryScene extends Phaser.Scene {
  private save!: SaveData;
  private runner!: StoryRunner;
  private protagonist = 'chail';
  private alive = false;
  private backdrop: Phaser.GameObjects.Image | null = null;
  private backdropKey: string | null = null;
  private ambience!: Ambience;
  private slots: Record<Side, PortraitSlot | null> = { left: null, right: null };
  private nameplate!: Phaser.GameObjects.Container;
  /** 이름표 너비를 글자에 맞춘다(틀 그림이 있으면 틀을, 없으면 네모를) */
  private fitName!: (textWidth: number) => void;
  private nameText!: Phaser.GameObjects.Text;
  private body!: Phaser.GameObjects.Text;
  private quoteMark!: Phaser.GameObjects.Text;
  private more!: Phaser.GameObjects.Text;
  private chapterLabel!: Phaser.GameObjects.Text;
  /** 차일 루트: 장갑 손등 문양(선택의 흔적, 설계서 16.1) */
  private crest: Phaser.GameObjects.Container | null = null;
  private crestHand = 0;
  private topBar: Phaser.GameObjects.Container | null = null;

  private mode: Mode = 'busy';
  private modeBeforeOverlay: Mode = 'waiting';
  private pending: Beat | null = null;
  private full = '';
  private shown = 0;
  private isQuote = false;
  private wasRead = false;
  private typer: Phaser.Time.TimerEvent | null = null;
  private waitTimer: Phaser.Time.TimerEvent | null = null;
  private auto = false;
  private skip = false;
  private linesSinceSave = 0;
  private tick = 0;
  private pressTimer: Phaser.Time.TimerEvent | null = null;
  private longPressed = false;
  /** 다른 화면이 끝나기를 기다리는 중이면 그 처리기(장면이 닫히면 떼어 낸다) */
  private subHandler: ((o: unknown) => void) | null = null;
  /** 말장난 제한 시간 */
  private choiceTimer: Phaser.Time.TimerEvent | null = null;
  /** 대본이 고쳐져 이 장을 처음부터 다시 한다(불러올 때 알린다) */
  private migrated = false;
  /** 저장 실패를 이미 알렸다 */
  private saveWarned = false;
  private readonly onVisibility = () => {
    if (document.hidden && this.alive) {
      this.autosave();
      flushShelf();
    }
  };

  constructor() {
    super('Story');
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor('#000000');
    const save = loadSave();
    if (!save) {
      this.scene.start('Title');
      return;
    }
    this.save = save;
    this.alive = true;
    this.mode = 'busy';
    this.auto = false;
    this.skip = false;
    this.slots = { left: null, right: null };
    this.crest = null;
    this.backdrop = null;
    this.backdropKey = null;
    this.linesSinceSave = 0;
    this.tick = Date.now();
    const route = ROUTES[save.route];
    this.protagonist = route.protagonist;
    this.migrated = false;
    this.runner = this.openStory(route.json);
    this.applyShelfVars();
    this.applyDerived();

    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(W, H).setDepth(2);
    this.ambience = new Ambience(this, 1);
    this.buildDialogBox();
    this.drawTopBar();
    this.wireInput();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    void this.restore();
  }

  // ───────── 화면 짓기 ─────────

  private buildDialogBox(): void {
    const box = addFrame(this, BOX.x, BOX.y, BOX.w, BOX.h, 'dialog', { scale: 0.42, originX: 0, originY: 0 });
    if (box) box.obj.setDepth(10).setAlpha(0.96);
    else {
      this.add.rectangle(BOX.x, BOX.y, BOX.w, BOX.h, 0x0e0c0a, 0.9).setOrigin(0).setStrokeStyle(2, COLORS.border).setDepth(10);
      this.add.rectangle(BOX.x + 20, BOX.y + 6, BOX.w - 40, 1, COLORS.accentHex, 0.35).setOrigin(0).setDepth(10);
    }
    const tag = addFrame(this, 0, 0, 200, 50, 'name', { originX: 0, originY: 0.5 });
    const pad = tag ? 36 : 26;
    const nameBg = tag ? tag.obj : this.add.rectangle(0, 0, 200, 50, COLORS.panelLight, 0.97).setOrigin(0, 0.5).setStrokeStyle(2, COLORS.accentHex);
    this.fitName = (textWidth) => {
      const w = Math.ceil(textWidth) + pad * 2;
      if (tag) tag.setWidth(w);
      else (nameBg as Phaser.GameObjects.Rectangle).width = w;
    };
    this.nameText = addText(this, pad, 0, '', { px: 24, bold: true, originY: 0.5 });
    this.nameplate = this.add.container(BOX.x + 30, BOX.y - 4, [nameBg, this.nameText]).setDepth(11).setVisible(false);
    // 틀 그림의 모서리 장식을 피해 따옴표를 조금 안쪽 아래에 둔다
    this.quoteMark = addText(this, BOX.x + (box ? 22 : 18), BOX.y + (box ? 30 : 16), '❝', { px: 40, color: COLORS.quote }).setDepth(11).setAlpha(0.6).setVisible(false);
    this.body = addText(this, BOX.x + 56, BOX.y + 42, '', { px: TEXT_SIZES[getOptions().textSize], wrap: BOX.w - 112, lineSpacing: 10 }).setDepth(11);
    this.more = addText(this, BOX.x + BOX.w - 34, BOX.y + BOX.h - 22, '▼', { size: 'small', color: COLORS.accent, originX: 1, originY: 1 })
      .setDepth(11)
      .setVisible(false);
    this.tweens.add({ targets: this.more, alpha: 0.25, duration: 450, yoyo: true, repeat: -1 });
    this.chapterLabel = addText(this, this.save.route === 'chail' ? 70 : 36, 30, '', { size: 'tiny', color: COLORS.silver }).setDepth(11);
  }

  /** 지금 숨은 수치(손 · 왕 · 이름). 대본에 없으면 0 */
  private stats(): Stats {
    const n = (k: string) => Number(this.runner.getVar(k)) || 0;
    return { hand: n('hand'), king: n('king'), names: n('names') };
  }

  /**
   * 저장본의 대본 상태를 연다(설계서 15.2). 장 지문이 달라졌거나(업데이트로 그 장이 고쳐짐) 못 읽으면,
   * 그 장이 시작될 때의 변수로 그 장의 처음부터 다시 한다. 지문이 없는 옛 저장본은 읽어 보고, 못 읽을 때만 그렇게 한다.
   */
  private openStory(json: string): StoryRunner {
    const s = this.save;
    if (!s.ink) return new StoryRunner(json);
    if (s.print === null || s.print === chapterPrint(json, s.chapter)) {
      try {
        return new StoryRunner(json, s.ink);
      } catch (e) {
        console.error(e);
      }
    }
    const chapter = hasKnot(json, s.chapter) ? s.chapter : ROUTES[s.route].first;
    const journeys = Object.values(JOURNEYS)
      .filter((j) => j.chapter === chapter)
      .map((j) => j.id);
    forgetChapter(s, chapter, journeys);
    s.chapter = chapter;
    s.view.right = null;
    this.migrated = true;
    return restartChapter(json, chapter, s.start?.chapter === chapter ? s.start.vars : null);
  }

  /** 다른 눈을 본 뒤에만 보이는 줄(설계서 16.3): 책장의 끝낸 장을 대본 변수로 */
  private applyShelfVars(): void {
    const cleared = shelfSnapshot().cleared;
    for (const v of SHELF_VARS[this.save.route] ?? []) {
      try {
        this.runner.setVar(v.name, cleared.includes(v.cleared));
      } catch {
        // 변수가 없는 옛 대본이면 넘어간다
      }
    }
  }

  /** 접은 값(결말.md 2절): 누적값 · 책장으로 계산해 대본 변수로. 이야기를 열 때와 장이 시작될 때마다 */
  private applyDerived(): void {
    const values = deriveVars(this.save.route, (k) => this.runner.getVar(k), shelfSnapshot().cleared);
    for (const [k, v] of Object.entries(values)) {
      try {
        this.runner.setVar(k, v);
      } catch {
        // 변수가 없는 옛 대본이면 넘어간다
      }
    }
  }

  /** 차일 루트의 장갑 문양: 쌓인 「손」이 바뀌면 빛깔을 다시 칠한다 */
  private refreshCrest(): void {
    if (this.save.route !== 'chail') return;
    const hand = this.stats().hand;
    if (this.crest && hand === this.crestHand) return;
    const changed = !!this.crest;
    this.crest?.destroy();
    this.crestHand = hand;
    this.crest = addCrest(this, 46, 40, 14, hand).setDepth(11);
    if (changed && fxOn()) this.tweens.add({ targets: this.crest, scale: { from: 1.6, to: 1 }, duration: 500, ease: 'Back.easeOut' });
  }

  private drawTopBar(): void {
    this.topBar?.destroy();
    const items: Array<[string, () => void, boolean, string?]> = [
      ['기록', () => this.openLog(), false, 'icon.log'],
      [this.auto ? '자동 ■' : '자동 ▶', () => this.toggleAuto(), this.auto],
      [this.skip ? '건너뛰기 ■' : '건너뛰기 ▶▶', () => this.toggleSkip(), this.skip],
      ['메뉴', () => this.openMenu(), false, 'icon.menu'],
    ];
    const widths = [100, 112, 150, 100];
    let x = W - 30;
    const buttons: Phaser.GameObjects.GameObject[] = [];
    for (let i = items.length - 1; i >= 0; i--) {
      const [label, onTap, on, icon] = items[i];
      x -= widths[i] / 2;
      buttons.push(addButton(this, x, 36, label, onTap, { width: widths[i], height: 46, size: 'tiny', highlight: on, icon }));
      x -= widths[i] / 2 + 10;
    }
    this.topBar = this.add.container(0, 0, buttons).setDepth(12);
  }

  private wireInput(): void {
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length) return;
      this.longPressed = false;
      this.pressTimer?.remove();
      this.pressTimer = this.time.delayedCall(LONG_PRESS_MS, () => {
        this.longPressed = true;
        this.toggleAuto();
      });
    });
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      this.pressTimer?.remove();
      this.pressTimer = null;
      if (over.length || this.longPressed) {
        this.longPressed = false;
        return;
      }
      this.onTap();
    });
    const key = () => this.onTap();
    this.input.keyboard?.on('keydown-SPACE', key);
    this.input.keyboard?.on('keydown-ENTER', key);
  }

  // ───────── 불러오기 · 진행 ─────────

  private async restore(): Promise<void> {
    const v = this.save.view;
    const back = v.cg ?? v.bg;
    await loadAssets(this, [
      back,
      v.left && this.portraitAssetKey(v.left.id, v.left.face),
      v.right && this.portraitAssetKey(v.right.id, v.right.face),
      this.save.route === 'chail' ? 'ui.glove_crest' : null,
    ]);
    if (!this.alive) return;
    if (back) this.setBackdrop(back, true);
    if (v.left) this.placePortrait('left', v.left.id, v.left.face, true);
    if (v.right) this.placePortrait('right', v.right.id, v.right.face, true);
    this.refreshCrest();
    playBgm(v.bgm && isBgmKey(v.bgm) ? v.bgm : null);
    this.chapterLabel.setText(chapterTitle(this.save.chapter));
    this.cameras.main.fadeIn(500, 0, 0, 0);
    if (this.migrated) {
      this.pushLog('', '— 대본이 고쳐져 이 장의 처음부터 —');
      showToast(this, '대본이 고쳐져 이 장의 처음부터 이어 갑니다', 3000);
    }
    const p = this.save.pending;
    if (p?.type === 'line') await this.presentLine(p);
    else if (p?.type === 'choices') {
      this.showLastLine();
      this.showChoices(p);
    } else if (p?.type === 'command') {
      // 전투 중에 꺼졌으면 그 전투를 처음부터 다시 한다
      this.showLastLine();
      const stop = await this.runCommand(p);
      if (!stop && this.alive) await this.step();
    } else await this.step();
  }

  /** 선택지에서 이어할 때: 대화창이 비지 않게 마지막 대사를 다시 띄운다(기록에는 다시 넣지 않는다). */
  private showLastLine(): void {
    const last = [...this.save.log].reverse().find((e) => e.name !== '▶');
    if (!last) return;
    this.nameplate.setVisible(!!last.name);
    if (last.name) {
      this.nameText.setText(last.name).setColor(COLORS.accent);
      this.fitName(this.nameText.width);
    }
    this.quoteMark.setVisible(!!last.quote);
    this.body.setColor(last.quote ? COLORS.quote : COLORS.text).setText(this.body.getWrappedText(last.text).join('\n'));
  }

  private async step(): Promise<void> {
    if (!this.alive || this.mode === 'done' || this.mode === 'overlay') return;
    this.mode = 'busy';
    this.cancelTimers();
    for (;;) {
      let beat: Beat;
      try {
        beat = this.runner.next();
      } catch (e) {
        console.error(e);
        showToast(this, `대본 오류: ${(e as Error).message}`, 5000);
        return;
      }
      if (beat.type === 'line') {
        await this.applyTags(beat.tags, true);
        if (this.alive) await this.presentLine(beat);
        return;
      }
      if (beat.type === 'choices') {
        this.showChoices(beat);
        return;
      }
      if (beat.type === 'end') {
        // 막 결산 화면에서 꺼졌다가 이어하면 결산 화면을 다시 보여 준다(마지막 막이면 「그 뒤의 일」부터)
        const act = actOf(this.save.chapter);
        const result = act ? String(this.runner.getVar(act.result) ?? '') : '';
        if (act?.final && ENDINGS[result]) this.scene.start('After', { id: result });
        else if (act) this.finishAct(act, result);
        else this.finishPrologue();
        return;
      }
      const stop = await this.runCommand(beat);
      if (stop || !this.alive) return;
    }
  }

  private async applyTags(tags: Tags, sound: boolean): Promise<void> {
    const v = this.save.view;
    let target: string | null = null;
    if ('bg' in tags) {
      v.bg = tags.bg || null;
      if (!v.cg) target = v.bg;
    }
    if ('cg' in tags) {
      v.cg = tags.cg && tags.cg !== 'none' ? tags.cg : null;
      target = v.cg ?? v.bg;
    }
    if (target) {
      await loadAssets(this, [target]);
      if (this.alive) this.setBackdrop(target, false);
    }
    if ('bgm' in tags) {
      const b = tags.bgm;
      v.bgm = b && isBgmKey(b) ? b : null;
      playBgm(v.bgm && isBgmKey(v.bgm) ? v.bgm : null);
    }
    if (sound && !this.skip && tags.sfx && isSfxKey(tags.sfx)) playSfx(tags.sfx);
  }

  private async runCommand(cmd: CommandBeat): Promise<boolean> {
    await this.applyTags(cmd.tags, true);
    if (!this.alive) return true;
    switch (cmd.name) {
      case 'tags':
        return false;
      case 'chapter': {
        const id = cmd.args[0];
        this.save.chapter = id;
        this.applyDerived();
        // 장 끝 「선택의 흔적」은 이때부터 움직인 만큼(설계서 16.1)
        this.save.mark = this.stats();
        // 대본이 고쳐지면 이 변수로 이 장을 처음부터 다시 한다(설계서 15.2)
        this.save.start = { chapter: id, vars: snapVars(ROUTES[this.save.route].json, this.runner) };
        this.chapterLabel.setText(chapterTitle(id));
        await this.chapterCard(id);
        this.pending = null;
        this.autosave();
        return false;
      }
      case 'chapter_end': {
        const id = cmd.args[0] ?? this.save.chapter;
        markCleared(id);
        const unlocked = unlock(CHAPTERS[id]?.unlocks ?? []);
        const now = this.stats();
        const trace = statDelta(now, this.save.mark);
        this.pending = null;
        this.autosave();
        playJingle('chapter');
        await this.fadeOut(1000);
        this.scene.start('ChapterEnd', { chapter: id, unlocked, trace, hand: now.hand, route: this.save.route });
        return true;
      }
      case 'name': {
        // 이름 수첩(설계서 16.2): 처음 새겨지는 이름이면 살짝 알린다
        const id = cmd.args[0];
        if (id && markName(id)) {
          const entry = NAMES.find((n) => n.id === id);
          if (entry && !this.skip) showToast(this, `이름 수첩에 새겨졌다 — ${entry.name}`, 1800);
        }
        return false;
      }
      case 'minigame': {
        const [id, varName, ...pairs] = cmd.args;
        const def = MINIGAMES[id];
        // 「이름=변수」: ins 에 있는 이름은 미니게임에 넘기고, 나머지는 미니게임이 돌려준 값을 받는다
        const ins = pairs.filter((kv) => def?.ins?.includes(kv.split('=')[0]));
        const outs = pairs.filter((kv) => !ins.includes(kv));
        let result = 1;
        let extra: Record<string, number> = {};
        if (def?.scene && !getOptions().skipMinigames) {
          const out = await this.runSub<{ result: number; extra?: Record<string, number> }>(def.scene, { id, from: 'story', route: this.save.route, extra: this.extraArgs(ins) }, cmd);
          if (!this.alive) return true;
          result = out?.result ?? 1;
          extra = out?.extra ?? {};
        }
        if (varName) this.runner.setVar(varName, result);
        // 미니게임이 돌려준 값(건너뛰면 정해 둔 값)
        for (const kv of outs) {
          const [k, v] = kv.split('=');
          if (k && v) this.runner.setVar(v, extra[k] ?? def?.outs?.[k]?.skip ?? 0);
        }
        this.pushLog('', `— 미니게임 「${def?.name ?? id}」: ${def?.results[result] ?? result} —`);
        this.autosave();
        return false;
      }
      case 'battle':
      case 'defense': {
        const [id, varName, ...rest] = cmd.args;
        const isBattle = cmd.name === 'battle';
        const out = await this.runSub<BattleOutcome>(isBattle ? 'Battle' : 'Defense', { id, extra: this.extraArgs(rest), from: 'story' }, cmd);
        if (!this.alive) return true;
        const code = out?.code ?? 1;
        if (varName) this.runner.setVar(varName, code);
        const map = isBattle ? BATTLES[id] : DEFENSES[id];
        this.pushLog('', `— ${isBattle ? '전투' : '디펜스전'} 「${map?.name ?? id}」: ${map?.results[code] ?? '끝'}${out?.stars ? ` ${starText(out.stars)}` : ''} —`);
        this.autosave();
        return false;
      }
      case 'journey': {
        const [id, varName] = cmd.args;
        const at = String(this.runner.getVar(varName) ?? '');
        const visited = (this.save.journeys[id] ??= []);
        // 떠난 노드도 들른 곳으로 친다(지도에 ✓)
        if (at && !visited.includes(at)) visited.push(at);
        const out = await this.runSub<{ node: string }>('Journey', { id, at, visited: [...visited], from: 'story' }, cmd);
        if (!this.alive) return true;
        const node = out?.node ?? at;
        if (!visited.includes(node)) visited.push(node);
        this.runner.setVar(varName, node);
        this.autosave();
        return false;
      }
      case 'card': {
        // 사건 카드(설계서 16.8): 저장본마다 섞인 묶음에서 한 장. 무슨 일이 일어날지는 대본이 정한다
        const [deck, varName] = cmd.args;
        const def = DECKS[deck];
        if (!def || !varName) return false;
        const i = drawCard(this.save.createdAt, deck, (this.save.cards[deck] ??= []), varName);
        this.runner.setVar(varName, i);
        this.pushLog('', `— 사건 카드 「${def.cards[i].title}」 —`);
        this.autosave();
        if (!this.skip) await this.cardReveal(def, i);
        return false;
      }
      case 'barracks': {
        // 막사(용사 루트, 막별/용사1막.md 7.2): 증표 정산 · 스킬. 상태는 대본 변수에 있다
        const id = BARRACKS[cmd.args[0]] ? cmd.args[0] : 'fort';
        const get = (k: string) => this.runner.getVar(k);
        const out = await this.runSub<BarracksResult>('Barracks', { id, hero: readHero(get), from: 'story' }, cmd);
        if (!this.alive) return true;
        for (const [k, v] of Object.entries(out?.set ?? {})) this.runner.setVar(k, v);
        const h = readHero(get);
        this.pushLog('', `— 막사 「${BARRACKS[id].name}」: Lv ${h.level} · 증표 ${h.tokens} —`);
        this.autosave();
        return false;
      }
      case 'interlude': {
        // 막간 「하루 쓰기」(설계서 16.10): 고른 할 일의 비트 합을 변수에. 무엇이 쌓이는지는 대본이 정한다
        const [id, varName, ...rest] = cmd.args;
        const def = INTERLUDES[id];
        if (!def || !varName) return false;
        const out = await this.runSub<InterludeResult>('Interlude', { id, extra: this.extraArgs(rest), from: 'story' }, cmd);
        if (!this.alive) return true;
        const mask = out?.mask ?? defaultMask(def);
        this.runner.setVar(varName, mask);
        const names = def.activities.filter((a) => mask & a.bit).map((a) => a.name);
        this.pushLog('', `— 막간 「${def.name}」: ${names.join(' · ')} —`);
        // 장 끝 「선택의 흔적」에 고른 할 일을 남긴다(갈림길 하나로)
        this.save.choices.push({ chapter: this.save.chapter, options: [`막간 「${def.name}」: ${names.join(' · ')}`], chosen: 0, major: false });
        this.autosave();
        return false;
      }
      case 'council': {
        // 통치 결재(마왕 루트, 막별/마왕1-4막.md 7절): 고른 선택의 비트 합을 변수에. 뒤의 「이름=변수」는 저울을 그리는 데만 쓴다
        const [id, varName, ...rest] = cmd.args;
        const def = COUNCILS[id];
        if (!def || !varName) return false;
        const out = await this.runSub<CouncilResult>('Council', { id, extra: this.extraArgs(rest), from: 'story' }, cmd);
        if (!this.alive) return true;
        const mask = out?.mask ?? defaultCouncilMask(def);
        this.runner.setVar(varName, mask);
        const names = chosenOptions(def, mask).map((o) => o.label);
        this.pushLog('', `— 통치 결재 「${def.name}」: ${names.join(' · ')} —`);
        this.save.choices.push({ chapter: this.save.chapter, options: [`결재 「${def.name}」: ${names.join(' · ')}`], chosen: 0, major: false });
        this.autosave();
        return false;
      }
      case 'ending':
      case 'final': {
        // 이른 엔딩 · 최종 엔딩(결말.md 1절): 「그 뒤의 일」 · 「걸어온 길」을 거쳐 엔딩 화면으로
        const id = cmd.args[0];
        markEnding(id);
        this.pending = null;
        this.autosave();
        flushShelf();
        await this.fadeOut(1200);
        this.scene.start('After', { id });
        return true;
      }
      case 'leave':
        this.leavePortrait(cmd.args[0]);
        return false;
      case 'clear':
        this.clearPortraits();
        return false;
      case 'shake':
        if (fxOn()) this.cameras.main.shake(320, 0.006);
        return false;
      case 'flash':
        this.cameras.main.flash(260, 255, 236, 200);
        return false;
      case 'wait':
        await delay(this, Number(cmd.args[0]) || 500);
        return false;
      case 'act_end':
      case 'end_trial': {
        // 막 결산(act1/tally.ink): 결산 이름을 책장에 새긴다. end_trial = 옛 이름(옛 저장본의 pending 에 남아 있을 수 있다)
        const id = cmd.args[0] ?? '';
        if (ENDINGS[id]) markEnding(id);
        this.finishAct(actOf(this.save.chapter), id);
        return true;
      }
      case 'end_prologue':
        this.finishPrologue();
        return true;
      default:
        console.warn('알 수 없는 명령', cmd);
        return false;
    }
  }

  // ───────── 대사 ─────────

  private async presentLine(beat: LineBeat): Promise<void> {
    this.refreshCrest();
    const id = beat.speaker?.id ?? null;
    if (id) {
      const face = beat.tags.face || 'base';
      const side: Side = id === this.protagonist ? 'left' : 'right';
      await loadAssets(this, [this.portraitAssetKey(id, face)]);
      if (!this.alive) return;
      this.placePortrait(side, id, face, false);
    }
    this.highlight(id);
    this.pending = beat;

    if (beat.speaker) {
      this.nameText.setText(beat.speaker.name).setColor(beat.speaker.color);
      this.fitName(this.nameText.width);
      this.nameplate.setVisible(true);
    } else {
      this.nameplate.setVisible(false);
    }
    this.isQuote = 'quote' in beat.tags;
    this.quoteMark.setVisible(this.isQuote);
    this.body.setFontSize(TEXT_SIZES[getOptions().textSize]);
    this.body.setColor(this.isQuote ? COLORS.quote : beat.speaker ? COLORS.text : '#d8cfbf');
    if (this.isQuote && !this.skip) playSfx('quote');

    this.wasRead = isRead(beat.hash);
    markRead(beat.hash);
    this.pushLog(beat.speaker?.name ?? '', beat.text, this.isQuote);

    // 줄바꿈 자리를 먼저 정해 두어야 글자가 나오는 동안 낱말이 다음 줄로 튀지 않는다.
    this.full = this.body.getWrappedText(beat.text).join('\n');
    this.shown = 0;
    this.body.setText('');
    this.more.setVisible(false);

    if (this.skip && !this.wasRead) {
      this.setSkip(false);
      showToast(this, '읽지 않은 문장에서 멈췄다');
    }
    this.linesSinceSave += 1;
    if (this.linesSinceSave >= AUTOSAVE_EVERY) this.autosave();

    if (this.skip) {
      this.finishTyping();
      return;
    }
    this.mode = 'typing';
    const speed = TEXT_SPEEDS[getOptions().textSpeed] * (this.isQuote ? 1.6 : 1);
    this.typer = this.time.addEvent({
      delay: speed,
      repeat: Math.max(0, this.full.length - 1),
      callback: () => {
        this.shown += 1;
        this.body.setText(this.full.slice(0, this.shown));
        if (this.shown >= this.full.length) this.finishTyping();
      },
    });
  }

  private finishTyping(): void {
    this.typer?.remove();
    this.typer = null;
    this.shown = this.full.length;
    this.body.setText(this.full);
    this.mode = 'waiting';
    this.more.setVisible(true);
    this.waitTimer?.remove();
    if (this.skip) this.waitTimer = this.time.delayedCall(70, () => void this.step());
    else if (this.auto) this.scheduleAuto();
  }

  private scheduleAuto(): void {
    const ms = (900 + this.full.length * 45) * (this.isQuote ? 1.5 : 1);
    this.waitTimer = this.time.delayedCall(ms, () => {
      if (this.mode === 'waiting' && this.auto) void this.step();
    });
  }

  private onTap(): void {
    if (this.skip && (this.mode === 'typing' || this.mode === 'waiting')) {
      this.setSkip(false);
      return;
    }
    if (this.mode === 'typing') {
      this.finishTyping();
    } else if (this.mode === 'waiting') {
      playSfx('ui.page');
      void this.step();
    }
  }

  private pushLog(name: string, text: string, quote = false): void {
    this.save.log.push(quote ? { name, text, quote } : { name, text });
    if (this.save.log.length > LOG_LIMIT) this.save.log.splice(0, this.save.log.length - LOG_LIMIT);
  }

  // ───────── 그림 ─────────

  private setBackdrop(key: string, instant: boolean): void {
    if (key === this.backdropKey) return;
    const tex = this.textures.exists(key) ? key : backdropPlaceholder(this);
    const img = addBackdrop(this, tex, 0);
    const old = this.backdrop;
    if (!instant) {
      img.setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, duration: 550 });
    }
    if (old) this.tweens.add({ targets: old, alpha: 0, duration: 550, onComplete: () => old.destroy() });
    this.backdrop = img;
    this.backdropKey = key;
    this.ambience.set(key);
    if (hasAsset(key)) markArtSeen(key);
    if (DEV_MODE && !hasAsset(key)) showToast(this, `그림 준비 중: ${key}`);
    trimTextures(this, [key, this.slots.left?.image.texture.key, this.slots.right?.image.texture.key]);
  }

  private portraitAssetKey(id: string, face: string): string | null {
    const want = `portrait.${id}.${face}`;
    if (hasAsset(want)) return want;
    const base = `portrait.${id}.base`;
    return hasAsset(base) ? base : null;
  }

  private placePortrait(side: Side, id: string, face: string, instant: boolean): void {
    const key = this.portraitAssetKey(id, face);
    if (hasAsset(`portrait.${id}.base`)) markArtSeen(`portrait.${id}.base`);
    const tex = key && this.textures.exists(key) ? key : portraitPlaceholder(this, id);
    const slot = this.slots[side];
    if (slot && slot.id === id && slot.image.texture.key === tex) {
      slot.face = face;
      return;
    }
    const img = this.add.image(SIDE_X[side], 30, tex).setOrigin(0.5, 0).setDepth(3);
    img.setScale(PORTRAIT_H / img.height);
    const sameId = slot?.id === id;
    if (!instant) {
      img.setAlpha(0);
      if (!sameId) img.x += side === 'left' ? -28 : 28;
      this.tweens.add({ targets: img, alpha: 1, x: SIDE_X[side], duration: sameId ? 160 : 300, ease: 'Sine.easeOut' });
    }
    if (slot) {
      const old = slot.image;
      this.tweens.add({ targets: old, alpha: 0, duration: sameId ? 160 : 220, onComplete: () => old.destroy() });
    }
    this.slots[side] = { id, face, image: img };
    this.save.view[side] = { id, face };
  }

  private leavePortrait(id: string | undefined): void {
    for (const side of ['left', 'right'] as Side[]) {
      const slot = this.slots[side];
      if (!slot || (id && slot.id !== id)) continue;
      const img = slot.image;
      this.tweens.add({ targets: img, alpha: 0, x: img.x + (side === 'left' ? -24 : 24), duration: 260, onComplete: () => img.destroy() });
      this.slots[side] = null;
      this.save.view[side] = null;
    }
  }

  private clearPortraits(): void {
    this.leavePortrait(undefined);
  }

  /** 말하는 사람만 밝게, 나머지는 어둡게. 해설이면 모두 조금 어둡게. */
  private highlight(speakerId: string | null): void {
    for (const side of ['left', 'right'] as Side[]) {
      const slot = this.slots[side];
      if (!slot) continue;
      if (speakerId === slot.id) slot.image.clearTint();
      else slot.image.setTint(speakerId ? 0x7a7670 : 0xa8a49c);
    }
  }

  // ───────── 선택지 ─────────

  private showChoices(beat: ChoiceBeat): void {
    this.cancelTimers();
    if (this.skip) this.setSkip(false);
    this.mode = 'choices';
    this.pending = beat;
    this.more.setVisible(false);
    const root = this.add.container(0, 0).setDepth(20);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.4).setOrigin(0).setInteractive());
    const h = 80;
    const gap = 18;
    const total = beat.choices.length * h + (beat.choices.length - 1) * gap;
    const startY = Math.max(150, (BOX.y - total) / 2 + 30);
    if (beat.major) {
      root.add(addText(this, W / 2, startY - 58, '큰 선택 — 이 선택은 흐름도에 남는다', { size: 'small', color: COLORS.quote, bold: true, originX: 0.5 }));
      this.snapshotMajor(beat);
    }
    this.choiceTimer?.remove();
    this.choiceTimer = null;
    if (beat.timed && !getOptions().skipMinigames) {
      // 말장난(MG02): 제한 시간 안에 받아친다. 시간이 다 되면 마지막 선택지(가장 싱거운 말)로 넘어간다. 말이 붙으면(@timed 초 말) 그 말을 보인다
      const label = beat.timedLabel ?? '말장난';
      root.add(addText(this, W / 2, startY - 34, beat.timedLabel ? `${label} — ${beat.timed}초!` : `말장난 — ${beat.timed}초 안에 받아쳐라!`, { size: 'small', color: COLORS.quote, bold: true, originX: 0.5, originY: 1 }));
      const barW = 620;
      root.add(this.add.rectangle(W / 2, startY - 18, barW, 10, 0x2c241b).setStrokeStyle(1, COLORS.border));
      const bar = this.add.rectangle(W / 2 - barW / 2, startY - 18, barW, 10, COLORS.accentHex).setOrigin(0, 0.5);
      root.add(bar);
      this.tweens.add({ targets: bar, width: 0, duration: beat.timed * 1000, ease: 'Linear' });
      this.tweens.add({ targets: bar, fillColor: 0xe8826f, delay: beat.timed * 700, duration: beat.timed * 300 });
      this.choiceTimer = this.time.delayedCall(beat.timed * 1000, () => {
        if (this.mode !== 'choices' || this.pending !== beat) return;
        showToast(this, beat.timedLabel ? '한 박자 늦었다…' : '말문이 막혔다…');
        this.choose(beat, beat.choices[beat.choices.length - 1], root);
      });
    }
    beat.choices.forEach((c, i) => {
      const y = startY + i * (h + gap) + h / 2;
      const seen = isSeen(this.save.chapter, c.text);
      const b = addButton(this, W / 2, y, c.text, () => this.choose(beat, c, root), {
        width: 940,
        height: h,
        size: 'body',
        major: beat.major,
        sfx: null,
        right: seen ? '본 갈래' : undefined,
      });
      b.setAlpha(0).setY(y + 12);
      this.tweens.add({ targets: b, alpha: 1, y, delay: 70 * i, duration: 220, ease: 'Sine.easeOut' });
      root.add(b);
    });
    this.autosave();
  }

  private choose(beat: ChoiceBeat, c: ChoiceOption, root: Phaser.GameObjects.Container): void {
    if (this.mode !== 'choices') return;
    this.choiceTimer?.remove();
    this.choiceTimer = null;
    playSfx(beat.major ? 'choice.major' : 'choice.minor');
    if (beat.major && fxOn()) this.cameras.main.flash(320, 240, 200, 120);
    this.save.choices.push({
      chapter: this.save.chapter,
      options: beat.choices.map((x) => x.text),
      chosen: beat.choices.indexOf(c),
      major: beat.major,
    });
    markSeen(this.save.chapter, c.text);
    this.pushLog('▶', c.text);
    this.runner.choose(c.index);
    root.destroy();
    this.pending = null;
    this.mode = 'busy';
    this.autosave();
    void this.step();
  }

  /** 큰 선택 직전을 기억해 둔다 — 이른 엔딩·흐름도에서 이 분기점으로 돌아올 수 있게(설계서 4.1 · 4.5) */
  private snapshotMajor(beat: ChoiceBeat): void {
    const s = this.save;
    s.snaps[s.chapter] = {
      chapter: s.chapter,
      ink: this.runner.saveState(),
      pending: beat,
      view: JSON.parse(JSON.stringify(s.view)) as SaveData['view'],
      log: s.log.slice(-40),
      choices: s.choices.map((r) => ({ ...r, options: [...r.options] })),
      journeys: JSON.parse(JSON.stringify(s.journeys)) as SaveData['journeys'],
      mark: s.mark ? { ...s.mark } : null,
      print: chapterPrint(ROUTES[s.route].json, s.chapter),
      start: s.start ? { chapter: s.start.chapter, vars: { ...s.start.vars } } : null,
    };
  }

  // ───────── 겹쳐 뜨는 창 ─────────

  /** 사건 카드: 뒷면에서 뒤집혀 제목과 한 줄이 보인다. 탭하면(또는 잠시 뒤) 닫힌다 */
  private cardReveal(deck: DeckDef, i: number): Promise<void> {
    return new Promise((resolve) => {
      const card = deck.cards[i];
      const root = this.add.container(0, 0).setDepth(40).setAlpha(0);
      const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setInteractive();
      const face = this.add.container(W / 2, H / 2 - 20);
      face.add(this.add.rectangle(0, 0, 340, 440, 0x2a2118, 1).setStrokeStyle(4, COLORS.majorHex));
      face.add(this.add.rectangle(0, 0, 310, 410).setStrokeStyle(1, COLORS.accentHex, 0.6));
      face.add(addText(this, 0, -170, deck.name, { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
      face.add(addText(this, 0, -120, '사건 카드', { size: 'small', color: COLORS.accent, originX: 0.5, originY: 0.5 }));
      face.add(addText(this, 0, -40, card.title, { size: 'heading', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5, wrap: 300, align: 'center' }));
      face.add(addText(this, 0, 70, card.line, { size: 'small', color: COLORS.text, originX: 0.5, originY: 0.5, wrap: 280, align: 'center', lineSpacing: 6 }));
      face.add(addText(this, 0, 186, '탭하면 이어진다', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
      root.add([shade, face]);
      playSfx('ui.page');
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.tweens.add({ targets: root, alpha: 0, duration: 300, onComplete: () => (root.destroy(), resolve()) });
      };
      this.tweens.add({ targets: root, alpha: 1, duration: 250 });
      if (fxOn()) {
        face.setScale(0.05, 1);
        this.tweens.add({ targets: face, scaleX: 1, duration: 420, ease: 'Back.easeOut' });
      }
      this.time.delayedCall(4500, finish);
      shade.on('pointerup', finish);
    });
  }

  private chapterCard(id: string): Promise<void> {
    return new Promise((resolve) => {
      const def = CHAPTERS[id];
      const root = this.add.container(0, 0).setDepth(40).setAlpha(0);
      const bg = this.add.rectangle(0, 0, W, H, 0x000000, 1).setOrigin(0).setInteractive();
      const act = addText(this, W / 2, H / 2 - 56, def?.act ?? '', { size: 'small', color: COLORS.accent, originX: 0.5, originY: 0.5 });
      const title = addText(this, W / 2, H / 2 + 4, def?.title ?? id, { size: 'heading', bold: true, originX: 0.5, originY: 0.5 });
      const line = this.add.rectangle(W / 2, H / 2 + 56, 2, 2, COLORS.accentHex);
      root.add([bg, act, title, line]);
      playSfx('chapter');
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.tweens.add({ targets: root, alpha: 0, duration: 600, onComplete: () => (root.destroy(), resolve()) });
      };
      this.tweens.add({ targets: root, alpha: 1, duration: 500 });
      this.tweens.add({ targets: line, width: 320, duration: 900, ease: 'Sine.easeOut' });
      this.time.delayedCall(2300, finish);
      bg.on('pointerup', finish);
    });
  }

  /**
   * 다른 화면(전투·디펜스전·미니게임·여정 지도)을 열고, 끝날 때까지 이야기 화면은 잠든다(설계서 5장).
   * 그동안 저장본의 pending 은 이 명령이라서, 앱이 꺼졌다 켜지면 그 화면부터 다시 한다.
   */
  private runSub<T>(key: string, data: object, cmd: CommandBeat): Promise<T | null> {
    this.pending = cmd;
    this.autosave();
    return new Promise((resolve) => {
      const prev = this.mode;
      this.mode = 'overlay';
      this.cancelTimers();
      const handler = (o: T | null) => {
        this.subHandler = null;
        this.mode = prev === 'overlay' ? 'busy' : prev;
        this.pending = null;
        if (this.alive) {
          playBgm(this.save.view.bgm && isBgmKey(this.save.view.bgm) ? this.save.view.bgm : null);
          this.cameras.main.fadeIn(400, 0, 0, 0);
        }
        resolve(o);
      };
      this.subHandler = handler as (o: unknown) => void;
      this.game.events.once(SUB_DONE, this.subHandler);
      this.scene.launch(key, data);
      this.scene.sleep();
    });
  }

  /** 「이름=변수」 인자들을 대본 변수 값으로 바꾼다(전투에 넘기는 값) */
  private extraArgs(list: string[]): Record<string, number> {
    const extra: Record<string, number> = {};
    for (const kv of list) {
      const [k, v] = kv.split('=');
      if (k && v) extra[k] = Number(this.runner.getVar(v)) || 0;
    }
    return extra;
  }

  private openLog(): void {
    if (this.mode === 'overlay' || this.mode === 'done') return;
    this.modeBeforeOverlay = this.mode;
    this.mode = 'overlay';
    this.cancelTimers();
    const root = this.add.container(0, 0).setDepth(30);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.9).setOrigin(0).setInteractive());
    root.add(addText(this, 40, 28, '대사 기록', { size: 'heading', color: COLORS.accent, bold: true }));
    const page = this.add.container(0, 0);
    root.add(page);
    const log = this.save.log;
    let offset = 0;
    let lastCount = 0;
    const draw = () => {
      page.removeAll(true);
      let y = 660;
      let count = 0;
      for (let i = log.length - 1 - offset; i >= 0; i--) {
        const e = log[i];
        const t = addText(this, 260, y, e.text, { size: 'small', color: e.quote ? COLORS.quote : COLORS.text, wrap: 900, originY: 1, lineSpacing: 6 });
        if (y - t.height < 100 && count > 0) {
          t.destroy();
          break;
        }
        page.add(t);
        if (e.name) page.add(addText(this, 230, y - t.height, e.name, { size: 'small', color: COLORS.accent, originX: 1, bold: true }));
        y -= t.height + 22;
        count += 1;
      }
      lastCount = count;
      if (!log.length) page.add(addText(this, W / 2, H / 2, '아직 기록이 없다.', { size: 'small', color: COLORS.dim, originX: 0.5 }));
    };
    draw();
    root.add(addButton(this, W - 150, 140, '▲ 이전', () => {
      if (offset + lastCount < log.length) {
        offset += lastCount;
        draw();
      }
    }, { width: 180, height: 56 }));
    root.add(addButton(this, W - 150, 210, '▼ 최근', () => {
      offset = Math.max(0, offset - lastCount);
      draw();
    }, { width: 180, height: 56 }));
    root.add(addButton(this, W - 150, H - 60, '닫기', () => this.closeOverlay(root), { width: 180, height: 56, highlight: true, sfx: 'ui.back' }));
  }

  private openMenu(): void {
    if (this.mode === 'overlay' || this.mode === 'done') return;
    this.modeBeforeOverlay = this.mode;
    this.mode = 'overlay';
    this.cancelTimers();
    this.autosave();
    const root = this.add.container(0, 0).setDepth(30);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.8).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 520, 540, { alpha: 0.97 }));
    root.add(addText(this, W / 2, H / 2 - 236, chapterTitle(this.save.chapter), { size: 'body', bold: true, color: COLORS.accent, originX: 0.5 }));
    root.add(addText(this, W / 2, H / 2 - 196, `${this.save.name} · 놀이 ${formatPlayTime(this.save.playMs)}`, { size: 'tiny', color: COLORS.dim, originX: 0.5 }));
    const items: Array<[string, () => void]> = [
      ['설정', () => void openSettings(this).then(() => this.body.setFontSize(TEXT_SIZES[getOptions().textSize]))],
      ['저장 · 슬롯', () => this.scene.start('Slots', { mode: 'manage', back: { scene: 'Story' } })],
      ['흐름도 · 엔딩', () => this.scene.start('Flow', { back: 'Story' })],
      ['타이틀로', () => this.scene.start('Title')],
      ['닫기', () => this.closeOverlay(root)],
    ];
    items.forEach(([label, onTap], i) =>
      root.add(addButton(this, W / 2, H / 2 - 140 + i * 76, label, onTap, { width: 360, height: 60, size: 'body', highlight: i === items.length - 1 })),
    );
  }

  private closeOverlay(root: Phaser.GameObjects.Container): void {
    root.destroy();
    this.mode = this.modeBeforeOverlay;
    if (this.mode === 'waiting' && this.auto) this.scheduleAuto();
  }

  /**
   * 막 결산(설계서 4.1 · 4.4): 쌓인 것으로 정해진 결산 이름과, 이 막에서 지나온 큰 선택(우회 갈래 포함)을 보여 준다.
   * 흐름도에서 큰 선택으로 돌아가면 다른 결산을 볼 수 있다. 다음 막이 있으면 「다음 막으로」가 그 첫 장으로 잇는다.
   */
  private finishAct(act: ActDef | null, id: string): void {
    this.mode = 'done';
    this.cancelTimers();
    this.pending = null;
    this.autosave();
    flushShelf();
    playBgm('title');
    const def = ENDINGS[id];
    const actName = act?.name ?? ROUTES[this.save.route].span;
    const majors = this.save.choices.filter((r) => r.major && (!act || act.chapters.includes(r.chapter)));
    const root = this.add.container(0, 0).setDepth(30).setAlpha(0);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.88).setOrigin(0).setInteractive());
    root.add(addCrest(this, W / 2, 50, 24, this.stats().hand));
    root.add(addText(this, W / 2, 96, `${actName} 결산`, { size: 'small', color: COLORS.accent, originX: 0.5 }));
    root.add(addText(this, W / 2, 144, def ? `「${def.name}」` : `${actName}은 여기까지입니다.`, { size: 'title', bold: true, color: COLORS.quote, originX: 0.5 }));
    if (def) root.add(addText(this, W / 2, 236, def.about, { size: 'small', color: COLORS.silver, originX: 0.5, wrap: 960, align: 'center' }));
    let y = 300;
    for (const r of majors) {
      const t = addText(this, W / 2, y, `◆ ${r.options[r.chosen]}`, { size: 'tiny', color: COLORS.text, originX: 0.5, wrap: 960, align: 'center' });
      root.add(t);
      y += t.height + 12;
    }
    const next = act?.next;
    const lines = [`${next ? '' : '다음 막은 다음 업데이트에서 이어집니다. '}흐름도에서 큰 선택으로 돌아가면 다른 갈래와 다른 결산을 볼 수 있다.`];
    if (act?.note) lines.push(act.note);
    root.add(addText(this, W / 2, Math.max(y + 24, 440), lines.join('\n'), { size: 'tiny', color: COLORS.silver, originX: 0.5, wrap: 960, align: 'center', lineSpacing: 8 }));
    const buttons: Array<[string, () => void]> = [
      ['흐름도 · 엔딩', () => this.scene.start('Flow')],
      ['타이틀로', () => this.scene.start('Title')],
    ];
    if (next) {
      buttons.push([
        '다음 막으로 ▶',
        () => {
          root.destroy();
          this.runner.story.ChoosePathString(next);
          this.mode = 'busy';
          void this.step();
        },
      ]);
    }
    buttons.forEach(([label, onTap], i) => {
      const x = W / 2 + (i - (buttons.length - 1) / 2) * 290;
      root.add(addButton(this, x, H - 90, label, onTap, { width: 260, height: 60, highlight: i === buttons.length - 1 }));
    });
    if (def) playSfx('carve');
    this.tweens.add({ targets: root, alpha: 1, duration: 800 });
  }

  /** 프롤로그 · 외전의 끝(설계서 11.1): 「이 선택은 기억된다」 — 여기서 고른 큰 선택을 새긴다 */
  private finishPrologue(): void {
    this.mode = 'done';
    this.cancelTimers();
    this.pending = null;
    this.autosave();
    flushShelf();
    playBgm('title');
    const majors = this.save.choices.filter((r) => r.major);
    const root = this.add.container(0, 0).setDepth(30).setAlpha(0);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.88).setOrigin(0).setInteractive());
    root.add(addText(this, W / 2, 150, ROUTES[this.save.route].span, { size: 'small', color: COLORS.accent, originX: 0.5 }));
    root.add(addText(this, W / 2, 200, '이 선택은 기억된다.', { size: 'title', bold: true, color: COLORS.quote, originX: 0.5 }));
    majors.forEach((r, i) => {
      root.add(addText(this, W / 2, 300 + i * 48, `◆ ${r.options[r.chosen]}`, { size: 'small', color: COLORS.text, originX: 0.5, wrap: 980, align: 'center' }));
    });
    root.add(
      addText(this, W / 2, 330 + majors.length * 48, ROUTES[this.save.route].side ? '외전에서 고른 것은 본편에서 열쇠가 된다. 흐름도에서 큰 선택으로 돌아가 다른 갈래를 볼 수 있다.' : '이 이야기의 다음은 본편에서 이어집니다. 흐름도에서 큰 선택으로 돌아가 다른 갈래를 볼 수 있다.', {
        size: 'tiny',
        color: COLORS.silver,
        originX: 0.5,
        wrap: 900,
        align: 'center',
      }),
    );
    root.add(addButton(this, W / 2 - 150, H - 130, '흐름도 · 엔딩', () => this.scene.start('Flow'), { width: 260, height: 60 }));
    root.add(addButton(this, W / 2 + 150, H - 130, '타이틀로', () => this.scene.start('Title'), { width: 260, height: 60, highlight: true }));
    playSfx('carve');
    this.tweens.add({ targets: root, alpha: 1, duration: 900 });
  }

  // ───────── 자동 · 건너뛰기 · 저장 ─────────

  private toggleAuto(): void {
    if (this.mode === 'overlay' || this.mode === 'done') return;
    this.auto = !this.auto;
    if (this.auto && this.skip) this.skip = false;
    showToast(this, this.auto ? '자동 진행 켬 (길게 누르면 끔)' : '자동 진행 끔');
    playSfx('ui.toggle');
    this.drawTopBar();
    this.waitTimer?.remove();
    if (this.auto && this.mode === 'waiting') this.scheduleAuto();
  }

  private toggleSkip(): void {
    if (this.mode === 'overlay' || this.mode === 'done') return;
    if (this.skip) {
      this.setSkip(false);
      return;
    }
    if (!this.wasRead && this.mode !== 'choices') {
      showToast(this, '읽은 문장만 건너뛸 수 있다');
      return;
    }
    this.auto = false;
    this.setSkip(true);
    if (this.mode === 'typing') this.finishTyping();
    else if (this.mode === 'waiting') void this.step();
  }

  private setSkip(on: boolean): void {
    this.skip = on;
    this.drawTopBar();
  }

  private cancelTimers(): void {
    this.typer?.remove();
    this.typer = null;
    this.waitTimer?.remove();
    this.waitTimer = null;
    this.choiceTimer?.remove();
    this.choiceTimer = null;
  }

  private autosave(): void {
    if (!this.save || !this.runner) return;
    const now = Date.now();
    this.save.playMs += now - this.tick;
    this.tick = now;
    this.save.ink = this.runner.saveState();
    this.save.pending = this.pending;
    this.save.print = chapterPrint(ROUTES[this.save.route].json, this.save.chapter);
    // 시크릿 창 · 저장 공간이 찬 기기에서는 저장이 조용히 실패한다 — 한 번만 알린다
    if (!storeSave(this.save) && !this.saveWarned && this.alive) {
      this.saveWarned = true;
      showToast(this, '저장하지 못했다 — 브라우저 저장 공간을 확인해 주세요(시크릿 창에서는 저장되지 않는다)', 4500);
    }
    this.linesSinceSave = 0;
  }

  private fadeOut(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.cameras.main.fadeOut(ms, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => resolve());
    });
  }

  private shutdown(): void {
    if (this.alive && this.mode !== 'done') this.autosave();
    this.alive = false;
    this.cancelTimers();
    this.pressTimer?.remove();
    if (this.subHandler) this.game.events.off(SUB_DONE, this.subHandler);
    this.subHandler = null;
    flushShelf();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.off('pointerdown');
    this.input.off('pointerup');
    this.input.keyboard?.off('keydown-SPACE');
    this.input.keyboard?.off('keydown-ENTER');
    this.topBar = null;
  }
}

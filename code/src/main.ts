import * as Phaser from 'phaser';
import { installAudioUnlock, onBgm } from './audio';
import { DEV_MODE } from './config';
import { loadFonts } from './fonts';
import { flushShelf, markBgmHeard } from './game/bookshelf';
import { installHaptics } from './haptics';
import { installPwa } from './pwa';
import { ArtCheckScene } from './scenes/ArtCheckScene';
import { BootScene } from './scenes/BootScene';
import { BattleScene } from './scenes/BattleScene';
import { BellScene } from './scenes/BellScene';
import { CampScene } from './scenes/CampScene';
import { CartScene } from './scenes/CartScene';
import { ChapterEndScene } from './scenes/ChapterEndScene';
import { BarracksScene } from './scenes/BarracksScene';
import { CollectionScene } from './scenes/CollectionScene';
import { DefenseScene } from './scenes/DefenseScene';
import { EndingScene } from './scenes/EndingScene';
import { AfterScene } from './scenes/AfterScene';
import { FlowScene } from './scenes/FlowScene';
import { ForestScene } from './scenes/ForestScene';
import { GateScene } from './scenes/GateScene';
import { JourneyScene } from './scenes/JourneyScene';
import { InterludeScene } from './scenes/InterludeScene';
import { CouncilScene } from './scenes/CouncilScene';
import { LedgerScene } from './scenes/LedgerScene';
import { LiftScene } from './scenes/LiftScene';
import { NamesScene } from './scenes/NamesScene';
import { QuotaScene } from './scenes/QuotaScene';
import { ReplayScene } from './scenes/ReplayScene';
import { NameWallScene } from './scenes/NameWallScene';
import { SlotScene } from './scenes/SlotScene';
import { StoryScene } from './scenes/StoryScene';
import { TitleScene } from './scenes/TitleScene';
import { initialGameSize, installViewport } from './viewport';

/** 시험용: 화면 왼쪽 위에 FPS(설계서 7장 — 30fps 이상을 지키는지 태블릿에서 본다) */
function showFps(game: Phaser.Game): void {
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'fixed',
    left: '4px',
    bottom: '4px',
    zIndex: '30',
    font: '12px monospace',
    color: '#9fd68a',
    pointerEvents: 'none',
  });
  document.body.append(el);
  setInterval(() => (el.textContent = `${Math.round(game.loop.actualFps)} fps`), 500);
}

async function start(): Promise<void> {
  // 캔버스 글자는 글꼴이 준비된 뒤에 그려야 한다(늦게 오면 기본 글꼴로 굳어 버린다).
  await loadFonts();

  const size = initialGameSize();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: size.width,
    height: size.height,
    backgroundColor: '#000000',
    antialias: true,
    roundPixels: false,
    scale: {
      mode: Phaser.Scale.NONE,
      zoom: size.zoom,
    },
    input: { activePointers: 2 },
    banner: false,
    scene: [
      BootScene,
      TitleScene,
      NameWallScene,
      SlotScene,
      StoryScene,
      BattleScene,
      DefenseScene,
      QuotaScene,
      BellScene,
      CampScene,
      LiftScene,
      CartScene,
      LedgerScene,
      NamesScene,
      GateScene,
      ForestScene,
      JourneyScene,
      BarracksScene,
      InterludeScene,
      CouncilScene,
      ChapterEndScene,
      AfterScene,
      EndingScene,
      FlowScene,
      CollectionScene,
      ReplayScene,
      ArtCheckScene,
    ],
  });
  installViewport(game);
  // 태블릿 브라우저는 첫 터치 전에는 소리를 막는다 — 첫 입력 때 소리를 깨운다.
  installAudioUnlock();
  // 효과음에 맞춘 진동, 들어 본 곡 기록(모음 화면) — 설계서 16.4 · 16.5
  installHaptics();
  onBgm(markBgmHeard);
  window.addEventListener('pagehide', flushShelf);
  if (DEV_MODE) showFps(game);
  if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
}

installPwa();
void start();

import '@fontsource/architects-daughter/latin-400.css';
import '@fontsource/caveat/latin-600.css';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/patrick-hand/latin-400.css';
import Phaser from 'phaser';
import { onAndroidBack } from './installedApp';
import { installPageZoomGuard } from './input/pageZoomGuard';
import { ArenaScene } from './scenes/ArenaScene';
import { BoxingScene } from './scenes/BoxingScene';
import { CareerScene } from './scenes/CareerScene';
import { OPEN_ONLINE_EVENT, type FightScene } from './scenes/FightScene';
import { HordeScene } from './scenes/HordeScene';
import { OnlineScene } from './scenes/OnlineScene';
import { TrainingScene } from './scenes/TrainingScene';
import { OnlineLobby } from './ui/OnlineLobby';

installPageZoomGuard();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  backgroundColor: '#f6f2e7',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  render: {
    antialias: true,
    pixelArt: false,
  },
  // Phaser would cancel every touch on the canvas, which also blocks pinching back out of a zoomed page.
  input: { touch: { capture: false } },
  scene: [CareerScene, ArenaScene, BoxingScene, TrainingScene, HordeScene, OnlineScene],
};

const game = new Phaser.Game(config);

function switchScene(key: string, data?: object): void {
  game.scene.getScenes(true)[0]?.scene.start(key, data);
}

const lobby = new OnlineLobby({
  onStart: (data) => switchScene('OnlineScene', data),
  onLeave: () => switchScene('CareerScene'),
});
game.events.on(OPEN_ONLINE_EVENT, () => lobby.open());

// Back closes an open menu, or else pauses the fight by opening the main one
onAndroidBack(() => {
  if ((game.scene.getScenes(true)[0] as FightScene | undefined)?.inputController.isModalOpen()) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
  } else {
    document.getElementById('btn-bottom-menu')?.click();
  }
});

(window as unknown as Record<string, unknown>).__STICK_WARRIORS__ = {
  game,
  getScene: () => game.scene.getScenes(true)[0],
};

import Phaser from 'phaser';
import { ArenaScene } from './scenes/ArenaScene';
import { HordeScene } from './scenes/HordeScene';
import { OnlineScene } from './scenes/OnlineScene';
import { OnlineLobby } from './ui/OnlineLobby';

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
  scene: [ArenaScene, HordeScene, OnlineScene],
};

const game = new Phaser.Game(config);

function switchScene(key: string, data?: object): void {
  game.scene.getScenes(true)[0]?.scene.start(key, data);
}

new OnlineLobby({
  onStart: (data) => switchScene('OnlineScene', data),
  onLeave: () => switchScene('ArenaScene'),
});

(window as unknown as Record<string, unknown>).__STICK_WARRIORS__ = {
  game,
  getScene: () => game.scene.getScenes(true)[0],
};

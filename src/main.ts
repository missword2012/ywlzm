import Phaser from 'phaser';
import './style.css';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { MapScene } from './scenes/MapScene';
import { TitleScene } from './scenes/TitleScene';
import { applyAudioSettings, audio } from './audio/audio';
import { GAME_H, GAME_W, state } from './state';

// Audio can only start after a user gesture; phones also need it paused when the tab is hidden.
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, { capture: true });
window.addEventListener('keydown', unlock, { capture: true });
document.addEventListener('visibilitychange', () => audio.setSuspended(document.hidden));
// long-press on phones would otherwise open the image/context menu
document.addEventListener('contextmenu', (e) => e.preventDefault());
applyAudioSettings(state.meta.settings.sfx, state.meta.settings.music);

// Offline / installable: only in production builds, so the dev server never serves stale files.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // ignore: the game works fine without offline support
    });
  });
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#ffe6f1',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, MapScene, BattleScene],
});

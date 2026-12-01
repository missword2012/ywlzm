import Phaser from 'phaser';
import { itemTex, makeAllTextures } from '../art/textures';
import { ITEMS } from '../core/items';
import { state } from '../state';

const ICON_KEYS = [
  'pearl_empty',
  'hero',
  ...Array.from({ length: 6 }, (_, i) => `pearl_${i}`),
  ...ITEMS.map((it) => itemTex(it.id)),
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    makeAllTextures(this);
    for (const k of ICON_KEYS) state.icons[k] = this.textures.getBase64(k);
    // Wait briefly for the web font so canvas text uses it; fall back to system fonts if offline.
    const font = document.fonts?.load('32px "ZCOOL KuaiLe"') ?? Promise.resolve();
    const timeout = new Promise((r) => setTimeout(r, 1500));
    const go = () => this.scene.start('Title');
    Promise.race([font, timeout]).then(go, go);
  }
}

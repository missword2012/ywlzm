import Phaser from 'phaser';
import { heroTex } from '../art/textures';
import { audio } from '../audio/audio';
import { ZONES } from '../core/data';
import { Run } from '../core/run';
import { GAME_H, GAME_W, state } from '../state';
import { showTitle } from '../ui/ui';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0xbfeaff, 0xbfeaff, 0xffe6f1, 0xffe6f1, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    // soft hills
    g.fillStyle(0xb4ee9c).fillEllipse(GAME_W * 0.25, GAME_H * 1.02, GAME_W * 1.1, GAME_H * 0.42);
    g.fillStyle(0xa6e88f).fillEllipse(GAME_W * 0.85, GAME_H * 1.04, GAME_W * 1.0, GAME_H * 0.38);

    // drifting clouds and pearls
    for (let i = 0; i < 5; i++) {
      const c = this.add.ellipse(Phaser.Math.Between(0, GAME_W), 80 + i * 110, 160, 56, 0xffffff, 0.8);
      this.tweens.add({ targets: c, x: c.x + 120, duration: 6000 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    ZONES.forEach((_, i) => {
      const key = state.meta.pearls[i] ? `pearl_${i}` : 'pearl_empty';
      const a = (i / ZONES.length) * Math.PI * 2;
      const p = this.add.image(GAME_W / 2 + Math.cos(a) * 250, GAME_H - 205 + Math.sin(a) * 55, key).setScale(5);
      this.tweens.add({ targets: p, y: p.y - 18, duration: 1100 + i * 130, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });

    const hero = this.add.image(GAME_W / 2 - 80, GAME_H - 190, heroTex(state.meta.character)).setScale(9);
    const dragon = this.add.image(GAME_W / 2 + 90, GAME_H - 200, 'boss_0').setScale(7);
    this.tweens.add({ targets: hero, y: GAME_H - 210, duration: 500, yoyo: true, repeat: -1, ease: 'Quad.out' });
    this.tweens.add({ targets: dragon, y: GAME_H - 220, angle: 4, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    audio.music('title');
    const close = showTitle(state.meta, {
      onStart: () => {
        close();
        state.run = new Run(state.meta);
        this.scene.start('Map');
      },
      onReload: () => this.scene.restart(),
      onChange: () => {
        hero.setTexture(heroTex(state.meta.character));
        this.tweens.add({ targets: hero, scale: 10.5, duration: 120, yoyo: true });
      },
    });
    this.events.once('shutdown', close);
  }
}

import Phaser from 'phaser';
import type { HitEvent } from '../core/battle';
import { heroTex } from '../art/textures';
import { audio, buzz } from '../audio/audio';
import { ZONES } from '../core/data';
import type { Encounter } from '../core/encounter';
import { CHARACTER_BY_ID } from '../core/meta';
import { fmt } from '../core/format';
import { mulberry32, randomSeed } from '../core/rng';
import type { BattleSummary } from '../core/run';
import { EXTRA_H, FONT, GAME_H, GAME_W, requireRun } from '../state';
import { openBattleResult } from '../ui/ui';

interface BattleData {
  enc: Encounter;
  onDone: (s: BattleSummary) => void;
}

const HERO_X = 190;
const ENEMY_X = 530;
const GROUND_Y = 760;
/** The whole fight replays in about this long, however many hits it took. */
const REPLAY_MS = 2600;

const toInt = (hex: string): number => parseInt(hex.slice(1), 16);

interface Bar {
  fill: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  max: number;
  width: number;
}

export class BattleScene extends Phaser.Scene {
  private data_!: BattleData;
  private finished = false;

  constructor() {
    super('Battle');
  }

  init(data: BattleData): void {
    this.data_ = data;
    this.finished = false;
  }

  create(): void {
    const { enc } = this.data_;
    const zone = ZONES[enc.zone];
    const run = requireRun();
    const heroMax = run.heroStats().maxHp;

    // the layout is designed for 9:16; on taller screens shift it down to stay centred
    this.cameras.main.setScroll(0, -EXTRA_H / 2);
    const g = this.add.graphics();
    const [top, bottom] = zone.sky.map(toInt);
    g.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(0, -EXTRA_H / 2, GAME_W, GAME_H);
    g.fillStyle(toInt(zone.tiles.g1)).fillRect(0, GROUND_Y - 40, GAME_W, GAME_H);
    g.fillStyle(toInt(zone.tiles.g2)).fillEllipse(GAME_W / 2, GROUND_Y - 40, GAME_W * 1.3, 90);
    g.fillStyle(0x5a3344, 0.15).fillEllipse(HERO_X, GROUND_Y + 6, 140, 30).fillEllipse(ENEMY_X, GROUND_Y + 6, enc.isBoss ? 220 : 160, 34);

    const label = (x: number, y: number, s: string, size = 34, color = '#6b3a4a') =>
      this.add
        .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#ffffff', strokeThickness: 8 })
        .setOrigin(0.5);

    label(GAME_W / 2, 150, enc.isBoss ? `⚠ 龙宝出现了！` : zone.name, 40, enc.isBoss ? '#ff5d8f' : '#6b3a4a');

    const hero = this.add.image(HERO_X, GROUND_Y, heroTex(run.character)).setOrigin(0.5, 1).setScale(11);
    const enemy = this.add
      .image(ENEMY_X, GROUND_Y, enc.tex)
      .setOrigin(0.5, enc.isBoss ? 0.95 : 1)
      .setScale(enc.isBoss ? 11 : 12)
      .setFlipX(true);
    hero.setAlpha(0).setX(HERO_X - 80);
    enemy.setAlpha(0).setX(ENEMY_X + 80);
    this.tweens.add({ targets: hero, alpha: 1, x: HERO_X, duration: 220, ease: 'Back.out' });
    this.tweens.add({ targets: enemy, alpha: 1, x: ENEMY_X, duration: 220, ease: 'Back.out' });
    // idle breathing (scale only, so it doesn't fight the x/y hit tweens)
    this.tweens.add({ targets: hero, scaleY: 11 * 0.95, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: enemy, scaleY: enemy.scaleY * 0.93, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    label(HERO_X, 330, `${CHARACTER_BY_ID[run.character].name} Lv ${fmt(run.level)}`, 30);
    label(ENEMY_X, 330, `${enc.name} Lv ${fmt(enc.level)}`, 30);
    const heroBar = this.bar(HERO_X, 380, heroMax, 0x7fe3a0);
    const enemyBar = this.bar(ENEMY_X, 380, enc.stats.maxHp, 0xff7a9a);

    audio.music(enc.isBoss ? 'boss' : 'battle');
    const { result, summary } = run.fight(enc, mulberry32(randomSeed()));
    const events = result.events;
    const step = Phaser.Math.Clamp(REPLAY_MS / Math.max(1, events.length), 45, 260);

    const finish = () => {
      if (this.finished) return;
      this.finished = true;
      this.time.removeAllEvents();
      this.events.emit('battle-finished');
      const last = events[events.length - 1];
      if (last) this.setBar(heroBar, last.heroHp), this.setBar(enemyBar, last.enemyHp);
      audio.music(null);
      audio.sfx(result.win ? 'win' : 'lose');
      buzz(result.win ? 30 : [20, 40, 20]);
      const loser = result.win ? enemy : hero;
      const winner = result.win ? hero : enemy;
      this.tweens.add({ targets: loser, alpha: 0.25, angle: result.win ? 90 : -90, y: GROUND_Y + 10, duration: 350 });
      this.tweens.add({ targets: winner, y: GROUND_Y - 40, duration: 180, yoyo: true, repeat: 2, ease: 'Quad.out' });
      if (result.win) this.sparkles(winner.x, GROUND_Y - 120);
      const banner = label(GAME_W / 2, 520, result.win ? '胜利！' : '败北…', 96, result.win ? '#ff9a1f' : '#8a7a9a');
      this.tweens.add({ targets: banner.setScale(0.3), scale: 1, duration: 300, ease: 'Back.out' });
      this.time.delayedCall(700, () =>
        openBattleResult(summary, enc.name, () => {
          this.scene.stop();
          this.scene.resume('Map');
          this.data_.onDone(summary);
        }),
      );
    };

    events.forEach((ev, i) => {
      this.time.delayedCall(350 + i * step, () => this.playHit(ev, hero, enemy, heroBar, enemyBar, step));
    });
    this.time.delayedCall(350 + events.length * step + 200, finish);

    const skipHint = label(GAME_W / 2, GAME_H - EXTRA_H / 2 - 120, '点一下跳过', 28, '#a77588');
    this.input.once('pointerdown', finish);
    this.events.once('battle-finished', () => skipHint.destroy());
  }

  private bar(x: number, y: number, max: number, color: number): Bar {
    const width = 260;
    this.add.rectangle(x, y, width + 12, 34, 0x5a3344).setOrigin(0.5);
    this.add.rectangle(x, y, width, 22, 0xffffff).setOrigin(0.5);
    const fill = this.add.rectangle(x - width / 2, y, width, 22, color).setOrigin(0, 0.5);
    const text = this.add
      .text(x, y + 38, `${fmt(max)} / ${fmt(max)}`, { fontFamily: FONT, fontSize: '24px', color: '#6b3a4a' })
      .setOrigin(0.5);
    return { fill, text, max, width };
  }

  private setBar(b: Bar, hp: number): void {
    b.fill.width = Math.max(0, (hp / b.max) * b.width);
    b.text.setText(`${fmt(hp)} / ${fmt(b.max)}`);
  }

  private playHit(
    ev: HitEvent,
    hero: Phaser.GameObjects.Image,
    enemy: Phaser.GameObjects.Image,
    heroBar: Bar,
    enemyBar: Bar,
    step: number,
  ): void {
    if (this.finished) return;
    const [attacker, target] = ev.by === 'hero' ? [hero, enemy] : [enemy, hero];
    const dir = ev.by === 'hero' ? 1 : -1;
    const t = Math.min(90, step * 0.45);
    this.tweens.add({ targets: attacker, x: attacker.x + 40 * dir, duration: t, yoyo: true, ease: 'Quad.out' });
    this.tweens.add({ targets: target, x: target.x + 12 * dir, duration: t / 2, yoyo: true, repeat: 1 });
    target.setTint(0xffb3c8);
    this.time.delayedCall(t * 1.5, () => target.clearTint());
    this.setBar(heroBar, ev.heroHp);
    this.setBar(enemyBar, ev.enemyHp);

    const tag = ev.crit ? '暴击！' : ev.combo ? '连击！' : '';
    const txt = this.add
      .text(target.x + Phaser.Math.Between(-30, 30), GROUND_Y - 220, `${tag}${fmt(ev.dmg)}`, {
        fontFamily: FONT,
        fontSize: ev.crit ? '58px' : '42px',
        color: ev.by === 'hero' ? (ev.crit ? '#ffb000' : '#ff5d8f') : '#7a5cff',
        stroke: '#ffffff',
        strokeThickness: 10,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: txt, y: txt.y - 90, alpha: 0, duration: 700, ease: 'Quad.out', onComplete: () => txt.destroy() });
    if (ev.crit) {
      this.cameras.main.shake(90, 0.006);
      buzz(15);
    }
    audio.sfx(ev.crit ? 'crit' : ev.by === 'hero' ? 'hit' : 'hurt');
    if (ev.heal >= 1 && step >= 120) audio.sfx('heal');
    if (ev.heal >= 1) this.floatText(attacker.x, GROUND_Y - 300, `+${fmt(ev.heal)}`, '#2fbf71', 36);
    if (ev.revived) {
      this.floatText(target.x, GROUND_Y - 340, '复活！', '#ffb000', 56);
      audio.sfx('revive');
      this.cameras.main.flash(200, 255, 250, 220);
    }
  }

  private floatText(x: number, y: number, s: string, color: string, size: number): void {
    const t = this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#ffffff', strokeThickness: 8 })
      .setOrigin(0.5);
    this.tweens.add({ targets: t, y: y - 70, alpha: 0, duration: 800, ease: 'Quad.out', onComplete: () => t.destroy() });
  }

  private sparkles(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const s = this.add.image(x, y, 'spark').setScale(Phaser.Math.Between(5, 9)).setTint(Phaser.Utils.Array.GetRandom([0xffd36e, 0xff8fb8, 0x8fd3ff]));
      const a = (i / 14) * Math.PI * 2;
      this.tweens.add({ targets: s, x: x + Math.cos(a) * 180, y: y + Math.sin(a) * 140, alpha: 0, angle: 180, duration: 700, ease: 'Quad.out' });
    }
  }
}

import Phaser from 'phaser';
import { heroTex } from '../art/textures';
import { ZONES } from '../core/data';
import { zoneRange, type Encounter } from '../core/encounter';
import { fmt } from '../core/format';
import { mulberry32, randomSeed, type Rng } from '../core/rng';
import { Run, type BattleSummary } from '../core/run';
import { saveMeta } from '../core/save';
import { buildWorld, COLS, isBlocked, isRiverRow, ROWS, TILE, zoneOfRow, type World } from '../core/world';
import { requireRun, state } from '../state';
import { Hud, isModalOpen, openAlloc, openConfirm, openGear, openMenu, openRunEnd } from '../ui/ui';

const ZOOM = 4;
const SPEED = 62; // world px per second
/** Average walking distance (px) between random encounters. */
const ENCOUNTER_DIST = TILE * 9;

interface BossSprite {
  zone: number;
  col: number;
  row: number;
  sprite: Phaser.GameObjects.Image;
  pearl: Phaser.GameObjects.Image;
}

export class MapScene extends Phaser.Scene {
  private world!: World;
  private hero!: Phaser.GameObjects.Image;
  private bosses: BossSprite[] = [];
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private hud!: Hud;
  private rng: Rng = mulberry32(randomSeed());
  private gauge = 0;
  private gaugeNeed = 1;
  private busy = false;
  private walkTime = 0;

  constructor() {
    super('Map');
  }

  create(): void {
    this.busy = false;
    this.gauge = 0;
    this.world = buildWorld();

    const map = this.make.tilemap({ data: this.world.data, tileWidth: TILE, tileHeight: TILE });
    map.createLayer(0, map.addTilesetImage('tiles')!, 0, 0);

    const { house } = this.world;
    this.add.image(house.col * TILE, house.row * TILE, 'house').setOrigin(0, 0).setDepth(house.row * TILE + 40);

    const run = requireRun();
    this.bosses = this.world.bosses
      .filter((b) => !run.bossesBeaten.has(b.zone))
      .map((b) => {
        const x = b.col * TILE + TILE / 2;
        const y = b.row * TILE + TILE - 1;
        const sprite = this.add.image(x, y, `boss_${b.zone}`).setOrigin(0.5, 0.9).setDepth(y);
        const pearl = this.add.image(x, y - 26, `pearl_${b.zone}`).setDepth(y + 1);
        this.tweens.add({ targets: sprite, scaleY: 0.92, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.tweens.add({ targets: pearl, y: pearl.y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        return { ...b, sprite, pearl };
      });

    const sp = this.world.spawn;
    this.hero = this.add.image(sp.col * TILE + TILE / 2, sp.row * TILE + TILE / 2, heroTex(run.character)).setOrigin(0.5, 0.9);

    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setBounds(0, 0, COLS * TILE, ROWS * TILE).setRoundPixels(true);
    cam.startFollow(this.hero, true, 0.2, 0.2);
    cam.fadeIn(250, 255, 230, 240);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }) as typeof this.keys;

    this.hud = new Hud(
      () => this.openAllocation(),
      () => this.openGearPanel(),
      () => openMenu(() => {}, () => this.endRun()),
    );
    this.events.once('shutdown', () => this.hud.destroy());
    this.refreshHud();
  }

  update(_time: number, delta: number): void {
    if (this.busy || isModalOpen()) return;
    const dir = this.inputDir();
    if (dir.lengthSq() === 0) {
      this.hero.setAngle(0);
      return;
    }
    dir.normalize();
    const step = (SPEED * delta) / 1000;
    const moved = this.tryMove(dir.x * step, 0) + this.tryMove(0, dir.y * step);
    if (dir.x !== 0) this.hero.setFlipX(dir.x < 0);
    this.hero.setDepth(this.hero.y);

    // little waddle while walking
    this.walkTime += delta;
    this.hero.setAngle(moved > 0 ? Math.sin(this.walkTime / 70) * 6 : 0);

    const row = Math.floor(this.hero.y / TILE);
    const zone = zoneOfRow(row);
    if (moved > 0 && zone >= 0 && !isRiverRow(row)) {
      this.gauge += (moved / ENCOUNTER_DIST) * Math.max(0.2, 1 + requireRun().mods().encounterPct);
      if (this.gauge >= this.gaugeNeed) {
        this.gauge = 0;
        this.gaugeNeed = 0.7 + this.rng() * 0.6;
        this.startBattle(requireRun().encounter(zone, this.rng));
        return;
      }
    }
    this.refreshHud();
  }

  private inputDir(): Phaser.Math.Vector2 {
    const k = this.keys;
    const v = new Phaser.Math.Vector2(
      (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0),
      (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0),
    );
    const p = this.input.activePointer;
    if (v.lengthSq() === 0 && p.isDown) {
      const wp = this.cameras.main.getWorldPoint(p.x, p.y);
      v.set(wp.x - this.hero.x, wp.y - (this.hero.y - 6));
      if (v.length() < 3) v.set(0, 0);
    }
    return v;
  }

  /** Moves the hero's feet hitbox along one axis; returns distance moved. Bumping a dragon offers a fight. */
  private tryMove(dx: number, dy: number): number {
    if (dx === 0 && dy === 0) return 0;
    const nx = this.hero.x + dx;
    const ny = this.hero.y + dy;
    const corners = [
      [nx - 4, ny - 4],
      [nx + 4, ny - 4],
      [nx - 4, ny],
      [nx + 4, ny],
    ];
    for (const [cx, cy] of corners) {
      const boss = this.bossAt(cx, cy);
      if (boss) {
        this.offerBoss(boss);
        return 0;
      }
      if (isBlocked(this.world, cx, cy)) return 0;
    }
    this.hero.setPosition(nx, ny);
    return Math.abs(dx) + Math.abs(dy);
  }

  private bossAt(px: number, py: number): BossSprite | undefined {
    const col = Math.floor(px / TILE);
    const row = Math.floor(py / TILE);
    return this.bosses.find((b) => b.col === col && b.row === row);
  }

  private offerBoss(b: BossSprite): void {
    const run = requireRun();
    const enc = run.bossEncounter(b.zone);
    const boss = ZONES[b.zone].boss;
    this.busy = true;
    openConfirm(
      `${boss.name}`,
      [
        `Lv ${fmt(enc.level)}`,
        run.pearls[b.zone] ? `「${boss.pearlName}」已经拿到啦` : `守护着「${boss.pearlName}」${run.hard ? '（困难）' : ''}`,
        '打赢它就能过桥，还能多拿几次战斗',
      ],
      '挑战！',
      '再想想',
      () => this.startBattle(enc),
      () => {
        this.hero.y += 6;
        this.busy = false;
      },
    );
  }

  private startBattle(enc: Encounter): void {
    this.busy = true;
    this.hero.setAngle(0);
    this.hud.setVisible(false);
    this.cameras.main.flash(180, 255, 255, 255);
    this.time.delayedCall(180, () => {
      this.scene.launch('Battle', { enc, onDone: (s: BattleSummary) => this.afterBattle(s) });
      this.scene.pause();
    });
  }

  private afterBattle(summary: BattleSummary): void {
    const run = requireRun();
    this.hud.setVisible(true);
    if (summary.bossCleared !== null) {
      const b = this.bosses.find((x) => x.zone === summary.bossCleared);
      if (b) {
        this.tweens.add({ targets: [b.sprite, b.pearl], alpha: 0, y: '-=20', duration: 500, onComplete: () => (b.sprite.destroy(), b.pearl.destroy()) });
        this.bosses = this.bosses.filter((x) => x !== b);
      }
    }
    if (summary.newPearl !== null) saveMeta(state.meta);
    this.refreshHud();

    const next = () => {
      this.refreshHud();
      if (run.over) this.endRun();
      else this.busy = false;
    };
    if (run.sp > 0 && state.meta.autoPreset) {
      run.allocatePreset(state.meta.autoPreset);
      next();
    } else if (run.sp > 0) {
      openAlloc(run, state.meta, next);
    } else next();
  }

  private openAllocation(): void {
    const run = requireRun();
    if (this.busy || run.sp <= 0) return;
    this.busy = true;
    openAlloc(run, state.meta, () => {
      this.busy = false;
      this.refreshHud();
    });
  }

  private openGearPanel(): void {
    if (this.busy) return;
    this.busy = true;
    openGear(requireRun(), () => {
      this.busy = false;
      this.refreshHud();
    });
  }

  private endRun(): void {
    const run = requireRun();
    this.busy = true;
    run.finish();
    saveMeta(state.meta);
    openRunEnd(
      run,
      state.meta,
      () => {
        state.run = new Run(state.meta);
        this.scene.restart();
      },
      () => {
        state.run = null;
        this.scene.start('Title');
      },
    );
  }

  private refreshHud(): void {
    const row = Math.floor(this.hero.y / TILE);
    const zone = zoneOfRow(row);
    const run = requireRun();
    const r = zone >= 0 ? zoneRange(zone, run.hard) : null;
    const name = r ? `${ZONES[zone].name}${run.hard ? '·困难' : ''} Lv${fmt(r.lo)}~${fmt(r.hi)}` : '小镇 · 安全';
    this.hud.update(run, name, this.gauge / this.gaugeNeed);
  }
}

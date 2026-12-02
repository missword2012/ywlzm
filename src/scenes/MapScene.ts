import Phaser from 'phaser';
import { Ambient } from '../art/ambient';
import { heroTex } from '../art/textures';
import { audio } from '../audio/audio';
import { ZONE_TRANSPOSE } from '../audio/tracks';
import { ZONES } from '../core/data';
import { subRange, type Encounter } from '../core/encounter';
import { fmt } from '../core/format';
import { mulberry32, randomSeed, type Rng } from '../core/rng';
import { Run, type BattleSummary } from '../core/run';
import { saveMeta } from '../core/save';
import {
  BLOCK,
  buildWorld,
  cellAtPx,
  COLS,
  isBlocked,
  isHuntingCell,
  Kind,
  KINDS,
  LAIR,
  ROWS,
  TILE,
  TOWN_PALETTE,
  type World,
} from '../core/world';
import { FONT, requireRun, state } from '../state';
import { Hud, isModalOpen, openAlloc, openConfirm, openGear, openMenu, openRunEnd, openWorldMap, showToast } from '../ui/ui';

const ZOOM = 4;
const SPEED = 62; // world px per second
/** Average walking distance (px) between random encounters. */
const ENCOUNTER_DIST = TILE * 9;
/** Names of a zone's levelled blocks, gentle to tough. */
const SUB_NAMES = ['入口', '小径', '深处', '秘境'];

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
  private musicZone = -1;
  private ambient!: Ambient;
  /** Glowing barriers over gates into zones that are still locked. */
  private barriers: { zone: number; img: Phaser.GameObjects.Rectangle }[] = [];
  private lockedToastAt = 0;
  /** Direction of the move that bumped into a dragon. */
  private bumpDir = { x: 0, y: 1 };

  constructor() {
    super('Map');
  }

  create(): void {
    this.busy = false;
    this.gauge = 0;
    this.world = buildWorld();

    const map = this.make.tilemap({ data: this.world.data, tileWidth: TILE, tileHeight: TILE });
    const layer = map.createLayer(0, map.addTilesetImage('tiles')!, 0, 0)!;
    // animate water by flipping between the two water frames of every palette
    this.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        for (let p = 0; p <= TOWN_PALETTE; p++) layer.swapByIndex(p * KINDS + Kind.Water, p * KINDS + Kind.WaterAlt);
      },
    });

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

    this.barriers = this.world.gates.map((g) => {
      const img = this.add
        .rectangle(g.col * TILE + TILE / 2, g.row * TILE + TILE / 2, TILE, TILE, 0xff8fb8, 0.6)
        .setStrokeStyle(1, 0xffffff, 0.9)
        .setDepth(g.row * TILE + TILE);
      this.tweens.add({ targets: img, alpha: 0.3, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      return { zone: g.zone, img };
    });
    this.refreshBarriers();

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
      () => this.openMap(),
    );
    this.ambient = new Ambient(this);
    this.events.once('shutdown', () => (this.hud.destroy(), this.ambient.destroy()));
    this.refreshHud();
    this.playZoneMusic(true);
  }

  /** Zone under the hero's feet (-1 town / walls). */
  private heroZone(): number {
    return cellAtPx(this.world, this.hero.x, this.hero.y - 1)?.zone ?? -1;
  }

  /** Barriers vanish once their zone is open (its previous dragon beaten this run). */
  private refreshBarriers(): void {
    const open = requireRun().unlockedZone;
    for (const b of this.barriers) b.img.setVisible(b.zone > open);
  }

  /** Map music follows the zone the hero is in (town uses the first zone's key). */
  private playZoneMusic(force = false): void {
    const zone = Math.max(0, this.heroZone());
    if (!force && zone === this.musicZone) return;
    this.musicZone = zone;
    audio.music('map', ZONE_TRANSPOSE[zone] ?? 0);
  }

  update(_time: number, delta: number): void {
    this.ambient.update(this.heroZone());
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

    const cell = cellAtPx(this.world, this.hero.x, this.hero.y - 1);
    this.playZoneMusic();
    if (moved > 0 && isHuntingCell(cell)) {
      const zone = cell.zone;
      this.gauge += (moved / ENCOUNTER_DIST) * Math.max(0.2, 1 + requireRun().mods().encounterPct);
      if (this.gauge >= this.gaugeNeed) {
        this.gauge = 0;
        this.gaugeNeed = 0.7 + this.rng() * 0.6;
        const enc = requireRun().encounterOrScare(zone, this.rng, cell.sub);
        if (enc) {
          this.startBattle(enc);
          return;
        }
        showToast(`${ZONES[zone].species[0].name}们看到你就逃跑了～ 去更深的地方吧`);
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
        this.bumpDir = { x: Math.sign(dx), y: Math.sign(dy) };
        this.offerBoss(boss);
        return 0;
      }
      if (isBlocked(this.world, cx, cy)) return 0;
      const c = cellAtPx(this.world, cx, cy);
      if (c && c.zone > requireRun().unlockedZone) {
        this.lockedHint(c.zone);
        return 0;
      }
    }
    this.hero.setPosition(nx, ny);
    return Math.abs(dx) + Math.abs(dy);
  }

  private openMap(): void {
    if (this.busy || isModalOpen()) return;
    this.busy = true;
    const here = { bx: Math.floor(this.hero.x / TILE / BLOCK), by: Math.floor((this.hero.y - 1) / TILE / BLOCK) };
    openWorldMap(requireRun(), here, () => (this.busy = false));
  }

  /** Bumping a sealed gate explains what opens it (at most every few seconds). */
  private lockedHint(zone: number): void {
    if (this.time.now - this.lockedToastAt < 2500) return;
    this.lockedToastAt = this.time.now;
    showToast(`结界封住了「${ZONES[zone].name}」：先打败${ZONES[zone - 1].boss.name}`);
  }

  private bossAt(px: number, py: number): BossSprite | undefined {
    const col = Math.floor(px / TILE);
    const row = Math.floor(py / TILE);
    // the dragon fills the middle 3×3 of its lair, so it can't be walked past
    return this.bosses.find((b) => Math.abs(b.col - col) <= 1 && Math.abs(b.row - row) <= 1);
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
        '打赢它就能打开通往下一片区域的关口，还能多拿几次战斗',
      ],
      '挑战！',
      '再想想',
      () => this.startBattle(enc),
      () => {
        // step back the way the hero came, so the prompt doesn't pop up again at once
        const back = { x: this.hero.x - this.bumpDir.x * 6, y: this.hero.y - this.bumpDir.y * 6 };
        if (!isBlocked(this.world, back.x, back.y)) this.hero.setPosition(back.x, back.y);
        this.busy = false;
      },
    );
  }

  private startBattle(enc: Encounter): void {
    this.busy = true;
    this.hero.setAngle(0);
    this.hud.setVisible(false);
    audio.sfx(enc.isBoss ? 'boss' : 'encounter');
    this.cameras.main.flash(180, 255, 255, 255);
    this.time.delayedCall(180, () => {
      this.scene.launch('Battle', { enc, onDone: (s: BattleSummary) => this.afterBattle(s) });
      this.scene.pause();
    });
  }

  private afterBattle(summary: BattleSummary): void {
    const run = requireRun();
    this.hud.setVisible(true);
    this.playZoneMusic(true);
    if (summary.bossCleared !== null) {
      const b = this.bosses.find((x) => x.zone === summary.bossCleared);
      if (b) {
        this.tweens.add({ targets: [b.sprite, b.pearl], alpha: 0, y: '-=20', duration: 500, onComplete: () => (b.sprite.destroy(), b.pearl.destroy()) });
        this.bosses = this.bosses.filter((x) => x !== b);
      }
      this.refreshBarriers();
    }
    // Pearls and gear outlive the run, so save them right away.
    if (summary.newPearl !== null || summary.drop !== null) saveMeta(state.meta);
    if (summary.levelAfter > summary.levelBefore) this.levelUpBurst(summary.levelAfter - summary.levelBefore);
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

  /** Sparkles and a floating "+N 级" over the hero after levelling up. */
  private levelUpBurst(gained: number): void {
    const { x, y } = this.hero;
    const burst = this.add
      .particles(0, 0, 'spark', {
        speed: { min: 20, max: 60 },
        lifespan: 600,
        scale: { start: 1, end: 0 },
        tint: [0xffd36e, 0xff8fb8, 0x8fd3ff],
        emitting: false,
      })
      .setDepth(100001);
    burst.explode(18, x, y - 8);
    this.time.delayedCall(800, () => burst.destroy());
    const t = this.add
      .text(x, y - 18, `+${fmt(gained)} 级`, { fontFamily: FONT, fontSize: '7px', color: '#ff5d8f', stroke: '#ffffff', strokeThickness: 2, resolution: 6 })
      .setOrigin(0.5)
      .setDepth(100002);
    this.tweens.add({ targets: t, y: y - 34, alpha: 0, duration: 1100, ease: 'Quad.out', onComplete: () => t.destroy() });
  }

  private openAllocation(): void {
    const run = requireRun();
    // Opens even with 0 points: the panel shows current stats and holds the auto-allocate switch.
    if (this.busy || isModalOpen()) return;
    this.busy = true;
    openAlloc(run, state.meta, () => {
      this.busy = false;
      this.refreshHud();
    });
  }

  private openGearPanel(): void {
    if (this.busy || isModalOpen()) return;
    this.busy = true;
    openGear(requireRun(), () => {
      saveMeta(state.meta);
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
    const run = requireRun();
    const cell = cellAtPx(this.world, this.hero.x, this.hero.y - 1);
    let name = '小镇 · 安全';
    if (cell && cell.zone >= 0) {
      const z = ZONES[cell.zone];
      const tag = run.hard ? '·困难' : '';
      if (cell.sub === LAIR) name = `${z.name}${tag} · ${z.boss.name}的巢`;
      else if (cell.sub >= 0) {
        const r = subRange(cell.zone, cell.sub, run.hard);
        name = `${z.name}${tag}·${SUB_NAMES[cell.sub]} Lv${fmt(r.lo)}~${fmt(r.hi)}`;
      } else name = `${z.name}${tag}`;
    }
    this.hud.update(run, name, this.gauge / this.gaugeNeed);
  }
}

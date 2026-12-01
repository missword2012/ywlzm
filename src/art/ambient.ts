import Phaser from 'phaser';

// Gentle weather per zone on the map: petals, fireflies, bubbles, sparkles, snow, embers.

type Config = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

const AMBIENT: Config[] = [
  // 软糖草原: drifting petals
  { speedX: { min: -10, max: -3 }, speedY: { min: 6, max: 14 }, rotate: { start: 0, end: 360 }, tint: [0xff9ec0, 0xfff27a, 0xffffff], alpha: { start: 0.9, end: 0 }, lifespan: 6000, frequency: 380 },
  // 蘑菇森林: fireflies
  { speed: { min: 2, max: 6 }, tint: 0xfff6a8, alpha: { values: [0, 1, 0.3, 1, 0] }, scale: { min: 0.6, max: 1 }, lifespan: 2600, frequency: 260, blendMode: 'ADD' },
  // 棉花糖河岸: bubbles rising
  { speedY: { min: -12, max: -5 }, speedX: { min: -2, max: 2 }, tint: [0xffffff, 0xd8f0ff, 0xffd6f0], alpha: { start: 0.9, end: 0 }, lifespan: 4500, frequency: 320 },
  // 星星沙滩: twinkles
  { speed: 0, tint: 0xffffff, scale: { values: [0, 1.2, 0] }, lifespan: 1100, frequency: 200 },
  // 糖霜雪原: snow
  { speedY: { min: 10, max: 20 }, speedX: { min: -5, max: 5 }, tint: 0xffffff, alpha: { start: 1, end: 0.2 }, lifespan: 7000, frequency: 110 },
  // 彩虹火山: embers rising
  { speedY: { min: -22, max: -10 }, speedX: { min: -4, max: 4 }, tint: [0xffb04d, 0xff6b4d, 0xffe08a], alpha: { start: 1, end: 0 }, lifespan: 2800, frequency: 150, blendMode: 'ADD' },
];
const TEXTURE = ['p_petal', 'p_dot', 'p_bubble', 'spark', 'p_flake', 'p_dot'];
/** The town reuses the meadow petals, more sparsely. */
const TOWN: Config = { ...AMBIENT[0], frequency: 900 };

export class Ambient {
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private zone: number | null = null;
  private area = new Phaser.Geom.Rectangle();

  constructor(private scene: Phaser.Scene) {}

  /** Call every frame: follows the camera and swaps weather when the zone changes (-1 = town). */
  update(zone: number): void {
    const view = this.scene.cameras.main.worldView;
    this.area.setTo(view.x - 16, view.y - 16, view.width + 32, view.height + 32);
    if (zone === this.zone) return;
    this.zone = zone;
    this.emitter?.destroy();
    const cfg = zone < 0 ? TOWN : AMBIENT[zone];
    this.emitter = this.scene.add
      .particles(0, 0, zone < 0 ? TEXTURE[0] : TEXTURE[zone], {
        ...cfg,
        emitZone: { type: 'random', source: this.area as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource },
      })
      .setDepth(100000);
  }

  destroy(): void {
    this.emitter?.destroy();
  }
}

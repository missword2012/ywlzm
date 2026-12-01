import Phaser from 'phaser';
import { CHARACTER_PALETTES, TOWN_TILES, ZONES, type TilePalette } from '../core/data';
import { CHARACTER_IDS } from '../core/save';
import { bossTex, monsterTex } from '../core/encounter';
import { mulberry32 } from '../core/rng';
import { Kind, KINDS, TILE } from '../core/world';
import { ITEMS } from '../core/items';
import { BUNNY, DRAGON, HERO, HERO_BEAR, HERO_BUNNY, HERO_FOX, ITEM_ICONS, PEARL, ROCK, SHROOM, SLIME, TREE } from './templates';

const HERO_TEMPLATES = { dango: HERO, bunny: HERO_BUNNY, bear: HERO_BEAR, fox: HERO_FOX };
export const heroTex = (id: string): string => `hero_${id}`;

type Palette = Record<string, string>;
const TEMPLATE_BY_ID = { slime: SLIME, bunny: BUNNY, shroom: SHROOM, dragon: DRAGON };

function paint(ctx: CanvasRenderingContext2D, grid: string[], pal: Palette, ox = 0, oy = 0): void {
  grid.forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      const c = pal[line[x]];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  });
}

function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.getContext());
  tex.refresh();
}

const spriteTexture = (scene: Phaser.Scene, key: string, grid: string[], pal: Palette) =>
  canvasTexture(scene, key, grid[0].length, grid.length, (ctx) => paint(ctx, grid, pal));

function drawTile(ctx: CanvasRenderingContext2D, ox: number, oy: number, kind: Kind, p: TilePalette, seed: number) {
  const rng = mulberry32(seed);
  const px = (x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(ox + x, oy + y, 1, 1);
  };
  const grass = (base: string, speck: string, n: number) => {
    ctx.fillStyle = base;
    ctx.fillRect(ox, oy, TILE, TILE);
    for (let i = 0; i < n; i++) px(Math.floor(rng() * TILE), Math.floor(rng() * TILE), speck);
  };

  switch (kind) {
    case Kind.Grass:
    case Kind.Block:
      grass(p.g1, p.g2, 6);
      break;
    case Kind.Grass2:
      grass(p.g1, p.g2, 14);
      px(5, 9, p.g2), px(6, 8, p.g2), px(10, 4, p.g2), px(11, 3, p.g2);
      break;
    case Kind.Flower: {
      grass(p.g1, p.g2, 5);
      for (const [fx, fy, c] of [[4, 5, p.flowerA], [11, 10, p.flowerB]] as const) {
        px(fx, fy - 1, c), px(fx - 1, fy, c), px(fx + 1, fy, c), px(fx, fy + 1, c), px(fx, fy, '#fff6a8');
      }
      break;
    }
    case Kind.Tree:
      grass(p.g1, p.g2, 5);
      paint(ctx, TREE, { o: '#5a3344', l: p.treeL, g: p.treeG, d: p.treeD, t: p.trunk }, ox, oy);
      break;
    case Kind.Rock:
      grass(p.g1, p.g2, 5);
      paint(ctx, ROCK, { o: '#5a3344', l: p.rockL, m: p.rockM, d: p.rockD }, ox, oy);
      break;
    case Kind.Water:
      ctx.fillStyle = p.water;
      ctx.fillRect(ox, oy, TILE, TILE);
      for (const [wx, wy] of [[2, 4], [9, 10], [12, 3]]) {
        px(wx, wy, p.waterL), px(wx + 1, wy - 1, p.waterL), px(wx + 2, wy, p.waterL);
      }
      break;
    case Kind.WaterAlt:
      ctx.fillStyle = p.water;
      ctx.fillRect(ox, oy, TILE, TILE);
      for (const [wx, wy] of [[5, 6], [11, 12], [0, 13], [13, 2]]) {
        px(wx, wy, p.waterL), px(wx + 1, wy - 1, p.waterL), px(wx + 2, wy, p.waterL);
      }
      break;
    case Kind.Bridge:
      ctx.fillStyle = p.water;
      ctx.fillRect(ox, oy, TILE, TILE);
      ctx.fillStyle = p.bridge;
      ctx.fillRect(ox + 2, oy, 12, TILE);
      ctx.fillStyle = '#5a3344';
      for (let y = 3; y < TILE; y += 4) ctx.fillRect(ox + 2, oy + y, 12, 1);
      ctx.fillRect(ox + 2, oy, 1, TILE);
      ctx.fillRect(ox + 13, oy, 1, TILE);
      break;
    case Kind.Path:
      grass(p.path, p.g2, 0);
      for (let i = 0; i < 5; i++) px(Math.floor(rng() * TILE), Math.floor(rng() * TILE), '#e6c98f');
      break;
  }
}

/** Tileset: one row per palette (zones then town), one column per Kind. */
function makeTileset(scene: Phaser.Scene) {
  const palettes = [...ZONES.map((z) => z.tiles), TOWN_TILES];
  canvasTexture(scene, 'tiles', KINDS * TILE, palettes.length * TILE, (ctx) => {
    palettes.forEach((p, row) => {
      for (let k = 0; k < KINDS; k++) drawTile(ctx, k * TILE, row * TILE, k as Kind, p, row * 100 + k);
    });
  });
}

function makeHouse(scene: Phaser.Scene) {
  canvasTexture(scene, 'house', 48, 48, (ctx) => {
    const r = (x: number, y: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    // stepped roof
    for (let i = 0; i < 10; i++) r(14 - i * 1.4, 4 + i * 2, 20 + i * 2.8, 2, i % 3 === 0 ? '#ff7aa8' : '#ff9ec0');
    r(2, 24, 44, 2, '#5a3344');
    r(5, 26, 38, 20, '#fff4e0');
    r(5, 44, 38, 2, '#5a3344');
    r(20, 32, 9, 14, '#c98a5a');
    r(26, 39, 2, 2, '#ffe17a');
    r(9, 30, 8, 7, '#9fdcff');
    r(32, 30, 8, 7, '#9fdcff');
    r(12, 30, 1, 7, '#ffffff');
    r(35, 30, 1, 7, '#ffffff');
    r(30, 6, 5, 8, '#c98a5a');
  });
}

export function makeAllTextures(scene: Phaser.Scene): void {
  makeTileset(scene);
  makeHouse(scene);
  for (const id of CHARACTER_IDS) spriteTexture(scene, heroTex(id), HERO_TEMPLATES[id], CHARACTER_PALETTES[id]);
  ZONES.forEach((z, zi) => {
    z.species.forEach((sp, si) => spriteTexture(scene, monsterTex(zi, si), TEMPLATE_BY_ID[sp.template], sp.palette));
    spriteTexture(scene, bossTex(zi), DRAGON, z.boss.palette);
    const c = z.boss.pearlColor;
    spriteTexture(scene, `pearl_${zi}`, PEARL, { o: '#5a3344', p: c, w: '#ffffff', d: shade(c, -0.25) });
  });
  for (const it of ITEMS) {
    spriteTexture(scene, itemTex(it.id), ITEM_ICONS[it.icon], {
      o: '#5a3344', x: it.color, h: '#ffffff', d: shade(it.color, -0.3), e: '#3b2430', g: '#5fd068',
    });
  }
  spriteTexture(scene, 'pearl_empty', PEARL, { o: '#c7a9b8', p: '#f3e6ee', w: '#ffffff', d: '#e6d3dd' });
  makeParticles(scene);
  canvasTexture(scene, 'spark', 3, 3, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 0, 1, 3);
    ctx.fillRect(0, 1, 3, 1);
  });
}

export const itemTex = (id: string): string => `item_${id}`;

/** Tiny white particle shapes; colour comes from tint. */
function makeParticles(scene: Phaser.Scene): void {
  const shapes: Record<string, string[]> = {
    petal: ['.xx.', 'xxxx', '.xx.'],
    dot: ['xx', 'xx'],
    flake: ['.x.', 'xxx', '.x.'],
    bubble: ['.xx.', 'x..x', 'x..x', '.xx.'],
  };
  for (const [key, grid] of Object.entries(shapes)) spriteTexture(scene, `p_${key}`, grid, { x: '#ffffff' });
}

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)),
  );
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

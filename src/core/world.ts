import { ZONES } from './data';
import { mulberry32 } from './rng';

// The world is a compact grid of small square blocks (7×7 walkable tiles inside a 1-tile wall of
// trees, sea outside). Town sits at the bottom middle. Every zone is four blocks of rising monster
// level (sub 0..3) plus a dead-end lair where its dragon waits. Blocks of a zone open into each
// other; zones meet only at gates, and every zone after the first has two or three gates from
// different neighbours, so there is more than one way forward. A gate into zone z stays shut until
// dragon z-1 is beaten (zones still open in order).

export const TILE = 16;
/** Block stride in tiles: 7 inside + 1 shared wall. */
export const BLOCK = 8;
/** Levelled blocks per zone (the lair is extra). */
export const SUBS = 4;
export const LAIR = SUBS;

/**
 * Block layout, one 2-char code per block: zone digit + sub letter a..d (rising level), L = the
 * zone's dragon lair, TT = town, .. = sea.
 */
export const LAYOUT = [
  '.. 5L 5d 5c 4L ..',
  '.. .. 5a 5b 4c 4d',
  '3L 3d 3c 4a 4b ..',
  '.. 3a 3b 2c 2d 2L',
  '1L 1d 1c 2a 2b ..',
  '.. 1a 1b 0a 0d 0L',
  '.. .. 0b TT 0c ..',
].map((line) => line.split(' '));

/** Openings between blocks of different zones, as block coordinates [bx, by, bx, by]. */
export const GATES: [number, number, number, number][] = [
  // into zone 1 (from the meadow's west block or its entrance)
  [2, 6, 2, 5],
  [3, 5, 2, 5],
  // into zone 2 (one straight from the meadow)
  [2, 4, 3, 4],
  [3, 5, 3, 4],
  [4, 5, 4, 4],
  // into zone 3
  [2, 4, 2, 3],
  [1, 4, 1, 3],
  [3, 3, 2, 3],
  // into zone 4
  [2, 2, 3, 2],
  [3, 3, 3, 2],
  [4, 3, 4, 2],
  // into zone 5
  [2, 2, 2, 1],
  [3, 2, 3, 1],
  [4, 1, 3, 1],
];

export const BLOCKS_X = LAYOUT[0].length;
export const BLOCKS_Y = LAYOUT.length;
export const COLS = BLOCKS_X * BLOCK + 1;
export const ROWS = BLOCKS_Y * BLOCK + 1;

export enum Kind {
  Grass,
  Grass2,
  Flower,
  Tree,
  Rock,
  Water,
  Bridge,
  Path,
  /** Invisible blocker (rendered as grass), used under the town house. */
  Block,
  /** Second water frame; the map swaps Water <-> WaterAlt to animate waves. Never placed by generation. */
  WaterAlt,
}
export const KINDS = 10;
/** Palette row used for town tiles in the tileset (zones use rows 0..ZONES-1). */
export const TOWN_PALETTE = ZONES.length;

const BLOCKING = new Set([Kind.Tree, Kind.Rock, Kind.Water, Kind.WaterAlt, Kind.Block]);

export interface BlockInfo {
  bx: number;
  by: number;
  /** -1 town, otherwise zone index. */
  zone: number;
  /** 0..SUBS-1 levelled block, LAIR for the dragon's lair, -1 town. */
  sub: number;
}

export interface Cell {
  kind: Kind;
  palette: number;
  /** Zone the tile belongs to (-1 town / sea / walls). Gate tiles belong to the zone they lead into. */
  zone: number;
  /** Block sub of the tile (-1 on walls, openings and in town). */
  sub: number;
}

export interface World {
  cells: Cell[][];
  /** Tile index per cell for the tilemap: palette * KINDS + kind. */
  data: number[][];
  blocks: BlockInfo[];
  bosses: { zone: number; col: number; row: number }[];
  /** Gate tiles, tagged with the zone they open into. */
  gates: { col: number; row: number; zone: number }[];
  spawn: { col: number; row: number };
  house: { col: number; row: number; cols: number; rows: number };
}

export function parseBlock(code: string, bx: number, by: number): BlockInfo | null {
  if (code === '..') return null;
  if (code === 'TT') return { bx, by, zone: -1, sub: -1 };
  const zone = Number(code[0]);
  const sub = code[1] === 'L' ? LAIR : code.charCodeAt(1) - 97;
  return { bx, by, zone, sub };
}

export const blockAt = (bx: number, by: number): BlockInfo | null =>
  bx < 0 || by < 0 || bx >= BLOCKS_X || by >= BLOCKS_Y ? null : parseBlock(LAYOUT[by][bx], bx, by);

/** Blocks of the same zone (town counts as zone 0's) open into each other where they touch. */
const sameArea = (a: BlockInfo, b: BlockInfo): boolean => Math.max(0, a.zone) === Math.max(0, b.zone);

export const isGatePair = (a: BlockInfo, b: BlockInfo): boolean =>
  GATES.some(
    ([ax, ay, cx, cy]) =>
      (ax === a.bx && ay === a.by && cx === b.bx && cy === b.by) || (ax === b.bx && ay === b.by && cx === a.bx && cy === a.by),
  );

/** Two touching blocks are joined by an opening when they are one area or a gate links them. */
export const linked = (a: BlockInfo, b: BlockInfo): boolean => sameArea(a, b) || isGatePair(a, b);

/** Openings are 3 tiles wide, centred on the wall. */
const OPEN_LO = 3;
const OPEN_HI = 5;
/** Inside a block this cross stays free of obstacles, so every opening is reachable. */
const CLEAR_LO = 3;
const CLEAR_HI = 5;

const WATER: Cell = { kind: Kind.Water, palette: 0, zone: -1, sub: -1 };

export function buildWorld(seed = 20261201): World {
  const rng = mulberry32(seed);
  const blocks: BlockInfo[] = [];
  for (let by = 0; by < BLOCKS_Y; by++) {
    for (let bx = 0; bx < BLOCKS_X; bx++) {
      const b = blockAt(bx, by);
      if (b) blocks.push(b);
    }
  }
  const town = blocks.find((b) => b.zone === -1)!;
  const house = { col: town.bx * BLOCK + 1, row: town.by * BLOCK + 1, cols: 3, rows: 3 };
  const palOf = (b: BlockInfo): number => (b.zone < 0 ? TOWN_PALETTE : b.zone);

  const cells: Cell[][] = [];
  for (let row = 0; row < ROWS; row++) {
    const line: Cell[] = [];
    for (let col = 0; col < COLS; col++) {
      const lx = col % BLOCK;
      const ly = row % BLOCK;
      const bx = Math.floor(col / BLOCK);
      const by = Math.floor(row / BLOCK);
      const here = blockAt(bx, by);
      let cell: Cell;

      if (lx === 0 && ly === 0) {
        // wall corner: a tree if any block around it is land
        const around = [blockAt(bx - 1, by - 1), blockAt(bx, by - 1), blockAt(bx - 1, by), here].filter(Boolean) as BlockInfo[];
        cell = around.length ? { kind: Kind.Tree, palette: palOf(around[0]), zone: -1, sub: -1 } : WATER;
      } else if (lx === 0 || ly === 0) {
        // shared wall between `here` and the block to the left / above
        const other = lx === 0 ? blockAt(bx - 1, by) : blockAt(bx, by - 1);
        const along = lx === 0 ? ly : lx;
        const sides = [here, other].filter(Boolean) as BlockInfo[];
        if (!sides.length) cell = WATER;
        else if (here && other && along >= OPEN_LO && along <= OPEN_HI && linked(here, other)) {
          const zone = Math.max(here.zone, other.zone);
          const gate = Math.max(0, here.zone) !== Math.max(0, other.zone);
          cell = { kind: gate ? Kind.Bridge : Kind.Grass, palette: zone < 0 ? TOWN_PALETTE : zone, zone, sub: -1 };
        } else cell = { kind: Kind.Tree, palette: palOf(sides[0]), zone: -1, sub: -1 };
      } else if (!here) {
        cell = WATER;
      } else {
        const clear = (lx >= CLEAR_LO && lx <= CLEAR_HI) || (ly >= CLEAR_LO && ly <= CLEAR_HI);
        let kind: Kind;
        if (here.zone < 0) {
          const inHouse = col >= house.col && col < house.col + house.cols && row >= house.row && row < house.row + house.rows;
          if (inHouse) kind = Kind.Block;
          else if (lx === 4 || ly === 4) kind = Kind.Path;
          else kind = rng() < 0.15 ? Kind.Flower : rng() < 0.3 ? Kind.Grass2 : Kind.Grass;
        } else if (here.sub === LAIR) {
          // a ring of flowers around the dragon
          const d = Math.max(Math.abs(lx - 4), Math.abs(ly - 4));
          kind = d === 2 ? Kind.Flower : rng() < 0.3 ? Kind.Grass2 : Kind.Grass;
        } else {
          const r = rng();
          if (!clear && r < 0.12) kind = Kind.Tree;
          else if (!clear && r < 0.18) kind = Kind.Rock;
          else if (r < 0.26) kind = Kind.Flower;
          else kind = rng() < 0.3 ? Kind.Grass2 : Kind.Grass;
        }
        cell = { kind, palette: palOf(here), zone: here.zone, sub: here.sub };
      }
      line.push(cell);
    }
    cells.push(line);
  }

  const gates: World['gates'] = [];
  cells.forEach((line, row) =>
    line.forEach((c, col) => {
      if (c.kind === Kind.Bridge) gates.push({ col, row, zone: c.zone });
    }),
  );

  const bosses = blocks
    .filter((b) => b.sub === LAIR)
    .map((b) => ({ zone: b.zone, col: b.bx * BLOCK + 4, row: b.by * BLOCK + 4 }))
    .sort((a, b) => a.zone - b.zone);

  return {
    cells,
    data: cells.map((line) => line.map((c) => c.palette * KINDS + c.kind)),
    blocks,
    bosses,
    gates,
    spawn: { col: town.bx * BLOCK + 4, row: town.by * BLOCK + 5 },
    house,
  };
}

export function cellAtPx(world: World, px: number, py: number): Cell | null {
  const col = Math.floor(px / TILE);
  const row = Math.floor(py / TILE);
  if (row < 0 || col < 0 || row >= ROWS || col >= COLS) return null;
  return world.cells[row][col];
}

export function isBlocked(world: World, px: number, py: number): boolean {
  const c = cellAtPx(world, px, py);
  return !c || BLOCKING.has(c.kind);
}

/** Random encounters happen only inside levelled blocks (not in town, lairs, gates or openings). */
export const isHuntingCell = (c: Cell | null): c is Cell => !!c && c.zone >= 0 && c.sub >= 0 && c.sub < SUBS;

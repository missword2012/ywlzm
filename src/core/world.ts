import { ZONES } from './data';
import { mulberry32 } from './rng';

// The world is one tall map. The hero starts in town at the bottom and walks north.
// Each zone is a horizontal band; a river crosses its top edge, and the zone's dragon
// sits on the only bridge, so the next zone opens once that dragon is beaten.

export const TILE = 16;
export const COLS = 24;
export const ZONE_ROWS = 20;
export const TOWN_ROWS = 10;
export const ROWS = ZONES.length * ZONE_ROWS + TOWN_ROWS;
export const BRIDGE_COL = 12;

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

export interface Cell {
  kind: Kind;
  palette: number;
}

export interface World {
  cells: Cell[][];
  /** Tile index per cell for the tilemap: palette * KINDS + kind. */
  data: number[][];
  bosses: { zone: number; col: number; row: number }[];
  spawn: { col: number; row: number };
  house: { col: number; row: number; cols: number; rows: number };
}

/** Zone index for a tile row, or -1 for town. */
export const zoneOfRow = (row: number): number =>
  row >= ZONES.length * ZONE_ROWS ? -1 : ZONES.length - 1 - Math.floor(row / ZONE_ROWS);

/** Top row of a zone band (where its river is). */
export const zoneTopRow = (zone: number): number => (ZONES.length - 1 - zone) * ZONE_ROWS;

/** True on the river rows, where no random encounters happen. */
export const isRiverRow = (row: number): boolean => {
  const z = zoneOfRow(row);
  return z >= 0 && row - zoneTopRow(z) < 2;
};

export function buildWorld(seed = 20261201): World {
  const rng = mulberry32(seed);
  const cells: Cell[][] = [];
  const bosses: World['bosses'] = [];
  const townTop = ZONES.length * ZONE_ROWS;
  const house = { col: 3, row: townTop + 2, cols: 3, rows: 3 };

  for (let row = 0; row < ROWS; row++) {
    const line: Cell[] = [];
    const zone = zoneOfRow(row);
    const palette = zone < 0 ? TOWN_PALETTE : zone;
    for (let col = 0; col < COLS; col++) {
      let kind: Kind;
      const edge = col === 0 || col === COLS - 1 || row === ROWS - 1;
      if (edge) kind = Kind.Tree;
      else if (zone < 0) {
        const inHouse =
          col >= house.col && col < house.col + house.cols && row >= house.row && row < house.row + house.rows;
        if (inHouse) kind = Kind.Block;
        else if (col === BRIDGE_COL || (row === townTop + 6 && col > 2 && col < COLS - 3)) kind = Kind.Path;
        else kind = rng() < 0.1 ? Kind.Flower : rng() < 0.3 ? Kind.Grass2 : Kind.Grass;
      } else {
        const local = row - zoneTopRow(zone);
        if (local < 2) kind = col === BRIDGE_COL ? Kind.Bridge : Kind.Water;
        else {
          const keepClear = Math.abs(col - BRIDGE_COL) <= 1 || local === 2;
          const r = rng();
          if (!keepClear && r < 0.07) kind = Kind.Tree;
          else if (!keepClear && r < 0.1) kind = Kind.Rock;
          else if (r < 0.16) kind = Kind.Flower;
          else kind = rng() < 0.3 ? Kind.Grass2 : Kind.Grass;
        }
      }
      line.push({ kind, palette });
    }
    cells.push(line);
  }

  for (let zone = 0; zone < ZONES.length; zone++) bosses.push({ zone, col: BRIDGE_COL, row: zoneTopRow(zone) + 1 });

  return {
    cells,
    data: cells.map((line) => line.map((c) => c.palette * KINDS + c.kind)),
    bosses,
    spawn: { col: BRIDGE_COL, row: townTop + 7 },
    house,
  };
}

export function isBlocked(world: World, px: number, py: number): boolean {
  const col = Math.floor(px / TILE);
  const row = Math.floor(py / TILE);
  if (row < 0 || col < 0 || row >= ROWS || col >= COLS) return true;
  return BLOCKING.has(world.cells[row][col].kind);
}

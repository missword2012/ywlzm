// Game content. Everything here is original to 圆我龙珠梦.
// Pearls (龙珠) follow the Chinese folk motif of a dragon guarding a pearl.

export type TemplateId = 'slime' | 'bunny' | 'shroom' | 'dragon';

export interface StatMult {
  hp: number;
  atk: number;
  def: number;
  agi: number;
}

export interface Species {
  name: string;
  template: TemplateId;
  palette: Record<string, string>;
  mult: StatMult;
}

export interface Boss {
  name: string;
  level: number;
  pearlName: string;
  pearlColor: string;
  palette: Record<string, string>;
}

export interface TilePalette {
  g1: string;
  g2: string;
  flowerA: string;
  flowerB: string;
  treeL: string;
  treeG: string;
  treeD: string;
  trunk: string;
  rockL: string;
  rockM: string;
  rockD: string;
  water: string;
  waterL: string;
  bridge: string;
  path: string;
}

export interface Zone {
  name: string;
  lo: number;
  hi: number;
  expBonus: number;
  goldBonus: number;
  sky: [string, string];
  tiles: TilePalette;
  species: Species[];
  boss: Boss;
}

const EYE = '#3b2430';
const BLUSH = '#ff9db8';
const MOUTH = '#c0506b';
const OUTLINE = '#5a3344';

const SLIME: StatMult = { hp: 1, atk: 1, def: 1, agi: 1 };
const BUNNY: StatMult = { hp: 0.85, atk: 0.95, def: 0.9, agi: 2.2 };
const SHROOM: StatMult = { hp: 1.3, atk: 0.9, def: 1.2, agi: 0.5 };
export const BOSS_MULT: StatMult = { hp: 1.6, atk: 1.1, def: 1.1, agi: 1 };

function slime(name: string, main: string, light: string): Species {
  return {
    name,
    template: 'slime',
    mult: SLIME,
    palette: { o: OUTLINE, m: main, l: light, w: '#ffffff', e: EYE, b: BLUSH, k: MOUTH },
  };
}
function bunny(name: string, main: string, light: string): Species {
  return {
    name,
    template: 'bunny',
    mult: BUNNY,
    palette: { o: OUTLINE, m: main, l: light, w: '#ffffff', e: EYE, b: BLUSH, k: MOUTH },
  };
}
function shroom(name: string, cap: string, stem: string): Species {
  return {
    name,
    template: 'shroom',
    mult: SHROOM,
    palette: { o: OUTLINE, m: cap, w: '#fffaf0', s: stem, e: EYE, b: BLUSH, k: MOUTH },
  };
}
function dragon(name: string, level: number, body: string, wing: string, pearlName: string, pearl: string): Boss {
  return {
    name,
    level,
    pearlName,
    pearlColor: pearl,
    palette: { o: OUTLINE, m: body, l: '#fff1d6', h: '#ffe17a', w: wing, e: EYE, b: BLUSH, k: MOUTH, p: pearl },
  };
}

export const ZONES: Zone[] = [
  {
    name: '软糖草原',
    lo: 1,
    hi: 14,
    expBonus: 1,
    goldBonus: 1,
    sky: ['#bfeaff', '#fff4fa'],
    tiles: {
      g1: '#a6e88f', g2: '#93db7e', flowerA: '#ff8fb8', flowerB: '#fff27a',
      treeL: '#b9f08a', treeG: '#7fd36b', treeD: '#5bb35a', trunk: '#a86a4a',
      rockL: '#f1eef8', rockM: '#d4cfe6', rockD: '#a9a1c6',
      water: '#8fd3ff', waterL: '#d4f1ff', bridge: '#e8b27a', path: '#f6e0b0',
    },
    species: [slime('果冻史莱姆', '#7fe3c4', '#c8fff0'), bunny('软软兔', '#fff0f5', '#ffffff')],
    boss: dragon('草莓龙宝', 22, '#ff9ec0', '#ff7aa8', '红宝珠', '#ff4f73'),
  },
  {
    name: '蘑菇森林',
    lo: 18,
    hi: 90,
    expBonus: 1.1,
    goldBonus: 1.2,
    sky: ['#c9f0c4', '#fff8ee'],
    tiles: {
      g1: '#8ad38c', g2: '#79c47e', flowerA: '#ff7b7b', flowerB: '#ffffff',
      treeL: '#a3d977', treeG: '#5fae5f', treeD: '#3f8f52', trunk: '#8a5a44',
      rockL: '#e9e3d6', rockM: '#c9bfa8', rockD: '#9c8f78',
      water: '#86cfe8', waterL: '#cdeefa', bridge: '#d89e66', path: '#e9d29d',
    },
    species: [shroom('蘑菇头', '#ff6b6b', '#fff0dc'), slime('葡萄史莱姆', '#b98cff', '#e6d6ff')],
    boss: dragon('蘑菇龙宝', 150, '#ffb27a', '#ff8f5a', '橙宝珠', '#ff8a1f'),
  },
  {
    name: '棉花糖河岸',
    lo: 120,
    hi: 650,
    expBonus: 1.2,
    goldBonus: 1.5,
    sky: ['#e8dcff', '#fff0fa'],
    tiles: {
      g1: '#e7dbff', g2: '#d9c9fb', flowerA: '#ffb3e1', flowerB: '#a8e6ff',
      treeL: '#fff0f8', treeG: '#ffc8e6', treeD: '#f5a0cf', trunk: '#c98bb0',
      rockL: '#ffffff', rockM: '#e4ddf5', rockD: '#bdb0dc',
      water: '#9fdcff', waterL: '#e0f5ff', bridge: '#f2b7d4', path: '#fbe6f1',
    },
    species: [bunny('棉花兔', '#e8d6ff', '#f8f0ff'), slime('泡泡史莱姆', '#8ccfff', '#d8f0ff')],
    boss: dragon('棉花龙宝', 1100, '#c9b2ff', '#a98bf5', '黄宝珠', '#ffcc1f'),
  },
  {
    name: '星星沙滩',
    lo: 900,
    hi: 5000,
    expBonus: 1.3,
    goldBonus: 2,
    sky: ['#9fe6ff', '#fff6dc'],
    tiles: {
      g1: '#ffe8ad', g2: '#fbdb95', flowerA: '#ff9f8a', flowerB: '#ffffff',
      treeL: '#c8f07a', treeG: '#8fd35a', treeD: '#66b148', trunk: '#c4874f',
      rockL: '#fff6e8', rockM: '#f0d8b8', rockD: '#cdae86',
      water: '#6fd3f2', waterL: '#c8f4ff', bridge: '#e0a468', path: '#fff2cf',
    },
    species: [shroom('海星菇', '#ffa35c', '#fff4dd'), slime('汽水史莱姆', '#5fe0e6', '#cffcff')],
    boss: dragon('海星龙宝', 8500, '#7fdcc0', '#4fc4a6', '绿宝珠', '#2fcf64'),
  },
  {
    name: '糖霜雪原',
    lo: 7000,
    hi: 40000,
    expBonus: 1.4,
    goldBonus: 2.6,
    sky: ['#d6ecff', '#ffffff'],
    tiles: {
      g1: '#f3f8ff', g2: '#e2edfb', flowerA: '#a8d8ff', flowerB: '#ffd1e8',
      treeL: '#ffffff', treeG: '#d6ecff', treeD: '#a9cdf0', trunk: '#9b7a66',
      rockL: '#ffffff', rockM: '#d8e6f5', rockD: '#a8bfd8',
      water: '#bfe6ff', waterL: '#f0faff', bridge: '#c9a78a', path: '#ffffff',
    },
    species: [bunny('雪团兔', '#ffffff', '#eaf4ff'), slime('冰沙史莱姆', '#a8e4ff', '#e8f8ff')],
    boss: dragon('雪糕龙宝', 65000, '#9fd0ff', '#78b6f5', '蓝宝珠', '#2f8cff'),
  },
  {
    name: '彩虹火山',
    lo: 50000,
    hi: 300000,
    expBonus: 1.5,
    goldBonus: 3.4,
    sky: ['#ffd0b8', '#fff3d6'],
    tiles: {
      g1: '#ffd2ad', g2: '#ffc095', flowerA: '#ff6b6b', flowerB: '#ffd36e',
      treeL: '#ffe08a', treeG: '#ffa45c', treeD: '#e3754a', trunk: '#8a4a3a',
      rockL: '#a58a8a', rockM: '#7d6262', rockD: '#5a4444',
      water: '#ff7a4d', waterL: '#ffc04d', bridge: '#b9794e', path: '#ffe2c4',
    },
    species: [slime('熔岩布丁', '#ff8a5c', '#ffd0a8'), shroom('火苗菇', '#ff4f4f', '#ffe7c7')],
    boss: dragon('彩虹龙王', 500000, '#ff9fd0', '#8fd0ff', '紫宝珠', '#a85cff'),
  },
];

export const TOWN_TILES: TilePalette = { ...ZONES[0].tiles, g1: '#b4ee9c', g2: '#a3e38c' };

export const HERO_PALETTE: Record<string, string> = {
  o: OUTLINE,
  r: '#ff6f91',
  w: '#ffffff',
  s: '#ffe3cc',
  e: EYE,
  b: '#ffaec5',
  k: MOUTH,
};

/** Sprite palettes per character (template chosen in art/textures.ts). */
export const CHARACTER_PALETTES: Record<string, Record<string, string>> = {
  dango: HERO_PALETTE,
  bunny: { ...HERO_PALETTE, r: '#ff9ec7', w: '#ffffff', p: '#ffb3cf' },
  bear: { ...HERO_PALETTE, r: '#7fc7ff', h: '#c98a5a', p: '#ffc9a8' },
  fox: { ...HERO_PALETTE, r: '#7fe3a0', h: '#ff9a4d', p: '#fff1e0', w: '#ffffff' },
};

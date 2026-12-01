// Pixel-art sprites as text grids. Each character maps to a palette colour; '.' is transparent.
// Kept as data (no Phaser) so tests can check every grid is rectangular.

export const HERO = [
  '................',
  '.....oooooo.....',
  '...oorrrrrroo...',
  '..orrrrrrrrwro..',
  '..orrrrrrrrrro..',
  '.oooooooooooooo.',
  '.osssssssssssso.',
  '.osseesssseesso.',
  '.osseesssseesso.',
  '.obbssssssssbbo.',
  '..osssskksssso..',
  '...oossssssoo...',
  '....orrrrrro....',
  '...osrrrrrrso...',
  '....orrrrrro....',
  '....oo....oo....',
];

export const SLIME = [
  '................',
  '................',
  '................',
  '................',
  '......oooo......',
  '....oommmmoo....',
  '...ommmmmmwmo...',
  '..ommmmmmmmwmo..',
  '..ommmmmmmmmmo..',
  '.ommeemmmmeemmo.',
  '.ommeemmmmeemmo.',
  '.ombbmmkkmmbbmo.',
  '.ommmmmmmmmmmmo.',
  '.olmmmmmmmmmmlo.',
  '..oooooooooooo..',
  '................',
];

export const BUNNY = [
  '................',
  '....oo....oo....',
  '...omlo..omlo...',
  '...omlo..omlo...',
  '....oommmmoo....',
  '...ommmmmmmmo...',
  '..ommmmmmmmwmo..',
  '..ommmmmmmmmmo..',
  '.ommeemmmmeemmo.',
  '.ommeemmmmeemmo.',
  '.ombbmmkkmmbbmo.',
  '.ommmmmmmmmmmmo.',
  '.olmmmmmmmmmmlo.',
  '..oooooooooooo..',
  '................',
  '................',
];

export const SHROOM = [
  '................',
  '................',
  '.....oooooo.....',
  '...oommwwmmoo...',
  '..ommmmwwmmmmo..',
  '.omwwmmmmmmwwmo.',
  '.omwwmmmmmmwwmo.',
  '.oooooooooooooo.',
  '...o'+'ssssssss'+'o...',
  '...o'+'seessees'+'o...',
  '...o'+'bsskkssb'+'o...',
  '...o'+'ssssssss'+'o...',
  '....oooooooo....',
  '................',
  '................',
  '................',
];

export const DRAGON = [
  '........................',
  '......oo........oo......',
  '.....ohho......ohho.....',
  '.....ohhoooooooohho.....',
  '....ommmmmmmmmmmmmmo....',
  '...ommmmmmmmmmmmmmmmo...',
  '...ommmeemmmmmmeemmmo...',
  '...ommmeemmmmmmeemmmo...',
  '...ombbmmmmkkmmmmbbmo...',
  '....ommmmmmmmmmmmmmo....',
  '.ww..oommmmmmmmmmoo..ww.',
  'owwwo.ommllllllmmo.owwwo',
  'owwwwoommllllllmmoowwwwo',
  '.owwwwommllllllmmowwwwo.',
  '..ooooommllppllmmooooo..',
  '......ommlppppllmo......',
  '......ommllppllmmo......',
  '.......ommmmmmmmo.......',
  '......oomoo..oomoo......',
  '......ommmo..ommmo......',
  '......ooooo..ooooo......',
  '........................',
  '........................',
  '........................',
];

export const PEARL = [
  '..oooo..',
  '.opwppo.',
  'opwwpppo',
  'oppppppo',
  'oppppppo',
  'opppppdo',
  '.opppdo.',
  '..oooo..',
];

export const TREE = [
  '......oooo......',
  '....oollllo.....',
  '...ollllgggo....',
  '..olllgggggggo..',
  '.ollggggggggggo.',
  '.olgggggggggggo.',
  '.oggggggggggddo.',
  '.ogggggggggdddo.',
  '..ogggggggdddo..',
  '...oddddddddo...',
  '....oooooooo....',
  '......otto......',
  '......otto......',
  '......otto......',
  '.....oottoo.....',
  '................',
];

export const ROCK = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '....ollllllo....',
  '...ollmmmmmmo...',
  '..olmmmmmmmmmo..',
  '..ommmmmmmmmdo..',
  '.ommmmmmmmmmddo.',
  '.odmmmmmmmmdddo.',
  '..oooooooooooo..',
  '................',
  '................',
];



// 10x10 item icons. x = item colour, h = highlight, d = darker shade, e = ink, g = leaf green.
export const ITEM_ICONS: Record<string, string[]> = {
  sword: ['........oo', '.......oxo', '......oxo.', '.....oxo..', '....oxo...', '.o.oxo....', '..ooo.....', '..ddo.....', '.dd..o....', 'dd........'],
  spoon: ['......ooo.', '.....oxxxo', '.....oxhxo', '.....oxxxo', '......ooo.', '.....od...', '....od....', '...od.....', '..od......', '.od.......'],
  staff: ['..oooo....', '.oxxhxo...', '.oxhxxo...', '.oxxxxo...', '..oooo....', '....od....', '....od....', '....od....', '....od....', '....oo....'],
  hammer: ['.ooooooo..', '.oxxhxxo..', '.oxxxxxo..', '.ooooooo..', '....od....', '....od....', '....od....', '....od....', '....od....', '....oo....'],
  wand: ['....o.....', '...oxo....', '.ooxhxoo..', '..oxxxo...', '.oxo.oxo..', '....od....', '....od....', '....od....', '....od....', '....oo....'],
  boomerang: ['.ooooo....', 'oxxxhxo...', 'oxooooo...', 'oxo.......', 'oxo.......', 'oxo.......', 'oho.......', 'oxo.......', '.o........', '..........'],
  sling: ['oo....oo..', 'oxo..oxo..', '.oxooxo...', '..oxxo....', '...od.....', '...od.....', '...od.....', '...od.....', '...oo.....', '..........'],
  cloak: ['...oooo...', '..oxxxxo..', '.oxxhxxxo.', '.oxxxxxxo.', 'oxxxxxxxxo', 'oxxxxxxxxo', 'oxxxxxxxxo', 'oxxxxxxxxo', 'oddddddddo', '.oooooooo.'],
  armor: ['.oo....oo.', 'oxxo..oxxo', 'oxxxooxxxo', '.oxxhxxxo.', '.oxxxxxxo.', '.oxxxxxxo.', '.oxxddxxo.', '.oxxxxxxo.', '..oooooo..', '..........'],
  shield: ['.oooooooo.', 'oxxxhxxxxo', 'oxxxxxxxxo', 'oxxxddxxxo', 'oxxxddxxxo', '.oxxxxxxo.', '.oxxxxxxo.', '..oxxxxo..', '...oxxo...', '....oo....'],
  scarf: ['.oooooooo.', 'oxxxxxxxxo', 'oxhxxxxxxo', '.oooooxxo.', '.....oxxo.', '.....oxxo.', '.....oxxo.', '.....odxo.', '.....oddo.', '......oo..'],
  dress: ['...oooo...', '..oxhxxo..', '...oxxo...', '..oxxxxo..', '.oxxxxxxo.', '.oxxddxxo.', 'oxxxxxxxxo', 'oxxxxxxxxo', 'oddddddddo', '.oooooooo.'],
  charm: ['....oo....', '...oxxo...', '..oxhxxo..', '.oxhxxxxo.', 'oxxxxxxxxo', '.oxxxxxxo.', '..oxxxxo..', '...oxxo...', '....oo....', '..........'],
  hat: ['..........', '....oo....', '..ooxxoo..', 'ooxxhxxxoo', '..oxxxxo..', '..oxxxxo..', '..oddddo..', '...oooo...', '..........', '..........'],
  bell: ['....oo....', '...oxxo...', '..oxhxxo..', '..oxhxxo..', '.oxxxxxxo.', '.oxxxxxxo.', 'oxxxxxxxxo', 'oooooooooo', '....od....', '....oo....'],
  clover: ['..oo..oo..', '.oxxooxxo.', '.oxhxxxxo.', '..oxxxxo..', '.oxxxxxxo.', '.oxxoxxxo.', '..oo..oo..', '.....od...', '....od....', '..........'],
  fruit: ['....og....', '..ooggoo..', '.oxxxxxxo.', 'oxhxxxxxxo', 'oxxxdxxdxo', 'oxxxxxxxxo', '.oxdxxxxo.', '..oxxxxo..', '...oooo...', '..........'],
  feather: ['.......oo.', '......oxho', '.....oxxo.', '....oxxo..', '...oxxo...', '..oxxo....', '.oxxo.....', '.ooo......', 'od........', '..........'],
  cat: ['.o......o.', 'oxo....oxo', 'oxxooooxxo', 'oxxxxxxxxo', 'oxeexxeexo', 'oxxxxxxxxo', 'oxxxeexxxo', '.oxxxxxxo.', '..oooooo..', '..........'],
  heart: ['.ooo..ooo.', 'oxhxooxxxo', 'oxxxxxxxxo', 'oxxxxxxxxo', '.oxxxxxxo.', '..oxxxxo..', '...oxxo...', '....oo....', '..........', '..........'],
  jar: ['..oooooo..', '..oddddo..', '...oxxo...', '.ooxxxxoo.', 'oxhxxxxxxo', 'oxxxxxxxxo', 'oxxxhxxxxo', 'oxxxxxxxxo', '.oxxxxxxo.', '..oooooo..'],
  glasses: ['..........', '..........', 'oooo..oooo', 'oxho..oxho', 'oxxooooxxo', 'oxxo..oxxo', 'oooo..oooo', '..........', '..........', '..........'],
  clip: ['..........', 'oo......oo', 'oxo....oxo', 'oxhoooohxo', 'oxxoxxoxxo', 'oxo.oo.oxo', 'oo......oo', '..........', '..........', '..........'],
};

// Unlockable characters reuse the hero's face and body (rows 6+) with different heads.
// h = hair/fur, p = inner ear, w = white.
export const HERO_BUNNY = [
  '....oo....oo....',
  '...owpo..owpo...',
  '...owpo..owpo...',
  '..oooooooooooo..',
  '.owwwwwwwwwwwwo.',
  '.owwwwwwwwwwwwo.',
  ...HERO.slice(6),
];

export const HERO_BEAR = [
  '................',
  '..ooo......ooo..',
  '.ohpho....ohpho.',
  '.ohhoooooooohho.',
  '..ohhhhhhhhhho..',
  '.ohhhhhhhhhhhho.',
  ...HERO.slice(6),
];

export const HERO_FOX = [
  '..o..........o..',
  '.oho........oho.',
  '.ohpo......opho.',
  '.ohhoooooooohho.',
  '..ohhhhhhhhhho..',
  '.ohhhwhhhhwhhho.',
  ...HERO.slice(6),
];

export const ALL_TEMPLATES: Record<string, string[]> = {
  HERO, HERO_BUNNY, HERO_BEAR, HERO_FOX, SLIME, BUNNY, SHROOM, DRAGON, PEARL, TREE, ROCK,
};

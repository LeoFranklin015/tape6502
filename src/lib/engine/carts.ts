// One catalog for every page: order, titles, genres and which cartridges support 2 players.
export interface CartInfo { id: string; title: string; genre: string; zh: string; two: boolean }

const ROWS: [string, string, string, string, 0 | 1][] = [
  ['fight', 'NAND Fighter', 'Fighting', '格斗', 1], ['volley', 'Gate Volley', 'Paddle duel', '球拍对战', 1],
  ['tanks', 'Gate Tanks', 'Tank duel', '坦克对战', 1], ['four', 'Gate Four', 'Four in a row', '四子棋', 1],
  ['reversi', 'Gate Reversi', 'Disc flipping', '黑白棋', 1], ['climber', 'Gate Climber', 'Ladders and drums', '攀爬闯关', 0],
  ['breaker', 'Gate Breaker', 'Brick breaker', '打砖块', 0], ['invaders', 'Gate Invaders', 'Fixed shooter', '固定射击', 0],
  ['maze', 'Gate Chase', 'Maze chase', '迷宫追逐', 0], ['stack', 'Gate Stack', 'Falling blocks', '方块堆叠', 0],
  ['snake', 'Snake', 'Eat and grow', '贪吃蛇', 0], ['rain', 'Gate Rain', 'Dodger', '躲避', 0], ['template', 'Gem Dash', 'Starter kit', '入门套件', 0],
];
export const CARTS: CartInfo[] = ROWS.map(([id, title, genre, zh, two]) => ({ id, title, genre, zh, two: !!two }));
export const ORDER: string[] = CARTS.map((c) => c.id);
export const TITLES: Record<string, string> = Object.fromEntries(CARTS.map((c) => [c.id, c.title]));
export const cartInfo = (id: string): CartInfo | undefined => CARTS.find((c) => c.id === id);

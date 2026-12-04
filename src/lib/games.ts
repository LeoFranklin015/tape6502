// Player-facing copy for every built-in cartridge: how to play, and the 2-player controls where supported.
export interface GameHelp { title: string; hint: string; two?: string }

export const HELP: Record<string, GameHelp> = {
  snake: { title: 'Snake', hint: 'Arrow keys or WASD to steer. Space to start or restart.' },
  fight: { title: 'NAND Fighter', hint: 'Left/right (A/D) move, moving back blocks. Up (W) jumps, Space punches, down (S) kicks. The computer gets sharper every round.', two: '2 players: P1 A/D move, W jump, Space punch, S kick. P2 arrows move and jump, Enter punches, down kicks. 2-player matches are not scored.' },
  stack: { title: 'Gate Stack', hint: 'Left/right (A/D) move, up (W) rotates, down (S) drops a row, Space hard-drops and restarts. Clear rows to score.' },
  rain: { title: 'Gate Rain', hint: 'Left/right (A/D) to dodge the falling gates. Space to start or restart.' },
  breaker: { title: 'Gate Breaker', hint: 'Left/right (A/D) move the paddle. Break every brick; higher rows score more. Three balls. Space restarts.' },
  invaders: { title: 'Gate Invaders', hint: 'Left/right (A/D) move, Space fires. Shoot the swarm before it lands; top rows score more. Space restarts.' },
  maze: { title: 'Gate Chase', hint: 'Arrows/WASD steer. Eat every dot; green chips let you catch the glitches for 10 points. Space restarts.' },
  volley: { title: 'Gate Volley', hint: 'Up/down (W/S) move your paddle on the left; the chip plays the right. First to 7 points. Space restarts.', two: '2 players: P1 W/S on the left, P2 up/down arrows on the right. First to 7. 2-player matches are not scored.' },
  tanks: { title: 'Gate Tanks', hint: 'WASD/arrows turn and drive, Space fires. Hit the chip\'s red tank 9 times before it hits you. Space restarts.', two: '2 players: P1 WASD + Space (green), P2 arrows + Enter (red). First to 9 hits. 2-player matches are not scored.' },
  climber: { title: 'Gate Climber', hint: 'A/D walk, W/S climb ladders, Space jumps. Climb past the rolling drums and free Bit at the top. 10 per drum jumped, 100 + bonus per rescue. Space restarts.' },
  four: { title: 'Gate Four', hint: 'W/S pick 1 or 2 players, Space starts. A/D move, Space drops. Line up four before the chip does. Space returns to the menu after a loss.', two: '2 players: choose 2 players in the menu. P1 A/D + Space, P2 left/right arrows + Enter, taking turns. First to 3 wins. 2-player matches are not scored.' },
  reversi: { title: 'Gate Reversi', hint: 'W/S pick 1 or 2 players, Space starts. WASD move, Space places a disc on a marked square. Outflank the chip to flip its discs.', two: '2 players: choose 2 players in the menu. P1 WASD + Space, P2 arrows + Enter, taking turns. Best of 3. 2-player matches are not scored.' },
  template: { title: 'Gem Dash', hint: 'Arrows/WASD move. Grab gems before the timer runs out. Space restarts. This is the dev kit starter cartridge.' },
};

export const LOCAL_HINT = 'Your cartridge. Arrows/WASD and Space are sent to $FF; $FE counts presses (see the dev kit docs).';
/** Largest cartridge that fits between $0900 and the vectors. */
export const MAX_CART = 0xf600 - 0x100;

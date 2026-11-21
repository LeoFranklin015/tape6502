; Tape6502 console memory map
SEED    = $F0   ; 4 bytes, written by host before reset
SCORELO = $F8
SCOREHI = $F9
GAMEOVR = $FA
FRAME   = $FD   ; read: (cycle >> 12) & $FF, provided by host
PRESSES = $FE   ; read: number of key presses so far (mod 256), provided by host
KEY     = $FF   ; read: last key pressed (w/a/s/d/space), provided by host
SCREEN  = $0200 ; 32x32, one byte per pixel, colour 0-15

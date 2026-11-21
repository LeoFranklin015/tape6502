; Tape6502 console memory map
SEED    = $F0   ; 4 bytes, written by host before reset
SCORELO = $F8
SCOREHI = $F9
GAMEOVR = $FA
FRAME   = $FD   ; read: (cycle >> 12) & $FF, provided by host
PRESSES = $FE   ; read: number of key presses so far (mod 256), provided by host
KEY     = $FF   ; read: last key pressed (w/a/s/d/space), provided by host
SCREEN  = $0200 ; 32x32, one byte per pixel, colour 0-15

; display chip (drawn by the console, not part of the CPU): VMODE=1 switches from the 32x32 framebuffer to sprites
VMODE   = $0600
VSCENE  = $0601
VTEXT   = $0602         ; 0 none, 1 ROUND n, 2 FIGHT!, 3 K.O.
VROUND  = $0603
VHP     = $0604         ; 2 bytes, 0..12
VSPR    = $0608         ; 2 sprites x (pose, x, lift, timer)

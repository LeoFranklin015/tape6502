; Gate Four: an original four-in-a-row game for the Tape6502 console, drawn by the display chip's board mode.
; Menu: W/S picks 1 player (against the chip) or 2 players, Space starts. A/D move the disc, Space (or S) drops it.
; Player 2 can also use j/l and o. Against the chip: win = 50 + 1 per empty cell, draw = 10, and the chip gets
; sharper every win; the run ends at your first loss. 2 players: first to 3 wins, not scored. Space returns to the menu.
.include "console.inc"

BMODE   = $0600         ; 2 = board mode
BGAME   = $0601         ; 0 = four in a row
BCUR    = $0602         ; cursor column
BTURN   = $0603         ; 1 = player 1 (red), 2 = player 2 or chip (yellow)
BSTAT   = $0604         ; 0 playing, 1/2 that player won, 3 draw, 4 menu
BTWO    = $0605
BTALLY  = $0606         ; 2 bytes, games won
BLAST   = $0608         ; last cell played, $FF none
BLEVEL  = $0609
BWIN    = $060A         ; first winning cell and step
BOARD   = $0610         ; 6 rows x 8 (column 7 always empty), row 0 at the top

LASTPR  = $10
LASTFR  = $11
STARTER = $12
MOVES   = $13
DELAY   = $14
ENDT    = $15
CELL    = $16
WHO     = $17
STEP    = $18
RUN     = $19
TMP     = $1A
COL     = $1B
RNG     = $1C           ; 2 bytes
BEST    = $1E
ROW     = $1F

.segment "CODE"
reset:  sei
        cld
        ldx #$FF
        txs
        lda SEED
        ora #1
        sta RNG
        lda SEED+1
        sta RNG+1
        lda #0
        sta BTWO
        lda PRESSES
        sta LASTPR

menu:   lda #0
        sta GAMEOVR
        sta SCORELO
        sta SCOREHI
        sta BTALLY
        sta BTALLY+1
        sta BLEVEL
        lda #2
        sta BMODE
        lda #0
        sta BGAME
        lda #1
        sta STARTER
        jsr clearb
        lda #4
        sta BSTAT
@wait:  jsr key
        beq @wait
        cmp #' '
        beq @go
        cmp #'w'
        beq @flip
        cmp #'s'
        bne @wait
@flip:  lda BTWO
        eor #1
        sta BTWO
        jmp @wait
@go:    jsr newgame

loop:   lda GAMEOVR
        bne over
        jsr key
        beq @tick
        tax
        lda BSTAT
        bne @tick
        jsr human
        txa
        jsr play
@tick:  lda FRAME
        cmp LASTFR
        beq loop
        sta LASTFR
        lda ENDT
        beq @chip
        dec ENDT
        bne loop
        jsr finish
        jmp loop
@chip:  lda BSTAT
        bne loop
        lda BTWO
        bne loop
        lda BTURN
        cmp #2
        bne loop
        dec DELAY
        bne loop
        jsr think
        jsr drop
        jmp loop

over:   jsr key
        cmp #' '
        bne over
        jmp menu

; C clear if it is a person's turn to move (player 1, or anyone in a 2-player game)
human:  lda BTWO
        bne @yes
        lda BTURN
        cmp #1
        bne @no
@yes:   clc
        rts
@no:    sec
        rts

; X = key, C from human: move the cursor or drop
play:   bcs @r
        txa
        cmp #'a'
        bne :+
        lda BCUR
        beq @r
        dec BCUR
@r:     rts
:       cmp #'d'
        bne :+
        lda BCUR
        cmp #6
        beq @r
        inc BCUR
        rts
:       cmp #' '
        beq :+
        cmp #'s'
        bne @r
:       lda BCUR
        jmp drop

; next press as w/a/s/d/space (player 2's i/j/k/l/o count as the same), or 0 if none
key:    lda PRESSES
        cmp LASTPR
        beq @none
        sta LASTPR
        lda KEY
        ldx #4
:       cmp p2k,x
        beq @map
        dex
        bpl :-
        rts
@map:   lda p1k,x
        rts
@none:  lda #0
        rts

newgame:
        jsr clearb
        lda #0
        sta BSTAT
        sta MOVES
        sta ENDT
        lda #$FF
        sta BLAST
        lda #3
        sta BCUR
        lda STARTER
        sta BTURN
        lda #24
        sta DELAY
        lda PRESSES
        sta LASTPR
        lda FRAME
        sta LASTFR
        rts

clearb: lda #0
        ldx #63
:       sta BOARD,x
        dex
        bpl :-
        lda #$FF
        sta BWIN
        rts

; A = column: drop the current player's disc. C set if the column is full.
drop:   sta BCUR
        jsr lowest
        bcs @r
        stx CELL
        stx BLAST
        lda BTURN
        sta BOARD,x
        inc MOVES
        sta WHO
        jsr wins
        bcc @next
        lda BTURN
        sta BSTAT
        jmp @end
@next:  lda MOVES
        cmp #42
        bne @swap
        lda #3
        sta BSTAT
@end:   lda #60
        sta ENDT
        clc
        rts
@swap:  lda BTURN
        eor #3
        sta BTURN
        jsr rand
        and #15
        adc #14
        sta DELAY
        clc
@r:     rts

; A = column -> X = lowest empty cell in it, C set if full
lowest: clc
        adc #40
        tax
:       lda BOARD,x
        beq @ok
        txa
        sec
        sbc #8
        tax
        bcs :-
        sec
        rts
@ok:    clc
        rts

; does WHO have four through CELL? C set if so; the run is left in BWIN/BWIN+1
wins:   ldy #3
@dir:   lda steps,y
        sta STEP
        lda #1
        sta RUN
        lda CELL
        sta BEST
@fwd:   lda BEST                ; walk forwards from the cell
        clc
        adc STEP
        sta BEST
        cmp #48
        bcs @back
        tax
        lda BOARD,x
        cmp WHO
        bne @back
        inc RUN
        bne @fwd
@back:  lda CELL
        sta BEST
@bwd:   lda BEST
        sec
        sbc STEP
        cmp #48
        bcs @cnt
        tax
        lda BOARD,x
        cmp WHO
        bne @cnt
        stx BEST
        inc RUN
        bne @bwd
@cnt:   lda RUN
        cmp #4
        bcs @yes
        dey
        bpl @dir
        clc
        rts
@yes:   lda BEST
        sta BWIN
        lda STEP
        sta BWIN+1
        sec
        rts

; A = column, WHO = player: C set if dropping there wins (the board is left unchanged)
tries:  jsr lowest
        bcs @no
        stx CELL
        lda WHO
        sta BOARD,x
        jsr wins
        ldx CELL
        lda #0
        sta BOARD,x
        lda #$FF
        sta BWIN
        rts
@no:    clc
        rts

; the chip's move in A: win if it can, block your win, avoid giving you one, prefer the middle
think:  lda #2
        jsr anywin
        bcc :+
        rts
:       lda #1
        jsr anywin
        bcc :+
        rts
:       lda BLEVEL              ; in the first games the chip sometimes plays loosely
        clc
        adc #4
        sta TMP
        jsr rand
        and #7
        cmp TMP
        bcc @safe
        beq @safe
        jmp legal
@safe:  lda #0
        sta TMP
@try:   ldy TMP
        lda order,y
        sta COL
        jsr lowest
        bcs @nxt
        cpx #8                  ; the cell above it: would you win there next?
        bcc @take
        stx ROW
        lda #2
        sta BOARD,x
        txa
        sec
        sbc #8
        tax
        lda COL
        pha
        lda #1
        sta WHO
        stx CELL
        sta BOARD,x
        jsr wins
        ldx CELL
        lda #0
        sta BOARD,x
        ldx ROW
        sta BOARD,x
        lda #$FF
        sta BWIN
        pla
        bcc @take
@nxt:   inc TMP
        lda TMP
        cmp #7
        bne @try
        jmp legal
@take:  lda COL
        rts

; A = player: C set and A = a column where that player wins at once
anywin: sta WHO
        lda #0
        sta COL
:       lda COL
        jsr tries
        bcs @yes
        inc COL
        lda COL
        cmp #7
        bne :-
        clc
        rts
@yes:   lda COL
        rts

; a random column that is not full, in A (C set)
legal:  jsr rand
        and #7
        cmp #7
        bcs legal
        sta COL
        jsr lowest
        bcs legal
        lda COL
        sec
        rts

; a game has ended: score it, then the next game, or the end of the run
finish: lda BSTAT
        cmp #3
        bne @win
        lda BTWO
        bne @again
        lda #10
        jsr addscore
        jmp @again
@win:   tax
        dex
        inc BTALLY,x
        lda BTWO
        beq @solo
        lda BTALLY,x
        cmp #3
        bcc @again
        bcs @end
@solo:  cpx #0
        bne @end
        lda #42
        sec
        sbc MOVES
        clc
        adc #50
        jsr addscore
        lda BLEVEL
        cmp #7
        bcs @again
        inc BLEVEL
@again: lda STARTER
        eor #3
        sta STARTER
        jmp newgame
@end:   lda #1
        sta GAMEOVR
        rts

addscore:
        clc
        adc SCORELO
        sta SCORELO
        bcc :+
        inc SCOREHI
:       rts

rand:   lsr RNG+1
        ror RNG
        bcc :+
        lda RNG+1
        eor #$B4
        sta RNG+1
:       lda RNG
        rts

steps:  .byte 1, 8, 9, 7
order:  .byte 3, 2, 4, 1, 5, 0, 6
p1k:    .byte 'w', 'a', 's', 'd', ' '
p2k:    .byte 'i', 'j', 'k', 'l', 'o'

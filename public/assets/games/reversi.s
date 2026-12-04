; Gate Reversi: an original disc-flipping board game for the Tape6502 console, drawn by the display chip's board mode.
; Menu: W/S picks 1 player (against the chip) or 2 players, Space starts. WASD moves the cursor, Space places a disc
; on a marked square. Player 2 can also use i/j/k/l and o. Against the chip: win = 50 + your disc lead, draw = 10,
; and the chip gets sharper every win; the run ends at your first loss. 2 players: best of 3, not scored.
.include "console.inc"

BMODE   = $0600         ; 2 = board mode
BGAME   = $0601         ; 1 = reversi
BCUR    = $0602         ; cursor cell
BTURN   = $0603         ; 1 = player 1, 2 = player 2 or chip
BSTAT   = $0604         ; 0 playing, 1/2 that player won, 3 draw, 4 menu
BTWO    = $0605
BTALLY  = $0606         ; 2 bytes, discs on the board
BLAST   = $0608         ; last cell played, $FF none
BLEVEL  = $0609
BWINS   = $060C         ; 2 bytes, games won
BOARD   = $0610         ; 8 x 8: 0 empty, 1/2 discs, 3 a legal move for the person to play

LASTPR  = $10
LASTFR  = $11
STARTER = $12
NLEGAL  = $13
DELAY   = $14
ENDT    = $15
CELL    = $16
WHO     = $17
DOIT    = $18
RUN     = $19
TMP     = $1A
COL     = $1B
ROW     = $1C
CNT     = $1D
RNG     = $1E           ; 2 bytes
BESTV   = $20
BESTC   = $21
HUMAN   = $22
IDX     = $23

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
        sta BWINS
        sta BWINS+1
        sta BLEVEL
        sta BTALLY
        sta BTALLY+1
        lda #2
        sta BMODE
        lda #1
        sta BGAME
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
        lda HUMAN
        beq @tick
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
        lda HUMAN
        bne loop
        dec DELAY
        bne loop
        lda BESTC
        jsr place
        jmp loop

over:   jsr key
        cmp #' '
        bne over
        jmp menu

; X = key on a person's turn: move the cursor or place a disc
play:   txa
        ldx BCUR
        cmp #'a'
        bne :+
        txa
        and #7
        beq @r
        dec BCUR
@r:     rts
:       cmp #'d'
        bne :+
        txa
        and #7
        cmp #7
        beq @r
        inc BCUR
        rts
:       cmp #'w'
        bne :+
        cpx #8
        bcc @r
        txa
        sbc #8
        sta BCUR
        rts
:       cmp #'s'
        bne :+
        cpx #56
        bcs @r
        txa
        adc #8
        sta BCUR
        rts
:       cmp #' '
        bne @r
        lda BOARD,x
        cmp #3
        bne @r
        txa
        jmp place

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
        lda #2
        sta BOARD+27
        sta BOARD+36
        lda #1
        sta BOARD+28
        sta BOARD+35
        lda #0
        sta BSTAT
        sta ENDT
        lda #$FF
        sta BLAST
        lda #19
        sta BCUR
        lda STARTER
        sta BTURN
        jsr tally
        jsr turn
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
        rts

; A = cell: the player to move puts a disc there and flips what it captures, then the other side moves
place:  sta CELL
        sta BLAST
        lda BTURN
        sta WHO
        lda #1
        sta DOIT
        jsr scan
        ldx CELL
        lda WHO
        sta BOARD,x
        jsr tally
        lda BTURN
        eor #3
        sta BTURN
; start a turn: find the legal moves; pass if there are none, and end the game if neither side can move
turn:   jsr marks
        lda NLEGAL
        bne @go
        lda BTURN
        eor #3
        sta BTURN
        jsr marks
        lda NLEGAL
        bne @go
        lda BTALLY
        cmp BTALLY+1
        beq @draw
        lda #1
        bcs :+
        lda #2
:       sta BSTAT
        bne @end
@draw:  lda #3
        sta BSTAT
@end:   lda #90
        sta ENDT
        rts
@go:    jsr rand
        and #15
        adc #16
        sta DELAY
        rts

; mark the legal moves of BTURN (shown only to a person), count them in NLEGAL, and pick the chip's move in BESTC
marks:  lda BTWO
        bne :+
        lda BTURN
        and #1
:       sta HUMAN
        lda BTURN
        sta WHO
        lda #0
        sta DOIT
        sta NLEGAL
        sta BESTV
        lda #63
        sta IDX
@cell:  ldx IDX
        lda BOARD,x
        cmp #3
        bne :+
        lda #0
        sta BOARD,x
:       lda BOARD,x
        bne @next
        stx CELL
        jsr scan
        lda CNT
        beq @next
        inc NLEGAL
        ldx CELL
        lda HUMAN
        beq :+
        lda #3
        sta BOARD,x
:       ldy BLEVEL               ; value: square weight + discs taken + noise that shrinks every level
        jsr rand
        and noise,y
        clc
        adc CNT
        adc weight,x
        cmp BESTV
        bcc @next
        sta BESTV
        stx BESTC
@next:  dec IDX
        bpl @cell
        rts

; discs WHO would capture by playing CELL, in CNT; flips them when DOIT is set
scan:   lda #0
        sta CNT
        ldy #7
@dir:   jsr home
        lda #0
        sta RUN
@walk:  jsr step
        bcs @next
        lda BOARD,x
        cmp WHO
        beq @end
        cmp #1
        beq @opp
        cmp #2
        bne @next
@opp:   inc RUN
        bne @walk
@end:   lda RUN
        beq @next
        clc
        adc CNT
        sta CNT
        lda DOIT
        beq @next
        jsr home
:       jsr step
        lda WHO
        sta BOARD,x
        dec RUN
        bne :-
@next:  dey
        bpl @dir
        rts

home:   lda CELL
        and #7
        sta COL
        lda CELL
        lsr
        lsr
        lsr
        sta ROW
        rts

; one square in direction Y: X = cell, C set if off the board
step:   lda COL
        clc
        adc dcol,y
        sta COL
        cmp #8
        bcs @r
        lda ROW
        clc
        adc drow,y
        sta ROW
        cmp #8
        bcs @r
        asl
        asl
        asl
        ora COL
        tax
        clc
@r:     rts

tally:  lda #0
        sta BTALLY
        sta BTALLY+1
        ldx #63
:       ldy BOARD,x
        dey
        bmi @n
        cpy #2
        bcs @n
        lda BTALLY,y
        clc
        adc #1
        sta BTALLY,y
@n:     dex
        bpl :-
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
        lda BTWO
        beq @solo
        inc BWINS,x
        lda BWINS,x
        cmp #2
        bcc @again
        bcs @end
@solo:  cpx #0
        bne @end
        inc BWINS
        lda BTALLY
        sec
        sbc BTALLY+1
        clc
        adc #50
        jsr addscore
        lda BLEVEL
        cmp #3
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

dcol:   .byte $FF, 0, 1, $FF, 1, $FF, 0, 1
drow:   .byte $FF, $FF, $FF, 0, 0, 1, 1, 1
noise:  .byte 31, 15, 7, 1
weight: .byte 80, 20, 40, 40, 40, 40, 20, 80
        .byte 20,  4, 30, 30, 30, 30,  4, 20
        .byte 40, 30, 34, 32, 32, 34, 30, 40
        .byte 40, 30, 32, 32, 32, 32, 30, 40
        .byte 40, 30, 32, 32, 32, 32, 30, 40
        .byte 40, 30, 34, 32, 32, 34, 30, 40
        .byte 20,  4, 30, 30, 30, 30,  4, 20
        .byte 80, 20, 40, 40, 40, 40, 20, 80
p1k:    .byte 'w', 'a', 's', 'd', ' '
p2k:    .byte 'i', 'j', 'k', 'l', 'o'

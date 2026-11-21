; Gate Tanks: an original tank duel for the Tape6502 console, in the spirit of the classic two-tank arena games.
; You drive the green tank; the chip drives the red one. W/A/S/D (or the D-pad) turn and move, Space fires.
; Hit the enemy to score. First to 9 hits wins. Score: 10 per hit, 50 for winning. Space restarts.
; Two players: player 2's keys (i/j/k/l drive, o fires) take over the red tank. 2-player matches are not scored.
.include "console.inc"

LASTPR  = $16
LASTFR  = $17
HOLD    = $18
CACC    = $19
PTR     = $1A           ; 2 bytes
RNG     = $1C           ; 2 bytes
CRATE   = $1E
TX      = $30           ; per tank: 0 = you, 1 = chip
TY      = $32
TD      = $34           ; facing: 0 up, 1 left, 2 down, 3 right
BX      = $36           ; per bullet
BY      = $38
BD      = $3A
BA      = $3C           ; bullet in flight
HITS    = $3E
WHO     = $40
COL     = $41
BCOL    = $42
CX0     = $43
CY0     = $44
RR      = $45
RCNT    = $46
CNT     = $47
NX      = $48
NY      = $49
ADX     = $4A
ADY     = $4B
BLK     = $4C
TMP     = $4D
ATMP    = $4F
TWO     = $50           ; 1 once player 2 has joined

WIN     = 9
C_WALL  = 11
C_BLOCK = 9
C_BUL   = 7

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

newgame:
        lda #0
        sta SCORELO
        sta SCOREHI
        sta GAMEOVR
        sta HITS
        sta HITS+1
        sta CACC
        jsr round
        lda PRESSES
        sta LASTPR
        lda FRAME
        sta LASTFR

loop:   lda GAMEOVR
        bne over
        lda PRESSES
        cmp LASTPR
        beq @tick
        sta LASTPR
        lda HOLD
        bne @tick
        jsr input
@tick:  lda FRAME
        cmp LASTFR
        beq loop
        sta LASTFR
        lda HOLD
        beq @run
        dec HOLD
        jmp loop
@run:   lda #0
        sta WHO
        jsr bstep
        lda GAMEOVR
        bne loop
        lda #1
        sta WHO
        jsr bstep
        lda GAMEOVR
        bne loop
        lda CACC
        clc
        adc CRATE
        sta CACC
        bcc loop
        jsr ai
        jmp loop

over:   lda PRESSES
        cmp LASTPR
        beq over
        sta LASTPR
        lda KEY
        cmp #' '
        beq :+
        cmp #'o'
        bne over
:       jmp newgame

input:  ldx #0
        lda KEY
        cmp #'o'
        bne :+
        inx
        jsr join
        lda #' '
:       stx WHO
        cmp #' '
        bne :+
        jmp fire
:       ldx #7
@find:  cmp keys,x
        beq @go
        dex
        bpl @find
        rts
@go:    cpx #4
        bcc @p1
        lda #1
        sta WHO
        jsr join
        txa
        and #3
        jmp move
@p1:    txa
        jmp move

; fresh arena, tanks back at their bases
round:  jsr clear
        ldx #0
:       lda #C_WALL
        sta SCREEN+32,x
        sta SCREEN+992,x
        inx
        cpx #32
        bne :-
        lda #1
        sta RR
:       ldx #0
        ldy RR
        lda #C_WALL
        jsr plot
        ldx #31
        ldy RR
        lda #C_WALL
        jsr plot
        inc RR
        lda RR
        cmp #31
        bne :-
        ldx #0
@blk:   stx TMP
        lda blocks,x
        sta CX0
        lda blocks+1,x
        sta CY0
        lda blocks+2,x
        sta CNT
        lda blocks+3,x
        sta RCNT
        jsr rect
        ldx TMP
        inx
        inx
        inx
        inx
        cpx #blocks_end-blocks
        bne @blk
        lda #3
        sta TX
        lda #26
        sta TX+1
        lda #15
        sta TY
        sta TY+1
        lda #3
        sta TD
        lda #1
        sta TD+1
        lda #0
        sta BA
        sta BA+1
        sta WHO
        jsr show
        lda #1
        sta WHO
        jsr show
        jsr pips
        lda HITS
        asl
        asl
        clc
        adc #44
        sta CRATE
        lda #30
        sta HOLD
        rts

; filled rectangle: CX0, CY0, width CNT, height RCNT
rect:   lda CNT
        sta TMP+1
@r:     ldx CX0
        lda TMP+1
        sta CNT
@c:     ldy CY0
        lda #C_BLOCK
        jsr plot
        inx
        dec CNT
        bne @c
        inc CY0
        dec RCNT
        bne @r
        rts

; row 0: your hits from the left, the chip's from the right
pips:   ldx #0
        lda #0
:       sta SCREEN,x
        inx
        cpx #32
        bne :-
        ldx HITS
        beq @chip
:       lda #5
        sta SCREEN-1,x
        dex
        bne :-
@chip:  ldy HITS+1
        beq @done
        ldx #31
:       lda #2
        sta SCREEN,x
        dex
        dey
        bne :-
@done:  rts

show:   ldx WHO
        lda bodyc,x
        sta COL
        lda barc,x
        sta BCOL
        jmp drawtank
hide:   lda #0
        sta COL
drawtank:
        ldx WHO
        lda TX,x
        sta CX0
        lda TY,x
        sta CY0
        sta RR
        lda #3
        sta RCNT
@r:     ldx CX0
        lda #3
        sta CNT
@c:     ldy RR
        lda COL
        jsr plot
        inx
        dec CNT
        bne @c
        inc RR
        dec RCNT
        bne @r
        lda COL
        beq @done
        ldx WHO
        ldy TD,x
        lda CX0
        clc
        adc barx,y
        tax
        lda CY0
        clc
        adc bary,y
        tay
        lda BCOL
        jsr plot
@done:  rts

; carry clear when the 3x3 square at NX,NY is empty
free:   lda NY
        sta RR
        lda #3
        sta RCNT
@r:     ldx NX
        lda #3
        sta CNT
@c:     ldy RR
        jsr getp
        bne @no
        inx
        dec CNT
        bne @c
        inc RR
        dec RCNT
        bne @r
        clc
        rts
@no:    sec
        rts

; A = direction for tank WHO: face it and step one pixel if there is room
move:   ldx WHO
        sta TD,x
        jsr hide
        lda #1
        sta BLK
        ldx WHO
        ldy TD,x
        lda TX,x
        clc
        adc dxt,y
        sta NX
        lda TY,x
        clc
        adc dyt,y
        sta NY
        jsr free
        bcs :+
        ldx WHO
        lda NX
        sta TX,x
        lda NY
        sta TY,x
        lda #0
        sta BLK
:       jmp show

; the bullet starts on the barrel and leaves it on its next step
fire:   ldx WHO
        lda BA,x
        bne @done
        ldy TD,x
        tya
        sta BD,x
        lda TX,x
        clc
        adc barx,y
        sta BX,x
        lda TY,x
        clc
        adc bary,y
        sta BY,x
        lda #1
        sta BA,x
@done:  rts

bstep:  ldx WHO
        lda BA,x
        bne :+
        rts
:       lda BY,x
        sta RR
        lda BX,x
        tax
        ldy RR
        jsr getp
        cmp #C_BUL
        bne :+
        ldx WHO
        lda BX,x
        tax
        ldy RR
        lda #0
        jsr plot
:       ldx WHO
        ldy BD,x
        lda BX,x
        clc
        adc dxt,y
        sta BX,x
        sta NX
        lda BY,x
        clc
        adc dyt,y
        sta BY,x
        sta NY
        ldx NX
        ldy NY
        jsr getp
        beq @draw
        cmp #C_BUL
        beq @draw
        sta TMP
        ldx WHO
        lda #0
        sta BA,x
        txa
        eor #1
        tay
        lda TMP
        cmp bodyc,y
        beq @hit
        cmp barc,y
        beq @hit
        rts
@draw:  ldx NX
        ldy NY
        lda #C_BUL
        jmp plot
@hit:   ldx WHO
        inc HITS,x
        bne :+
:       txa
        bne @tally
        lda #10
        jsr addscore
@tally: ldx WHO
        lda HITS,x
        cmp #WIN
        bne @next
        jsr pips
        lda PRESSES
        sta LASTPR
        lda #1
        sta GAMEOVR
        lda WHO
        bne :+
        lda #50
        jsr addscore
:       rts
@next:  jmp round

; the chip lines up with you on a row or column, turns and fires; one move in eight is random
ai:     lda TWO
        beq :+
        rts
:       lda #1
        sta WHO
        jsr rand
        and #7
        beq @rnd
        lda TY
        sec
        sbc TY+1
        sta ADY
        lda TX
        sec
        sbc TX+1
        sta ADX
        lda ADY
        clc
        adc #1
        cmp #3
        bcs @col
        lda #3
        ldx ADX
        bpl @aim
        lda #1
        bne @aim
@col:   lda ADX
        clc
        adc #1
        cmp #3
        bcs @chase
        lda #2
        ldx ADY
        bpl @aim
        lda #0
@aim:   cmp TD+1
        beq @shoot
        pha
        jsr hide
        pla
        sta TD+1
        jmp show
@shoot: jmp fire
@chase: lda ADX
        bpl :+
        eor #$FF
        clc
        adc #1
:       sta TMP
        lda ADY
        bpl :+
        eor #$FF
        clc
        adc #1
:       cmp TMP
        bcs @horiz
        jsr vdir
        jsr move
        lda BLK
        beq @done
        jsr hdir
        jmp move
@horiz: jsr hdir
        jsr move
        lda BLK
        beq @done
        jsr vdir
        jmp move
@rnd:   jsr rand
        and #3
        jmp move
@done:  rts
vdir:   lda #2
        ldx ADY
        bpl :+
        lda #0
:       rts
hdir:   lda #3
        ldx ADX
        bpl :+
        lda #1
:       rts

; player 2 is in: the chip stops driving and the match is no longer scored. X is kept.
join:   lda #1
        sta TWO
        lda #0
        sta SCORELO
        sta SCOREHI
        rts

addscore:
        ldx TWO
        bne :+
        clc
        adc SCORELO
        sta SCORELO
        bcc :+
        inc SCOREHI
:       rts

; A = colour, X = column, Y = row. X is kept.
plot:   pha
        jsr addr
        pla
        sta (PTR),y
        rts

getp:   jsr addr
        lda (PTR),y
        rts

addr:   tya
        lsr
        lsr
        lsr
        clc
        adc #>SCREEN
        sta PTR+1
        tya
        asl
        asl
        asl
        asl
        asl
        stx ATMP
        ora ATMP
        sta PTR
        ldy #0
        rts

clear:  lda #0
        tax
:       sta SCREEN,x
        sta SCREEN+$100,x
        sta SCREEN+$200,x
        sta SCREEN+$300,x
        inx
        bne :-
        rts

rand:   lsr RNG+1
        ror RNG
        bcc :+
        lda RNG+1
        eor #$B4
        sta RNG+1
:       lda RNG
        rts

keys:   .byte 'w', 'a', 's', 'd', 'i', 'j', 'k', 'l'
dxt:    .byte 0, $FF, 0, 1
dyt:    .byte $FF, 0, 1, 0
barx:   .byte 1, 0, 1, 2
bary:   .byte 0, 1, 2, 1
bodyc:  .byte 5, 2
barc:   .byte 13, 10
; x, y, width, height
blocks: .byte 8,6,2,6, 22,6,2,6, 8,21,2,6, 22,21,2,6, 15,12,2,8, 12,3,8,1, 12,28,8,1
blocks_end:

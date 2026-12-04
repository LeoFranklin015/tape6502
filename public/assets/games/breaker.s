; Gate Breaker: an original brick-breaker cartridge for the Tape6502 console.
; A/D (or the arrows / D-pad) move the paddle. Break every brick; higher rows are worth more.
; Three balls per game. Clearing the wall builds a new one and speeds the ball up. Space restarts.
.include "console.inc"

PX      = $10           ; paddle left column
BX      = $11           ; ball position
BY      = $12
DX      = $13           ; ball direction, $01 or $FF
DY      = $14
LIVES   = $15
LASTPR  = $16
LASTFR  = $17
BRICKS  = $18           ; bricks left on screen
RATE    = $19           ; ball speed: steps when ACC overflows
ACC     = $1E
PTR     = $1A           ; 2 bytes
RNG     = $1C           ; 2 bytes
TMP     = $20
NX      = $21
NY      = $22
HOLD    = $23           ; frames the ball waits on the paddle before launching
COL     = $24
CNT     = $25

PW      = 6             ; paddle width
PROW    = 30            ; paddle row
TOP     = 3             ; first brick row
C_BALL  = 1
C_PAD   = 3
C_WALL  = 11
C_LIFE  = 15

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
        jsr clear
        lda #0
        sta SCORELO
        sta SCOREHI
        sta GAMEOVR
        sta ACC
        lda #3
        sta LIVES
        lda #120
        sta RATE
        lda #13
        sta PX
        jsr wall
        jsr hud
        lda #C_PAD
        jsr drawpad
        jsr serve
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
        jsr input
@tick:  lda FRAME
        cmp LASTFR
        beq loop
        sta LASTFR
        lda HOLD
        beq @run
        dec HOLD
        jmp loop
@run:   lda ACC
        clc
        adc RATE
        sta ACC
        bcc loop
        jsr step
        jmp loop

over:   lda PRESSES
        cmp LASTPR
        beq over
        sta LASTPR
        lda KEY
        cmp #' '
        bne over
        jmp newgame

; move the paddle two columns per press
input:  lda KEY
        cmp #'a'
        beq @left
        cmp #'d'
        beq @right
        rts
@left:  lda #0
        jsr drawpad
        lda PX
        sec
        sbc #2
        bcs :+
        lda #0
:       sta PX
        jmp @moved
@right: lda #0
        jsr drawpad
        lda PX
        clc
        adc #2
        cmp #32-PW
        bcc :+
        lda #32-PW
:       sta PX
@moved: lda #C_PAD
        jsr drawpad
        lda HOLD
        beq :+
        ldx BX
        ldy BY
        lda #0
        jsr plot
        lda PX
        clc
        adc #2
        sta BX
        jsr drawball
:       rts

; one ball step: walls, paddle, bricks
step:   ldx BX
        ldy BY
        lda #0
        jsr plot
        lda BX
        clc
        adc DX
        sta NX
        cmp #32
        bcc :+
        jsr flipx
:       lda BY
        clc
        adc DY
        sta NY
        cmp #TOP-1
        bcs :+
        jsr flipy
:       lda NY
        cmp #32
        bcc :+
        jmp lose
:       cmp #PROW
        bne @brick
        lda DY
        bmi @brick
        lda NX
        sec
        sbc PX
        cmp #PW
        bcs @brick
        ldx #$FF                ; left half sends the ball left, right half right
        cmp #3
        bcc :+
        ldx #1
:       stx DX
        jsr flipy
        lda BX
        clc
        adc DX
        sta NX
        cmp #32
        bcc @brick
        jsr flipx
@brick: ldx NX
        ldy NY
        jsr getp
        beq @move
        jsr hit
        jsr flipy
        jmp drawball
@move:  lda NX
        sta BX
        lda NY
        sta BY
        jmp drawball

flipx:  lda #0
        sec
        sbc DX
        sta DX
        lda BX
        clc
        adc DX
        sta NX
        rts

flipy:  lda #0
        sec
        sbc DY
        sta DY
        lda BY
        clc
        adc DY
        sta NY
        rts

; remove the brick at NX,NY and score it
hit:    lda NX
        and #$FC
        tax
        lda #3
        sta CNT
:       ldy NY
        lda #0
        jsr plot
        inx
        dec CNT
        bne :-
        lda NY
        sec
        sbc #TOP
        tax
        lda points,x
        clc
        adc SCORELO
        sta SCORELO
        bcc :+
        inc SCOREHI
:       dec BRICKS
        bne @done
        lda RATE                ; wall cleared: rebuild it and speed up
        cmp #220
        bcs :+
        adc #20
        sta RATE
:       jsr wall
        lda #0
        jsr drawpad
        lda #C_PAD
        jsr drawpad
        ldx BX
        ldy BY
        lda #0
        jsr plot
        jmp serve
@done:  rts

lose:   dec LIVES
        jsr hud
        lda LIVES
        bne serve
        lda #1
        sta GAMEOVR
        rts

serve:  lda PX
        clc
        adc #2
        sta BX
        lda #PROW-1
        sta BY
        lda #$FF
        sta DY
        sta DX
        jsr rand
        and #1
        beq :+
        lda #1
        sta DX
:       lda #40
        sta HOLD
drawball:
        ldx BX
        ldy BY
        lda #C_BALL
        jmp plot

drawpad:
        sta COL
        ldx PX
        lda #PW
        sta CNT
:       ldy #PROW
        lda COL
        jsr plot
        inx
        dec CNT
        bne :-
        rts

; six rows of eight bricks, three pixels wide with a one-pixel gap
wall:   lda #0
        sta TMP
@row:   ldx TMP
        lda colours,x
        sta COL
        ldx #0
@col:   txa
        and #3
        cmp #3
        beq :+
        lda TMP
        clc
        adc #TOP
        tay
        lda COL
        jsr plot
:       inx
        cpx #32
        bne @col
        inc TMP
        lda TMP
        cmp #6
        bne @row
        lda #48
        sta BRICKS
        rts

; row 0: balls left; row 1: top wall
hud:    ldx #0
:       lda #0
        sta SCREEN,x
        lda #C_WALL
        sta SCREEN+32,x
        inx
        cpx #32
        bne :-
        ldx LIVES
        beq @done
:       txa
        asl
        tay
        lda #C_LIFE
        sta SCREEN-2,y
        dex
        bne :-
@done:  rts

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
        stx TMP+8
        ora TMP+8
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

colours: .byte 2, 8, 7, 5, 13, 14
points:  .byte 3, 3, 2, 2, 1, 1

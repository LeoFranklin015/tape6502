; Gate Volley: an original paddle duel for the Tape6502 console, in the spirit of the first arcade tennis games.
; You are the left paddle and the chip plays the right one. W/S (or up/down) move. First to 7 points wins.
; Score: 10 per point you win, 1 per return, 50 for winning the match. Space restarts.
; Two players: player 2's up/down keys (i/k) take over the right paddle from the chip. 2-player matches are not scored.
.include "console.inc"

PY      = $10           ; your paddle, top row
CY      = $11           ; chip paddle, top row
BX      = $12
BY      = $13
DX      = $14
DY      = $15
PS      = $16           ; points
CS      = $17
LASTPR  = $18
LASTFR  = $19
ACC     = $1A
RATE    = $1B           ; ball speed
HOLD    = $1C           ; frames before a serve
CACC    = $1D
PTR     = $1E           ; 2 bytes
TMP     = $20
NX      = $21
NY      = $22
COL     = $24
CNT     = $25
DTMP    = $26
DIDX    = $27
ATMP    = $28
DCOL    = $29
DROW    = $2A
DBITS   = $2B
RNG     = $2C           ; 2 bytes
PR      = $2E
CRATE   = $2F           ; chip paddle speed
TWO     = $30           ; 1 once player 2 has joined

PH      = 6
LCOL    = 1
RCOL    = 30
FTOP    = 7
FBOT    = 30
NET     = 15
WIN     = 7
C_BALL  = 1
C_PAD   = 1
C_NET   = 12
C_WALL  = 11
C_TXT   = 1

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
        sta PS
        sta CS
        sta ACC
        sta CACC
        lda #13
        sta PY
        sta CY
        jsr court
        jsr scores
        lda #C_PAD
        jsr drawp
        lda #C_PAD
        jsr drawc
        lda #1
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
        jsr chip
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
        beq :+
        cmp #'o'
        bne over
:       jmp newgame

; two rows per press
input:  lda KEY
        cmp #'w'
        beq @up
        cmp #'s'
        beq @down
        cmp #'i'
        beq @p2
        cmp #'k'
        beq @p2
        rts
@p2:    ldx #1
        stx TWO
        pha
        lda #0                  ; 2-player matches are not scored
        sta SCORELO
        sta SCOREHI
        lda #0
        jsr drawc
        pla
        ldx #$FE
        cmp #'i'
        beq :+
        ldx #2
:       txa
        clc
        adc CY
        cmp #FTOP
        bcs :+
        lda #FTOP
:       cmp #FBOT-PH+2
        bcc :+
        lda #FBOT-PH+1
:       sta CY
        lda #C_PAD
        jmp drawc
@up:    lda #0
        jsr drawp
        lda PY
        sec
        sbc #2
        cmp #FTOP
        bcs :+
        lda #FTOP
:       sta PY
        jmp @draw
@down:  lda #0
        jsr drawp
        lda PY
        clc
        adc #2
        cmp #FBOT-PH+2
        bcc :+
        lda #FBOT-PH+1
:       sta PY
@draw:  lda #C_PAD
        jmp drawp

; the chip follows the ball while it comes towards it and drifts back to the middle otherwise
chip:   lda TWO
        bne @done
        lda CACC
        clc
        adc CRATE
        sta CACC
        bcc @done
        lda #13
        ldx DX
        bmi :+
        lda BY
        sec
        sbc #2
:       sta TMP
        cmp CY
        beq @done
        lda #0
        jsr drawc
        lda TMP
        cmp CY
        bcc @up
        inc CY
        jmp @clamp
@up:    dec CY
@clamp: lda CY
        cmp #FTOP
        bcs :+
        lda #FTOP
:       cmp #FBOT-PH+2
        bcc :+
        lda #FBOT-PH+1
:       sta CY
        lda #C_PAD
        jmp drawc
@done:  rts

step:   jsr eraseball
        lda BY
        clc
        adc DY
        sta NY
        cmp #FTOP
        bcc @flip
        cmp #FBOT+1
        bcc @ok
@flip:  lda #0
        sec
        sbc DY
        sta DY
        lda BY
        clc
        adc DY
        sta NY
@ok:    lda BX
        clc
        adc DX
        sta NX
        cmp #LCOL
        bne @right
        lda NY
        sec
        sbc PY
        cmp #PH
        bcs @edge
        jsr bounce
        lda #1
        jsr addscore
        jmp @move
@right: cmp #RCOL
        bne @edge
        lda NY
        sec
        sbc CY
        cmp #PH
        bcs @edge
        jsr bounce
        jmp @move
@edge:  lda NX
        beq @chipwon
        cmp #31
        beq @youwon
@move:  lda NX
        sta BX
        lda NY
        sta BY
        jmp drawball
@chipwon:
        inc CS
        jsr scores
        lda CS
        cmp #WIN
        beq @end
        lda #$FF
        jmp serve
@youwon:
        inc PS
        lda #10
        jsr addscore
        jsr scores
        lda PS
        cmp #WIN
        bne :+
        lda #50
        jsr addscore
        jmp @end
:       lda #1
        jmp serve
@end:   lda #1
        sta GAMEOVR
        rts

; A = where the ball met the paddle (0..5): the ends send it off at an angle, the middle keeps its slope
bounce: tax
        lda angle,x
        bne :+
        lda DY
:       sta DY
        lda #0
        sec
        sbc DX
        sta DX
        lda BX
        clc
        adc DX
        sta NX
        lda BY
        sta NY
        lda RATE
        cmp #226
        bcs :+
        adc #5
        sta RATE
:       rts

; A = direction of the serve
serve:  sta DX
        lda #110
        sta RATE
        lda PS
        asl
        sta TMP
        asl
        asl
        clc
        adc TMP
        adc #72
        sta CRATE
        lda #NET
        sta BX
        jsr rand
        and #15
        clc
        adc #10
        sta BY
        ldx #1
        jsr rand
        and #1
        beq :+
        ldx #$FF
:       stx DY
        lda #36
        sta HOLD
drawball:
        ldx BX
        ldy BY
        lda #C_BALL
        jmp plot

eraseball:
        ldx BX
        ldy BY
        lda #0
        jsr plot
        lda BX
        cmp #NET
        bne :+
        lda BY
        and #2
        bne :+
        ldx BX
        ldy BY
        lda #C_NET
        jsr plot
:       rts

drawp:  sta COL
        lda PY
        ldx #LCOL
        jmp paddle
drawc:  sta COL
        lda CY
        ldx #RCOL
paddle: sta PR
        lda #PH
        sta CNT
:       ldy PR
        lda COL
        jsr plot
        inc PR
        dec CNT
        bne :-
        rts

court:  ldx #0
:       lda #C_WALL
        sta SCREEN+192,x
        sta SCREEN+992,x
        inx
        cpx #32
        bne :-
        lda #FTOP
        sta PR
@net:   lda PR
        and #2
        bne :+
        ldx #NET
        ldy PR
        lda #C_NET
        jsr plot
:       inc PR
        lda PR
        cmp #FBOT+1
        bne @net
        rts

scores: lda PS
        ldx #9
        jsr digit
        lda CS
        ldx #20
        jmp digit

; A = digit 0-9, X = left column; drawn 3x5 in rows 1-5
digit:  sta DTMP
        asl
        asl
        clc
        adc DTMP
        sta DIDX
        stx DCOL
        lda #1
        sta DROW
@row:   ldy DIDX
        lda font,y
        sta DBITS
        ldx DCOL
        lda #3
        sta CNT
@col:   asl DBITS
        lda #0
        bcc :+
        lda #C_TXT
:       ldy DROW
        jsr plot
        inx
        dec CNT
        bne @col
        inc DIDX
        inc DROW
        lda DROW
        cmp #6
        bne @row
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

angle:  .byte $FF, $FF, 0, 0, 1, 1
font:   .byte $E0,$A0,$A0,$A0,$E0, $40,$C0,$40,$40,$E0, $E0,$20,$E0,$80,$E0, $E0,$20,$E0,$20,$E0, $A0,$A0,$E0,$20,$20
        .byte $E0,$80,$E0,$20,$E0, $E0,$80,$E0,$A0,$E0, $E0,$20,$20,$20,$20, $E0,$A0,$E0,$A0,$E0, $E0,$A0,$E0,$20,$E0

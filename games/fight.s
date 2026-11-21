; NAND Fighter for the Tape6502 console: you (left) against a computer fighter that gets sharper every round.
; A/D move (moving back blocks), W jumps, Space punches, S kicks. Space restarts after a knockout.
.include "console.inc"


XS      = $10           ; per fighter, [0]=player [1]=computer
JT      = $12           ; jump tick, 0 = on the ground
ACT     = $14           ; 0 idle, 1 punch, 2 kick, 3 hit, 4 knocked out
TM      = $16           ; action timer
HP      = $18
BLK     = $1A           ; block timer
OP      = $1C           ; pose/x/y last drawn ($FF = not drawn)
OX      = $1E
OY      = $20
NP      = $22
rng     = $24           ; 2 bytes
lastfr  = $26
lastpr  = $27
lvl     = $28
aic     = $29
phase   = $2A           ; 0 fight, 1 computer KO, 2 player KO, 3 round intro
ptm     = $2B
ptr     = $2C           ; 2 bytes
zx      = $2E
zy      = $2F
sp      = $30           ; 2 bytes
f       = $32
f8      = $33
bx      = $34
yo      = $35
erase   = $36
tmp     = $37
tmp2    = $38
hud     = $39
dist    = $3A
reach   = $3B
hgt     = $3C
dmg     = $3D
CH      = $3E           ; 2 bytes
bp      = $40           ; 2 bytes
row     = $42
cnt     = $43

.segment "CODE"
reset:
        sei
        cld
        ldx #$FF
        txs
        lda SEED
        ora #$01
        sta rng
        lda SEED+1
        sta rng+1
newgame:
        lda #0
        sta SCORELO
        sta SCOREHI
        sta GAMEOVR
        sta lvl
        lda #$FF
        sta OP
        sta OP+1
        lda #12
        sta HP
        lda PRESSES
        sta lastpr
        jsr newround
        lda FRAME
        sta lastfr
main:
        lda FRAME
        sec
        sbc lastfr
        cmp #2
        bcc main
        lda FRAME
        sta lastfr
        lda GAMEOVR
        bne dead
        jsr tick
        jmp main
dead:
        lda PRESSES
        sta tmp
@w:     lda PRESSES
        cmp tmp
        beq @w
        sta tmp
        lda KEY
        cmp #' '
        bne @w
        jmp newgame

tick:
        lda phase
        beq @fight
        dec ptm
        bne @r
        lda phase
        cmp #1
        bne :+
        inc lvl
        jmp newround
:       cmp #2
        bne :+
        lda #1
        sta GAMEOVR
        rts
:       lda #0
        sta phase
@r:     rts
@fight: jsr input
        jsr ai
        ldx #0
        jsr upd
        ldx #1
        jsr upd
        jsr kocheck
        jmp draw

newround:
        lda #0
        sta erase
        lda #$FF
        sta OP
        sta OP+1
        lda #2
        sta XS
        lda #18
        sta XS+1
        lda #0
        sta JT
        sta JT+1
        sta ACT
        sta ACT+1
        sta TM
        sta TM+1
        sta BLK
        sta BLK+1
        lda #12
        sta HP+1
        lda HP                  ; the player gets 4 health back each round
        clc
        adc #4
        cmp #13
        bcc :+
        lda #12
:       sta HP
        lda #1
        sta hud
        sta aic
        lda #3
        sta phase
        lda #20
        sta ptm
        jmp draw

input:
        lda PRESSES
        cmp lastpr
        beq @r
        sta lastpr
        lda phase
        bne @r
        lda ACT
        bne @r
        lda KEY
        cmp #'a'
        bne :+
        lda XS
        cmp #2
        bcc @bk
        dec XS
        dec XS
@bk:    lda #6
        sta BLK
        rts
:       cmp #'d'
        bne :+
        lda XS+1
        sec
        sbc XS
        cmp #8
        bcc @r
        inc XS
        inc XS
        rts
:       cmp #'w'
        bne :+
        lda JT
        bne @r
        lda #1
        sta JT
        rts
:       cmp #' '
        bne :+
        lda #1
        sta ACT
        lda #5
        sta TM
        rts
:       cmp #'s'
        bne @r
        lda #2
        sta ACT
        lda #8
        sta TM
@r:     rts

; computer fighter: reacts to attacks by blocking, closes in, then mixes punches, kicks, retreats and jumps
ai:
        lda ACT+1
        bne @x
        dec aic
        beq :+
@x:     rts
:
        ldx lvl
        cpx #5
        bcc :+
        ldx #5
:       lda AIDLY,x
        sta aic
        jsr rand
        sta tmp2
        lda ACT
        cmp #1
        beq @thr
        cmp #2
        bne @calm
@thr:   lda tmp2
        cmp AIBLK,x
        bcs @calm
        lda #6
        sta BLK+1
        rts
@calm:  lda XS+1
        sec
        sbc XS
        sta dist
        cmp #10
        bcs @app
        jsr rand
        ldx dist
        cpx #8
        bne @close
        cmp #110
        bcs @app
@kick:  lda #2
        sta ACT+1
        lda #8
        sta TM+1
        rts
@app:   dec XS+1
        dec XS+1
        rts
@close: cmp #90
        bcs :+
        lda #1
        sta ACT+1
        lda #5
        sta TM+1
        rts
:       cmp #150
        bcc @kick
        cmp #195
        bcs :+
        lda #5
        sta BLK+1
        lda XS+1
        cmp #20
        bcs @r
        inc XS+1
        inc XS+1
        rts
:       cmp #210
        bcs @r
        lda JT+1
        bne @r
        lda #1
        sta JT+1
@r:     rts

; advance fighter X: jump arc, block and action timers; attacks land on their active tick
upd:
        lda JT,x
        beq :+
        inc JT,x
        lda JT,x
        cmp #10
        bne :+
        lda #0
        sta JT,x
:       lda BLK,x
        beq :+
        dec BLK,x
:       lda TM,x
        beq @r
        dec TM,x
        lda ACT,x
        cmp #1
        bne @k
        lda TM,x
        cmp #3
        bne @end
        jsr strike
        jmp @end
@k:     cmp #2
        bne @end
        lda TM,x
        cmp #5
        bne @end
        jsr strike
@end:   lda TM,x
        bne @r
        lda ACT,x
        cmp #4
        beq @r
        lda #0
        sta ACT,x
@r:     rts

; attacker X hits defender Y if in reach and at the right height; a blocking idle defender only gets pushed
strike:
        stx tmp
        txa
        eor #1
        tay
        lda ACT,y
        cmp #4
        bne :+
        jmp @miss
:       lda XS+1
        sec
        sbc XS
        sta dist
        lda ACT,x
        cmp #1
        bne @kk
        lda #6
        sta reach
        lda #5
        sta hgt
        lda #1
        sta dmg
        bne @c
@kk:    lda #8
        sta reach
        lda #2
        sta hgt
        lda #2
        sta dmg
@c:     lda reach
        cmp dist
        bcc @miss
        lda JT,x
        tax
        lda JUMPY,x
        clc
        adc hgt
        sta hgt
        lda JT,y
        tax
        lda JUMPY,x
        sta tmp2
        ldx tmp
        lda hgt
        cmp tmp2
        bcc @miss
        lda tmp2
        clc
        adc #7
        cmp hgt
        bcc @miss
        lda BLK,y
        beq @hit
        lda ACT,y
        bne @hit
        jsr push
        jmp @miss
@hit:   lda HP,y
        sec
        sbc dmg
        bcs :+
        lda #0
:       sta HP,y
        lda #3
        sta ACT,y
        lda #5
        sta TM,y
        lda #0
        sta BLK,y
        lda #1
        sta hud
        jsr push
        jsr push
@miss:  ldx tmp
        rts

push:   cpy #0
        bne @c
        lda XS
        cmp #2
        bcc @r
        dec XS
        dec XS
        rts
@c:     lda XS+1
        cmp #20
        bcs @r
        inc XS+1
        inc XS+1
@r:     rts

kocheck:
        lda HP+1
        bne @p
        lda #4
        sta ACT+1
        lda #1
        sta phase
        jsr @frz
        lda HP                  ; round won: 10 + 2 per health point left
        asl
        clc
        adc #10
        clc
        adc SCORELO
        sta SCORELO
        bcc @r
        inc SCOREHI
        rts
@p:     lda HP
        bne @r
        lda #4
        sta ACT
        lda #2
        sta phase
@frz:   lda #0
        sta JT
        sta JT+1
        lda #40
        sta ptm
@r:     rts

; hand the scene to the display chip: two sprites, health, round and banner
draw:
        lda #1
        sta VMODE
        lda HP
        sta VHP
        lda HP+1
        sta VHP+1
        ldx lvl
        inx
        stx VROUND
        lda phase
        beq @t
        cmp #3
        bne @ko
        lda ptm
        cmp #10
        lda #1                  ; ROUND n, then FIGHT!
        bcs @t
        lda #2
        bne @t
@ko:    lda #3                  ; K.O.
@t:     sta VTEXT
        ldx #0
        ldy #0
        jsr @one
        ldx #1
        ldy #4
@one:   jsr pose
        sta VSPR,y
        lda XS,x
        sta VSPR+1,y
        sty tmp
        ldy JT,x
        lda JUMPY,y
        ldy tmp
        sta VSPR+2,y
        lda TM,x
        sta VSPR+3,y
        rts

pose:   lda ACT,x
        cmp #4
        bne :+
        lda #5
        rts
:       cmp #3
        bne :+
        lda #4
        rts
:       cmp #1
        beq @r
        cmp #2
        beq @r
        lda BLK,x
        beq @r
        lda #3
@r:     rts

; 16-bit Galois LFSR, returns new low byte in A
rand:   lda rng
        asl
        rol rng+1
        bcc :+
        eor #$2D
:       sta rng
        rts

AIDLY:  .byte 5, 4, 3, 3, 2, 1          ; computer thinks every N ticks, by round
AIBLK:  .byte 50, 90, 120, 150, 180, 210 ; chance (of 256) to block an attack, by round
JUMPY:  .byte 0, 2, 3, 4, 5, 5, 4, 3, 2, 1

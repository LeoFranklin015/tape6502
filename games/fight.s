; NAND Fighter for the Tape6502 console: you (left) against a computer fighter that gets sharper every round.
; A/D move (moving back blocks), W jumps, Space punches, S kicks. Space restarts after a knockout.
.include "console.inc"

FEET = 28               ; feet row; floor is row 29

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
        jsr stage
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
        jmp kotext
@r:     rts

; big "KO" across the sky
kotext: lda #0
        sta erase
        sta row
@r:     lda row
        asl
        clc
        adc #3
        sta zy
        ldx row
        lda KOBITS,x
        sta tmp2
        lda #0
        sta cnt
@c:     asl tmp2
        bcc @n
        lda cnt
        asl
        clc
        adc #7
        ldx cnt
        cpx #4
        bcc :+
        adc #1                  ; carry is set: gap of 2 between the letters
:       sta zx
        lda #1
        jsr blk
@n:     inc cnt
        lda cnt
        cmp #8
        bne @c
        inc row
        lda row
        cmp #5
        bne @r
        rts

draw:
        ldx #0
        jsr pose
        sta NP
        ldx #1
        jsr pose
        sta NP+1
        ldx #1
@cmp:   lda #1
        sta CH,x
        lda NP,x
        cmp OP,x
        bne @nx
        lda XS,x
        cmp OX,x
        bne @nx
        ldy JT,x
        lda JUMPY,y
        cmp OY,x
        bne @nx
        lda #0
        sta CH,x
@nx:    dex
        bpl @cmp
        lda CH
        ora CH+1
        beq @hud
        lda #1
        sta erase
        ldx #0
        lda CH
        beq :+
        jsr old
:       ldx #1
        lda CH+1
        beq :+
        jsr old
:       lda #0
        sta erase
        lda XS+1
        sec
        sbc XS
        cmp #11
        bcs :+
        lda #1                  ; close together: sprites overlap, repaint both
        sta CH
        sta CH+1
:       ldx #0
        lda CH
        beq :+
        jsr new
:       ldx #1
        lda CH+1
        beq @hud
        jsr new
@hud:   lda hud
        beq @r
        lda #0
        sta hud
        jmp bars
@r:     rts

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

old:    lda OP,x
        cmp #$FF
        beq @r
        jsr setf
        lda OX,x
        sta bx
        lda OY,x
        sta yo
        lda OP,x
        jmp sprite
@r:     rts
new:    jsr setf
        lda XS,x
        sta OX,x
        sta bx
        ldy JT,x
        lda JUMPY,y
        sta OY,x
        sta yo
        lda NP,x
        sta OP,x
        jmp sprite
setf:   stx f
        txa
        asl
        asl
        asl
        sta f8
        rts

; draw pose A for fighter f at (bx, feet - yo); the computer is mirrored. erase=1 paints black
sprite:
        tax
        lda PLO,x
        sta sp
        lda PHI,x
        sta sp+1
        ldy #0
@l:     lda (sp),y
        cmp #$FF
        beq @done
        ldx f
        beq :+
        eor #$FF                ; mirrored: 5 - dx
        clc
        adc #6
:       asl
        clc
        adc bx
        sta zx
        iny
        lda (sp),y
        clc
        adc yo
        asl
        sta tmp
        lda #FEET-1
        sec
        sbc tmp
        sta zy
        iny
        lda (sp),y
        clc
        adc f8
        tax
        lda COLTAB,x
        sty tmp2
        jsr blk
        ldy tmp2
        iny
        jmp @l
@done:  rts

; 2x2 block of colour A at (zx, zy); erase=1 restores the background instead
blk:    pha
        lda zy
        lsr
        lsr
        lsr
        clc
        adc #>SCREEN
        sta ptr+1
        lda zy
        asl
        asl
        asl
        asl
        asl
        ora zx
        sta ptr
        clc
        adc #<(BG-SCREEN)
        sta bp
        lda ptr+1
        adc #>(BG-SCREEN)
        sta bp+1
        pla
        ldx erase
        bne @e
        ldy #0
        sta (ptr),y
        iny
        sta (ptr),y
        ldy #32
        sta (ptr),y
        iny
        sta (ptr),y
        rts
@e:     ldy #0
        lda (bp),y
        sta (ptr),y
        iny
        lda (bp),y
        sta (ptr),y
        ldy #32
        lda (bp),y
        sta (ptr),y
        iny
        lda (bp),y
        sta (ptr),y
        rts

; A = colour at (zx, zy)
plot:   pha
        lda zy
        lsr
        lsr
        lsr
        clc
        adc #>SCREEN
        sta ptr+1
        lda zy
        asl
        asl
        asl
        asl
        asl
        ora zx
        sta ptr
        ldy #0
        pla
        sta (ptr),y
        rts

; health bars on row 1 (player left, computer right) and up to 4 round-win pips in the middle
bars:   lda #1
        sta zy
        ldx #0
@l:     lda #11
        cpx HP
        bcs :+
        lda #5
:       pha
        txa
        clc
        adc #1
        sta zx
        pla
        jsr plot
        lda #11
        cpx HP+1
        bcs :+
        lda #10
:       pha
        stx tmp
        lda #30
        sec
        sbc tmp
        sta zx
        pla
        jsr plot
        inx
        cpx #12
        bne @l
        ldx #0
@p:     lda #11
        cpx lvl
        bcs :+
        lda #7
:       pha
        txa
        clc
        adc #14
        sta zx
        pla
        jsr plot
        inx
        cpx #4
        bne @p
        rts

; paint the background (sky, NAND-gate moon, skyline, floor) and the HUD
stage:  lda #<BG
        sta bp
        lda #>BG
        sta bp+1
        lda #<SCREEN
        sta ptr
        lda #>SCREEN
        sta ptr+1
        ldx #4
        ldy #0
:       lda (bp),y
        sta (ptr),y
        iny
        bne :-
        inc bp+1
        inc ptr+1
        dex
        bne :-
        jmp bars

; 16-bit Galois LFSR, returns new low byte in A
rand:   lda rng
        asl
        rol rng+1
        bcc :+
        eor #$2D
:       sta rng
        rts

KOBITS: .byte %10010110, %10101001, %11001001, %10101001, %10010110
BG:
.include "fight_bg.inc"
AIDLY:  .byte 5, 4, 3, 3, 2, 1          ; computer thinks every N ticks, by round
AIBLK:  .byte 50, 90, 120, 150, 180, 210 ; chance (of 256) to block an attack, by round
JUMPY:  .byte 0, 2, 3, 4, 5, 5, 4, 3, 2, 1
; colour codes 0 body, 1 skin, 2 gloves, 3 legs, 4 hit flash; 8 per fighter
COLTAB: .byte 3, 8, 7, 14, 1, 0, 0, 0
        .byte 2, 8, 1, 12, 1, 0, 0, 0
PLO:    .byte <P_STAND, <P_PUNCH, <P_KICK, <P_BLOCK, <P_HIT, <P_KO
PHI:    .byte >P_STAND, >P_PUNCH, >P_KICK, >P_BLOCK, >P_HIT, >P_KO
; poses: (dx, dy up from the feet, colour code) facing right, $FF ends
.define HEAD  1,7,1, 2,7,1, 1,6,1, 2,6,1
.define TORSO 1,5,0, 2,5,0, 1,4,0, 2,4,0, 1,3,0, 2,3,0
.define LEGS  1,2,3, 2,2,3, 0,1,3, 3,1,3, 0,0,3, 3,0,3
P_STAND: .byte HEAD, TORSO, 3,5,1, 3,4,2, LEGS, $FF
P_PUNCH: .byte HEAD, TORSO, 3,5,1, 4,5,1, 5,5,2, 0,4,2, LEGS, $FF
P_KICK:  .byte HEAD, TORSO, 3,5,2, 1,2,3, 1,1,3, 1,0,3, 0,0,3, 2,2,3, 3,2,3, 4,2,3, 5,2,2, $FF
P_BLOCK: .byte HEAD, TORSO, 3,6,2, 3,5,2, 3,4,1, LEGS, $FF
P_HIT:   .byte 0,7,1, 1,7,1, 0,6,1, 1,6,1, 1,5,4, 2,5,4, 1,4,4, 2,4,4, 1,3,4, 2,3,4, 0,5,1, LEGS, $FF
P_KO:    .byte 0,0,1, 0,1,1, 1,0,0, 2,0,0, 3,0,0, 1,1,0, 2,1,0, 4,0,3, 5,0,3, $FF

; NAND Fighter for the Tape6502 console: you (left) against a computer fighter that gets sharper every round.
; A/D move (moving back blocks), W jumps, Space punches, S kicks. Space restarts after a knockout.
; Two players: player 2's keys (i/j/k/l move, o punch, p or k kick) take over the computer fighter for a best-of-three
; match. 2-player matches are not scored.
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
k1      = $44           ; latest press per player, 0 = none
k2      = $45
TWO     = $46           ; 1 once player 2 has joined
WINS    = $47           ; 2 bytes, 2-player rounds won
act     = $49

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
        sta k1
        sta k2
        sta WINS
        sta WINS+1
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
        lda GAMEOVR
        bne dead
        jsr latch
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
        beq :+
        cmp #'o'
        bne @w
:       jmp newgame

; read each press as it arrives and keep the latest one per player until the next tick
latch:  lda PRESSES
        cmp lastpr
        beq @r
        sta lastpr
        lda KEY
        ldx #5
:       cmp p2keys,x
        beq @p2
        dex
        bpl :-
        sta k1
@r:     rts
@p2:    sta k2
        lda #1                  ; player 2 is in: the computer stops and the match is no longer scored
        sta TWO
        lda #0
        sta SCORELO
        sta SCOREHI
        rts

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
        lda TWO
        bne :+
        jsr ai
        jmp @upd
:       jsr input2
@upd:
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
        lda TWO                 ; 2 players: both start every round at full health
        bne @full
        lda HP                  ; the player gets 4 health back each round
        clc
        adc #4
        cmp #13
        bcc @hp
@full:  lda #12
@hp:    sta HP
        lda #1
        sta hud
        sta aic
        lda #3
        sta phase
        lda #20
        sta ptm
        jmp draw

; player 1's latest key, as an action for fighter 0
input:  lda k1
        ldx #0
        stx k1
        ldy #4
:       cmp p1keys,y
        beq @go
        dey
        bpl :-
        rts
@go:    jmp move
input2: lda k2
        ldx #0
        stx k2
        ldx #1
        ldy #5
:       cmp p2keys,y
        beq @go
        dey
        bpl :-
        rts
@go:    lda p2act,y
        tay
; Y = action (0 back, 1 forward, 2 jump, 3 punch, 4 kick) for fighter X
move:   lda phase
        bne @r
        lda ACT,x
        bne @r
        tya
        bne @fwd
        txa                     ; back: away from the other fighter, and block
        bne :+
        lda XS
        cmp #2
        bcc @bk
        dec XS
        dec XS
        jmp @bk
:       lda XS+1
        cmp #20
        bcs @bk
        inc XS+1
        inc XS+1
@bk:    lda #6
        sta BLK,x
        rts
@fwd:   cpy #1
        bne @jmp
        lda XS+1
        sec
        sbc XS
        cmp #8
        bcc @r
        txa
        bne :+
        inc XS
        inc XS
        rts
:       dec XS+1
        dec XS+1
        rts
@jmp:   cpy #2
        bne @hit
        lda JT,x
        bne @r
        lda #1
        sta JT,x
        rts
@hit:   cpy #3
        bne @kick
        lda #1
        sta ACT,x
        lda #5
        sta TM,x
        rts
@kick:  lda #2
        sta ACT,x
        lda #8
        sta TM,x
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
        ldx #0
        jsr round2
        sta phase
        jsr @frz
        lda TWO
        bne @r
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
        ldx #1
        jsr round2
        ldy TWO
        bne :+
        lda #2
:       sta phase
@frz:   lda #0
        sta JT
        sta JT+1
        lda #40
        sta ptm
@r:     rts

; X = round winner. Returns the next phase: 1 another round, 2 match over (always 1 for player 1 against the chip)
round2: lda TWO
        beq @one
        inc WINS,x
        lda WINS,x
        cmp #2
        bcc @one
        lda #2
        rts
@one:   lda #1
        rts

; hand the scene to the display chip: two sprites, health, round and banner
draw:
        lda #1
        sta VMODE
        lda TWO
        sta VSCENE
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
p1keys: .byte 'a', 'd', 'w', ' ', 's'
p2keys: .byte 'l', 'j', 'i', 'o', 'k', 'p'
p2act:  .byte 0, 1, 2, 3, 4, 4
JUMPY:  .byte 0, 2, 3, 4, 5, 5, 4, 3, 2, 1

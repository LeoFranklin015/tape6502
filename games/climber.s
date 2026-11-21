; Gate Climber: an original ladders-and-barrels platformer for the Tape6502 console, drawn by the display chip's
; platform mode. The Gatekeeper rolls data drums down the girders; climb to the top and free Bit.
; A/D walk, W/S climb ladders, Space jumps. Score: 10 per drum jumped, 100 + the bonus timer per rescue.
; Three lives; the drums get faster every level. Space restarts after game over.
.include "console.inc"

PMODE   = $0600         ; 3 = platform mode
LEVEL   = $0601
LIVES   = $0602
PST     = $0603         ; 0 walk, 1 climb, 2 jump, 3 hit
PX      = $0604         ; 0..31
PF      = $0605         ; floor 0 (bottom) .. 4 (top)
PSUB    = $0606         ; climb step 0..5, or jump height
BOSS    = $0607         ; throw animation timer
BX      = $0608         ; 4 drums: x ($FF = none)
BF      = $060C         ; 4 drums: floor
BONUS   = $0610
STAT    = $0611         ; 0 play, 1 rescued, 2 hit, 3 game over
WALK    = $0612
FACE    = $0613         ; 0 right, 1 left
BD      = $0614         ; 4 drums: 0 rolling, else steps left falling to the floor below

LASTPR  = $20
LASTFR  = $21
K1      = $22
JT      = $23
TMR     = $24
SPAWNT  = $25
MOVET   = $26
BONT    = $27
RNG     = $28           ; 2 bytes
SCORED  = $2A
TMP     = $2C

STEPS   = 6             ; climb steps per floor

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
        sta LEVEL
        lda #3
        sta PMODE
        sta LIVES
        jsr newlife
        lda PRESSES
        sta LASTPR
        lda FRAME
        sta LASTFR
main:   lda GAMEOVR
        bne dead
        jsr latch
        lda FRAME
        sec
        sbc LASTFR
        cmp #2
        bcc main
        lda FRAME
        sta LASTFR
        jsr tick
        jmp main
dead:   lda PRESSES
        sta TMP
@w:     lda PRESSES
        cmp TMP
        beq @w
        sta TMP
        lda KEY
        cmp #' '
        bne @w
        jmp newgame

latch:  lda PRESSES
        cmp LASTPR
        beq :+
        sta LASTPR
        lda KEY
        sta K1
:       rts

; a fresh attempt at the current level
newlife:
        lda #0
        sta STAT
        sta PST
        sta PF
        sta PSUB
        sta JT
        sta K1
        sta SCORED
        sta FACE
        sta BOSS
        lda #3
        sta PX
        lda #60
        sta BONUS
        lda #20
        sta SPAWNT
        lda #$FF
        ldx #3
:       sta BX,x
        dex
        bpl :-
        rts

tick:   inc WALK
        lda STAT
        beq @play
        dec TMR
        bne @r
        lda STAT
        cmp #1
        bne @hit
        lda LEVEL
        cmp #9
        bcs :+
        inc LEVEL
:       jmp newlife
@hit:   lda LIVES
        bne :+
        lda #3
        sta STAT
        lda #1
        sta GAMEOVR
@r:     rts
:       jmp newlife
@play:  jsr player
        jsr drums
        jsr spawn
        jsr hits
        dec BONT                ; the bonus counts down; at 0 you lose a life
        bpl @r
        lda #31
        sta BONT
        dec BONUS
        bne @r
        jmp ouch

; ---- the player
player: lda BOSS
        beq :+
        dec BOSS
:       lda PST
        cmp #2
        bne :+
        jmp jump
:       cmp #1
        bne walk
        jmp climb
walk:   lda K1
        ldx #0
        stx K1
        cmp #'a'
        bne :+
        lda #1
        sta FACE
        jsr bounds
        cmp TMP
        beq @r
        dec PX
@r:     rts
:       cmp #'d'
        bne :+
        lda #0
        sta FACE
        jsr bounds
        lda PX
        cmp TMP+1
        beq @r
        inc PX
        rts
:       cmp #'w'
        bne :+
        ldx PF
        lda PX
        cmp ladup,x
        bne @r
        lda #1
        sta PST
        sta PSUB
        rts
:       cmp #'s'
        bne :+
        ldx PF
        beq @r
        lda PX
        cmp ladup-1,x
        bne @r
        dec PF
        lda #1
        sta PST
        lda #STEPS-1
        sta PSUB
        rts
:       cmp #' '
        bne @r
        lda #2
        sta PST
        lda #0
        sta JT
        sta SCORED
        rts

; floor bounds in TMP (left) and TMP+1 (right)
bounds: ldx PF
        lda lo,x
        sta TMP
        lda hi,x
        sta TMP+1
        lda PX
        rts

climb:  lda K1
        ldx #0
        stx K1
        cmp #'w'
        bne :+
        inc PSUB
        lda PSUB
        cmp #STEPS
        bne @r
        inc PF
        lda #0
        sta PSUB
        sta PST
        lda PF
        cmp #4
        bne @r
        jmp rescue
@r:     rts
:       cmp #'s'
        bne @r
        dec PSUB
        bne @r
        lda #0
        sta PST
        rts

; a jump lasts 8 ticks and carries you 3 squares the way you face
jump:   inc JT
        ldx JT
        lda jumpy,x
        sta PSUB
        txa
        and #1
        beq :+
        cpx #7
        bcs :+
        jsr bounds
        lda FACE
        bne @l
        lda PX
        cmp TMP+1
        beq :+
        inc PX
        bne :+
@l:     lda PX
        cmp TMP
        beq :+
        dec PX
:       lda JT
        cmp #8
        bcc @r
        lda #0
        sta PST
        sta PSUB
        sta K1
@r:     rts

rescue: lda #1
        sta STAT
        lda #80
        sta TMR
        lda #100
        jsr addscore
        lda BONUS
        jmp addscore

ouch:   lda #2
        sta STAT
        lda #3
        sta PST
        lda #60
        sta TMR
        dec LIVES
        rts

; ---- the drums: floors 3 and 1 roll right, 2 and 0 roll left; at the end of a girder, or sometimes at a ladder, they drop
drums:  dec MOVET
        bpl @r
        ldx LEVEL
        lda speed,x
        sta MOVET
        ldx #3
@one:   lda BX,x
        cmp #$FF
        beq @next
        lda BD,x
        beq @roll
        dec BD,x
        bne @next
        dec BF,x
        jmp @next
@roll:  lda BF,x
        tay
        lda BX,x
        cmp ladup-1,y           ; at the top of a ladder down?
        bne @move
        cpy #0
        beq @move
        jsr rand
        and #3
        bne @move
        lda #STEPS
        sta BD,x
        bne @next
@move:  tya
        and #1
        beq @left
        lda BX,x
        cmp #30
        bcs @drop
        inc BX,x
        bne @next
@left:  lda BX,x
        cmp #2
        bcc @drop
        dec BX,x
        bne @next
@drop:  cpy #0                  ; off the bottom girder: gone
        bne :+
        lda #$FF
        sta BX,x
        bne @next
:       lda #STEPS
        sta BD,x
@next:  dex
        bpl @one
@r:     rts

spawn:  dec SPAWNT
        bne @r
        ldx LEVEL
        lda gap,x
        sta SPAWNT
        jsr rand
        and #15
        adc SPAWNT
        sta SPAWNT
        ldx #3
:       lda BX,x
        cmp #$FF
        beq @new
        dex
        bpl :-
@r:     rts
@new:   lda #6
        sta BX,x
        lda #3
        sta BF,x
        lda #0
        sta BD,x
        lda #8
        sta BOSS
        rts

; a drum on your square knocks you down, unless you are in the air over it (10 points, once per drum per jump)
hits:   ldx #3
@one:   lda BX,x
        cmp #$FF
        beq @next
        lda BD,x
        bne @next
        lda BF,x
        cmp PF
        bne @next
        lda PST
        cmp #1
        bne :+
        lda PSUB                ; climbing: only the bottom steps are on the girder
        cmp #2
        bcs @next
:       lda BX,x
        sec
        sbc PX
        clc
        adc #1
        cmp #3
        bcs @next
        lda PSUB
        ldy PST
        cpy #2
        bne @hit
        cmp #1                  ; any height clears a drum
        bcc @hit
        lda bits,x
        bit SCORED
        bne @next
        ora SCORED
        sta SCORED
        lda #10
        jsr addscore
@next:  dex
        bpl @one
        rts
@hit:   jmp ouch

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

lo:     .byte 1, 1, 1, 1, 10
hi:     .byte 30, 30, 30, 30, 20
ladup:  .byte 24, 7, 26, 12     ; ladder from floor n up to n+1, at this x
jumpy:  .byte 0, 1, 2, 3, 3, 2, 1, 0, 0
speed:  .byte 3, 3, 2, 2, 2, 1, 1, 1, 1, 0
gap:    .byte 40, 36, 32, 28, 24, 22, 20, 18, 16, 14
bits:   .byte 1, 2, 4, 8

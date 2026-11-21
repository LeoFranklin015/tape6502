; Gate Chase: an original maze-chase cartridge for the Tape6502 console.
; W/A/S/D (or the arrows / D-pad) steer. Eat every dot while two glitches hunt you.
; Dots are 1 point. The four green chips make the glitches flee for a few seconds: catch one for 10 points.
; Three lives; each cleared maze makes the glitches faster. Space restarts.
.include "console.inc"

PX      = $10           ; player
PY      = $11
PDIR    = $12           ; 0 up, 1 left, 2 down, 3 right
WANT    = $13           ; direction asked for by the last key
LIVES   = $14
FRIGHT  = $15           ; frames left with the glitches fleeing
HOLD    = $16
PTICK   = $17
GTICK   = $18
GSPD    = $19           ; frames per glitch step
PTR     = $1A           ; 2 bytes
RNG     = $1C           ; 2 bytes
LASTPR  = $1E
LASTFR  = $1F
TMP     = $20
SCR     = $21
DOTSLO  = $22           ; dots left
DOTSHI  = $23
NX      = $24
NY      = $25
G       = $26
BEST    = $27
BESTD   = $28
D       = $29
COL     = $2A
TX      = $2B
TY      = $2C
GDIR    = $2D
GX      = $30           ; 2 glitches
GY      = $32
GD      = $34
SRC     = $36           ; 2 bytes
MPTR    = $38           ; 2 bytes
MAP     = $3000         ; 32x32 copy of the maze: what lies under the actors

C_WALL  = 6
C_DOT   = 12
C_CHIP  = 13
C_YOU   = 7
C_SCARED = 14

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
        lda #3
        sta LIVES
        lda #6
        sta GSPD
        jsr newlevel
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
@run:   lda FRIGHT
        beq :+
        dec FRIGHT
        bne :+
        jsr drawg               ; back to hunting colours
:       inc PTICK
        lda PTICK
        cmp #3
        bcc :+
        lda #0
        sta PTICK
        jsr pmove
        jsr collide
:       lda GSPD
        ldx FRIGHT
        beq :+
        clc
        adc #3
:       sta TMP
        inc GTICK
        lda GTICK
        cmp TMP
        bcc :+
        lda #0
        sta GTICK
        jsr gmove
        jsr collide
:       lda DOTSLO
        ora DOTSHI
        bne loop
        lda GSPD                ; maze cleared: faster glitches
        cmp #4
        bcc :+
        dec GSPD
:       jsr newlevel
        jmp loop

over:   lda PRESSES
        cmp LASTPR
        beq over
        sta LASTPR
        lda KEY
        cmp #' '
        bne over
        jmp newgame

input:  lda KEY
        ldx #3
:       cmp keys,x
        beq :+
        dex
        bpl :-
        rts
:       stx WANT
        rts

; player: turn if the wanted way is open, then step
pmove:  ldx WANT
        jsr ahead
        cmp #C_WALL
        beq :+
        lda WANT
        sta PDIR
:       ldx PDIR
        jsr ahead
        cmp #C_WALL
        bne :+
        rts
:       ldx PX
        ldy PY
        jsr restore
        lda NX
        sta PX
        lda NY
        sta PY
        ldx PX
        ldy PY
        jsr mget
        cmp #C_DOT
        bcc @draw
        pha
        lda #0                  ; eaten: clear it from the map
        sta (PTR),y
        lda DOTSLO
        bne :+
        dec DOTSHI
:       dec DOTSLO
        pla
        cmp #C_CHIP
        beq @chip
        lda #1
        jsr addscore
        jmp @draw
@chip:  lda #5
        jsr addscore
        lda #210
        sta FRIGHT
@draw:  jsr drawp
        jmp drawg

; NX,NY = player position one step in direction X; A = map value there
ahead:  lda PX
        clc
        adc ddx,x
        sta NX
        lda PY
        clc
        adc ddy,x
        sta NY
        ldx NX
        ldy NY
        jmp mget

; glitches: at every step pick the open way (never straight back) that gets closest to the player,
; or farthest while fleeing, with a little randomness
gmove:  lda #1
        sta G
@g:     ldx G
        lda GX,x
        sta TX
        lda GY,x
        sta TY
        lda GD,x
        sta GDIR
        lda #$FF
        sta BEST
        sta BESTD
        lda #0
        sta D
@d:     lda D
        eor #2
        cmp GDIR
        beq @next
        ldx D
        lda TX
        clc
        adc ddx,x
        sta NX
        lda TY
        clc
        adc ddy,x
        sta NY
        ldx NX
        ldy NY
        jsr mget
        cmp #C_WALL
        beq @next
        lda NX
        sec
        sbc PX
        bcs :+
        eor #$FF
        adc #1
:       sta TMP
        lda NY
        sec
        sbc PY
        bcs :+
        eor #$FF
        adc #1
:       clc
        adc TMP
        ldx FRIGHT
        beq :+
        eor #$FF
:       sta TMP
        jsr rand
        and #3
        clc
        adc TMP
        cmp BESTD
        bcs @next
        sta BESTD
        lda D
        sta BEST
@next:  inc D
        lda D
        cmp #4
        bne @d
        lda BEST
        bpl :+
        lda GDIR                ; dead end: turn back
        eor #2
:       sta BEST
        ldx TX
        ldy TY
        jsr restore
        ldx G
        ldy BEST
        tya
        sta GD,x
        lda TX
        clc
        adc ddx,y
        sta GX,x
        lda TY
        clc
        adc ddy,y
        sta GY,x
        dec G
        bmi :+
        jmp @g
:
        jsr drawp
        jmp drawg

; player and glitch on the same square: eat it while fleeing, otherwise lose a life
collide:
        ldx #1
@c:     lda GX,x
        cmp PX
        bne @n
        lda GY,x
        cmp PY
        bne @n
        lda FRIGHT
        beq die
        lda home,x
        sta GX,x
        lda #14
        sta GY,x
        lda #0
        sta GD,x
        stx G
        lda #10
        jsr addscore
        jsr drawp
        jsr drawg
        ldx G
@n:     dex
        bpl @c
        rts

die:    dec LIVES
        jsr hud
        lda LIVES
        bne :+
        lda #1
        sta GAMEOVR
        rts
:       ldx PX
        ldy PY
        jsr restore
        ldx GX
        ldy GY
        jsr restore
        ldx GX+1
        ldy GY+1
        jsr restore
        jmp start

newlevel:
        lda #<maze
        sta SRC
        lda #>maze
        sta SRC+1
        lda #<SCREEN
        sta PTR
        lda #>SCREEN
        sta PTR+1
        lda #<MAP
        sta MPTR
        lda #>MAP
        sta MPTR+1
        lda #0
        sta DOTSLO
        sta DOTSHI
        ldx #4
@pg:    ldy #0
@b:     lda (SRC),y
        sta (PTR),y
        sta (MPTR),y
        cmp #C_DOT
        bcc @n
        cmp #C_CHIP+1
        bcs @n
        inc DOTSLO
        bne @n
        inc DOTSHI
@n:     iny
        bne @b
        inc SRC+1
        inc PTR+1
        inc MPTR+1
        dex
        bne @pg
        jsr hud
start:  lda #15
        sta PX
        lda #30
        sta PY
        lda #1
        sta PDIR
        sta WANT
        lda #13
        sta GX
        lda #17
        sta GX+1
        lda #14
        sta GY
        sta GY+1
        lda #0
        sta GD
        sta GD+1
        sta FRIGHT
        lda #45
        sta HOLD
        jsr drawp
        jmp drawg

drawp:  ldx PX
        ldy PY
        lda #C_YOU
        jmp plot

drawg:  ldx #1
:       stx G
        lda gcol,x
        ldy FRIGHT
        beq :+
        lda #C_SCARED
:       pha
        lda GY,x
        tay
        lda GX,x
        tax
        pla
        jsr plot
        ldx G
        dex
        bpl :--
        rts

addscore:
        clc
        adc SCORELO
        sta SCORELO
        bcc :+
        inc SCOREHI
:       rts

hud:    ldx #31
        lda #0
:       sta SCREEN,x
        dex
        bpl :-
        ldx LIVES
        beq @done
:       txa
        asl
        tay
        lda #C_YOU
        sta SCREEN-2,y
        dex
        bne :-
@done:  rts

; X,Y: redraw the screen square from the map
restore:
        tya
        pha
        jsr mget
        sta COL
        pla
        tay
        lda COL
plot:   pha
        jsr addr
        pla
        sta (PTR),y
        rts

mget:   lda #>MAP
        jsr addr2
        lda (PTR),y
        rts

addr:   lda #>SCREEN
addr2:  sta SCR
        tya
        lsr
        lsr
        lsr
        clc
        adc SCR
        sta PTR+1
        tya
        asl
        asl
        asl
        asl
        asl
        stx SCR
        ora SCR
        sta PTR
        ldy #0
        rts

rand:   lsr RNG+1
        ror RNG
        bcc :+
        lda RNG+1
        eor #$B4
        sta RNG+1
:       lda RNG
        rts

keys:   .byte 'w', 'a', 's', 'd'
ddx:    .byte 0, $FF, 0, 1
ddy:    .byte $FF, 0, 1, 0
gcol:   .byte 2, 4
home:   .byte 13, 17

; 32x32 maze, one colour per square: 6 wall, 12 dot, 13 chip
maze:
        .byte 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
        .byte 6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,0
        .byte 6,13,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,13,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,12,12,12,12,12,12,12,12,6,6,6,12,12,12,12,12,6,6,6,12,12,12,12,12,12,12,12,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,12,12,12,12,6,6,6,12,6,6,6,12,12,12,12,12,6,6,6,12,6,6,6,12,12,12,12,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,6,6,6,6,6,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,6,6,6,6,6,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,6,6,6,6,6,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,6,0
        .byte 6,12,6,6,6,6,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,6,6,6,6,12,6,0
        .byte 6,12,6,6,6,6,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,6,6,6,6,12,6,0
        .byte 6,12,6,6,6,6,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,6,6,6,6,12,6,0
        .byte 6,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,6,6,12,6,0
        .byte 6,13,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,12,13,6,0
        .byte 6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,0

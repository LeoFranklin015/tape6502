; Gate Invaders: an original space-shooter cartridge for the Tape6502 console.
; A/D (or the arrows / D-pad) move the ship, Space fires. Shoot the descending gate swarm before it lands.
; Top rows are worth more. Three ships per game; each cleared wave starts lower. Space restarts.
.include "console.inc"

FX      = $10           ; swarm left column (0-8)
FY      = $11           ; swarm top row
FDIR    = $12           ; $01 right, $FF left
NALIVE  = $13
SHX     = $14           ; ship left column
BUX     = $15           ; bullet; BUY = 0 means none
BUY     = $16
BOX     = $17           ; bomb; BOY = 0 means none
BOY     = $18
LIVES   = $19
PTR     = $1A           ; 2 bytes
RNG     = $1C           ; 2 bytes
LASTPR  = $1E
LASTFR  = $1F
TMP     = $20
FTICK   = $21
COL     = $22
R       = $24
C       = $25
BTICK   = $26
WAVE    = $27
SCR     = $28           ; scratch for addr
HOLD    = $29
IX      = $2A
IY      = $2B
MODE    = $2C
IDX     = $2D
ALIVE   = $40           ; 20 bytes: 4 rows x 5 columns

C_SHIP  = 5
C_BUL   = 1
C_BOMB  = 2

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
        sta BUY
        sta BOY
        sta HOLD
        sta FTICK
        lda #3
        sta LIVES
        lda #$FF
        sta WAVE
        lda #14
        sta SHX
        lda #C_SHIP
        jsr drawship
        jsr hud
        jsr newwave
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
@run:   jsr bullet
        lda NALIVE
        bne :+
        jsr newwave
:       inc BTICK
        lda BTICK
        and #1
        bne :+
        jsr bomb
:       lda NALIVE              ; the swarm speeds up as it shrinks
        lsr
        clc
        adc #2
        sta TMP
        inc FTICK
        lda FTICK
        cmp TMP
        bcc loop
        lda #0
        sta FTICK
        jsr swarm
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
        cmp #'a'
        beq @left
        cmp #'d'
        beq @right
        cmp #' '
        beq @fire
        cmp #'w'
        beq @fire
        rts
@left:  lda SHX
        beq @done
        lda #0
        jsr drawship
        dec SHX
        jmp @show
@right: lda SHX
        cmp #29
        bcs @done
        lda #0
        jsr drawship
        inc SHX
@show:  lda #C_SHIP
        jmp drawship
@fire:  lda BUY
        bne @done
        lda HOLD
        bne @done
        ldx SHX
        inx
        stx BUX
        lda #29
        sta BUY
        ldy BUY
        lda #C_BUL
        jmp plot
@done:  rts

; bullet moves up one row per frame
bullet: lda BUY
        bne :+
        rts
:       ldx BUX
        ldy BUY
        jsr getp
        cmp #C_BUL
        bne @hit                ; the swarm moved onto the bullet
        ldx BUX
        ldy BUY
        lda #0
        jsr plot
        dec BUY
        lda BUY
        cmp #2
        bcc @gone
        ldx BUX
        ldy BUY
        jsr getp
        beq @draw
        cmp #C_BOMB
        bne @hit
        ldx BUX                 ; shot down a bomb
        ldy BUY
        lda #0
        jsr plot
        lda #0
        sta BOY
@gone:  lda #0
        sta BUY
        rts
@draw:  ldx BUX
        ldy BUY
        lda #C_BUL
        jmp plot
@hit:   lda BUX                 ; column = (x - FX) / 5, row = (y - FY) / 4
        sec
        sbc FX
        ldx #0
:       cmp #5
        bcc :+
        sbc #5
        inx
        bne :-
:       stx C
        lda BUY
        sec
        sbc FY
        ldx #0
:       cmp #4
        bcc :+
        sbc #4
        inx
        bne :-
:       stx R
        lda R
        asl
        asl
        clc
        adc R
        adc C
        tax
        lda ALIVE,x
        beq @gone
        lda #0
        sta ALIVE,x
        sta COL
        dec NALIVE
        jsr invpos
        jsr drawinv
        ldx R
        lda points,x
        clc
        adc SCORELO
        sta SCORELO
        bcc @gone
        inc SCOREHI
        jmp @gone

; X,Y = top-left of invader (C,R)
invpos: lda C
        asl
        asl
        clc
        adc C
        adc FX
        tax
        lda R
        asl
        asl
        clc
        adc FY
        tay
        rts

; bombs drop from the lowest invader of a random column
bomb:   lda BOY
        bne @move
        jsr rand
        and #3
        bne @done
        jsr rand
        and #7
        cmp #5
        bcs @done
        sta C
        clc
        adc #15
        tax
        lda #3
        sta R
:       lda ALIVE,x
        bne @found
        txa
        sec
        sbc #5
        tax
        dec R
        bpl :-
@done:  rts
@found: jsr invpos
        inx
        stx BOX
        iny
        iny
        sty BOY
        jsr getp
        bne @drop
        ldx BOX
        ldy BOY
        lda #C_BOMB
        jmp plot
@drop:  lda #0
        sta BOY
        rts
@move:  ldx BOX
        ldy BOY
        jsr getp
        cmp #C_BOMB
        bne :+
        ldx BOX
        ldy BOY
        lda #0
        jsr plot
:       inc BOY
        lda BOY
        cmp #32
        bcs @drop
        ldx BOX
        ldy BOY
        jsr getp
        cmp #C_SHIP
        beq lose
        cmp #C_BUL
        bne :+
        lda #0
        sta BUY
        ldx BOX
        ldy BOY
        lda #0
        jsr plot
        jmp @drop
:       ldx BOX
        ldy BOY
        lda #C_BOMB
        jmp plot

lose:   lda #0
        sta BOY
        jsr clrbul
        dec LIVES
        jsr hud
        lda #C_SHIP
        jsr drawship
        lda #45
        sta HOLD
        lda LIVES
        bne :+
        lda #1
        sta GAMEOVR
:       rts

clrbul: lda BUY
        beq :+
        ldx BUX
        ldy BUY
        lda #0
        jsr plot
        lda #0
        sta BUY
:       rts

; move the swarm one column, dropping a row at each edge
swarm:  lda #0
        jsr drawform
        lda FX
        clc
        adc FDIR
        cmp #9
        bcc @ok
        lda #0
        sec
        sbc FDIR
        sta FDIR
        inc FY
        jmp @draw
@ok:    sta FX
@draw:  lda #1
        jsr drawform
        lda FY
        cmp #16                 ; the swarm reached the ground
        bcc :+
        lda #1
        sta GAMEOVR
:       rts

newwave:
        ldx #19
        lda #1
:       sta ALIVE,x
        dex
        bpl :-
        lda #20
        sta NALIVE
        lda #0
        sta FX
        lda #1
        sta FDIR
        inc WAVE
        lda WAVE
        cmp #6
        bcc :+
        lda #6
:       clc
        adc #2
        sta FY
        lda #1
        jmp drawform

; A = 0 erases the swarm, otherwise draws it
drawform:
        sta MODE
        lda #0
        sta IDX
        sta R
@r:     lda #0
        sta C
@c:     ldx IDX
        lda ALIVE,x
        beq @n
        lda MODE
        beq :+
        ldx R
        lda rowcol,x
:       sta COL
        jsr invpos
        jsr drawinv
@n:     inc IDX
        inc C
        lda C
        cmp #5
        bne @c
        inc R
        lda R
        cmp #4
        bne @r
        rts

; invader: three pixels on top, two legs below, colour COL
drawinv:
        stx IX
        sty IY
        lda COL
        jsr plot
        inx
        ldy IY
        lda COL
        jsr plot
        inx
        ldy IY
        lda COL
        jsr plot
        ldy IY
        iny
        lda COL
        jsr plot
        ldx IX
        ldy IY
        iny
        lda COL
        jmp plot

drawship:
        sta COL
        ldx SHX
        inx
        ldy #30
        lda COL
        jsr plot
        dex
        ldy #31
        lda COL
        jsr plot
        inx
        ldy #31
        lda COL
        jsr plot
        inx
        ldy #31
        lda COL
        jmp plot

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
        lda #C_SHIP
        sta SCREEN-2,y
        dex
        bne :-
@done:  rts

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
        stx SCR
        ora SCR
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

rowcol: .byte 4, 13, 7, 3
points: .byte 4, 3, 2, 1

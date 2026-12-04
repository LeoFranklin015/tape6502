; Gate Rain for the Tape6502 console: dodge the falling gates. A/D (or arrows) move, Space restarts.
.include "console.inc"

C_PLAYER = 13
C_GATE   = 7
C_GATE2  = 2
C_DEAD   = 10
C_WALL   = 11
PROW     = 30           ; player row

px      = $10
tick    = $11
speed   = $12
rng     = $13   ; 2 bytes
lastfr  = $15
lastpr  = $16
row     = $17
src     = $18   ; 2 bytes
dst     = $1A   ; 2 bytes
tmp     = $1C
rows    = $1D   ; scrolls since last point
nblk    = $1E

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
        jsr clear
        jsr walls
        lda #0
        sta SCORELO
        sta SCOREHI
        sta GAMEOVR
        sta rows
        lda #15
        sta px
        lda #5
        sta speed
        sta tick
        lda PRESSES
        sta lastpr
        jsr drawp
        lda FRAME
        sta lastfr

main:
        lda FRAME
        cmp lastfr
        beq main
        sta lastfr
        jsr input
        lda GAMEOVR
        bne dead
        dec tick
        bne main
        lda speed
        sta tick
        jsr scroll
        lda GAMEOVR
        beq main
dead:
        jsr rowaddr_p
        ldy px
        lda #C_DEAD
        sta (dst),y
        lda PRESSES
        sta tmp
waitkey:
        lda PRESSES
        cmp tmp
        beq waitkey
        sta tmp
        lda KEY
        cmp #' '
        bne waitkey
        jmp newgame

; ---- move one cell per key press ----
input:
        lda PRESSES
        cmp lastpr
        beq @done
        sta lastpr
        lda KEY
        ldx px
        cmp #'a'
        bne :+
        dex
:       cmp #'d'
        bne :+
        inx
:       cpx px
        beq @done
        cpx #1
        bcc @done
        cpx #31
        bcs @done
        txa
        pha
        jsr rowaddr_p
        ldy px
        lda #0
        sta (dst),y
        pla
        sta px
        tay
        lda (dst),y
        beq :+
        lda #1
        sta GAMEOVR
        rts
:       lda #C_PLAYER
        sta (dst),y
@done:  rts

; ---- shift the field down one row and spawn a new top row ----
scroll:
        jsr rowaddr_p
        ldy px
        lda #0
        sta (dst),y
        lda #PROW
        sta row
@rows:  jsr rowptrs
        ldy #30
:       lda (src),y
        sta (dst),y
        dey
        bne :-
        dec row
        lda row
        cmp #1
        bne @rows
        ; new top row (row 1): blank every other scroll so there is always a gap
        lda #1
        sta row
        jsr rowptrs
        ldy #30
        lda #0
:       sta (dst),y
        dey
        bne :-
        inc rows
        lda rows
        and #1
        beq @hit
        lda SCORELO
        lsr
        lsr
        lsr
        clc
        adc #2
        cmp #7
        bcc :+
        lda #7
:       sta nblk
@blk:   jsr rand
        and #31
        beq @skip
        cmp #31
        beq @skip
        tay
        lda rng+1
        and #1
        beq :+
        lda #C_GATE2
        bne @put
:       lda #C_GATE
@put:   sta (dst),y
@skip:  dec nblk
        bne @blk
@hit:   ; score a point every 4 rows survived, speed up every 8 points
        lda rows
        and #3
        bne @chk
        inc SCORELO
        bne :+
        inc SCOREHI
:       lda SCORELO
        and #7
        bne @chk
        lda speed
        cmp #2
        beq @chk
        dec speed
@chk:   jsr rowaddr_p
        ldy px
        lda (dst),y
        beq drawp
        lda #1
        sta GAMEOVR
        rts
drawp:  jsr rowaddr_p
        ldy px
        lda #C_PLAYER
        sta (dst),y
        rts

; dst = row `row`, src = row `row`-1
rowptrs:
        lda row
        jsr rowaddr
        sta dst
        stx dst+1
        lda row
        sec
        sbc #1
        jsr rowaddr
        sta src
        stx src+1
        rts
rowaddr_p:
        lda #PROW
        jsr rowaddr
        sta dst
        stx dst+1
        rts
; A = row -> A/X = SCREEN + row*32
rowaddr:
        pha
        lsr
        lsr
        lsr
        clc
        adc #>SCREEN
        tax
        pla
        asl
        asl
        asl
        asl
        asl
        rts

; 16-bit Galois LFSR, returns new low byte in A
rand:
        lda rng
        asl
        rol rng+1
        bcc :+
        eor #$2D
:       sta rng
        rts

clear:
        lda #<SCREEN
        sta dst
        lda #>SCREEN
        sta dst+1
        ldx #4
        ldy #0
        tya
:       sta (dst),y
        iny
        bne :-
        inc dst+1
        dex
        bne :-
        rts

walls:
        ldx #31
        lda #C_WALL
:       sta SCREEN,x
        sta SCREEN+31*32,x
        dex
        bpl :-
        ldx #1
:       txa
        jsr rowaddr
        sta dst
        stx tmp
        lda tmp
        sta dst+1
        lda #C_WALL
        ldy #0
        sta (dst),y
        ldy #31
        sta (dst),y
        ldx dst
        txa
        lsr
        lsr
        lsr
        lsr
        lsr
        sta tmp
        lda dst+1
        sec
        sbc #>SCREEN
        asl
        asl
        asl
        ora tmp
        tax
        inx
        cpx #31
        bne :-
        rts

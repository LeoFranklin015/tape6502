; NAND Snake for the Tape6502 console
.include "console.inc"

C_SNAKE = 5
C_HEAD  = 13
C_APPLE = 2
C_DEAD  = 10
C_WALL  = 11

dir     = $10   ; 0 up, 1 right, 2 down, 3 left
headi   = $11
taili   = $12
grow    = $13
lastfr  = $14
tick    = $15
speed   = $16
rng     = $17   ; 2 bytes
hx      = $19
hy      = $1A
ptr     = $1B   ; 2 bytes
tmp     = $1D
eaten   = $1E
nextdir = $1F

BODYLO  = $0700
BODYHI  = $0800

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
        sta headi
        sta taili
        sta eaten
        lda #1
        sta dir
        sta nextdir
        lda #3
        sta grow
        lda #6
        sta speed
        sta tick
        lda #8
        sta hx
        lda #16
        sta hy
        jsr headaddr
        jsr pushhead
        jsr apple
        lda FRAME
        sta lastfr

main:
        lda FRAME
        cmp lastfr
        beq main
        sta lastfr
        jsr readkey
        dec tick
        bne main
        lda speed
        sta tick
        lda nextdir
        sta dir
        jsr move
        lda GAMEOVR
        beq main
dead:
        ldy #0
        lda #C_DEAD
        sta (ptr),y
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

; ---- input: w/a/s/d, ignore reversing ----
readkey:
        lda KEY
        ldx #0
        cmp #'w'
        beq setd
        inx
        cmp #'d'
        beq setd
        inx
        cmp #'s'
        beq setd
        inx
        cmp #'a'
        beq setd
        rts
setd:   txa
        eor #2
        cmp dir
        beq :+
        stx nextdir
:       rts

; ---- advance snake one cell ----
move:
        ldx dir
        lda hx
        clc
        adc dx,x
        sta hx
        lda hy
        clc
        adc dy,x
        sta hy
        ; redraw old head as body
        ldy #0
        lda #C_SNAKE
        sta (ptr),y
        jsr headaddr
        lda (ptr),y
        beq empty
        cmp #C_APPLE
        beq eat
        lda #1              ; wall or self
        sta GAMEOVR
        rts
eat:
        inc SCORELO
        bne :+
        inc SCOREHI
:       lda grow
        clc
        adc #3
        sta grow
        inc eaten
        lda eaten
        and #3
        bne :+
        lda speed
        cmp #2
        beq :+
        dec speed
:       jsr pushhead
        jsr apple
        rts
empty:
        jsr pushhead
        lda grow
        beq erase
        dec grow
        rts
erase:
        ldx taili
        lda BODYLO,x
        sta ptr
        lda BODYHI,x
        sta ptr+1
        lda #0
        sta (ptr),y
        inc taili
        ldx headi
        dex
        lda BODYLO,x
        sta ptr
        lda BODYHI,x
        sta ptr+1
        rts

; draw head at ptr and append to ring buffer
pushhead:
        ldy #0
        lda #C_HEAD
        sta (ptr),y
        ldx headi
        lda ptr
        sta BODYLO,x
        lda ptr+1
        sta BODYHI,x
        inc headi
        rts

; ptr = SCREEN + hy*32 + hx
headaddr:
        lda hy
        lsr
        lsr
        lsr
        clc
        adc #>SCREEN
        sta ptr+1
        lda hy
        asl
        asl
        asl
        asl
        asl
        ora hx
        sta ptr
        rts

; place an apple on an empty cell
apple:
        jsr rand
        and #31
        sta tmp
        jsr rand
        and #31
        lsr
        lsr
        lsr
        clc
        adc #>SCREEN
        sta ptr+1
        lda rng
        and #$E0
        ora tmp
        sta ptr
        ldy #0
        lda (ptr),y
        bne apple
        lda #C_APPLE
        sta (ptr),y
        jsr headaddr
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
        sta ptr
        lda #>SCREEN
        sta ptr+1
        ldx #4
        ldy #0
        tya
:       sta (ptr),y
        iny
        bne :-
        inc ptr+1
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
        lda #<SCREEN
        sta ptr
        lda #>SCREEN
        sta ptr+1
        ldx #32
        ldy #0
wl:     lda #C_WALL
        sta (ptr),y
        ldy #31
        sta (ptr),y
        ldy #0
        lda ptr
        clc
        adc #32
        sta ptr
        bcc :+
        inc ptr+1
:       dex
        bne wl
        rts

dx:     .byte 0, 1, 0, $FF
dy:     .byte $FF, 0, 1, 0


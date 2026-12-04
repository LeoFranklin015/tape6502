; Gate Stack for the Tape6502 console: falling blocks. A/D move, W rotates, S drops one row, Space hard-drops (and restarts).
.include "console.inc"

C_WALL = 11
WL     = 10             ; well walls; the well is x 11..20, rows 0..30
WR     = 21

px      = $10           ; current piece: position, rotation, type, colour
py      = $11
pr      = $12
pt      = $13
col     = $14
tx      = $15           ; candidate piece for calc/fits/paint
ty      = $16
tr      = $17
tt      = $18
nx      = $19           ; requested move
ny      = $1A
nr      = $1B
rng     = $1C           ; 2 bytes
lastfr  = $1E
lastpr  = $1F
tick    = $20
speed   = $21
lines   = $22
ptr     = $23           ; 2 bytes
src     = $25           ; 2 bytes
dst     = $27           ; 2 bytes
row     = $29
cnt     = $2A
tmp     = $2B
nxt     = $2C
full    = $2D
li      = $2E
pcol    = $2F
cx      = $30           ; 4 bytes
cy      = $34           ; 4 bytes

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
        sta lines
        lda #18
        sta speed
        sta tick
        lda PRESSES
        sta lastpr
        jsr pick
        sta nxt
        jsr spawn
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
        jsr fall
        lda GAMEOVR
        beq main
dead:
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

input:
        lda PRESSES
        cmp lastpr
        beq @done
        sta lastpr
        jsr pn
        lda KEY
        cmp #'a'
        bne :+
        dec nx
        jmp try
:       cmp #'d'
        bne :+
        inc nx
        jmp try
:       cmp #'w'
        bne :+
        lda nr
        clc
        adc #1
        and #3
        sta nr
        jmp try
:       cmp #'s'
        bne :+
        jmp fall
:       cmp #' '
        bne @done
        jsr p2t                 ; hard drop: lift the piece, slide the outline down, paint once
        jsr calc
        lda #0
        jsr paint
@hd:    inc ty
        jsr calc
        jsr fits
        bcc @hd
        dec ty
        lda ty
        sta py
        jsr calc
        lda col
        jsr paint
        jmp lock
@done:  rts

fall:
        jsr pn
        inc ny
        jsr try
        bcs lock
        rts

; the piece is already painted where it landed: clear full rows, score, next piece
lock:
        lda #0
        sta full
        lda #30
        sta row
@chk:   lda row
        jsr rowaddr
        sta ptr
        stx ptr+1
        ldy #WL+1
@c:     lda (ptr),y
        beq @next
        iny
        cpy #WR
        bne @c
        inc full
        jsr shift
        jmp @chk
@next:  dec row
        bne @chk
        ldx full                ; score: 1 per piece plus 10/30/50/80 per 1-4 rows at once
        lda POINTS,x
        sec
        adc SCORELO
        sta SCORELO
        bcc :+
        inc SCOREHI
:       lda full
        clc
        adc lines
        bcc :+
        lda #255
:       sta lines
        lsr                     ; speed = max(3, 18 - lines/4) frames per row
        lsr
        sta tmp
        lda #18
        sec
        sbc tmp
        bcc @min
        cmp #3
        bcs :+
@min:   lda #3
:       sta speed
        ; fall through
spawn:
        lda nxt
        sta pt
        tax
        lda COLORS,x
        sta col
        jsr pick
        sta nxt
        jsr preview
        lda #14
        sta px
        lda #0
        sta py
        sta pr
        jsr p2t
        jsr calc
        jsr fits
        bcc :+
        lda #1
        sta GAMEOVR
:       lda col
        jmp paint

; next-piece preview at x 24..27, rows 2..5
preview:
        lda #2
        sta row
@r:     lda row
        jsr rowaddr
        sta ptr
        stx ptr+1
        ldy #24
        lda #0
@c:     sta (ptr),y
        iny
        cpy #28
        bne @c
        inc row
        lda row
        cmp #6
        bne @r
        lda #24
        sta tx
        lda #2
        sta ty
        lda #0
        sta tr
        lda nxt
        sta tt
        jsr calc
        ldx nxt
        lda COLORS,x
        jmp paint

; move the current piece to (nx, ny, nr) if it fits. C=0 moved, C=1 blocked
try:
        jsr p2t
        jsr calc
        lda #0
        jsr paint
        lda nx
        sta tx
        lda ny
        sta ty
        lda nr
        sta tr
        jsr calc
        jsr fits
        bcs @fail
        lda tx
        sta px
        lda ty
        sta py
        lda tr
        sta pr
        lda col
        jsr paint
        clc
        rts
@fail:  jsr p2t
        jsr calc
        lda col
        jsr paint
        sec
        rts

pn:     lda px
        sta nx
        lda py
        sta ny
        lda pr
        sta nr
        rts
p2t:    lda px
        sta tx
        lda py
        sta ty
        lda pr
        sta tr
        lda pt
        sta tt
        rts

; cx/cy = the four cells of piece tt, rotation tr, at (tx, ty)
calc:
        lda tt
        asl
        asl
        asl
        asl
        sta tmp
        lda tr
        asl
        asl
        clc
        adc tmp
        tax
        ldy #0
@l:     lda SHAPES,x
        and #3
        clc
        adc tx
        sta cx,y
        lda SHAPES,x
        lsr
        lsr
        clc
        adc ty
        sta cy,y
        inx
        iny
        cpy #4
        bne @l
        rts

; Y = cell index -> ptr = its row, Y = its column
cellptr:
        lda cy,y
        pha
        lda cx,y
        sta tmp
        pla
        jsr rowaddr
        sta ptr
        stx ptr+1
        ldy tmp
        rts

paint:  sta pcol
        lda #0
        sta li
@l:     ldy li
        jsr cellptr
        lda pcol
        sta (ptr),y
        inc li
        lda li
        cmp #4
        bne @l
        rts

; C=0 if all four cells are empty
fits:   lda #0
        sta li
@l:     ldy li
        jsr cellptr
        lda (ptr),y
        bne @no
        inc li
        lda li
        cmp #4
        bne @l
        clc
        rts
@no:    sec
        rts

; drop every well row above `row` by one
shift:
        lda row
        sta cnt
@r:     lda cnt
        jsr rowaddr
        sta dst
        stx dst+1
        lda cnt
        sec
        sbc #1
        jsr rowaddr
        sta src
        stx src+1
        ldy #WL+1
@c:     lda (src),y
        sta (dst),y
        iny
        cpy #WR
        bne @c
        dec cnt
        bne @r
        ldy #WL+1
        lda #0
@z:     sta SCREEN,y
        iny
        cpy #WR
        bne @z
        rts

pick:   jsr rand
        and #7
        cmp #7
        beq pick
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
        lda #0
        sta row
@r:     lda row
        jsr rowaddr
        sta ptr
        stx ptr+1
        lda #C_WALL
        ldy #WL
        sta (ptr),y
        ldy #WR
        sta (ptr),y
        inc row
        lda row
        cmp #32
        bne @r
        lda #C_WALL             ; ptr is row 31: the floor
        ldy #WL
@f:     sta (ptr),y
        iny
        cpy #WR+1
        bne @f
        rts

POINTS: .byte 0, 10, 30, 50, 80        ; plus 1 (carry) per piece
COLORS: .byte 3, 7, 4, 5, 2, 14, 8
; I O T S Z J L, four rotations of four cells each, cell = dy*4 + dx in a 4x4 box
SHAPES:
        .byte 4,5,6,7,   2,6,10,14, 8,9,10,11, 1,5,9,13
        .byte 1,2,5,6,   1,2,5,6,   1,2,5,6,   1,2,5,6
        .byte 1,4,5,6,   1,5,6,9,   4,5,6,9,   1,4,5,9
        .byte 1,2,4,5,   1,5,6,10,  5,6,8,9,   0,4,5,9
        .byte 0,1,5,6,   2,5,6,9,   4,5,9,10,  1,4,5,8
        .byte 0,4,5,6,   1,2,5,9,   4,5,6,10,  1,5,8,9
        .byte 2,4,5,6,   1,5,9,10,  4,5,6,8,   0,1,5,9

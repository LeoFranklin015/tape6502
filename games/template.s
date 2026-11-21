; Gem Dash: the Tape6502 starter cartridge. Copy this file to make your own game.
; Move with W/A/S/D (or the arrows / D-pad); each press is one step. Grab yellow gems before the green timer
; bar at the top runs out. Space restarts. Every gem is 1 point, and the score at $F8/$F9 is what tournaments verify.
.include "console.inc"

PX      = $10           ; player position
PY      = $11
GX      = $12           ; gem position
GY      = $13
RNG     = $14           ; 2 bytes, random number state
LASTPR  = $16           ; key press counter we have already handled
LASTFR  = $17           ; frame counter at the last timer tick
TIME    = $18           ; timer, 255 ticks of 4 frames (about 28 seconds)
PTR     = $1A           ; 2 bytes, screen pointer for plot
TMP     = $1C

C_PLAYER = 3            ; colours 0-15 (see the palette in the docs)
C_GEM    = 7
C_TIMER  = 5

.segment "CODE"
reset:  sei
        cld
        ldx #$FF
        txs
        lda SEED                ; the console (or the tournament contract) picks the seed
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
        lda #16
        sta PX
        sta PY
        lda #255
        sta TIME
        lda PRESSES
        sta LASTPR
        lda FRAME
        sta LASTFR
        jsr newgem
        lda #C_PLAYER
        jsr plotp

loop:   lda GAMEOVR
        bne over
        lda PRESSES             ; a new key press?
        cmp LASTPR
        beq @tick
        sta LASTPR
        jsr move
@tick:  lda FRAME               ; FRAME counts up about 36 times a second
        sec
        sbc LASTFR
        cmp #4
        bcc loop
        lda FRAME
        sta LASTFR
        dec TIME
        jsr bar
        lda TIME
        bne loop
        lda #1                  ; time is up: game over
        sta GAMEOVR
        jmp loop

over:   lda PRESSES             ; wait for Space to play again
        cmp LASTPR
        beq over
        sta LASTPR
        lda KEY
        cmp #' '
        bne over
        jmp newgame

; one step in the direction of the last key, then check for a gem
move:   lda #0
        jsr plotp               ; erase the player
        lda KEY
        cmp #'w'
        bne :+
        lda PY
        cmp #3
        bcc @draw
        dec PY
:       cmp #'s'
        bne :+
        lda PY
        cmp #31
        bcs @draw
        inc PY
:       cmp #'a'
        bne :+
        lda PX
        beq @draw
        dec PX
:       cmp #'d'
        bne @draw
        lda PX
        cmp #31
        bcs @draw
        inc PX
@draw:  lda PX
        cmp GX
        bne :+
        lda PY
        cmp GY
        bne :+
        inc SCORELO             ; got the gem
        bne @new
        inc SCOREHI
@new:   jsr newgem
:       lda #C_PLAYER
        jmp plotp

newgem: jsr rand
        and #31
        sta GX
:       jsr rand
        and #31
        cmp #2                  ; rows 0-1 are the timer bar
        bcc :-
        sta GY
        ldx GX
        ldy GY
        lda #C_GEM
        jmp plot

; timer bar on row 0: TIME/8 pixels wide
bar:    lda TIME
        lsr
        lsr
        lsr
        sta TMP
        ldx #0
@l:     lda #C_TIMER
        cpx TMP
        bcc :+
        lda #0
:       sta SCREEN,x
        inx
        cpx #32
        bne @l
        rts

plotp:  ldx PX
        ldy PY
; A = colour, X = column, Y = row (0-31). Screen byte = $0200 + row * 32 + column
plot:   pha
        tya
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
        stx TMP
        ora TMP
        sta PTR
        pla
        ldy #0
        sta (PTR),y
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

; 16-bit Galois LFSR; returns a random byte in A
rand:   lsr RNG+1
        ror RNG
        bcc :+
        lda RNG+1
        eor #$B4
        sta RNG+1
:       lda RNG
        rts

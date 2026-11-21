#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tape_step.h"
// inputs: reset DI0..7 IRQ NMI RDY ; outputs: AB0..15 DO0..7 WE  (last NOUT signals)
static uint8_t mem[65536], r[NSIG], st[NSTATE];
int main(int argc,char**argv){
  FILE*f=fopen(argv[1],"rb"); fread(mem,1,65536,f); fclose(f);
  uint16_t succ=strtol(argv[2],0,16); mem[0xfffc]=0x00; mem[0xfffd]=0x04;
  long maxc=argc>3?atol(argv[3]):200000000L; uint8_t di=0; uint16_t hist[64]; int hp=0;
  for(long cyc=0;cyc<maxc;cyc++){
    int reset=cyc<4; r[2]=reset; for(int k=0;k<8;k++) r[3+k]=(di>>k)&1; r[11]=0; r[12]=0; r[13]=1;
    tape_step(r,st);
    uint8_t *o=r+NSIG-NOUT; uint16_t ab=0; uint8_t dout=0; for(int k=0;k<16;k++) ab|=o[k]<<k; for(int k=0;k<8;k++) dout|=o[16+k]<<k; int we=o[24];
    uint8_t rd=mem[ab]; if(we&&!reset) mem[ab]=dout; di=rd;
    hist[hp++&63]=ab;
    if(cyc>1000 && (cyc&4095)==0){ int same=1; for(int k=0;k<64;k++){ uint16_t a=hist[k]; if(a<ab-4||a>ab+4) {same=0;break;} }
      if(same){ uint16_t lo=0xffff; for(int k=0;k<64;k++) if(hist[k]<lo) lo=hist[k];
        printf("%s trap at ~%04x after %ld cycles (test_case=%02x)\n", (lo<=succ&&succ<=lo+3)?"PASS":"FAIL", lo, cyc, mem[0x200]); return lo<=succ&&succ<=lo+3?0:1; } }
    if((cyc%10000000)==0 && cyc) { fprintf(stderr,"%ld cycles, ab=%04x test=%02x\n",cyc,ab,mem[0x200]); }
  }
  printf("TIMEOUT\n"); return 2;
}

// Native reference runner for Tape6502 cartridges on the gate-level netlist.
// usage: run_cart cart.bin seedhex maxcycles [events: cycle:key ...]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../build/tape_step.h"
static uint8_t mem[65536], r[NSIG], st[NSTATE];
int main(int argc,char**argv){
  FILE*f=fopen(argv[1],"rb"); if(!f) return 1; size_t n=fread(mem+0x0900,1,0xF600,f); fclose(f); (void)n;
  mem[0xfffc]=0x00; mem[0xfffd]=0x09;
  uint32_t seed=strtoul(argv[2],0,16); for(int k=0;k<4;k++) mem[0xF0+k]=seed>>(8*k);
  long maxc=atol(argv[3]); int ne=argc-4; long ec[256]; int ek[256];
  for(int i=0;i<ne;i++){ char*c=strchr(argv[4+i],':'); ec[i]=atol(argv[4+i]); ek[i]=strtol(c+1,0,16);} 
  uint8_t di=0; int key=0, ei=0, presses=0;
  for(long cyc=0;cyc<maxc;cyc++){
    while(ei<ne && ec[ei]<=cyc) { key=ek[ei++]; presses=(presses+1)&255; }
    int reset=cyc<4; r[2]=reset; for(int k=0;k<8;k++) r[3+k]=(di>>k)&1; r[11]=0; r[12]=0; r[13]=1;
    tape_step(r,st);
    uint8_t *o=r+NSIG-NOUT; uint16_t ab=0; uint8_t dout=0; for(int k=0;k<16;k++) ab|=o[k]<<k; for(int k=0;k<8;k++) dout|=o[16+k]<<k; int we=o[24];
    uint8_t rd = ab==0xFD ? (uint8_t)(cyc>>12) : ab==0xFF ? (uint8_t)key : ab==0xFE ? (uint8_t)presses : mem[ab];
    if(we&&!reset) mem[ab]=dout; di=rd;
  }
  const char*pal=" .r.%G..`..#.@..";
  for(int y=0;y<32;y++){ for(int x=0;x<32;x++) putchar(pal[mem[0x200+y*32+x]&15]); putchar('\n'); }
  for(int i=0;i<16;i++) printf("%02x", mem[0x600+i]); putchar('\n');
  printf("score=%d gameover=%d\n", mem[0xF8]|mem[0xF9]<<8, mem[0xFA]);
  return 0;
}

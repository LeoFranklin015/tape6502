// Small two-pass 6502 assembler for Tape6502 cartridges, compatible with the ca65 subset the games use:
// labels, cheap locals (@x), anonymous labels (: with :+ / :-), NAME = expr, .byte/.word/.res/.include/.segment,
// expressions with + - * / & | ^ << >> and unary < > - ~. Output loads at $0900 (the cartridge entry point).
const ORIGIN = 0x0900;
type Mode = 'imm' | 'zp' | 'zpx' | 'zpy' | 'abs' | 'absx' | 'absy' | 'ind' | 'indx' | 'indy' | 'imp' | 'acc' | 'rel';
type Opcodes = Partial<Record<Mode, number>>;
const MODES: Mode[] = ['imm', 'zp', 'zpx', 'zpy', 'abs', 'absx', 'absy', 'ind', 'indx', 'indy', 'imp', 'acc', 'rel'];
const T: Record<string, Opcodes> = {};
const def = (m: string, s: string) => { const t: Opcodes = (T[m] = {}); s.split(' ').forEach((v, i) => { if (v !== '--') t[MODES[i]] = parseInt(v, 16); }); };
//                 imm zp zpx zpy abs absx absy ind indx indy imp acc rel
for (const [m, s] of Object.entries({
  adc: '69 65 75 -- 6D 7D 79 -- 61 71 -- -- --', and: '29 25 35 -- 2D 3D 39 -- 21 31 -- -- --',
  asl: '-- 06 16 -- 0E 1E -- -- -- -- 0A 0A --', bit: '-- 24 -- -- 2C -- -- -- -- -- -- -- --',
  cmp: 'C9 C5 D5 -- CD DD D9 -- C1 D1 -- -- --', cpx: 'E0 E4 -- -- EC -- -- -- -- -- -- -- --',
  cpy: 'C0 C4 -- -- CC -- -- -- -- -- -- -- --', dec: '-- C6 D6 -- CE DE -- -- -- -- -- -- --',
  eor: '49 45 55 -- 4D 5D 59 -- 41 51 -- -- --', inc: '-- E6 F6 -- EE FE -- -- -- -- -- -- --',
  jmp: '-- -- -- -- 4C -- -- 6C -- -- -- -- --', jsr: '-- -- -- -- 20 -- -- -- -- -- -- -- --',
  lda: 'A9 A5 B5 -- AD BD B9 -- A1 B1 -- -- --', ldx: 'A2 A6 -- B6 AE -- BE -- -- -- -- -- --',
  ldy: 'A0 A4 B4 -- AC BC -- -- -- -- -- -- --', lsr: '-- 46 56 -- 4E 5E -- -- -- -- 4A 4A --',
  ora: '09 05 15 -- 0D 1D 19 -- 01 11 -- -- --', rol: '-- 26 36 -- 2E 3E -- -- -- -- 2A 2A --',
  ror: '-- 66 76 -- 6E 7E -- -- -- -- 6A 6A --', sbc: 'E9 E5 F5 -- ED FD F9 -- E1 F1 -- -- --',
  sta: '-- 85 95 -- 8D 9D 99 -- 81 91 -- -- --', stx: '-- 86 -- 96 8E -- -- -- -- -- -- -- --',
  sty: '-- 84 94 -- 8C -- -- -- -- -- -- -- --',
})) def(m, s);
for (const [m, o] of Object.entries({ bcc: 0x90, bcs: 0xb0, beq: 0xf0, bmi: 0x30, bne: 0xd0, bpl: 0x10, bvc: 0x50, bvs: 0x70 })) T[m] = { rel: o };
for (const [m, o] of Object.entries({ brk: 0, clc: 0x18, cld: 0xd8, cli: 0x58, clv: 0xb8, dex: 0xca, dey: 0x88, inx: 0xe8, iny: 0xc8, nop: 0xea,
  pha: 0x48, php: 0x08, pla: 0x68, plp: 0x28, rti: 0x40, rts: 0x60, sec: 0x38, sed: 0xf8, sei: 0x78, tax: 0xaa, tay: 0xa8, tsx: 0xba, txa: 0x8a, txs: 0x9a, tya: 0x98 })) T[m] = { imp: o };
const SIZE: Record<Mode, number> = { imm: 2, zp: 2, zpx: 2, zpy: 2, abs: 3, absx: 3, absy: 3, ind: 3, indx: 2, indy: 2, imp: 1, acc: 1, rel: 2 };

class AsmError extends Error {}
const fail = (msg: string): never => { throw new AsmError(msg); };

function stripComment(s: string): string {
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; } else if (c === '"' || (c === "'" && s[i + 2] === "'")) { if (c === "'") i += 2; else q = c; } else if (c === ';') return s.slice(0, i);
  }
  return s;
}

function splitArgs(s: string): string[] {
  const out: string[] = []; let cur = '', depth = 0, q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"') { q = c; cur += c; continue; }
    if (c === "'" && s[i + 2] === "'") { cur += s.slice(i, i + 3); i += 2; continue; }
    if (c === '(') depth++; if (c === ')') depth--;
    if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// expression evaluator; ctx.sym(name) returns a number or undefined (unknown yet)
interface Token { n?: number; anon?: string; id?: string; op?: string }
interface EvalContext { pc: number; sym: (name: string) => number | undefined; anon: (a: string) => number | undefined }

function evaluate(src: string, ctx: EvalContext): { v: number; unknown: boolean } {
  const toks: Token[] = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    let m: RegExpMatchArray | null;
    const rest = src.slice(i);
    if ((m = rest.match(/^\$[0-9a-fA-F]+/))) { toks.push({ n: parseInt(m[0].slice(1), 16) }); i += m[0].length; continue; }
    if ((m = rest.match(/^%[01]+/))) { toks.push({ n: parseInt(m[0].slice(1), 2) }); i += m[0].length; continue; }
    if ((m = rest.match(/^[0-9]+/))) { toks.push({ n: parseInt(m[0], 10) }); i += m[0].length; continue; }
    if ((m = rest.match(/^'(.)'/))) { toks.push({ n: m[1].charCodeAt(0) }); i += 3; continue; }
    if ((m = rest.match(/^:[+-]+/))) { toks.push({ anon: m[0] }); i += m[0].length; continue; }
    if ((m = rest.match(/^@?[A-Za-z_][A-Za-z0-9_]*/))) { toks.push({ id: m[0] }); i += m[0].length; continue; }
    if ((m = rest.match(/^(<<|>>|[-+*/&|^~<>()])/))) { toks.push({ op: m[0] }); i += m[0].length; continue; }
    fail(`bad character '${c}' in expression`);
  }
  let p = 0, unknown = false;
  const peek = (): Token | undefined => toks[p], take = (): Token | undefined => toks[p++];
  const atom = (): number => {
    const t = take();
    if (!t) return fail('expression ends early');
    if (t.op === '(') { const v = add(); if (take()?.op !== ')') fail('missing )'); return v; }
    if (t.op === '-') return -atom();
    if (t.op === '~') return ~atom();
    if (t.op === '<') return atom() & 0xff;
    if (t.op === '>') return (atom() >> 8) & 0xff;
    if (t.op === '*') return ctx.pc;
    if (t.n !== undefined) return t.n;
    if (t.anon) { const v = ctx.anon(t.anon); if (v === undefined) { unknown = true; return 0; } return v; }
    if (t.id) { const v = ctx.sym(t.id); if (v === undefined) { unknown = true; return 0; } return v; }
    return fail(`unexpected '${t.op}'`);
  };
  const mul = (): number => { let v = atom(); while (['*', '/', '&', '<<', '>>'].includes(peek()?.op ?? '')) { const o = take()!.op, r = atom(); v = o === '*' ? v * r : o === '/' ? (r ? Math.trunc(v / r) : 0) : o === '&' ? v & r : o === '<<' ? v << r : v >> r; } return v; };
  const add = (): number => { let v = mul(); while (['+', '-', '|', '^'].includes(peek()?.op ?? '')) { const o = take()!.op, r = mul(); v = o === '+' ? v + r : o === '-' ? v - r : o === '|' ? v | r : v ^ r; } return v; };
  const v = add();
  if (p < toks.length) fail(`unexpected '${toks[p].op || toks[p].id || toks[p].n}'`);
  return { v, unknown };
}

function parseOperand(mn: string, s: string): { mode: string; expr?: string } {
  if (!s) return { mode: 'imp' };
  if (/^a$/i.test(s)) return { mode: 'acc' };
  if (s[0] === '#') return { mode: 'imm', expr: s.slice(1) };
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^\((.*),\s*x\s*\)$/i))) return { mode: 'indx', expr: m[1] };
  if ((m = s.match(/^\((.*)\)\s*,\s*y$/i))) return { mode: 'indy', expr: m[1] };
  if (mn === 'jmp' && (m = s.match(/^\((.*)\)$/))) return { mode: 'ind', expr: m[1] };
  if ((m = s.match(/^(.*),\s*([xy])$/i))) return { mode: 'idx' + m[2].toLowerCase(), expr: m[1] };
  return { mode: 'addr', expr: s };
}

export interface AsmMessage { file: string; line: number; msg: string }
export interface AsmResult { bytes: Uint8Array; errors: AsmMessage[]; symbols: Record<string, number> }
interface SourceLine { text: string; file: string; line: number; err?: string }
interface Stmt {
  L: SourceLine; labels: { name: string; scope: string }[]; anonDef: boolean; scope?: string;
  kind?: 'const' | 'dir' | 'op' | 'none'; name?: string; expr?: string; dir?: string; args?: string; mn?: string; operand?: string; mode?: string;
}

export function assemble(source: string, { include = () => null, file = 'main.s' }: { include?: (name: string) => string | null | undefined; file?: string } = {}): AsmResult {
  // expand includes into a flat list of { text, file, line }
  const lines: SourceLine[] = [];
  const load = (text: string, name: string, depth: number) => {
    text.split(/\r?\n/).forEach((t, n) => {
      const inc = stripComment(t).trim().match(/^\.include\s+"([^"]+)"/i);
      if (inc) {
        if (depth > 8) fail('includes nested too deep');
        const body = include(inc[1]);
        if (body == null) lines.push({ text: '', file: name, line: n + 1, err: `cannot find include "${inc[1]}"` });
        else load(body, inc[1], depth + 1);
      } else lines.push({ text: stripComment(t), file: name, line: n + 1 });
    });
  };
  load(source, file, 0);

  const errors: AsmMessage[] = [];
  const syms = new Map<string, { v: number; pass1: boolean }>(), anons: number[] = [];
  const stmts: Stmt[] = [];
  // parse once
  let scope = '';
  for (const L of lines) {
    if (L.err) { errors.push({ file: L.file, line: L.line, msg: L.err }); continue; }
    let s = L.text.trim();
    const st: Stmt = { L, labels: [], anonDef: false };
    let m: RegExpMatchArray | null;
    while ((m = s.match(/^(@?[A-Za-z_][A-Za-z0-9_]*|):(?![+-])/))) {
      if (m[1] === '') st.anonDef = true;
      else if (m[1][0] === '@') st.labels.push({ name: m[1], scope }); else { scope = m[1]; st.labels.push({ name: m[1], scope: '' }); }
      s = s.slice(m[0].length).trim();
    }
    st.scope = scope;
    if ((m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(=|:=)\s*(.+)$/))) { st.kind = 'const'; st.name = m[1]; st.expr = m[3]; }
    else if ((m = s.match(/^\.([a-z]+)\s*(.*)$/i))) { st.kind = 'dir'; st.dir = m[1].toLowerCase(); st.args = m[2]; }
    else if ((m = s.match(/^([A-Za-z]{3})\b\s*(.*)$/))) {
      st.kind = 'op'; st.mn = m[1].toLowerCase(); st.operand = m[2].trim();
      if (!T[st.mn]) { errors.push({ file: L.file, line: L.line, msg: `unknown instruction '${m[1]}'` }); st.kind = 'none'; }
    } else if (s) { errors.push({ file: L.file, line: L.line, msg: `cannot parse '${s}'` }); st.kind = 'none'; }
    else st.kind = 'none';
    stmts.push(st);
  }

  const key = (name: string, scope: string) => (name[0] === '@' ? scope + name : name);
  const run = (final: boolean): number[] => {
    let pc = ORIGIN, anonCount = 0;
    const out: number[] = [];
    for (const st of stmts) {
      const where = { file: st.L.file, line: st.L.line };
      try {
        for (const l of st.labels) {
          const k = key(l.name, l.scope || st.scope!);
          if (!final && syms.get(k)?.pass1) fail(`'${l.name}' defined twice`);
          syms.set(k, { v: pc, pass1: true });
        }
        if (st.anonDef) { if (!final) anons.push(pc); anonCount++; }
        const ctx: EvalContext = {
          pc,
          sym: (n) => syms.get(key(n, st.scope!))?.v,
          anon: (a) => { const n = a.length - 1; return a[1] === '+' ? anons[anonCount + n - 1] : anons[anonCount - n]; },
        };
        const ev = (e: string, what = 'value') => { const r = evaluate(e, ctx); if (final && r.unknown) fail(`unknown symbol in ${what} '${e}'`); return r; };
        if (st.kind === 'const') {
          const r = evaluate(st.expr!, ctx);
          if (!r.unknown) syms.set(st.name!, { v: r.v, pass1: true });
          else if (final) fail(`unknown symbol in '${st.expr}'`);
        } else if (st.kind === 'dir') {
          if (st.dir === 'byte' || st.dir === 'byt' || st.dir === 'word' || st.dir === 'addr') {
            const w = st.dir === 'word' || st.dir === 'addr';
            for (const a of splitArgs(st.args!)) {
              if (a[0] === '"') { for (const ch of a.slice(1, -1)) out.push(ch.charCodeAt(0)); pc += a.length - 2; continue; }
              const { v } = ev(a);
              if (final && !w && (v < -128 || v > 255)) fail(`byte value ${v} out of range`);
              if (w) out.push(v & 0xff, (v >> 8) & 0xff); else out.push(v & 0xff);
              pc += w ? 2 : 1;
            }
          } else if (st.dir === 'res') {
            const [n, f = '0'] = splitArgs(st.args!); const c = ev(n).v, fill = ev(f).v & 0xff;
            for (let i = 0; i < c; i++) out.push(fill); pc += c;
          } else if (!['segment', 'setcpu', 'p02', 'export', 'import'].includes(st.dir!)) fail(`unsupported directive .${st.dir}`);
        } else if (st.kind === 'op') {
          const mn = st.mn!, t = T[mn];
          const op = parseOperand(mn, st.operand!);
          let mode = op.mode;
          const expr = op.expr ?? '';
          if (t.rel !== undefined) {
            if (mode !== 'addr') fail(`${st.mn} needs a label`);
            const { v } = ev(expr), d = v - (pc + 2);
            if (final && (d < -128 || d > 127)) fail(`branch out of range (${d} bytes); use a jmp`);
            out.push(t.rel, d & 0xff); pc += 2; continue;
          }
          if (mode === 'imp' && !t.imp && t.acc !== undefined) mode = 'acc';
          if (mode === 'addr' || mode === 'idxx' || mode === 'idxy') {
            if (!final) {
              const r = evaluate(expr, ctx), zp = !r.unknown && r.v >= 0 && r.v < 256;
              const sfx = mode === 'addr' ? '' : mode.slice(3);
              st.mode = zp && t[('zp' + sfx) as Mode] !== undefined ? 'zp' + sfx : 'abs' + sfx;
              if (t[st.mode as Mode] === undefined) fail(`${st.mn} has no ${mode === 'addr' ? 'absolute' : 'indexed ,' + sfx} mode`);
            }
            mode = st.mode!;
          }
          const code = t[mode as Mode];
          if (code === undefined) fail(`${st.mn} does not support this addressing mode`);
          const size = SIZE[mode as Mode];
          let v = 0;
          if (size > 1) {
            v = ev(expr).v;
            if (final && size === 2 && (v < -128 || v > 255)) fail(`operand ${v} does not fit in a byte`);
          }
          out.push(code!); if (size > 1) out.push(v & 0xff); if (size > 2) out.push((v >> 8) & 0xff);
          pc += size;
        }
      } catch (e) {
        if (!(e instanceof AsmError)) throw e;
        if (final || !/unknown symbol/.test(e.message)) errors.push({ ...where, msg: e.message });
      }
    }
    return out;
  };
  run(false);
  const firstErrors = errors.length;
  const bytes = run(true);
  const uniq = [...new Map(errors.map((e) => [`${e.file}:${e.line}:${e.msg}`, e])).values()];
  if (firstErrors && uniq.length === 0) uniq.push(...errors);
  if (bytes.length > 0xf600 - 0x100) uniq.push({ file, line: 0, msg: 'cartridge too large' });
  return { bytes: new Uint8Array(bytes), errors: uniq, symbols: Object.fromEntries([...syms].map(([k, v]) => [k, v.v])) };
}

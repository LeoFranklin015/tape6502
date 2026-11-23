// Bundle tools/mcp.mjs into one dependency-free file for download from the Studio: web/assets/devkit/tape6502-mcp.mjs
import { execFileSync } from 'child_process';
const [cmd, ...pre] = process.env.ESBUILD ? [process.env.ESBUILD] : ['npx', '--yes', 'esbuild@0.24.0'];
execFileSync(cmd, [...pre, 'tools/mcp.mjs', '--bundle', '--platform=node', '--format=esm', '--target=node18',
  '--loader:.inc=text', '--loader:.md=text', '--loader:.s=text',
  '--banner:js=#!/usr/bin/env node\n// Tape6502 MCP server. Run: node tape6502-mcp.mjs (stdio). Source: tools/mcp.mjs',
  '--outfile=web/assets/devkit/tape6502-mcp.mjs'], { stdio: 'inherit' });

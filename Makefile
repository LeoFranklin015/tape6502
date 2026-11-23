# Requires: yowasp-yosys (pip), cc65 (ca65/ld65), gcc, node
YOSYS ?= yowasp-yosys
FORGE ?= $(shell command -v forge || echo $(HOME)/.foundry/bin/forge)

CARTS = games/build/snake.bin games/build/rain.bin games/build/stack.bin games/build/fight.bin games/build/template.bin games/build/breaker.bin games/build/invaders.bin games/build/maze.bin games/build/volley.bin games/build/tanks.bin games/build/four.bin games/build/reversi.bin games/build/climber.bin

all: netlist/cpu.tape.json $(CARTS) web-assets web/assets/devkit/tape6502-mcp.mjs

build/cpu.blif: hw/synth.ys hw/verilog-6502/cpu.v hw/verilog-6502/ALU.v
	mkdir -p build && $(YOSYS) -q -l build/synth.log hw/synth.ys

netlist/cpu.tape.json: build/cpu.blif tools/blif2tape.mjs
	node --stack-size=65500 tools/blif2tape.mjs build/cpu.blif $@

build/tape_step.h: netlist/cpu.tape.json tools/tape2c.mjs
	mkdir -p build && node tools/tape2c.mjs $< $@

games/build/%.bin: games/%.s games/console.inc games/console.cfg
	mkdir -p games/build && ca65 $< -o games/build/$*.o && ld65 -C games/console.cfg games/build/$*.o -o $@

web-assets: netlist/cpu.tape.json $(CARTS)
	mkdir -p web/assets/games && cp netlist/cpu.tape.json $(CARTS) web/assets/ && cp games/template.s games/console.inc web/assets/games/
	cd contracts && $(FORGE) build >/dev/null && node -e "for(const n of ['Tape6502Arcade','Tape6502Cartridges'])require('fs').writeFileSync('../web/assets/'+(n==='Tape6502Arcade'?'arcade':'store')+'.abi.json',JSON.stringify(require('./out/'+n+'.sol/'+n+'.json').abi))"

build/klaus: test/klaus.c build/tape_step.h
	gcc -O1 -Ibuild -o $@ test/klaus.c

build/run_cart: test/run_cart.c build/tape_step.h
	gcc -O1 -o $@ test/run_cart.c

hw/6502_functional_test.bin:
	curl -sL -o $@ https://raw.githubusercontent.com/Klaus2m5/6502_65C02_functional_tests/master/bin_files/6502_functional_test.bin

# Full 6502 instruction test on the gate-level netlist (~96M cycles, ~2 min)
test-klaus: build/klaus hw/6502_functional_test.bin
	./build/klaus hw/6502_functional_test.bin 3469

test: build/run_cart $(CARTS)
	node test/js-vs-native.mjs
	node test/asm-vs-ca65.mjs
	node test/template-bot.mjs
	node test/new-carts-bot.mjs
	node test/two-player.mjs
	node test/board-bot.mjs
	node test/climber-bot.mjs
	node test/mcp.mjs

# Ask the taped-out circuit (web/assets/chain.json) to compute cycles and compare bit for bit
test-chain:
	RPC=$${RPC:-http://localhost:8545} node test/onchain-step.mjs

contracts/out/Tape6502Arcade.sol/Tape6502Arcade.json: contracts/src/Tape6502Arcade.sol
	cd contracts && $(FORGE) build

# Tournament + honest claim + cheating claim + disputes settled by one on-chain cycle (needs a fork with the circuit)
test-arcade: contracts/out/Tape6502Arcade.sol/Tape6502Arcade.json
	RPC=$${RPC:-http://localhost:8545} node test/arcade-e2e.mjs
	RPC=$${RPC:-http://localhost:8545} node test/store-e2e.mjs

web/assets/devkit/tape6502-mcp.mjs: tools/mcp.mjs tools/build-mcp.mjs web/assets/devkit/SKILL.md web/src/asm.js web/src/console.js web/src/tapecpu.js netlist/cpu.tape.json games/console.inc games/template.s
	node tools/build-mcp.mjs

.PHONY: all web-assets test test-klaus test-chain test-arcade

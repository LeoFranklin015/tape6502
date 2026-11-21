// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITapeCircuits {
    function step(uint256 id, bytes calldata state, bytes calldata inputs)
        external view returns (bytes memory newState, bytes memory outputs);
}

interface ICartStore {
    function romOf(uint256 id) external view returns (bytes memory);
}

/// @title Tape6502 Arcade
/// @notice Skill tournaments for games running on a 6502 taped out as a TapeOut NAND circuit.
/// Scores are optimistic: anyone can challenge a claim, the two sides bisect the game down to a single
/// clock cycle, and that cycle is executed on chain by the TapeOut circuit to decide who was right.
contract Tape6502Arcade {
    // ---- console constants (must match web/src/console.js) ----
    uint256 internal constant ST_BYTES = 18; // 143 LATCH bits
    uint256 internal constant LEAVES = 2048; // 64 KB memory as 32-byte leaves
    uint256 internal constant DEPTH = 11;
    uint16 internal constant CART = 0x0900;
    uint64 internal constant RESET_CYCLES = 4;
    uint8 internal constant FRAME_SHIFT = 12;
    uint64 public constant MAX_CYCLES = 1 << 32;
    /// Claims must arrive within cycles / CLOCK_HZ + GRACE seconds of entering, which bounds slow motion, pausing and offline search.
    /// The console plays at a fixed 150 kHz and the browser prover replays at >= 100 kHz, so an honest run needs about cycles / 60k seconds.
    uint64 public constant CLOCK_HZ = 60_000;
    uint64 public constant GRACE = 120;
    uint8 public constant MAX_TRIES = 3;
    mapping(uint256 => mapping(address => uint8)) public tries;

    ITapeCircuits public immutable circuits;
    uint256 public immutable circuitId;
    address public owner;
    uint16 public feeBps = 500;

    struct Machine {
        bytes st;
        uint8 di;
        uint64 cycle;
        uint8 key;
        uint8 presses;
        uint32 evIdx;
        bytes32 memRoot;
    }

    struct Tournament {
        address creator;
        uint64 start;
        uint64 end;
        uint64 challengeWindow;
        uint64 turnTimeout;
        uint128 bond;
        uint256 prize;
        bool finalized;
        uint256 winner; // claimId + 1
        bytes cart;
        string name;
        uint256[] claimIds;
    }

    struct Entry {
        address player;
        uint64 tid;
        uint32 seed;
        bool claimed;
        uint64 enteredAt;
    }

    enum Status { None, Pending, Disputed, Valid, Invalid }

    struct Claim {
        uint64 entryId;
        address player;
        uint32 score;
        uint64 cycles;
        uint64 claimedAt;
        Status status;
        bytes32 eventsHash;
        bytes32 initHash;
        bytes32 finalHash;
        // dispute
        address challenger;
        uint64 lo;
        uint64 hi;
        bytes32 loHash;
        bytes32 hiHash;
        bytes32 midHash;
        uint8 turn; // 0 claimant posts mid, 1 challenger picks side, 2 claimant proves the single step
        uint64 deadline;
    }

    Tournament[] internal _t;
    Entry[] public entries;
    Claim[] public claims;
    mapping(address => uint256) public credit;

    event TournamentCreated(uint256 indexed tid, address indexed creator, string name, uint64 start, uint64 end);
    event Funded(uint256 indexed tid, address indexed from, uint256 amount);
    event Entered(uint256 indexed tid, uint256 indexed entryId, address indexed player, uint32 seed);
    event Claimed(uint256 indexed tid, uint256 indexed claimId, address indexed player, uint32 score, uint64 cycles, bytes events);
    event Challenged(uint256 indexed claimId, address indexed challenger);
    event MidPosted(uint256 indexed claimId, uint64 lo, uint64 mid, uint64 hi, bytes32 midHash);
    event SidePicked(uint256 indexed claimId, bool agree, uint64 lo, uint64 hi);
    event StepExecuted(uint256 indexed claimId, uint64 cycle, bytes32 postHash, bool claimantRight);
    event DisputeResolved(uint256 indexed claimId, bool claimValid);
    event Finalized(uint256 indexed tid, uint256 winnerClaimId, address winner, uint256 payout);

    constructor(ITapeCircuits _circuits, uint256 _circuitId) {
        circuits = _circuits;
        circuitId = _circuitId;
        owner = msg.sender;
    }

    // ------------------------------------------------------------------ tournaments

    /// Which store cartridge a tournament runs (store address and cartridge id + 1; 0 = uploaded directly).
    mapping(uint256 => address) public cartStore;
    mapping(uint256 => uint256) public storeCartId;

    function createTournament(string calldata name, bytes calldata cart, uint64 start, uint64 end,
        uint64 challengeWindow, uint64 turnTimeout, uint128 bond) external payable returns (uint256 tid) {
        tid = _create(name, cart, start, end, challengeWindow, turnTimeout, bond);
    }

    /// Run a tournament on a cartridge published in a Tape6502Cartridges store.
    function createTournamentFromStore(string calldata name, ICartStore store, uint256 cartId, uint64 start, uint64 end,
        uint64 challengeWindow, uint64 turnTimeout, uint128 bond) external payable returns (uint256 tid) {
        tid = _create(name, store.romOf(cartId), start, end, challengeWindow, turnTimeout, bond);
        cartStore[tid] = address(store);
        storeCartId[tid] = cartId + 1;
    }

    function _create(string memory name, bytes memory cart, uint64 start, uint64 end,
        uint64 challengeWindow, uint64 turnTimeout, uint128 bond) internal returns (uint256 tid) {
        require(end > start && end > block.timestamp, "bad window");
        require(cart.length > 0 && cart.length <= 0xF600 - 0x100, "bad cart");
        require(challengeWindow > 0 && turnTimeout > 0, "bad timeouts");
        tid = _t.length;
        Tournament storage t = _t.push();
        (t.creator, t.start, t.end, t.challengeWindow, t.turnTimeout, t.bond, t.cart, t.name) =
            (msg.sender, start, end, challengeWindow, turnTimeout, bond, cart, name);
        t.prize = msg.value;
        emit TournamentCreated(tid, msg.sender, name, start, end);
        if (msg.value > 0) emit Funded(tid, msg.sender, msg.value);
    }

    function fund(uint256 tid) external payable {
        Tournament storage t = _t[tid];
        require(!t.finalized, "finalized");
        t.prize += msg.value;
        emit Funded(tid, msg.sender, msg.value);
    }

    /// Free entry. The seed comes from the previous block hash, so a run cannot be prepared in advance.
    function enter(uint256 tid) external returns (uint256 entryId, uint32 seed) {
        Tournament storage t = _t[tid];
        require(block.timestamp >= t.start && block.timestamp < t.end, "not open");
        require(++tries[tid][msg.sender] <= MAX_TRIES, "entry limit");
        entryId = entries.length;
        seed = uint32(uint256(keccak256(abi.encode(blockhash(block.number - 1), msg.sender, entryId))));
        entries.push(Entry(msg.sender, uint64(tid), seed, false, uint64(block.timestamp)));
        emit Entered(tid, entryId, msg.sender, seed);
    }

    // ------------------------------------------------------------------ claims

    /// @param fin final machine state; @param scoreLeaf memory bytes $E0-$FF of that state; @param proof its Merkle path
    function claim(uint256 entryId, uint32 score, bytes calldata events, Machine calldata fin,
        bytes32 scoreLeaf, bytes32[] calldata proof) external payable returns (uint256 claimId) {
        Entry storage e = entries[entryId];
        Tournament storage t = _t[e.tid];
        require(e.player == msg.sender && !e.claimed, "not your entry");
        require(block.timestamp < t.end, "closed");
        require(msg.value == t.bond, "bond");
        require(fin.cycle > 0 && fin.cycle <= MAX_CYCLES, "cycles");
        require(block.timestamp <= e.enteredAt + fin.cycle / CLOCK_HZ + GRACE, "too slow");
        require(events.length % 9 == 0 && fin.evIdx == events.length / 9, "events");
        require(_verify(fin.memRoot, 0xE0 >> 5, scoreLeaf, proof), "score proof");
        require(uint32(uint8(scoreLeaf[0x18])) | (uint32(uint8(scoreLeaf[0x19])) << 8) == score, "score");
        e.claimed = true;
        claimId = claims.length;
        Claim storage c = claims.push();
        c.entryId = uint64(entryId);
        c.player = msg.sender;
        c.score = score;
        c.cycles = fin.cycle;
        c.claimedAt = uint64(block.timestamp);
        c.status = Status.Pending;
        c.eventsHash = keccak256(events);
        c.initHash = hashMachine(initialMachine(t.cart, e.seed));
        c.finalHash = hashMachine(fin);
        t.claimIds.push(claimId);
        emit Claimed(e.tid, claimId, msg.sender, score, fin.cycle, events);
    }

    function challenge(uint256 claimId) external payable {
        Claim storage c = claims[claimId];
        Tournament storage t = _t[entries[c.entryId].tid];
        require(c.status == Status.Pending, "not pending");
        require(block.timestamp < c.claimedAt + t.challengeWindow, "window over");
        require(msg.value == t.bond, "bond");
        require(msg.sender != c.player, "self");
        c.status = Status.Disputed;
        c.challenger = msg.sender;
        (c.lo, c.hi, c.loHash, c.hiHash) = (0, c.cycles, c.initHash, c.finalHash);
        c.turn = c.hi - c.lo == 1 ? 2 : 0;
        c.deadline = uint64(block.timestamp) + t.turnTimeout;
        emit Challenged(claimId, msg.sender);
    }

    /// Claimant states the machine hash at the midpoint of the disputed range.
    function postMid(uint256 claimId, bytes32 midHash) external {
        Claim storage c = claims[claimId];
        require(c.status == Status.Disputed && c.turn == 0 && msg.sender == c.player, "not your turn");
        c.midHash = midHash;
        c.turn = 1;
        c.deadline = uint64(block.timestamp) + _t[entries[c.entryId].tid].turnTimeout;
        emit MidPosted(claimId, c.lo, (c.lo + c.hi) / 2, c.hi, midHash);
    }

    /// Challenger agrees (dispute moves to the upper half) or disagrees (lower half) with the midpoint.
    function pickSide(uint256 claimId, bool agree) external {
        Claim storage c = claims[claimId];
        require(c.status == Status.Disputed && c.turn == 1 && msg.sender == c.challenger, "not your turn");
        uint64 mid = (c.lo + c.hi) / 2;
        if (agree) (c.lo, c.loHash) = (mid, c.midHash);
        else (c.hi, c.hiHash) = (mid, c.midHash);
        c.turn = c.hi - c.lo == 1 ? 2 : 0;
        c.deadline = uint64(block.timestamp) + _t[entries[c.entryId].tid].turnTimeout;
        emit SidePicked(claimId, agree, c.lo, c.hi);
    }

    /// Executes the single disputed cycle with the TapeOut circuit. Anyone may call it.
    function proveStep(uint256 claimId, Machine calldata pre, bytes calldata events, bytes32 leaf, bytes32[] calldata proof) external {
        Claim storage c = claims[claimId];
        require(c.status == Status.Disputed && c.turn == 2, "not at one step");
        require(hashMachine(pre) == c.loHash && pre.cycle == c.lo, "pre state");
        require(keccak256(events) == c.eventsHash, "events");
        bytes32 post = hashMachine(stepMachine(pre, events, leaf, proof));
        bool claimantRight = post == c.hiHash;
        emit StepExecuted(claimId, pre.cycle, post, claimantRight);
        _resolve(claimId, claimantRight);
    }

    /// The side whose turn it is loses if it lets the deadline pass.
    function timeout(uint256 claimId) external {
        Claim storage c = claims[claimId];
        require(c.status == Status.Disputed && block.timestamp > c.deadline, "no timeout");
        _resolve(claimId, c.turn == 1);
    }

    function _resolve(uint256 claimId, bool claimValid) internal {
        Claim storage c = claims[claimId];
        uint256 bond = _t[entries[c.entryId].tid].bond;
        c.status = claimValid ? Status.Valid : Status.Invalid;
        credit[claimValid ? c.player : c.challenger] += 2 * bond;
        emit DisputeResolved(claimId, claimValid);
    }

    // ------------------------------------------------------------------ payout

    function finalize(uint256 tid) external {
        Tournament storage t = _t[tid];
        require(!t.finalized && block.timestamp >= t.end + t.challengeWindow, "too early");
        t.finalized = true;
        uint256 best; bool found;
        for (uint256 i; i < t.claimIds.length; i++) {
            Claim storage c = claims[t.claimIds[i]];
            require(c.status != Status.Disputed, "dispute open");
            if (c.status == Status.Pending) { c.status = Status.Valid; credit[c.player] += t.bond; }
            if (c.status == Status.Valid && (!found || c.score > claims[best].score)) { best = t.claimIds[i]; found = true; }
        }
        uint256 payout;
        address winner = found ? claims[best].player : t.creator;
        if (t.prize > 0) {
            uint256 fee = found ? t.prize * feeBps / 10_000 : 0;
            payout = t.prize - fee;
            credit[owner] += fee;
            credit[winner] += payout;
        }
        if (found) t.winner = best + 1;
        emit Finalized(tid, best, winner, payout);
    }

    function withdraw() external {
        uint256 a = credit[msg.sender];
        credit[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: a}("");
        require(ok, "send");
    }

    function setFee(uint16 bps) external { require(msg.sender == owner && bps <= 1000, "no"); feeBps = bps; }
    function setOwner(address o) external { require(msg.sender == owner, "no"); owner = o; }

    // ------------------------------------------------------------------ the console, on chain

    function hashMachine(Machine memory m) public pure returns (bytes32) {
        require(m.st.length == ST_BYTES, "st");
        return keccak256(abi.encodePacked(m.st, m.di, m.cycle, m.key, m.presses, m.evIdx, m.memRoot));
    }

    function initialMachine(bytes memory cart, uint32 seed) public pure returns (Machine memory m) {
        bytes memory mem = new bytes(65536);
        for (uint256 i; i < cart.length; i++) mem[CART + i] = cart[i];
        mem[0xFFFC] = bytes1(uint8(CART & 0xff));
        mem[0xFFFD] = bytes1(uint8(CART >> 8));
        for (uint256 k; k < 4; k++) mem[0xF0 + k] = bytes1(uint8(seed >> (8 * k)));
        m.st = new bytes(ST_BYTES);
        m.memRoot = memoryRoot(mem);
    }

    function memoryRoot(bytes memory mem) public pure returns (bytes32 root) {
        require(mem.length == 65536, "mem");
        bytes32[] memory level = new bytes32[](LEAVES);
        assembly ("memory-safe") {
            for { let i := 0 } lt(i, 2048) { i := add(i, 1) } {
                mstore(add(add(level, 32), mul(i, 32)), keccak256(add(add(mem, 32), mul(i, 32)), 32))
            }
        }
        for (uint256 n = LEAVES; n > 1; n >>= 1) {
            for (uint256 i; i < n / 2; i++) level[i] = keccak256(abi.encodePacked(level[2 * i], level[2 * i + 1]));
        }
        root = level[0];
    }

    /// One clock cycle of the console: key events, the 6502 itself (TapeOut circuit), then the memory bus.
    function stepMachine(Machine calldata pre, bytes calldata events, bytes32 leaf, bytes32[] calldata proof)
        public view returns (Machine memory m) {
        m = pre;
        uint256 nEv = events.length / 9;
        while (m.evIdx < nEv) {
            uint256 o = uint256(m.evIdx) * 9;
            if (uint64(bytes8(events[o:o + 8])) > m.cycle) break;
            m.key = uint8(events[o + 8]);
            unchecked { m.presses += 1; }
            m.evIdx++;
        }
        bool reset = m.cycle < RESET_CYCLES;
        bytes memory inputs = new bytes(2);
        inputs[0] = bytes1(uint8((reset ? 1 : 0) | ((uint256(m.di) << 1) & 0xff)));
        inputs[1] = bytes1(uint8((m.di >> 7) | 0x08)); // bit 11 = RDY
        (bytes memory ns, bytes memory out) = circuits.step(circuitId, m.st, inputs);
        require(ns.length >= ST_BYTES && out.length >= 4, "circuit");
        bytes memory st = new bytes(ST_BYTES);
        for (uint256 i; i < ST_BYTES; i++) st[i] = ns[i];
        st[ST_BYTES - 1] &= 0x7f;
        m.st = st;
        uint16 ab = uint16(uint8(out[0])) | (uint16(uint8(out[1])) << 8);
        uint8 dout = uint8(out[2]);
        bool we = uint8(out[3]) & 1 == 1;

        require(_verify(m.memRoot, ab >> 5, leaf, proof), "mem proof");
        uint8 rd = ab == 0xFD ? uint8(m.cycle >> FRAME_SHIFT) : ab == 0xFF ? m.key : ab == 0xFE ? m.presses : uint8(leaf[ab & 31]);
        if (we && !reset) {
            bytes32 mask = bytes32(uint256(0xff) << (8 * (31 - (ab & 31))));
            bytes32 nl = (leaf & ~mask) | (bytes32(uint256(dout) << (8 * (31 - (ab & 31)))));
            m.memRoot = _root(ab >> 5, nl, proof);
        }
        m.di = rd;
        m.cycle += 1;
    }

    function _root(uint256 index, bytes32 leaf, bytes32[] calldata proof) internal pure returns (bytes32 h) {
        require(proof.length == DEPTH, "depth");
        h = keccak256(abi.encodePacked(leaf));
        for (uint256 i; i < DEPTH; i++) {
            h = (index >> i) & 1 == 0 ? keccak256(abi.encodePacked(h, proof[i])) : keccak256(abi.encodePacked(proof[i], h));
        }
    }

    function _verify(bytes32 root, uint256 index, bytes32 leaf, bytes32[] calldata proof) internal pure returns (bool) {
        return _root(index, leaf, proof) == root;
    }

    // ------------------------------------------------------------------ views

    function tournamentCount() external view returns (uint256) { return _t.length; }
    function claimCount() external view returns (uint256) { return claims.length; }
    function entryCount() external view returns (uint256) { return entries.length; }

    struct TournamentView {
        address creator;
        string name;
        uint64 start;
        uint64 end;
        uint64 challengeWindow;
        uint64 turnTimeout;
        uint128 bond;
        uint256 prize;
        bool finalized;
        uint256 winner;
        bytes32 cartHash;
        uint256 nClaims;
    }

    function tournament(uint256 tid) external view returns (TournamentView memory v) {
        Tournament storage t = _t[tid];
        v.creator = t.creator; v.name = t.name; v.start = t.start; v.end = t.end;
        v.challengeWindow = t.challengeWindow; v.turnTimeout = t.turnTimeout; v.bond = t.bond; v.prize = t.prize;
        v.finalized = t.finalized; v.winner = t.winner; v.cartHash = keccak256(t.cart); v.nClaims = t.claimIds.length;
    }

    function cartOf(uint256 tid) external view returns (bytes memory) { return _t[tid].cart; }
    function claimsOf(uint256 tid) external view returns (uint256[] memory) { return _t[tid].claimIds; }
}

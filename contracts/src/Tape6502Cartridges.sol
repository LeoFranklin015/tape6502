// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Tape6502 Cartridges
/// @notice The cartridge store for the Tape6502 console. Developers publish a 6502 ROM on chain with a price and supply;
/// players buy cartridges (transferable, resellable copies). Each sale pays 85% to the developer and 15% to the platform.
/// Tournaments on Tape6502Arcade can load any published ROM, so every score is verified against the exact published game.
contract Tape6502Cartridges {
    uint256 public constant MAX_ROM = 0xF600 - 0x100;
    uint16 public constant DEV_BPS = 8500;

    struct Cart {
        address dev;
        uint128 price;
        uint32 supply; // 0 = unlimited
        uint32 sold;
        string name;
        bytes rom;
    }

    struct CartView {
        address dev;
        uint128 price;
        uint32 supply;
        uint32 sold;
        string name;
        bytes32 romHash;
        uint256 romSize;
    }

    Cart[] internal _c;
    address public owner;
    mapping(uint256 => mapping(address => uint256)) public balanceOf;
    mapping(address => uint256) public credit;

    event Published(uint256 indexed id, address indexed dev, string name, uint128 price, uint32 supply, bytes32 romHash);
    event Bought(uint256 indexed id, address indexed buyer, uint128 price);
    event Transfer(uint256 indexed id, address indexed from, address indexed to, uint256 amount);

    constructor() { owner = msg.sender; }

    function publish(string calldata name, bytes calldata rom, uint128 price, uint32 supply) external returns (uint256 id) {
        require(bytes(name).length > 0 && bytes(name).length <= 48, "bad name");
        require(rom.length > 0 && rom.length <= MAX_ROM, "bad rom");
        id = _c.length;
        Cart storage c = _c.push();
        (c.dev, c.price, c.supply, c.name, c.rom) = (msg.sender, price, supply, name, rom);
        balanceOf[id][msg.sender] = 1; // the developer's own copy
        emit Published(id, msg.sender, name, price, supply, keccak256(rom));
        emit Transfer(id, address(0), msg.sender, 1);
    }

    function buy(uint256 id) external payable {
        Cart storage c = _c[id];
        require(msg.value == c.price, "wrong price");
        require(c.supply == 0 || c.sold < c.supply, "sold out");
        c.sold++;
        balanceOf[id][msg.sender]++;
        uint256 devCut = (msg.value * DEV_BPS) / 10_000;
        credit[c.dev] += devCut;
        credit[owner] += msg.value - devCut;
        emit Bought(id, msg.sender, c.price);
        emit Transfer(id, address(0), msg.sender, 1);
    }

    function transfer(uint256 id, address to, uint256 amount) external {
        require(to != address(0), "bad to");
        balanceOf[id][msg.sender] -= amount;
        balanceOf[id][to] += amount;
        emit Transfer(id, msg.sender, to, amount);
    }

    function withdraw() external {
        uint256 a = credit[msg.sender];
        credit[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: a}("");
        require(ok, "send failed");
    }

    function setOwner(address o) external { require(msg.sender == owner, "no"); owner = o; }

    function cartCount() external view returns (uint256) { return _c.length; }
    function romOf(uint256 id) external view returns (bytes memory) { return _c[id].rom; }

    function cart(uint256 id) external view returns (CartView memory v) {
        Cart storage c = _c[id];
        (v.dev, v.price, v.supply, v.sold, v.name, v.romHash, v.romSize) = (c.dev, c.price, c.supply, c.sold, c.name, keccak256(c.rom), c.rom.length);
    }
}

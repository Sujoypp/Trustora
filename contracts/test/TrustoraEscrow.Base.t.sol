// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {TrustoraEscrow} from "../TrustoraEscrow.sol";

/// @dev Standard 6-decimal ERC-20 mock (returns bool). Base class for the variants.
contract MockERC20 {
    string public name = "Mock USDC";
    string public symbol = "mUSDC";
    uint8 public constant decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external virtual returns (bool) {
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external virtual returns (bool) {
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }

    function _spend(address from, uint256 amount) internal {
        uint256 a = allowance[from][msg.sender];
        if (a != type(uint256).max) {
            require(a >= amount, "allowance");
            allowance[from][msg.sender] = a - amount;
        }
    }

    function _move(address from, address to, uint256 amount) internal virtual {
        require(balanceOf[from] >= amount, "balance");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
    }
}

/// @dev transfer / transferFrom return NO data (USDT style).
contract NoReturnERC20 is MockERC20 {
    function transfer(address to, uint256 amount) external override returns (bool) {
        _move(msg.sender, to, amount);
        assembly { return(0, 0) }
    }

    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        _spend(from, amount);
        _move(from, to, amount);
        assembly { return(0, 0) }
    }
}

/// @dev transfer / transferFrom return false (without reverting or moving funds) when the flag is set.
contract FalseERC20 is MockERC20 {
    bool public failTransfer;
    bool public failTransferFrom;

    function setFail(bool t, bool tf) external {
        failTransfer = t;
        failTransferFrom = tf;
    }

    function transfer(address to, uint256 amount) external override returns (bool) {
        if (failTransfer) return false;
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        if (failTransferFrom) return false;
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }
}

/// @dev Returns a configurable word from transfer (e.g. 2 -> not canonical true).
contract WeirdReturnERC20 is MockERC20 {
    uint256 public word = 2;

    function setWord(uint256 w) external {
        word = w;
    }

    function transfer(address to, uint256 amount) external override returns (bool) {
        _move(msg.sender, to, amount);
        uint256 w = word;
        assembly { mstore(0, w) return(0, 32) }
    }

    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        _spend(from, amount);
        _move(from, to, amount);
        uint256 w = word;
        assembly { mstore(0, w) return(0, 32) }
    }
}

/// @dev Burns feeBps of every transfer (recipient receives less than requested).
contract FeeERC20 is MockERC20 {
    uint256 public feeBps = 100;

    function setFee(uint256 bps) external {
        feeBps = bps;
    }

    function _move(address from, address to, uint256 amount) internal override {
        require(balanceOf[from] >= amount, "balance");
        uint256 fee = (amount * feeBps) / 10_000;
        balanceOf[from] -= amount;
        balanceOf[to] += amount - fee;
        totalSupply -= fee;
        emit Transfer(from, to, amount - fee);
    }
}

/// @dev Per-address blocklist (blocked sender or receiver reverts) and a global pause.
contract BlocklistERC20 is MockERC20 {
    mapping(address => bool) public blocked;
    bool public paused;

    function setBlocked(address who, bool b) external {
        blocked[who] = b;
    }

    function setPaused(bool p) external {
        paused = p;
    }

    function _move(address from, address to, uint256 amount) internal virtual override {
        require(!paused, "paused");
        require(!blocked[from] && !blocked[to], "blocked");
        super._move(from, to, amount);
    }
}

/// @dev Blocklist token that, once armed, makes ONE low-level call into a target from inside
/// transfer/transferFrom (before moving funds). It also can act as an arbitrary caller via exec(),
/// so the token itself can be a buyer or seller and attempt a genuine reentrancy.
contract ReentrantERC20 is BlocklistERC20 {
    bool public armed;
    bool public fired;
    bool public lastOk;
    bytes public lastRet;
    address public hookTarget;
    bytes public hookPayload;

    function arm(address target, bytes calldata payload) external {
        armed = true;
        fired = false;
        hookTarget = target;
        hookPayload = payload;
    }

    function disarm() external {
        armed = false;
    }

    function forceApprove(address owner, address spender, uint256 amount) external {
        allowance[owner][spender] = amount;
    }

    function exec(address target, bytes calldata data) external returns (bool ok, bytes memory ret) {
        (ok, ret) = target.call(data);
    }

    function lastSelector() external view returns (bytes4 s) {
        bytes memory r = lastRet;
        if (r.length >= 4) {
            assembly { s := mload(add(r, 32)) }
        }
    }

    function _hook() internal {
        if (armed) {
            armed = false;
            fired = true;
            (lastOk, lastRet) = hookTarget.call(hookPayload);
        }
    }

    function transfer(address to, uint256 amount) external override returns (bool) {
        _hook();
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        _hook();
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }
}

/// @dev Plain contract used as a (legitimate) contract seller.
contract DummyContract {}

abstract contract EscrowBase is Test {
    TrustoraEscrow internal escrow;
    MockERC20 internal token;

    address internal buyer = makeAddr("buyer");
    address internal seller = makeAddr("seller");
    address internal stranger = makeAddr("stranger");
    address internal other = makeAddr("other");

    uint256 internal constant T0 = 1_700_000_000;
    uint256 internal constant GRACE = 7 days;
    uint128 internal constant AMT = 100e6;

    function setUp() public virtual {
        vm.warp(T0);
        token = new MockERC20();
        escrow = new TrustoraEscrow(address(token));
        _fund(token, escrow, buyer, 1_000_000e6);
    }

    // ---------------------------------------------------------------- fixtures

    function _fund(MockERC20 t, TrustoraEscrow e, address who, uint256 amt) internal {
        t.mint(who, amt);
        vm.prank(who);
        t.approve(address(e), type(uint256).max);
    }

    function _amt(uint256 i) internal pure returns (uint128) {
        return uint128(AMT * (i + 1));
    }

    function _due(uint256 i) internal pure returns (uint64) {
        return uint64(T0 + 10 days * (i + 1));
    }

    function _total(uint256 n) internal pure returns (uint256 t) {
        for (uint256 i; i < n; ++i) t += _amt(i);
    }

    function _arrays(uint256 n) internal pure returns (string[] memory d, uint128[] memory a, uint64[] memory t) {
        d = new string[](n);
        a = new uint128[](n);
        t = new uint64[](n);
        for (uint256 i; i < n; ++i) {
            d[i] = "milestone";
            a[i] = _amt(i);
            t[i] = _due(i);
        }
    }

    function _str(uint256 n) internal pure returns (string memory) {
        return string(new bytes(n) /* zero bytes: length is what matters */);
    }

    function _createOn(TrustoraEscrow e, address from, address to, uint256 n) internal returns (uint256 id) {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(n);
        vm.prank(from);
        id = e.createDeal(to, "Deal", d, a, t);
    }

    function _create(uint256 n) internal returns (uint256) {
        return _createOn(escrow, buyer, seller, n);
    }

    function _createAccepted(uint256 n) internal returns (uint256 id) {
        id = _create(n);
        _accept(id);
    }

    // ------------------------------------------------------------ actor calls

    function _accept(uint256 id) internal {
        vm.prank(seller);
        escrow.acceptDeal(id);
    }

    function _deliver(uint256 id, uint256 i) internal {
        vm.prank(seller);
        escrow.markDelivered(id, i, "ipfs://work");
    }

    function _release(uint256 id, uint256 i) internal {
        vm.prank(buyer);
        escrow.releasePayment(id, i);
    }

    function _request(uint256 id, uint256 i) internal {
        vm.prank(buyer);
        escrow.requestRefund(id, i, "not good");
    }

    function _approveRefund(uint256 id, uint256 i) internal {
        vm.prank(seller);
        escrow.approveRefund(id, i);
    }

    function _reclaim(uint256 id, uint256 i) internal {
        vm.prank(buyer);
        escrow.reclaimOverdue(id, i);
    }

    // ---------------------------------------------------------------- readers

    function _ms(uint256 id, uint256 i) internal view returns (TrustoraEscrow.Milestone memory) {
        return escrow.getMilestones(id)[i];
    }

    function _st(uint256 id, uint256 i) internal view returns (TrustoraEscrow.Status) {
        return escrow.getMilestones(id)[i].status;
    }

    function _bal(address who) internal view returns (uint256) {
        return token.balanceOf(who);
    }

    function _revertSel(bytes4 sel) internal {
        vm.expectRevert(sel);
    }
}

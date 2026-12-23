// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {TrustoraEscrow} from "../TrustoraEscrow.sol";

interface ITok {
    function mint(address, uint256) external;
    function approve(address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

interface IHook {
    function onTokenHook(address who, uint256 amount) external;
}

/// @dev Standard 6-decimal ERC-20 that also tracks per-address totals sent / received.
contract MockToken {
    uint8 public constant decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => uint256) public sent;
    mapping(address => uint256) public received;

    function mint(address to, uint256 a) public virtual {
        balanceOf[to] += a;
        totalSupply += a;
    }

    function approve(address s, uint256 a) public virtual returns (bool) {
        allowance[msg.sender][s] = a;
        return true;
    }

    function transfer(address to, uint256 a) public virtual returns (bool) {
        _move(msg.sender, to, a);
        return true;
    }

    function transferFrom(address f, address t, uint256 a) public virtual returns (bool) {
        _spendAllowance(f, a);
        _move(f, t, a);
        return true;
    }

    function _spendAllowance(address f, uint256 a) internal {
        uint256 al = allowance[f][msg.sender];
        if (al != type(uint256).max) {
            require(al >= a, "allowance");
            allowance[f][msg.sender] = al - a;
        }
    }

    function _move(address f, address t, uint256 a) internal virtual {
        require(balanceOf[f] >= a, "balance");
        balanceOf[f] -= a;
        balanceOf[t] += a;
        sent[f] += a;
        received[t] += a;
    }
}

/// @dev USDT-style token: transfer / transferFrom return no data at all.
contract NoReturnToken {
    uint8 public constant decimals = 6;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 a) external {
        balanceOf[to] += a;
    }

    function approve(address s, uint256 a) external returns (bool) {
        allowance[msg.sender][s] = a;
        return true;
    }

    function transfer(address to, uint256 a) external {
        require(balanceOf[msg.sender] >= a, "balance");
        balanceOf[msg.sender] -= a;
        balanceOf[to] += a;
    }

    function transferFrom(address f, address t, uint256 a) external {
        uint256 al = allowance[f][msg.sender];
        if (al != type(uint256).max) {
            require(al >= a, "allowance");
            allowance[f][msg.sender] = al - a;
        }
        require(balanceOf[f] >= a, "balance");
        balanceOf[f] -= a;
        balanceOf[t] += a;
    }
}

/// @dev Returns false (without moving funds) when the matching flag is set.
contract ReturnFalseToken is MockToken {
    bool public failTransfer;
    bool public failTransferFrom;

    function setFail(bool t, bool tf) external {
        failTransfer = t;
        failTransferFrom = tf;
    }

    function transfer(address to, uint256 a) public override returns (bool) {
        if (failTransfer) return false;
        return super.transfer(to, a);
    }

    function transferFrom(address f, address t, uint256 a) public override returns (bool) {
        if (failTransferFrom) return false;
        return super.transferFrom(f, t, a);
    }
}

/// @dev Burns 1% of every transferFrom, so the recipient receives less than requested.
contract FeeToken is MockToken {
    function transferFrom(address f, address t, uint256 a) public override returns (bool) {
        _spendAllowance(f, a);
        uint256 fee = a / 100;
        _move(f, t, a - fee);
        balanceOf[f] -= fee;
        totalSupply -= fee;
        return true;
    }
}

/// @dev Blocklist on recipients + global pause. Both make transfers revert.
contract BlocklistToken is MockToken {
    mapping(address => bool) public blocked;
    bool public paused;

    function setBlocked(address a, bool b) external {
        blocked[a] = b;
    }

    function setPaused(bool p) external {
        paused = p;
    }

    function _move(address f, address t, uint256 a) internal override {
        require(!paused, "paused");
        require(!blocked[t], "blocked");
        super._move(f, t, a);
    }
}

/// @dev Calls IHook(who).onTokenHook after transfers when `who` is a contract (ERC-777 style).
contract ReentrantToken is MockToken {
    bool public hooksOn;
    mapping(address => bool) public blocked;

    function setHooks(bool b) external {
        hooksOn = b;
    }

    function setBlocked(address a, bool b) external {
        blocked[a] = b;
    }

    function transfer(address to, uint256 a) public override returns (bool) {
        require(!blocked[to], "blocked");
        bool ok = super.transfer(to, a);
        _hook(to, a);
        return ok;
    }

    function transferFrom(address f, address t, uint256 a) public override returns (bool) {
        bool ok = super.transferFrom(f, t, a);
        _hook(f, a);
        return ok;
    }

    function _hook(address who, uint256 a) internal {
        if (hooksOn && who.code.length > 0) IHook(who).onTokenHook(who, a);
    }
}

/// @dev Contract counterparty: performs arbitrary calls and re-enters once from the token hook.
contract Attacker is IHook {
    address public target;
    bytes public payload;
    bool public attempted;
    bool public ok;
    bytes public ret;

    function arm(address t, bytes calldata p) external {
        target = t;
        payload = p;
        attempted = false;
        ok = false;
        delete ret;
    }

    function exec(address t, bytes calldata d) external returns (bool s, bytes memory r) {
        (s, r) = t.call(d);
    }

    function onTokenHook(address, uint256) external override {
        if (target == address(0) || attempted) return;
        attempted = true;
        (ok, ret) = target.call(payload);
    }

    function retSelector() external view returns (bytes4 s) {
        bytes memory r = ret;
        if (r.length < 4) return bytes4(0);
        assembly {
            s := mload(add(r, 32))
        }
    }
}

abstract contract TrustoraEscrowTestBase is Test {
    uint256 internal constant AMT = 100e6;
    uint256 internal constant DUE = 10 days;
    uint256 internal constant T0 = 1_700_000_000;
    uint256 internal constant REVIEW = 7 days;
    uint256 internal constant GRACE = 7 days;
    uint256 internal constant TIMEOUT = 30 days;
    string internal constant TITLE = "Website build";

    TrustoraEscrow internal escrow;
    MockToken internal usdc; // only valid for tests using the default token
    address internal tokenAddr;

    address internal payer = makeAddr("payer");
    address internal payee = makeAddr("payee");
    address internal arbiter = makeAddr("arbiter");
    address internal other = makeAddr("other");
    address internal stranger = makeAddr("stranger");
    address[] internal actors;

    function setUp() public virtual {
        vm.warp(T0);
        usdc = new MockToken();
        _use(address(usdc));
    }

    /// @dev Deploys a fresh escrow against `tok` and funds / approves the payer.
    function _use(address tok) internal {
        tokenAddr = tok;
        escrow = new TrustoraEscrow(tok);
        ITok(tok).mint(payer, 1_000_000e6);
        vm.prank(payer);
        ITok(tok).approve(address(escrow), type(uint256).max);
        delete actors;
        actors.push(payer);
        actors.push(payee);
        actors.push(arbiter);
        actors.push(other);
        actors.push(stranger);
    }

    // ---------------------------------------------------------------- builders

    function _amts(uint256 n, uint128 amt) internal pure returns (uint128[] memory a) {
        a = new uint128[](n);
        for (uint256 i; i < n; ++i) a[i] = amt;
    }

    function _build(uint128[] memory amts, uint64 due) internal pure returns (string[] memory d, uint64[] memory t) {
        d = new string[](amts.length);
        t = new uint64[](amts.length);
        for (uint256 i; i < amts.length; ++i) {
            d[i] = "Milestone";
            t[i] = due;
        }
    }

    function _createFull(address from, address to, address arb, uint128[] memory amts) internal returns (uint256 id) {
        (string[] memory d, uint64[] memory t) = _build(amts, uint64(block.timestamp + DUE));
        vm.prank(from);
        id = escrow.create(to, arb, TITLE, d, amts, t);
    }

    function _create(address arb, uint256 n) internal returns (uint256) {
        return _createFull(payer, payee, arb, _amts(n, uint128(AMT)));
    }

    function _createAccepted(address arb, uint256 n) internal returns (uint256 id) {
        id = _create(arb, n);
        _accept(id);
    }

    /// @dev Two-milestone accepted agreement with milestone 0 submitted.
    function _toSubmitted(address arb) internal returns (uint256 id) {
        id = _createAccepted(arb, 2);
        _submit(id, 0);
    }

    /// @dev Two-milestone accepted agreement with milestone 0 disputed by the payer.
    function _toDisputed(address arb) internal returns (uint256 id) {
        id = _toSubmitted(arb);
        _disputeBy(payer, id, 0);
    }

    // ----------------------------------------------------------------- actions

    function _accept(uint256 id) internal {
        vm.prank(payee);
        escrow.accept(id);
    }

    function _submit(uint256 id, uint256 i) internal {
        vm.prank(payee);
        escrow.submit(id, i, "ipfs://deliverable", keccak256("deliverable"));
    }

    function _approve(uint256 id, uint256 i) internal {
        vm.prank(payer);
        escrow.approve(id, i);
    }

    function _changes(uint256 id, uint256 i) internal {
        vm.prank(payer);
        escrow.requestChanges(id, i, "please fix");
    }

    function _disputeBy(address who, uint256 id, uint256 i) internal {
        vm.prank(who);
        escrow.dispute(id, i);
    }

    function _refundBy(address who, uint256 id, uint256 i) internal {
        vm.prank(who);
        escrow.refund(id, i);
    }

    // ------------------------------------------------------------------- views

    function _m(uint256 id, uint256 i) internal view returns (TrustoraEscrow.Milestone memory) {
        return escrow.getMilestones(id)[i];
    }

    function _st(uint256 id, uint256 i) internal view returns (TrustoraEscrow.Status) {
        return escrow.getMilestones(id)[i].status;
    }

    function _bal(address a) internal view returns (uint256) {
        return ITok(tokenAddr).balanceOf(a);
    }

    function _outstanding() internal view returns (uint256 s) {
        for (uint256 id = 1; id < escrow.nextId(); ++id) {
            TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
            for (uint256 i; i < ms.length; ++i) {
                TrustoraEscrow.Status st = ms[i].status;
                if (
                    st == TrustoraEscrow.Status.Funded || st == TrustoraEscrow.Status.Submitted
                        || st == TrustoraEscrow.Status.Disputed
                ) s += ms[i].amount;
            }
        }
    }

    function _claimableSum() internal view returns (uint256 s) {
        for (uint256 i; i < actors.length; ++i) s += escrow.claimable(actors[i]);
    }

    function _assertSolvent() internal view {
        assertEq(_bal(address(escrow)), _outstanding() + _claimableSum(), "escrow balance != liabilities");
    }
}

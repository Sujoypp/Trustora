// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test, console2} from "forge-std/Test.sol";
import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {BlocklistERC20} from "./TrustoraEscrow.Base.t.sol";

/// @dev Drives the escrow with random, mostly-valid calls from a small pool of actors. Reverts are swallowed.
contract EscrowHandler is Test {
    TrustoraEscrow public escrow;
    BlocklistERC20 public token;
    address[] public actors;

    uint256 public ghostFunded;
    uint256 public ghostPaidOut;
    uint256 public ghostCalls;
    mapping(string => uint256) public ok;

    constructor(TrustoraEscrow e, BlocklistERC20 t) {
        escrow = e;
        token = t;
        for (uint256 i; i < 4; ++i) {
            address a = makeAddr(string(abi.encodePacked("actor", vm.toString(i))));
            actors.push(a);
            vm.prank(a);
            t.approve(address(e), type(uint256).max);
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    // ---------------------------------------------------------------- helpers

    function _eb() internal view returns (uint256) {
        return token.balanceOf(address(escrow));
    }

    function _after(uint256 before) internal {
        uint256 afterBal = _eb();
        if (afterBal < before) ghostPaidOut += before - afterBal;
        ++ghostCalls;
    }

    /// @dev Picks an existing deal (id == 0 when none exists yet).
    function _pick(uint256 seed) internal view returns (uint256 id, TrustoraEscrow.Deal memory d) {
        uint256 next = escrow.nextId();
        if (next == 1) return (0, d);
        uint256 span = next - 1 < 3 ? next - 1 : 3; // favour the most recent deals so flows go deep
        id = (next - 1) - (seed % span);
        d = escrow.getDeal(id);
    }

    /// @dev Usually the rightful party, sometimes a random actor (to exercise access control).
    function _who(address party, uint256 seed) internal view returns (address) {
        if (seed % 5 == 0) return actors[(seed / 5) % actors.length];
        return party;
    }

    // ---------------------------------------------------------------- actions

    function create(uint256 bSeed, uint256 sSeed, uint256 n, uint256 amtSeed, uint256 dueSeed) external {
        address b = actors[bSeed % actors.length];
        address s = actors[sSeed % actors.length];
        n = bound(n, 1, 4);
        string[] memory d = new string[](n);
        uint128[] memory a = new uint128[](n);
        uint64[] memory t = new uint64[](n);
        uint256 total;
        for (uint256 i; i < n; ++i) {
            a[i] = uint128(bound(uint256(keccak256(abi.encode(amtSeed, i))), 1, 1_000e6));
            t[i] = uint64(block.timestamp + bound(uint256(keccak256(abi.encode(dueSeed, i))), 1, 20 days));
            total += a[i];
        }
        token.mint(b, total);
        uint256 before = _eb();
        vm.prank(b);
        try escrow.createDeal(s, "deal", d, a, t) {
            ghostFunded += total;
            ++ok["createDeal"];
        } catch {}
        _after(before);
    }

    function accept(uint256 dSeed, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.seller, wSeed));
        try escrow.acceptDeal(id) { ++ok["acceptDeal"]; } catch {}
        _after(before);
    }

    function decline(uint256 dSeed, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(wSeed % 2 == 0 ? d.buyer : d.seller, wSeed / 2));
        try escrow.declineDeal(id) { ++ok["declineDeal"]; } catch {}
        _after(before);
    }

    function deliver(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.seller, wSeed));
        try escrow.markDelivered(id, i % d.milestoneCount, "uri") { ++ok["markDelivered"]; } catch {}
        _after(before);
    }

    function release(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.buyer, wSeed));
        try escrow.releasePayment(id, i % d.milestoneCount) { ++ok["releasePayment"]; } catch {}
        _after(before);
    }

    function request(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.buyer, wSeed));
        try escrow.requestRefund(id, i % d.milestoneCount, "why") { ++ok["requestRefund"]; } catch {}
        _after(before);
    }

    function cancelRequest(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.buyer, wSeed));
        try escrow.cancelRefundRequest(id, i % d.milestoneCount) { ++ok["cancelRefundRequest"]; } catch {}
        _after(before);
    }

    function reject(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.seller, wSeed));
        try escrow.rejectRefund(id, i % d.milestoneCount) { ++ok["rejectRefund"]; } catch {}
        _after(before);
    }

    function approve(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.seller, wSeed));
        try escrow.approveRefund(id, i % d.milestoneCount) { ++ok["approveRefund"]; } catch {}
        _after(before);
    }

    function reclaim(uint256 dSeed, uint256 i, uint256 wSeed) external {
        (uint256 id, TrustoraEscrow.Deal memory d) = _pick(dSeed);
        if (id == 0) return;
        uint256 before = _eb();
        vm.prank(_who(d.buyer, wSeed));
        try escrow.reclaimOverdue(id, i % d.milestoneCount) { ++ok["reclaimOverdue"]; } catch {}
        _after(before);
    }

    /// @dev Deep, mostly-valid lifecycle: create, usually accept, then random per-milestone steps by the rightful party.
    function scenario(uint256 seed) external {
        address b = actors[seed % actors.length];
        address s = actors[(seed / 4) % actors.length];
        if (b == s) s = actors[((seed / 4) + 1) % actors.length];
        uint256 n = 1 + (seed / 16) % 3;
        uint256 id = escrow.nextId();
        {
            string[] memory d = new string[](n);
            uint128[] memory a = new uint128[](n);
            uint64[] memory t = new uint64[](n);
            uint256 total;
            for (uint256 i; i < n; ++i) {
                a[i] = uint128(1 + uint256(keccak256(abi.encode(seed, i))) % 1_000e6);
                t[i] = uint64(block.timestamp + 1 days * (1 + (i + seed) % 10));
                total += a[i];
            }
            token.mint(b, total);
            uint256 before = _eb();
            vm.prank(b);
            try escrow.createDeal(s, "deal", d, a, t) {
                ghostFunded += total;
                ++ok["createDeal"];
            } catch {
                _after(before);
                return;
            }
            _after(before);
        }
        if ((seed >> 12) % 8 == 0) {
            // decline path instead of acceptance
            uint256 before2 = _eb();
            vm.prank(seed % 2 == 0 ? b : s);
            try escrow.declineDeal(id) { ++ok["declineDeal"]; } catch {}
            _after(before2);
            return;
        }
        vm.prank(s);
        try escrow.acceptDeal(id) { ++ok["acceptDeal"]; } catch {}
        for (uint256 i; i < n; ++i) {
            for (uint256 j; j < 3; ++j) {
                uint256 op = (seed >> (16 + (i * 3 + j) * 3)) % 8;
                uint256 before3 = _eb();
                _step(id, i, op, b, s);
                _after(before3);
            }
        }
    }

    function _step(uint256 id, uint256 i, uint256 op, address b, address s) internal {
        if (op == 0) {
            vm.prank(s);
            try escrow.markDelivered(id, i, "uri") { ++ok["markDelivered"]; } catch {}
        } else if (op == 1) {
            vm.prank(b);
            try escrow.releasePayment(id, i) { ++ok["releasePayment"]; } catch {}
        } else if (op == 2) {
            vm.prank(b);
            try escrow.requestRefund(id, i, "why") { ++ok["requestRefund"]; } catch {}
        } else if (op == 3) {
            vm.prank(b);
            try escrow.cancelRefundRequest(id, i) { ++ok["cancelRefundRequest"]; } catch {}
        } else if (op == 4) {
            vm.prank(s);
            try escrow.rejectRefund(id, i) { ++ok["rejectRefund"]; } catch {}
        } else if (op == 5) {
            vm.prank(s);
            try escrow.approveRefund(id, i) { ++ok["approveRefund"]; } catch {}
        } else if (op == 6) {
            vm.warp(block.timestamp + 11 days);
            vm.prank(b);
            try escrow.reclaimOverdue(id, i) { ++ok["reclaimOverdue"]; } catch {}
        } else {
            address who = (id + i) % 2 == 0 ? b : s;
            vm.prank(who);
            try escrow.claim(actors[(id + i + 1) % actors.length]) { ++ok["claim"]; } catch {}
        }
    }

    function claim(uint256 aSeed, uint256 toSeed) external {
        address who = actors[aSeed % actors.length];
        address to = actors[toSeed % actors.length];
        if (toSeed % 7 == 0) to = address(0);
        uint256 before = _eb();
        vm.prank(who);
        try escrow.claim(to) { ++ok["claim"]; } catch {}
        _after(before);
    }

    function warp(uint256 dt) external {
        vm.warp(block.timestamp + bound(dt, 1 hours, 12 days));
    }

    function setBlocked(uint256 aSeed, bool b) external {
        token.setBlocked(actors[aSeed % actors.length], b && aSeed % 3 == 0);
    }

    function setPaused(uint256 seed) external {
        token.setPaused(seed % 4 == 0); // paused ~25% of the time
    }
}

contract TrustoraEscrowInvariantTest is Test {
    TrustoraEscrow internal escrow;
    BlocklistERC20 internal token;
    EscrowHandler internal handler;

    function setUp() public {
        vm.warp(1_700_000_000);
        token = new BlocklistERC20();
        escrow = new TrustoraEscrow(address(token));
        handler = new EscrowHandler(escrow, token);

        bytes4[] memory sels = new bytes4[](15);
        sels[0] = handler.create.selector;
        sels[1] = handler.accept.selector;
        sels[2] = handler.decline.selector;
        sels[3] = handler.deliver.selector;
        sels[4] = handler.release.selector;
        sels[5] = handler.request.selector;
        sels[6] = handler.cancelRequest.selector;
        sels[7] = handler.reject.selector;
        sels[8] = handler.approve.selector;
        sels[9] = handler.reclaim.selector;
        sels[10] = handler.claim.selector;
        sels[11] = handler.warp.selector;
        sels[12] = handler.setBlocked.selector;
        sels[13] = handler.setPaused.selector;
        sels[14] = handler.scenario.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: sels}));
        targetContract(address(handler));
    }

    function afterInvariant() public view {
        string[10] memory names = [
            "createDeal", "acceptDeal", "declineDeal", "markDelivered", "releasePayment",
            "requestRefund", "cancelRefundRequest", "rejectRefund", "approveRefund", "reclaimOverdue"
        ];
        for (uint256 i; i < 10; ++i) console2.log(names[i], handler.ok(names[i]));
        console2.log("claim", handler.ok("claim"));
    }

    /// @dev Sum of milestone amounts still owed (Funded, Delivered, RefundRequested) over all deals.
    function _unsettled() internal view returns (uint256 sum) {
        uint256 next = escrow.nextId();
        for (uint256 id = 1; id < next; ++id) {
            TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
            for (uint256 i; i < ms.length; ++i) {
                TrustoraEscrow.Status s = ms[i].status;
                if (
                    s == TrustoraEscrow.Status.Funded || s == TrustoraEscrow.Status.Delivered
                        || s == TrustoraEscrow.Status.RefundRequested
                ) sum += ms[i].amount;
            }
        }
    }

    function _claimable() internal view returns (uint256 sum) {
        uint256 n = handler.actorCount();
        for (uint256 i; i < n; ++i) sum += escrow.claimable(handler.actors(i));
    }

    /// forge-config: default.invariant.runs = 100
    /// forge-config: default.invariant.depth = 300
    function invariant_BalanceEqualsUnsettledPlusClaimable() public view {
        assertEq(token.balanceOf(address(escrow)), _unsettled() + _claimable());
    }

    /// forge-config: default.invariant.runs = 100
    /// forge-config: default.invariant.depth = 300
    function invariant_PaidOutNeverExceedsFunded() public view {
        assertLe(handler.ghostPaidOut(), handler.ghostFunded());
        assertEq(handler.ghostFunded() - handler.ghostPaidOut(), token.balanceOf(address(escrow)));
    }

    /// forge-config: default.invariant.runs = 100
    /// forge-config: default.invariant.depth = 300
    function invariant_DealTotalsMatchMilestones() public view {
        uint256 next = escrow.nextId();
        for (uint256 id = 1; id < next; ++id) {
            TrustoraEscrow.Deal memory d = escrow.getDeal(id);
            TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
            uint256 sum;
            for (uint256 i; i < ms.length; ++i) sum += ms[i].amount;
            assertEq(d.total, sum);
            assertEq(ms.length, d.milestoneCount);
        }
    }

    /// forge-config: default.invariant.runs = 100
    /// forge-config: default.invariant.depth = 300
    function invariant_CancelledDealsHaveNoUnsettledFunds() public view {
        uint256 next = escrow.nextId();
        for (uint256 id = 1; id < next; ++id) {
            if (!escrow.getDeal(id).cancelled) continue;
            TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
            for (uint256 i; i < ms.length; ++i) {
                assertEq(uint8(ms[i].status), uint8(TrustoraEscrow.Status.Refunded));
            }
        }
    }
}

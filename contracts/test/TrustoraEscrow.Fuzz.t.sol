// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {EscrowBase, FeeERC20, BlocklistERC20} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowFuzzTest is EscrowBase {
    // ------------------------------------------------------------ amounts

    function testFuzz_CreateDeal_AmountsSumToEscrowBalance(uint256 n, uint256 seed) public {
        n = bound(n, 1, 10);
        string[] memory d = new string[](n);
        uint128[] memory a = new uint128[](n);
        uint64[] memory t = new uint64[](n);
        uint256 total;
        for (uint256 i; i < n; ++i) {
            a[i] = uint128(bound(uint256(keccak256(abi.encode(seed, i))), 1, 1e11));
            t[i] = _due(i);
            total += a[i];
        }
        uint256 before = _bal(buyer);
        vm.prank(buyer);
        uint256 id = escrow.createDeal(seller, "Deal", d, a, t);

        assertEq(escrow.getDeal(id).total, total);
        assertEq(_bal(address(escrow)), total);
        assertEq(_bal(buyer), before - total);
        TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
        for (uint256 i; i < n; ++i) assertEq(ms[i].amount, a[i]);
    }

    function testFuzz_CreateDeal_AnyNonZeroUint128Amounts(uint128 a0, uint128 a1) public {
        a0 = uint128(bound(a0, 1, type(uint128).max));
        a1 = uint128(bound(a1, 1, type(uint128).max));
        address rich = makeAddr("rich");
        _fund(token, escrow, rich, uint256(a0) + uint256(a1));
        (string[] memory d,, uint64[] memory t) = _arrays(2);
        uint128[] memory a = new uint128[](2);
        a[0] = a0;
        a[1] = a1;
        vm.prank(rich);
        uint256 id = escrow.createDeal(seller, "Deal", d, a, t);
        assertEq(escrow.getDeal(id).total, uint256(a0) + uint256(a1));
        assertEq(_bal(address(escrow)), uint256(a0) + uint256(a1));
        assertEq(_bal(rich), 0);
    }

    function testFuzz_ReleaseAndRefundSplit(uint256 n, uint256 mask) public {
        n = bound(n, 1, 10);
        uint256 id = _createAccepted(n);
        uint256 released;
        uint256 refunded;
        uint256 buyerBefore = _bal(buyer);
        for (uint256 i; i < n; ++i) {
            if ((mask >> i) & 1 == 1) {
                _release(id, i);
                released += _amt(i);
            } else {
                _approveRefund(id, i);
                refunded += _amt(i);
            }
        }
        assertEq(_bal(seller), released);
        assertEq(_bal(buyer), buyerBefore + refunded);
        assertEq(_bal(address(escrow)), 0);
        assertEq(released + refunded, _total(n));
    }

    function testFuzz_FeeOnTransferAlwaysRejected(uint256 bps, uint256 amount) public {
        bps = bound(bps, 1, 10_000);
        amount = bound(amount, 10_000, 1e15);
        FeeERC20 f = new FeeERC20();
        f.setFee(bps);
        TrustoraEscrow e = new TrustoraEscrow(address(f));
        _fund(f, e, buyer, amount * 2);
        (string[] memory d,, uint64[] memory t) = _arrays(1);
        uint128[] memory a = new uint128[](1);
        a[0] = uint128(amount);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.IncorrectDeposit.selector);
        e.createDeal(seller, "T", d, a, t);
        assertEq(f.balanceOf(address(e)), 0);
    }

    // ------------------------------------------------------------ deadlines

    function testFuzz_FutureDeadlineAccepted(uint256 offset) public {
        offset = bound(offset, 1, type(uint64).max - T0);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        t[0] = uint64(T0 + offset);
        vm.prank(buyer);
        uint256 id = escrow.createDeal(seller, "T", d, a, t);
        assertEq(_ms(id, 0).dueAt, T0 + offset);
    }

    function testFuzz_PastOrCurrentDeadlineRejected(uint64 due) public {
        due = uint64(bound(due, 0, T0));
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        t[0] = due;
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function testFuzz_AnyOneBadDeadlineRejected(uint256 n, uint256 bad, uint64 due) public {
        n = bound(n, 1, 10);
        bad = bound(bad, 0, n - 1);
        due = uint64(bound(due, 0, T0));
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(n);
        t[bad] = due;
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    // ------------------------------------------------------------ timing windows

    function testFuzz_DeliveryWindow(uint256 dt) public {
        dt = bound(dt, 0, 60 days);
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + dt);
        vm.prank(seller);
        (bool ok, bytes memory ret) = address(escrow).call(abi.encodeCall(escrow.markDelivered, (id, 0, "u")));
        if (dt <= GRACE) {
            assertTrue(ok);
            assertEq(_ms(id, 0).deliveredAt, block.timestamp);
        } else {
            assertFalse(ok);
            assertEq(bytes4(ret), TrustoraEscrow.DeliveryWindowClosed.selector);
            assertEq(_ms(id, 0).deliveredAt, 0);
        }
    }

    function testFuzz_ReclaimWindow(uint256 dt) public {
        dt = bound(dt, 0, 60 days);
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + dt);
        uint256 before = _bal(buyer);
        vm.prank(buyer);
        (bool ok, bytes memory ret) = address(escrow).call(abi.encodeCall(escrow.reclaimOverdue, (id, 0)));
        if (dt > GRACE) {
            assertTrue(ok);
            assertEq(_bal(buyer), before + _amt(0));
        } else {
            assertFalse(ok);
            assertEq(bytes4(ret), TrustoraEscrow.NotOverdue.selector);
            assertEq(_bal(buyer), before);
        }
    }

    /// @dev At every instant exactly one of {first delivery, reclaim} is possible for an untouched milestone.
    function testFuzz_DeliveryAndReclaimAreMutuallyExclusive(uint256 dt, uint64 due0) public {
        dt = bound(dt, 0, 90 days);
        due0 = uint64(bound(due0, T0 + 1, T0 + 3650 days));
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        t[0] = due0;
        vm.prank(buyer);
        uint256 id = escrow.createDeal(seller, "T", d, a, t);
        _accept(id);
        vm.warp(uint256(due0) + dt);

        uint256 snap = vm.snapshotState();
        vm.prank(seller);
        (bool canDeliver,) = address(escrow).call(abi.encodeCall(escrow.markDelivered, (id, 0, "u")));
        vm.revertToState(snap);
        vm.prank(buyer);
        (bool canReclaim,) = address(escrow).call(abi.encodeCall(escrow.reclaimOverdue, (id, 0)));

        assertTrue(canDeliver != canReclaim, "exactly one must be possible");
        assertEq(canDeliver, dt <= GRACE);
    }

    function testFuzz_DeliveredNeverReclaimable(uint256 deliverDt, uint256 reclaimDt) public {
        deliverDt = bound(deliverDt, 0, GRACE);
        reclaimDt = bound(reclaimDt, 0, 400 days);
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + deliverDt);
        _deliver(id, 0);
        vm.warp(uint256(_due(0)) + deliverDt + reclaimDt);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 0);
        assertEq(_bal(address(escrow)), _amt(0));
    }

    function testFuzz_ReleaseWorksAtAnyTime(uint256 dt, bool delivered, bool requested) public {
        dt = bound(dt, 0, 3650 days);
        uint256 id = _createAccepted(1);
        if (delivered) _deliver(id, 0);
        if (requested) _request(id, 0);
        skip(dt);
        _release(id, 0);
        assertEq(_bal(seller), _amt(0));
        assertEq(_bal(address(escrow)), 0);
    }

    // ------------------------------------------------------------ restore state

    function testFuzz_RestoreAfterRefundRequest(bool deliveredBefore, bool deliveredDuring, bool byBuyer) public {
        uint256 id = _createAccepted(1);
        if (deliveredBefore) _deliver(id, 0);
        _request(id, 0);
        if (deliveredDuring) _deliver(id, 0);
        if (byBuyer) {
            vm.prank(buyer);
            escrow.cancelRefundRequest(id, 0);
        } else {
            vm.prank(seller);
            escrow.rejectRefund(id, 0);
        }
        bool wasDelivered = deliveredBefore || deliveredDuring;
        assertEq(
            uint8(_st(id, 0)), uint8(wasDelivered ? TrustoraEscrow.Status.Delivered : TrustoraEscrow.Status.Funded)
        );
        assertEq(bytes(_ms(id, 0).refundReason).length, 0);
    }

    // ------------------------------------------------------------ string limits

    function testFuzz_UriLengthLimit(uint256 len) public {
        len = bound(len, 0, 400);
        uint256 id = _createAccepted(1);
        string memory u = _str(len);
        vm.prank(seller);
        (bool ok,) = address(escrow).call(abi.encodeCall(escrow.markDelivered, (id, 0, u)));
        assertEq(ok, len >= 1 && len <= 200);
    }

    function testFuzz_ReasonLengthLimit(uint256 len) public {
        len = bound(len, 0, 300);
        uint256 id = _createAccepted(1);
        string memory r = _str(len);
        vm.prank(buyer);
        (bool ok,) = address(escrow).call(abi.encodeCall(escrow.requestRefund, (id, 0, r)));
        assertEq(ok, len >= 1 && len <= 140);
    }

    function testFuzz_TitleAndDescriptionLengthLimits(uint256 tl, uint256 dl) public {
        tl = bound(tl, 0, 200);
        dl = bound(dl, 0, 300);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        d[0] = _str(dl);
        string memory title = _str(tl);
        vm.prank(buyer);
        (bool ok, bytes memory ret) = address(escrow).call(abi.encodeCall(escrow.createDeal, (seller, title, d, a, t)));
        if (tl == 0 || tl > 80) {
            assertFalse(ok);
            assertEq(bytes4(ret), TrustoraEscrow.InvalidTitle.selector);
        } else if (dl > 140) {
            assertFalse(ok);
            assertEq(bytes4(ret), TrustoraEscrow.DescriptionTooLong.selector);
        } else {
            assertTrue(ok);
        }
    }

    // ------------------------------------------------------------ credits

    function testFuzz_CreditThenClaimToAnyDestination(uint128 amount, address to) public {
        amount = uint128(bound(amount, 1, 1e18));
        vm.assume(to != address(0) && to != address(this) && to != seller);
        BlocklistERC20 bt = new BlocklistERC20();
        TrustoraEscrow e = new TrustoraEscrow(address(bt));
        vm.assume(to != address(e) && to != address(bt));
        _fund(bt, e, buyer, amount);
        (string[] memory d,, uint64[] memory t) = _arrays(1);
        uint128[] memory a = new uint128[](1);
        a[0] = amount;
        vm.prank(buyer);
        uint256 id = e.createDeal(seller, "T", d, a, t);
        vm.prank(seller);
        e.acceptDeal(id);

        bt.setBlocked(seller, true);
        vm.prank(buyer);
        e.releasePayment(id, 0);
        assertEq(e.claimable(seller), amount);

        uint256 toBefore = bt.balanceOf(to);
        vm.prank(seller);
        e.claim(to);
        assertEq(bt.balanceOf(to), toBefore + amount);
        assertEq(e.claimable(seller), 0);
        assertEq(bt.balanceOf(address(e)), 0);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {EscrowBase, ReentrantERC20} from "./TrustoraEscrow.Base.t.sol";

/// @dev The malicious token calls back into the escrow from inside transfer/transferFrom.
/// The token itself is used as buyer or seller (via exec) so a nested call would pass the
/// authorization checks if the reentrancy guard were missing.
contract TrustoraEscrowReentrancyTest is EscrowBase {
    ReentrantERC20 internal rt;
    TrustoraEscrow internal re;

    uint256 internal constant NUM_PAYLOADS = 11;

    function setUp() public override {
        super.setUp();
        rt = new ReentrantERC20();
        re = new TrustoraEscrow(address(rt));
        _fund(rt, re, buyer, 1_000_000e6);
        rt.mint(address(rt), 1_000_000e6);
        rt.forceApprove(address(rt), address(re), type(uint256).max);
    }

    // ---------------------------------------------------------------- helpers

    function _payload(uint256 k, uint256 id) internal view returns (bytes memory) {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        if (k == 0) return abi.encodeCall(re.createDeal, (seller, "T", d, a, t));
        if (k == 1) return abi.encodeCall(re.acceptDeal, (id));
        if (k == 2) return abi.encodeCall(re.declineDeal, (id));
        if (k == 3) return abi.encodeCall(re.markDelivered, (id, 1, "u"));
        if (k == 4) return abi.encodeCall(re.releasePayment, (id, 1));
        if (k == 5) return abi.encodeCall(re.requestRefund, (id, 1, "r"));
        if (k == 6) return abi.encodeCall(re.cancelRefundRequest, (id, 1));
        if (k == 7) return abi.encodeCall(re.rejectRefund, (id, 1));
        if (k == 8) return abi.encodeCall(re.approveRefund, (id, 1));
        if (k == 9) return abi.encodeCall(re.reclaimOverdue, (id, 1));
        return abi.encodeCall(re.claim, (address(rt)));
    }

    function _tokenCreate(uint256 n) internal returns (uint256 id) {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(n);
        (bool ok, bytes memory ret) =
            rt.exec(address(re), abi.encodeCall(re.createDeal, (seller, "Deal", d, a, t)));
        assertTrue(ok, "token-as-buyer create");
        id = abi.decode(ret, (uint256));
    }

    function _tokenAs(bytes memory data) internal returns (bool ok, bytes memory ret) {
        return rt.exec(address(re), data);
    }

    /// @dev Arms payload k, performs `outer` as `caller`, and asserts that the nested call hit the guard
    /// while the outer call still succeeded.
    function _reenter(address caller, bytes memory outer, uint256 k, uint256 idForPayload) internal {
        rt.arm(address(re), _payload(k, idForPayload));
        bool ok;
        if (caller == address(rt)) {
            (ok,) = rt.exec(address(re), outer);
        } else {
            vm.prank(caller);
            (ok,) = address(re).call(outer);
        }
        assertTrue(ok, "outer call must succeed");
        assertTrue(rt.fired(), "hook must have fired");
        assertFalse(rt.lastOk(), "nested call must fail");
        assertEq(rt.lastSelector(), TrustoraEscrow.Reentrancy.selector, "nested call must hit the guard");
    }

    function _reStatus(uint256 id, uint256 i) internal view returns (TrustoraEscrow.Status) {
        return re.getMilestones(id)[i].status;
    }

    // ================================================================ token as buyer

    function test_Reenter_DuringRelease_TokenIsBuyer() public {
        uint256 id = _tokenCreate(3);
        vm.prank(seller);
        re.acceptDeal(id);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            _reenter(address(rt), abi.encodeCall(re.releasePayment, (id, 0)), k, id);
            assertEq(uint8(_reStatus(id, 0)), uint8(TrustoraEscrow.Status.Released));
            assertEq(uint8(_reStatus(id, 1)), uint8(TrustoraEscrow.Status.Funded));
            assertEq(uint8(_reStatus(id, 2)), uint8(TrustoraEscrow.Status.Funded));
            assertEq(rt.balanceOf(seller), _amt(0));
            assertEq(rt.balanceOf(address(re)), _total(3) - _amt(0));
            assertEq(re.nextId(), 2);
            assertEq(re.claimable(address(rt)), 0);
            vm.revertToState(snap);
        }
    }

    function test_Reenter_DuringRelease_GuardResetsAfterwards() public {
        uint256 id = _tokenCreate(3);
        vm.prank(seller);
        re.acceptDeal(id);
        _reenter(address(rt), abi.encodeCall(re.releasePayment, (id, 0)), 4, id);
        // the same milestone-1 release works normally once the first call has finished
        (bool ok,) = _tokenAs(abi.encodeCall(re.releasePayment, (id, 1)));
        assertTrue(ok);
        assertEq(rt.balanceOf(seller), _amt(0) + _amt(1));
    }

    function test_Reenter_DuringDecline_TokenIsBuyer() public {
        uint256 id = _tokenCreate(3);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            uint256 tokenBefore = rt.balanceOf(address(rt));
            _reenter(address(rt), abi.encodeCall(re.declineDeal, (id)), k, id);
            assertEq(rt.balanceOf(address(rt)), tokenBefore + _total(3)); // refunded exactly once
            assertEq(rt.balanceOf(address(re)), 0);
            assertTrue(re.getDeal(id).cancelled);
            vm.revertToState(snap);
        }
    }

    function test_Reenter_DuringReclaim_TokenIsBuyer() public {
        uint256 id = _tokenCreate(3);
        vm.prank(seller);
        re.acceptDeal(id);
        vm.warp(uint256(_due(2)) + GRACE + 1);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            uint256 tokenBefore = rt.balanceOf(address(rt));
            _reenter(address(rt), abi.encodeCall(re.reclaimOverdue, (id, 0)), k, id);
            assertEq(rt.balanceOf(address(rt)), tokenBefore + _amt(0));
            assertEq(rt.balanceOf(address(re)), _total(3) - _amt(0));
            assertEq(uint8(_reStatus(id, 1)), uint8(TrustoraEscrow.Status.Funded));
            vm.revertToState(snap);
        }
    }

    function test_Reenter_DuringCreateDeal_TokenIsBuyer() public {
        // Without a guard the nested declineDeal(newId) would refund before the deposit lands.
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            uint256 snap = vm.snapshotState();
            (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(2);
            uint256 newId = re.nextId();
            uint256 tokenBefore = rt.balanceOf(address(rt));
            _reenter(address(rt), abi.encodeCall(re.createDeal, (seller, "Deal", d, a, t)), k, newId);
            assertEq(re.nextId(), newId + 1);
            assertEq(rt.balanceOf(address(re)), _total(2));
            assertEq(rt.balanceOf(address(rt)), tokenBefore - _total(2));
            assertFalse(re.getDeal(newId).cancelled);
            vm.revertToState(snap);
        }
    }

    // ================================================================ token as seller

    function test_Reenter_DuringApproveRefund_TokenIsSeller() public {
        uint256 id = _createOn(re, buyer, address(rt), 3);
        (bool ok,) = _tokenAs(abi.encodeCall(re.acceptDeal, (id)));
        assertTrue(ok);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            uint256 buyerBefore = rt.balanceOf(buyer);
            _reenter(address(rt), abi.encodeCall(re.approveRefund, (id, 0)), k, id);
            assertEq(rt.balanceOf(buyer), buyerBefore + _amt(0));
            assertEq(uint8(_reStatus(id, 0)), uint8(TrustoraEscrow.Status.Refunded));
            assertEq(uint8(_reStatus(id, 1)), uint8(TrustoraEscrow.Status.Funded));
            assertEq(rt.balanceOf(address(re)), _total(3) - _amt(0));
            vm.revertToState(snap);
        }
    }

    function test_Reenter_DuringRelease_TokenIsSellerReceiver() public {
        uint256 id = _createOn(re, buyer, address(rt), 3);
        (bool ok,) = _tokenAs(abi.encodeCall(re.acceptDeal, (id)));
        assertTrue(ok);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            uint256 sellerBefore = rt.balanceOf(address(rt));
            _reenter(buyer, abi.encodeCall(re.releasePayment, (id, 0)), k, id);
            assertEq(rt.balanceOf(address(rt)), sellerBefore + _amt(0));
            assertEq(uint8(_reStatus(id, 1)), uint8(TrustoraEscrow.Status.Funded));
            assertEq(rt.balanceOf(address(re)), _total(3) - _amt(0));
            vm.revertToState(snap);
        }
    }

    // ================================================================ claim

    function test_Reenter_DuringClaim() public {
        uint256 id = _createOn(re, buyer, address(rt), 3);
        (bool ok,) = _tokenAs(abi.encodeCall(re.acceptDeal, (id)));
        assertTrue(ok);
        rt.setBlocked(address(rt), true);
        vm.prank(buyer);
        re.releasePayment(id, 0); // credited to the token
        assertEq(re.claimable(address(rt)), _amt(0));
        rt.setBlocked(address(rt), false);

        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            _reenter(address(rt), abi.encodeCall(re.claim, (other)), k, id);
            assertEq(rt.balanceOf(other), _amt(0)); // paid exactly once
            assertEq(re.claimable(address(rt)), 0);
            assertEq(rt.balanceOf(address(re)), _total(3) - _amt(0));
            vm.revertToState(snap);
        }
    }

    // ================================================================ EOA outer calls (every state-changing function)

    function test_Reenter_DuringEveryTransferringFunction_EOACallers() public {
        uint256 id = _createOn(re, buyer, seller, 4);
        vm.prank(seller);
        re.acceptDeal(id);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            // release (buyer)
            _reenter(buyer, abi.encodeCall(re.releasePayment, (id, 0)), k, id);
            vm.revertToState(snap);
            // approveRefund (seller)
            _reenter(seller, abi.encodeCall(re.approveRefund, (id, 0)), k, id);
            vm.revertToState(snap);
            // createDeal (buyer)
            (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
            _reenter(buyer, abi.encodeCall(re.createDeal, (seller, "T", d, a, t)), k, id);
            vm.revertToState(snap);
        }
        // reclaim
        vm.warp(uint256(_due(3)) + GRACE + 1);
        uint256 snap2 = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            _reenter(buyer, abi.encodeCall(re.reclaimOverdue, (id, 0)), k, id);
            vm.revertToState(snap2);
        }
    }

    function test_Reenter_DuringDecline_EOACallers() public {
        uint256 id = _createOn(re, buyer, seller, 2);
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < NUM_PAYLOADS; ++k) {
            _reenter(buyer, abi.encodeCall(re.declineDeal, (id)), k, id);
            assertEq(rt.balanceOf(address(re)), 0);
            vm.revertToState(snap);
            _reenter(seller, abi.encodeCall(re.declineDeal, (id)), k, id);
            assertEq(rt.balanceOf(address(re)), 0);
            vm.revertToState(snap);
        }
    }

    // ================================================================ non-transferring functions are guarded too

    function test_NonReentrant_StateFlagBlocksNestedCallsIntoNonTransferringFunctions() public {
        // acceptDeal/markDelivered/requestRefund/cancel/reject make no token calls, so they cannot be
        // reentered via the token. Verify they still work after a reverted reentrant attempt.
        uint256 id = _createOn(re, buyer, seller, 2);
        vm.prank(seller);
        re.acceptDeal(id);
        _reenter(buyer, abi.encodeCall(re.releasePayment, (id, 0)), 5, id);
        vm.prank(seller);
        re.markDelivered(id, 1, "u");
        vm.prank(buyer);
        re.requestRefund(id, 1, "r");
        vm.prank(seller);
        re.rejectRefund(id, 1);
        vm.prank(buyer);
        re.requestRefund(id, 1, "r");
        vm.prank(buyer);
        re.cancelRefundRequest(id, 1);
        assertEq(uint8(_reStatus(id, 1)), uint8(TrustoraEscrow.Status.Delivered));
    }
}

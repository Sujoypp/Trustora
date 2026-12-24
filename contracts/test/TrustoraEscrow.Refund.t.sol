// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {EscrowBase} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowRefundTest is EscrowBase {
    TrustoraEscrow.Status internal constant FUNDED = TrustoraEscrow.Status.Funded;
    TrustoraEscrow.Status internal constant DELIVERED = TrustoraEscrow.Status.Delivered;
    TrustoraEscrow.Status internal constant REQ = TrustoraEscrow.Status.RefundRequested;
    TrustoraEscrow.Status internal constant RELEASED = TrustoraEscrow.Status.Released;
    TrustoraEscrow.Status internal constant REFUNDED = TrustoraEscrow.Status.Refunded;

    // ================================================================ requestRefund

    function test_Request_FromFunded() public {
        uint256 id = _createAccepted(1);
        skip(1 hours);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.RefundRequested(id, 0, "not good");
        _request(id, 0);
        TrustoraEscrow.Milestone memory m = _ms(id, 0);
        assertEq(uint8(m.status), uint8(REQ));
        assertEq(m.refundReason, "not good");
        assertEq(m.stateAt, block.timestamp);
        assertEq(_bal(address(escrow)), _total(1)); // no funds move
        assertEq(_bal(seller), 0);
    }

    function test_Request_FromDeliveredKeepsDeliveryHistory() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        uint64 deliveredAt = _ms(id, 0).deliveredAt;
        skip(1 days);
        _request(id, 0);
        TrustoraEscrow.Milestone memory m = _ms(id, 0);
        assertEq(uint8(m.status), uint8(REQ));
        assertEq(m.deliveredAt, deliveredAt);
        assertEq(m.deliverableUri, "ipfs://work");
    }

    function test_Request_OnlyBuyer() public {
        uint256 id = _createAccepted(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.requestRefund(id, 0, "r");
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.requestRefund(id, 0, "r");
    }

    function test_Request_RequiresAcceptance() public {
        uint256 id = _create(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.requestRefund(id, 0, "r");
    }

    function test_Request_RejectedFromRequestedReleasedRefunded() public {
        uint256 id = _createAccepted(3);
        _request(id, 0);
        _release(id, 1);
        _approveRefund(id, 2);
        for (uint256 i; i < 3; ++i) {
            vm.prank(buyer);
            vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
            escrow.requestRefund(id, i, "again");
        }
    }

    function test_Request_ReasonLimits() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidReason.selector);
        escrow.requestRefund(id, 0, "");
        string memory long = _str(141);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidReason.selector);
        escrow.requestRefund(id, 0, long);
        string memory ok = _str(140);
        vm.prank(buyer);
        escrow.requestRefund(id, 0, ok);
        assertEq(bytes(_ms(id, 0).refundReason).length, 140);
    }

    function test_Request_StatusCheckedBeforeReason() public {
        uint256 id = _createAccepted(1);
        _release(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.requestRefund(id, 0, "");
    }

    function test_Request_InvalidIndexAndNotFound() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.requestRefund(id, 1, "r");
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.requestRefund(77, 0, "r");
    }

    // ================================================================ cancelRefundRequest

    function test_Cancel_ReturnsToFundedWhenNeverDelivered() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        skip(1 hours);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.RefundRequestCancelled(id, 0);
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0);
        TrustoraEscrow.Milestone memory m = _ms(id, 0);
        assertEq(uint8(m.status), uint8(FUNDED));
        assertEq(bytes(m.refundReason).length, 0);
        assertEq(m.stateAt, block.timestamp);
    }

    function test_Cancel_ReturnsToDeliveredWhenDelivered() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        _request(id, 0);
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(DELIVERED));
        assertEq(bytes(_ms(id, 0).refundReason).length, 0);
        assertGt(_ms(id, 0).deliveredAt, 0);
    }

    function test_Cancel_ReturnsToDeliveredWhenDeliveredDuringRequest() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        _deliver(id, 0);
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(DELIVERED));
    }

    function test_Cancel_OnlyBuyer() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.cancelRefundRequest(id, 0);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.cancelRefundRequest(id, 0);
    }

    function test_Cancel_RevertsWhenNotRequested() public {
        uint256 id = _createAccepted(4);
        _deliver(id, 1);
        _release(id, 2);
        _approveRefund(id, 3);
        for (uint256 i; i < 4; ++i) {
            vm.prank(buyer);
            vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
            escrow.cancelRefundRequest(id, i);
        }
    }

    function test_Cancel_RevertsTwiceAndBadIds() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.cancelRefundRequest(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.cancelRefundRequest(id, 5);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.cancelRefundRequest(id + 1, 0);
    }

    function test_Cancel_CanRequestAgainAfterCancel() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0);
        _request(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(REQ));
    }

    // ================================================================ rejectRefund

    function test_Reject_ReturnsToFunded() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.RefundRejected(id, 0);
        vm.prank(seller);
        escrow.rejectRefund(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(FUNDED));
        assertEq(bytes(_ms(id, 0).refundReason).length, 0);
        assertEq(_bal(address(escrow)), _total(1));
    }

    function test_Reject_ReturnsToDeliveredIfDelivered() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        _request(id, 0);
        vm.prank(seller);
        escrow.rejectRefund(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(DELIVERED));
    }

    function test_Reject_OnlySeller() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.rejectRefund(id, 0);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.rejectRefund(id, 0);
    }

    function test_Reject_RevertsWhenNotRequested() public {
        uint256 id = _createAccepted(3);
        _release(id, 1);
        _approveRefund(id, 2);
        for (uint256 i; i < 3; ++i) {
            vm.prank(seller);
            vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
            escrow.rejectRefund(id, i);
        }
    }

    function test_Reject_BadIds() public {
        uint256 id = _createAccepted(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.rejectRefund(id, 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.rejectRefund(id + 1, 0);
    }

    // ================================================================ approveRefund

    function test_Approve_FromFunded() public {
        uint256 id = _createAccepted(1);
        uint256 balBefore = _bal(buyer);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.MilestoneRefunded(id, 0, buyer, _amt(0), 0);
        _approveRefund(id, 0);
        assertEq(_bal(buyer), balBefore + _amt(0));
        assertEq(_bal(address(escrow)), 0);
        assertEq(uint8(_st(id, 0)), uint8(REFUNDED));
        assertEq(_ms(id, 0).stateAt, block.timestamp);
    }

    function test_Approve_FromDeliveredAndRequested() public {
        uint256 id = _createAccepted(2);
        _deliver(id, 0);
        _request(id, 1);
        uint256 balBefore = _bal(buyer);
        _approveRefund(id, 0);
        _approveRefund(id, 1);
        assertEq(_bal(buyer), balBefore + _amt(0) + _amt(1));
        assertEq(uint8(_st(id, 0)), uint8(REFUNDED));
        assertEq(uint8(_st(id, 1)), uint8(REFUNDED));
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Approve_VoluntaryBeforeAcceptance() public {
        uint256 id = _create(2);
        uint256 balBefore = _bal(buyer);
        _approveRefund(id, 0);
        assertEq(_bal(buyer), balBefore + _amt(0));
        assertEq(uint8(_st(id, 0)), uint8(REFUNDED));
        assertFalse(escrow.getDeal(id).accepted);
    }

    function test_Approve_OnlySeller() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.approveRefund(id, 0);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.approveRefund(id, 0);
    }

    function test_Approve_RevertsForSettled() public {
        uint256 id = _createAccepted(2);
        _release(id, 0);
        _approveRefund(id, 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approveRefund(id, 0);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approveRefund(id, 1);
    }

    function test_Approve_BadIds() public {
        uint256 id = _createAccepted(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.approveRefund(id, 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.approveRefund(id + 1, 0);
    }

    // ================================================================ reclaimOverdue

    function test_Reclaim_StrictlyAfterDuePlusGrace() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + GRACE); // exactly at the boundary: not overdue yet
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 0);

        skip(1);
        uint256 balBefore = _bal(buyer);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.MilestoneRefunded(id, 0, buyer, _amt(0), 1);
        _reclaim(id, 0);
        assertEq(_bal(buyer), balBefore + _amt(0));
        assertEq(uint8(_st(id, 0)), uint8(REFUNDED));
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Reclaim_OnlyBuyer() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.reclaimOverdue(id, 0);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.reclaimOverdue(id, 0);
    }

    function test_Reclaim_RequiresAcceptance() public {
        uint256 id = _create(1);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.reclaimOverdue(id, 0);
    }

    function test_Reclaim_NeverAfterDelivery() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        vm.warp(uint256(_due(0)) + GRACE + 365 days);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 0);
        assertEq(_bal(address(escrow)), _total(1));
    }

    function test_Reclaim_NotAfterDeliveryThenRequestThenCancel() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        _request(id, 0);
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0); // back to Delivered, not Funded
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 0);
    }

    function test_Reclaim_BlockedWhileRefundRequestedWithoutDelivery() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        // status is RefundRequested, not Funded -> NotOverdue even though never delivered
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 0);
        // the buyer can cancel the request and then reclaim
        vm.prank(buyer);
        escrow.cancelRefundRequest(id, 0);
        _reclaim(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(REFUNDED));
    }

    function test_Reclaim_RefundRequestedThenRejectThenReclaim() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.prank(seller);
        escrow.rejectRefund(id, 0);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        _reclaim(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(REFUNDED));
    }

    function test_Reclaim_SellerCannotDeliverAfterWindowSoReclaimIsReachable() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.DeliveryWindowClosed.selector);
        escrow.markDelivered(id, 0, "u");
        _reclaim(id, 0);
    }

    function test_Reclaim_RevertsForSettledMilestones() public {
        uint256 id = _createAccepted(3);
        _release(id, 0);
        _approveRefund(id, 1);
        vm.warp(uint256(_due(2)) + GRACE + 1);
        for (uint256 i; i < 2; ++i) {
            vm.prank(buyer);
            vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
            escrow.reclaimOverdue(id, i);
        }
        _reclaim(id, 2);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 2);
    }

    function test_Reclaim_PerMilestoneDeadlines() public {
        uint256 id = _createAccepted(2);
        vm.warp(uint256(_due(0)) + GRACE + 1); // only milestone 0 is overdue
        _reclaim(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotOverdue.selector);
        escrow.reclaimOverdue(id, 1);
        assertEq(_bal(address(escrow)), _amt(1));
    }

    function test_Reclaim_BadIds() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.reclaimOverdue(id, 1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.reclaimOverdue(id + 1, 0);
    }
}

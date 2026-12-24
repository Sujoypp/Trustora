// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {EscrowBase, BlocklistERC20} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowLifecycleTest is EscrowBase {
    TrustoraEscrow.Status internal constant FUNDED = TrustoraEscrow.Status.Funded;
    TrustoraEscrow.Status internal constant DELIVERED = TrustoraEscrow.Status.Delivered;
    TrustoraEscrow.Status internal constant REQ = TrustoraEscrow.Status.RefundRequested;
    TrustoraEscrow.Status internal constant RELEASED = TrustoraEscrow.Status.Released;
    TrustoraEscrow.Status internal constant REFUNDED = TrustoraEscrow.Status.Refunded;

    // ================================================================ acceptDeal

    function test_Accept_SellerAccepts() public {
        uint256 id = _create(1);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DealAccepted(id, seller);
        _accept(id);
        assertTrue(escrow.getDeal(id).accepted);
        assertEq(_bal(address(escrow)), _total(1)); // acceptance moves no funds
    }

    function test_Accept_RevertsForBuyerAndStranger() public {
        uint256 id = _create(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.acceptDeal(id);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.acceptDeal(id);
        assertFalse(escrow.getDeal(id).accepted);
    }

    function test_Accept_RevertsTwice() public {
        uint256 id = _create(1);
        _accept(id);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.AlreadyAccepted.selector);
        escrow.acceptDeal(id);
    }

    function test_Accept_RevertsOnUnknownDeal() public {
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.acceptDeal(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.acceptDeal(0);
    }

    function test_Accept_RevertsAfterCancel() public {
        uint256 id = _create(1);
        vm.prank(buyer);
        escrow.declineDeal(id);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.acceptDeal(id);
    }

    // ================================================================ declineDeal

    function test_Decline_BuyerGetsFullRefund() public {
        uint256 id = _create(3);
        uint256 balBefore = _bal(buyer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DealCancelled(id, buyer, _total(3));
        vm.prank(buyer);
        escrow.declineDeal(id);

        assertEq(_bal(buyer), balBefore + _total(3));
        assertEq(_bal(address(escrow)), 0);
        TrustoraEscrow.Deal memory d = escrow.getDeal(id);
        assertTrue(d.cancelled);
        assertFalse(d.accepted);
        for (uint256 i; i < 3; ++i) {
            assertEq(uint8(_st(id, i)), uint8(REFUNDED));
            assertEq(_ms(id, i).stateAt, block.timestamp);
        }
    }

    function test_Decline_SellerDeclineRefundsBuyer() public {
        uint256 id = _create(2);
        uint256 balBefore = _bal(buyer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DealCancelled(id, seller, _total(2));
        vm.prank(seller);
        escrow.declineDeal(id);
        assertEq(_bal(buyer), balBefore + _total(2));
        assertEq(_bal(seller), 0);
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Decline_EmitsMilestoneRefundedWithReason2() public {
        uint256 id = _create(2);
        for (uint256 i; i < 2; ++i) {
            vm.expectEmit(true, true, true, true, address(escrow));
            emit TrustoraEscrow.MilestoneRefunded(id, i, buyer, _amt(i), 2);
        }
        vm.prank(buyer);
        escrow.declineDeal(id);
    }

    function test_Decline_OnlyRefundsStillFunded_ReportsActualRefund() public {
        uint256 id = _create(3);
        _approveRefund(id, 1); // seller voluntarily refunds milestone 1 pre-acceptance
        uint256 balBefore = _bal(buyer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DealCancelled(id, buyer, _amt(0) + _amt(2));
        vm.prank(buyer);
        escrow.declineDeal(id);
        assertEq(_bal(buyer), balBefore + _amt(0) + _amt(2));
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Decline_AllAlreadyRefundedReportsZero() public {
        uint256 id = _create(2);
        _approveRefund(id, 0);
        _approveRefund(id, 1);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DealCancelled(id, buyer, 0);
        vm.prank(buyer);
        escrow.declineDeal(id);
        assertTrue(escrow.getDeal(id).cancelled);
    }

    function test_Decline_RevertsForStranger() public {
        uint256 id = _create(1);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.declineDeal(id);
    }

    function test_Decline_RevertsAfterAccept() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.AlreadyAccepted.selector);
        escrow.declineDeal(id);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.AlreadyAccepted.selector);
        escrow.declineDeal(id);
        assertEq(_bal(address(escrow)), _total(1));
    }

    function test_Decline_RevertsTwice_NoDoubleRefund() public {
        uint256 id = _create(1);
        vm.prank(buyer);
        escrow.declineDeal(id);
        uint256 balBefore = _bal(buyer);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.declineDeal(id);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.declineDeal(id);
        assertEq(_bal(buyer), balBefore);
    }

    function test_Decline_UnknownDealReverts() public {
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.declineDeal(5);
    }

    function test_Decline_BlockedBuyerIsCreditedAndEventReportsAmount() public {
        BlocklistERC20 bt = new BlocklistERC20();
        TrustoraEscrow e = new TrustoraEscrow(address(bt));
        _fund(bt, e, buyer, 1_000e6);
        uint256 id = _createOn(e, buyer, seller, 2);
        bt.setBlocked(buyer, true);
        vm.expectEmit(true, false, false, true, address(e));
        emit TrustoraEscrow.PayoutCredited(buyer, _total(2));
        vm.expectEmit(true, true, false, true, address(e));
        emit TrustoraEscrow.DealCancelled(id, seller, _total(2));
        vm.prank(seller);
        e.declineDeal(id);
        assertEq(e.claimable(buyer), _total(2));
        assertEq(bt.balanceOf(address(e)), _total(2));
    }

    function test_AfterDecline_AllActionsRevert() public {
        uint256 id = _create(1);
        vm.prank(buyer);
        escrow.declineDeal(id);

        vm.startPrank(seller);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.markDelivered(id, 0, "u");
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approveRefund(id, 0);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.rejectRefund(id, 0);
        vm.stopPrank();

        vm.startPrank(buyer);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.releasePayment(id, 0);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.requestRefund(id, 0, "r");
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.reclaimOverdue(id, 0);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.cancelRefundRequest(id, 0);
        vm.stopPrank();
    }

    // ================================================================ markDelivered

    function test_Deliver_FundedBecomesDelivered() public {
        uint256 id = _createAccepted(2);
        skip(1 days);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.MilestoneDelivered(id, 1, "ipfs://work");
        _deliver(id, 1);
        TrustoraEscrow.Milestone memory m = _ms(id, 1);
        assertEq(uint8(m.status), uint8(DELIVERED));
        assertEq(m.deliveredAt, block.timestamp);
        assertEq(m.stateAt, block.timestamp);
        assertEq(m.deliverableUri, "ipfs://work");
        assertEq(uint8(_st(id, 0)), uint8(FUNDED));
        assertEq(_bal(address(escrow)), _total(2)); // delivery moves no funds
    }

    function test_Deliver_OnlySeller() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.markDelivered(id, 0, "u");
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.markDelivered(id, 0, "u");
    }

    function test_Deliver_RequiresAcceptance() public {
        uint256 id = _create(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.markDelivered(id, 0, "u");
    }

    function test_Deliver_UnknownDealAndIndex() public {
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.markDelivered(9, 0, "u");
        uint256 id = _createAccepted(2);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.markDelivered(id, 2, "u");
    }

    function test_Deliver_UriLimits() public {
        uint256 id = _createAccepted(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidUri.selector);
        escrow.markDelivered(id, 0, "");
        string memory long = _str(201);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidUri.selector);
        escrow.markDelivered(id, 0, long);
        string memory ok = _str(200);
        vm.prank(seller);
        escrow.markDelivered(id, 0, ok);
        assertEq(bytes(_ms(id, 0).deliverableUri).length, 200);
    }

    function test_Deliver_RejectedWhenReleasedOrRefunded() public {
        uint256 id = _createAccepted(2);
        _release(id, 0);
        _approveRefund(id, 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.markDelivered(id, 0, "u");
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.markDelivered(id, 1, "u");
    }

    function test_Deliver_UpdateKeepsFirstDeliveredAtAndStatus() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        uint256 first = block.timestamp;
        skip(2 days);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.MilestoneDelivered(id, 0, "ipfs://v2");
        vm.prank(seller);
        escrow.markDelivered(id, 0, "ipfs://v2");
        TrustoraEscrow.Milestone memory m = _ms(id, 0);
        assertEq(uint8(m.status), uint8(DELIVERED));
        assertEq(m.deliveredAt, first);
        assertEq(m.stateAt, block.timestamp);
        assertEq(m.deliverableUri, "ipfs://v2");
    }

    function test_Deliver_FirstDeliveryAllowedAtExactlyDuePlusGrace() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + GRACE);
        _deliver(id, 0);
        assertEq(uint8(_st(id, 0)), uint8(DELIVERED));
    }

    function test_Deliver_FirstDeliveryRejectedAfterDuePlusGrace() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.DeliveryWindowClosed.selector);
        escrow.markDelivered(id, 0, "u");
        assertEq(uint8(_st(id, 0)), uint8(FUNDED));
    }

    function test_Deliver_UriUpdateAllowedAfterWindowIfAlreadyDelivered() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        uint64 first = _ms(id, 0).deliveredAt;
        vm.warp(uint256(_due(0)) + GRACE + 100 days);
        vm.prank(seller);
        escrow.markDelivered(id, 0, "late-update");
        assertEq(_ms(id, 0).deliveredAt, first);
        assertEq(_ms(id, 0).deliverableUri, "late-update");
    }

    function test_Deliver_DuringRefundRequestRecordsDeliveryKeepsRequest() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        skip(1 days);
        _deliver(id, 0);
        TrustoraEscrow.Milestone memory m = _ms(id, 0);
        assertEq(uint8(m.status), uint8(REQ));
        assertEq(m.deliveredAt, block.timestamp);
        assertEq(m.deliverableUri, "ipfs://work");
        assertEq(m.refundReason, "not good");
    }

    function test_Deliver_DuringRefundRequestAfterWindowRejectedIfNeverDelivered() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.DeliveryWindowClosed.selector);
        escrow.markDelivered(id, 0, "u");
    }

    function test_Deliver_ValidationOrder_UriBeforeWindow() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidUri.selector);
        escrow.markDelivered(id, 0, "");
    }

    // ================================================================ releasePayment

    function test_Release_FromFunded() public {
        uint256 id = _createAccepted(2);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.PaymentReleased(id, 0, seller, _amt(0));
        _release(id, 0);
        assertEq(_bal(seller), _amt(0));
        assertEq(_bal(address(escrow)), _amt(1));
        TrustoraEscrow.Milestone memory m = _ms(id, 0);
        assertEq(uint8(m.status), uint8(RELEASED));
        assertEq(m.stateAt, block.timestamp);
        assertEq(uint8(_st(id, 1)), uint8(FUNDED));
    }

    function test_Release_FromDelivered() public {
        uint256 id = _createAccepted(1);
        _deliver(id, 0);
        _release(id, 0);
        assertEq(_bal(seller), _amt(0));
        assertEq(uint8(_st(id, 0)), uint8(RELEASED));
    }

    function test_Release_FromRefundRequestedIsFinal() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        _release(id, 0);
        assertEq(_bal(seller), _amt(0));
        assertEq(uint8(_st(id, 0)), uint8(RELEASED));
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Release_OnlyBuyer() public {
        uint256 id = _createAccepted(1);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.releasePayment(id, 0);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.releasePayment(id, 0);
    }

    function test_Release_RequiresAcceptance() public {
        uint256 id = _create(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.releasePayment(id, 0);
    }

    function test_Release_InvalidIndexAndUnknownDeal() public {
        uint256 id = _createAccepted(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.releasePayment(id, 1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.releasePayment(id + 1, 0);
    }

    function test_Release_DoubleReleaseReverts() public {
        uint256 id = _createAccepted(1);
        _release(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.releasePayment(id, 0);
        assertEq(_bal(seller), _amt(0));
    }

    function test_Release_AfterRefundReverts() public {
        uint256 id = _createAccepted(1);
        _approveRefund(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.releasePayment(id, 0);
    }

    function test_Release_WorksLongAfterDeadline() public {
        uint256 id = _createAccepted(1);
        vm.warp(uint256(_due(0)) + 365 days);
        _release(id, 0);
        assertEq(_bal(seller), _amt(0));
    }

    function test_Release_AllMilestonesDrainsEscrow() public {
        uint256 id = _createAccepted(5);
        for (uint256 i; i < 5; ++i) _release(id, i);
        assertEq(_bal(seller), _total(5));
        assertEq(_bal(address(escrow)), 0);
    }
}

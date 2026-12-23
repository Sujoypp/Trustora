// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {TrustoraEscrowTestBase} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowDisputeTest is TrustoraEscrowTestBase {
    // ---------------------------------------------------------------- dispute

    function test_Dispute_PayerImmediatelyOnSubmitted() public {
        uint256 id = _toSubmitted(arbiter);
        vm.expectEmit(true, true, true, false, address(escrow));
        emit TrustoraEscrow.MilestoneDisputed(id, 0, payer);
        _disputeBy(payer, id, 0);
        TrustoraEscrow.Milestone memory m = _m(id, 0);
        assertTrue(m.status == TrustoraEscrow.Status.Disputed);
        assertEq(m.stateAt, block.timestamp);
        assertEq(_bal(address(escrow)), 2 * AMT, "funds stay escrowed");
    }

    function test_Dispute_PayerWithoutArbiter() public {
        uint256 id = _toSubmitted(address(0));
        _disputeBy(payer, id, 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Dispute_PayeeBlockedUntilReviewWindowEnds() public {
        uint256 id = _toSubmitted(arbiter);
        skip(REVIEW - 1);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.ReviewWindowOpen.selector);
        escrow.dispute(id, 0);
        skip(1);
        vm.expectEmit(true, true, true, false, address(escrow));
        emit TrustoraEscrow.MilestoneDisputed(id, 0, payee);
        _disputeBy(payee, id, 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Dispute_PayeeAfterWindowWithoutArbiter() public {
        uint256 id = _toSubmitted(address(0));
        skip(REVIEW + 1 days);
        _disputeBy(payee, id, 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Dispute_OutsidersAndArbiterRevert() public {
        uint256 id = _toSubmitted(arbiter);
        skip(REVIEW + 1);
        address[4] memory who = [arbiter, other, stranger, address(0)];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.dispute(id, 0);
        }
    }

    function test_Dispute_StalledRevisionPayerOnlyAfterGrace() public {
        uint256 id = _toSubmitted(arbiter);
        _changes(id, 0);
        skip(GRACE);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.GracePeriodOpen.selector);
        escrow.dispute(id, 0);
        skip(1);
        _disputeBy(payer, id, 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Dispute_StalledRevisionPayeeOnlyAfterGrace() public {
        uint256 id = _toSubmitted(address(0));
        _changes(id, 0);
        skip(GRACE);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.GracePeriodOpen.selector);
        escrow.dispute(id, 0);
        skip(1);
        _disputeBy(payee, id, 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Dispute_StalledGraceMeasuredFromChangesRequestNotSubmission() public {
        uint256 id = _toSubmitted(arbiter);
        skip(20 days);
        _changes(id, 0);
        skip(1 days);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.GracePeriodOpen.selector);
        escrow.dispute(id, 0);
    }

    function test_Dispute_NeverSubmittedFundedReverts() public {
        uint256 id = _createAccepted(arbiter, 1);
        skip(DUE + GRACE + 100 days);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.dispute(id, 0);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.dispute(id, 0);
    }

    function test_Dispute_WrongStatesRevert() public {
        uint256 id = _createAccepted(arbiter, 4);
        _submit(id, 0);
        _disputeBy(payer, id, 0); // Disputed
        _submit(id, 1);
        _approve(id, 1); // Released
        _refundBy(payee, id, 2); // Refunded
        uint256[3] memory idx = [uint256(0), 1, 2];
        for (uint256 i; i < idx.length; ++i) {
            vm.prank(payer);
            vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
            escrow.dispute(id, idx[i]);
            vm.prank(payee);
            vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
            escrow.dispute(id, idx[i]);
        }
    }

    function test_Dispute_InvalidIndexUnknownId() public {
        uint256 id = _toSubmitted(arbiter);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.dispute(id, 2);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.dispute(9, 0);
    }

    // ---------------------------------------------------------------- resolve

    function test_Resolve_ZeroToPayeeRefundsPayer() public {
        uint256 id = _toDisputed(arbiter);
        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DisputeResolved(id, 0, 0, AMT);
        vm.prank(arbiter);
        escrow.resolve(id, 0, 0);
        assertEq(_bal(payer), before + AMT);
        assertEq(_bal(payee), 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Refunded);
        _assertSolvent();
    }

    function test_Resolve_PartialSplit() public {
        uint256 id = _toDisputed(arbiter);
        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DisputeResolved(id, 0, 30e6, 70e6);
        vm.prank(arbiter);
        escrow.resolve(id, 0, 30e6);
        assertEq(_bal(payee), 30e6);
        assertEq(_bal(payer), before + 70e6);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Released);
        assertEq(_m(id, 0).stateAt, block.timestamp);
        _assertSolvent();
    }

    function test_Resolve_FullToPayee() public {
        uint256 id = _toDisputed(arbiter);
        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.DisputeResolved(id, 0, AMT, 0);
        vm.prank(arbiter);
        escrow.resolve(id, 0, AMT);
        assertEq(_bal(payee), AMT);
        assertEq(_bal(payer), before);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Released);
        _assertSolvent();
    }

    function test_Resolve_RevertsAboveAmount() public {
        uint256 id = _toDisputed(arbiter);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidAmount.selector);
        escrow.resolve(id, 0, AMT + 1);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidAmount.selector);
        escrow.resolve(id, 0, type(uint256).max);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Resolve_OnlyArbiter() public {
        uint256 id = _toDisputed(arbiter);
        address[4] memory who = [payer, payee, other, address(0)];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.resolve(id, 0, 1);
        }
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
    }

    function test_Resolve_NoArbiterAgreementCannotBeResolvedByAnyone() public {
        uint256 id = _toDisputed(address(0));
        address[6] memory who = [payer, payee, arbiter, other, stranger, address(0)];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.NoArbiter.selector);
            escrow.resolve(id, 0, 0);
        }
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Disputed);
        assertEq(_bal(address(escrow)), 2 * AMT);
    }

    function test_Resolve_RevertsWhenNotDisputed() public {
        uint256 id = _createAccepted(arbiter, 3);
        _submit(id, 0);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Submitted
        escrow.resolve(id, 0, 1);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Funded
        escrow.resolve(id, 1, 1);
        _approve(id, 0);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Released
        escrow.resolve(id, 0, 1);
    }

    function test_Resolve_TwiceReverts() public {
        uint256 id = _toDisputed(arbiter);
        vm.prank(arbiter);
        escrow.resolve(id, 0, 10e6);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.resolve(id, 0, 10e6);
        assertEq(_bal(payee), 10e6);
    }

    function test_Resolve_InvalidIndexUnknownId() public {
        uint256 id = _toDisputed(arbiter);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.resolve(id, 2, 0);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.resolve(77, 0, 0);
    }

    function test_Resolve_ArbiterWorksOnPayeeInitiatedDisputeAndStalledRevision() public {
        uint256 id = _createAccepted(arbiter, 2);
        _submit(id, 0);
        skip(REVIEW);
        _disputeBy(payee, id, 0);
        vm.prank(arbiter);
        escrow.resolve(id, 0, 60e6);
        assertEq(_bal(payee), 60e6);

        _submit(id, 1);
        _changes(id, 1);
        skip(GRACE + 1);
        _disputeBy(payee, id, 1);
        vm.prank(arbiter);
        escrow.resolve(id, 1, 0);
        _assertSolvent();
    }

    // ------------------------------------------------------ settleExpiredDispute

    function test_Settle_ExactlyAtTimeoutSplitsEvenly() public {
        uint256 id = _toDisputed(arbiter);
        uint256 disputedAt = block.timestamp;
        vm.warp(disputedAt + TIMEOUT - 1);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DisputeTimeoutOpen.selector);
        escrow.settleExpiredDispute(id, 0);
        vm.warp(disputedAt + TIMEOUT);

        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.MilestoneSettled(id, 0, AMT / 2, AMT / 2);
        vm.prank(payer);
        escrow.settleExpiredDispute(id, 0);
        assertEq(_bal(payee), AMT / 2);
        assertEq(_bal(payer), before + AMT / 2);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Released);
        _assertSolvent();
    }

    function test_Settle_PayeeCanSettleToo_NoArbiter() public {
        uint256 id = _toDisputed(address(0));
        skip(TIMEOUT);
        vm.prank(payee);
        escrow.settleExpiredDispute(id, 0);
        assertEq(_bal(payee), AMT / 2);
    }

    function test_Settle_OddAmountGivesPayerFloorAndPayeeRemainder() public {
        uint128[] memory a = new uint128[](1);
        a[0] = 101;
        uint256 id = _createFull(payer, payee, address(0), a);
        _accept(id);
        _submit(id, 0);
        _disputeBy(payer, id, 0);
        skip(TIMEOUT);
        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.MilestoneSettled(id, 0, 51, 50);
        vm.prank(payee);
        escrow.settleExpiredDispute(id, 0);
        assertEq(_bal(payer), before + 50);
        assertEq(_bal(payee), 51);
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Settle_OneUnitGoesEntirelyToPayee() public {
        uint128[] memory a = new uint128[](1);
        a[0] = 1;
        uint256 id = _createFull(payer, payee, address(0), a);
        _accept(id);
        _submit(id, 0);
        _disputeBy(payer, id, 0);
        skip(TIMEOUT);
        uint256 before = _bal(payer);
        vm.prank(payer);
        escrow.settleExpiredDispute(id, 0);
        assertEq(_bal(payee), 1);
        assertEq(_bal(payer), before);
    }

    function test_Settle_OnlyParties() public {
        uint256 id = _toDisputed(arbiter);
        skip(TIMEOUT);
        address[3] memory who = [arbiter, other, stranger];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.settleExpiredDispute(id, 0);
        }
    }

    function test_Settle_RepeatReverts() public {
        uint256 id = _toDisputed(arbiter);
        skip(TIMEOUT);
        vm.prank(payer);
        escrow.settleExpiredDispute(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.settleExpiredDispute(id, 0);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.settleExpiredDispute(id, 0);
        assertEq(_bal(payee), AMT / 2);
    }

    function test_Settle_RevertsWhenNotDisputed() public {
        uint256 id = _toSubmitted(arbiter);
        skip(TIMEOUT);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Submitted
        escrow.settleExpiredDispute(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Funded
        escrow.settleExpiredDispute(id, 1);
    }

    function test_Settle_ArbiterResolveBeforeTimeoutBlocksSettle() public {
        uint256 id = _toDisputed(arbiter);
        vm.prank(arbiter);
        escrow.resolve(id, 0, AMT);
        skip(TIMEOUT);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.settleExpiredDispute(id, 0);
        assertEq(_bal(payee), AMT);
    }

    function test_Settle_TimeoutMeasuredFromDisputeNotSubmission() public {
        uint256 id = _toSubmitted(arbiter);
        skip(25 days);
        _disputeBy(payer, id, 0);
        skip(10 days); // 35 days after submission but only 10 after dispute
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DisputeTimeoutOpen.selector);
        escrow.settleExpiredDispute(id, 0);
    }

    function test_Settle_InvalidIndexUnknownId() public {
        uint256 id = _toDisputed(arbiter);
        skip(TIMEOUT);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.settleExpiredDispute(id, 2);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.settleExpiredDispute(55, 0);
    }
}

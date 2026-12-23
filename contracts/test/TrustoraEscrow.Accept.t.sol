// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {TrustoraEscrowTestBase, BlocklistToken} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowAcceptDeclineTest is TrustoraEscrowTestBase {
    // ----------------------------------------------------------------- accept

    function test_Accept_PayeeAccepts() public {
        uint256 id = _create(arbiter, 1);
        vm.expectEmit(true, true, false, false, address(escrow));
        emit TrustoraEscrow.AgreementAccepted(id, payee);
        _accept(id);
        assertTrue(escrow.getAgreement(id).accepted);
    }

    function test_Accept_RevertsForNonPayee() public {
        uint256 id = _create(arbiter, 1);
        address[4] memory who = [payer, arbiter, other, address(0)];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.accept(id);
        }
        assertFalse(escrow.getAgreement(id).accepted);
    }

    function test_Accept_RevertsTwice() public {
        uint256 id = _createAccepted(address(0), 1);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.AlreadyAccepted.selector);
        escrow.accept(id);
    }

    function test_Accept_RevertsAfterCancel() public {
        uint256 id = _create(address(0), 1);
        vm.prank(payer);
        escrow.decline(id);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.accept(id);
    }

    function test_Accept_RevertsUnknownId() public {
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.accept(1);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.accept(0);
    }

    // ---------------------------------------------------------------- decline

    function test_Decline_PayerRefundsEverything() public {
        uint256 id = _create(arbiter, 3);
        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.AgreementCancelled(id, payer, 3 * AMT);
        vm.prank(payer);
        escrow.decline(id);

        assertEq(_bal(payer), before + 3 * AMT);
        assertEq(_bal(address(escrow)), 0);
        assertTrue(escrow.getAgreement(id).cancelled);
        for (uint256 i; i < 3; ++i) {
            assertTrue(_st(id, i) == TrustoraEscrow.Status.Refunded);
        }
        _assertSolvent();
    }

    function test_Decline_PayeeRefundsPayerInFull() public {
        uint256 id = _create(address(0), 2);
        uint256 payerBefore = _bal(payer);
        uint256 payeeBefore = _bal(payee);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.AgreementCancelled(id, payee, 2 * AMT);
        vm.prank(payee);
        escrow.decline(id);
        assertEq(_bal(payer), payerBefore + 2 * AMT);
        assertEq(_bal(payee), payeeBefore);
    }

    function test_Decline_EmitsRefundEventPerMilestone() public {
        uint256 id = _create(address(0), 2);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.MilestoneRefunded(id, 0, payer, AMT, 3);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.MilestoneRefunded(id, 1, payer, AMT, 3);
        vm.prank(payer);
        escrow.decline(id);
    }

    function test_Decline_RevertsForOutsiders() public {
        uint256 id = _create(arbiter, 1);
        address[3] memory who = [arbiter, other, stranger];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.decline(id);
        }
        assertEq(_bal(address(escrow)), AMT);
    }

    function test_Decline_RevertsAfterAccept() public {
        uint256 id = _createAccepted(address(0), 1);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.AlreadyAccepted.selector);
        escrow.decline(id);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.AlreadyAccepted.selector);
        escrow.decline(id);
        assertEq(_bal(address(escrow)), AMT);
    }

    function test_Decline_RevertsTwice() public {
        uint256 id = _create(address(0), 1);
        vm.prank(payer);
        escrow.decline(id);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.decline(id);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.decline(id);
    }

    function test_Decline_RevertsUnknownId() public {
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.decline(7);
    }

    function test_Decline_AfterPartialPayeeRefundReportsOnlyOutstanding() public {
        uint256 id = _create(address(0), 3);
        _refundBy(payee, id, 0); // payee voluntarily refunds milestone 0 before accepting
        uint256 before = _bal(payer);

        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.AgreementCancelled(id, payer, 2 * AMT);
        vm.prank(payer);
        escrow.decline(id);

        assertEq(_bal(payer), before + 2 * AMT);
        assertEq(_bal(address(escrow)), 0);
        _assertSolvent();
    }

    function test_Decline_AfterAllMilestonesRefundedReportsZeroAndPaysNothing() public {
        uint256 id = _create(address(0), 2);
        _refundBy(payee, id, 0);
        _refundBy(payee, id, 1);
        uint256 before = _bal(payer);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.AgreementCancelled(id, payer, 0);
        vm.prank(payer);
        escrow.decline(id);
        assertEq(_bal(payer), before);
        assertEq(escrow.claimable(payer), 0);
    }

    function test_Decline_BlockedPayerGetsCreditInsteadOfRevert() public {
        BlocklistToken blk = new BlocklistToken();
        _use(address(blk));
        uint256 id = _create(address(0), 2);
        blk.setBlocked(payer, true);

        vm.expectEmit(true, false, false, true, address(escrow));
        emit TrustoraEscrow.PayoutCredited(payer, 2 * AMT);
        vm.prank(payee);
        escrow.decline(id);

        assertEq(escrow.claimable(payer), 2 * AMT);
        assertTrue(escrow.getAgreement(id).cancelled);
        assertEq(_bal(address(escrow)), 2 * AMT);
        _assertSolvent();
    }

    function test_CancelledAgreement_BlocksFurtherActions() public {
        uint256 id = _create(arbiter, 1);
        vm.prank(payer);
        escrow.decline(id);

        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.submit(id, 0, "ipfs://x", bytes32(0));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.approve(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.Cancelled.selector);
        escrow.refund(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.dispute(id, 0);
        vm.prank(arbiter);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.resolve(id, 0, 0);
    }

    function test_UnacceptedAgreement_BlocksWorkflowCalls() public {
        uint256 id = _create(arbiter, 1);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.submit(id, 0, "ipfs://x", bytes32(0));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.approve(id, 0);
        skip(DUE + GRACE + 1);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.refund(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.dispute(id, 0);
    }
}

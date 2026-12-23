// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {TrustoraEscrowTestBase} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowSubmitTest is TrustoraEscrowTestBase {
    bytes32 internal constant H = keccak256("deliverable");

    function _s(uint256 n) internal pure returns (string memory) {
        bytes memory b = new bytes(n);
        for (uint256 i; i < n; ++i) b[i] = "u";
        return string(b);
    }

    // ----------------------------------------------------------------- submit

    function test_Submit_RecordsWorkAndEmits() public {
        uint256 id = _createAccepted(arbiter, 2);
        skip(1 days);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.WorkSubmitted(id, 0, "ipfs://deliverable", H);
        _submit(id, 0);

        TrustoraEscrow.Milestone memory m = _m(id, 0);
        assertTrue(m.status == TrustoraEscrow.Status.Submitted);
        assertEq(m.submittedAt, block.timestamp);
        assertEq(m.stateAt, block.timestamp);
        assertEq(m.deliverableUri, "ipfs://deliverable");
        assertEq(m.deliverableHash, H);
        assertTrue(m.everSubmitted);
        assertTrue(_st(id, 1) == TrustoraEscrow.Status.Funded);
    }

    function test_Submit_OnlyPayee() public {
        uint256 id = _createAccepted(arbiter, 1);
        address[3] memory who = [payer, arbiter, other];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.submit(id, 0, "ipfs://x", H);
        }
    }

    function test_Submit_RevertsBeforeAcceptance() public {
        uint256 id = _create(arbiter, 1);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.NotAccepted.selector);
        escrow.submit(id, 0, "ipfs://x", H);
    }

    function test_Submit_RevertsWhenAlreadySubmitted() public {
        uint256 id = _toSubmitted(arbiter);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.submit(id, 0, "ipfs://again", H);
    }

    function test_Submit_RevertsWhenDisputedReleasedRefunded() public {
        uint256 id = _createAccepted(arbiter, 3);
        _submit(id, 0);
        _disputeBy(payer, id, 0); // Disputed
        _submit(id, 1);
        _approve(id, 1); // Released
        _refundBy(payee, id, 2); // Refunded
        for (uint256 i; i < 3; ++i) {
            vm.prank(payee);
            vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
            escrow.submit(id, i, "ipfs://x", H);
        }
    }

    function test_Submit_RevertsInvalidIndexAndUnknownId() public {
        uint256 id = _createAccepted(arbiter, 2);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.submit(id, 2, "ipfs://x", H);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.submit(99, 0, "ipfs://x", H);
    }

    function test_Submit_UriLimits() public {
        uint256 id = _createAccepted(arbiter, 2);
        string memory empty = "";
        string memory ok200 = _s(200);
        string memory bad201 = _s(201);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.InvalidUri.selector);
        escrow.submit(id, 0, empty, H);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.InvalidUri.selector);
        escrow.submit(id, 0, bad201, H);
        vm.prank(payee);
        escrow.submit(id, 0, ok200, H);
        assertEq(bytes(_m(id, 0).deliverableUri).length, 200);
    }

    function test_Submit_FirstSubmissionAllowedUntilDueAtPlusGrace() public {
        uint256 id = _createAccepted(arbiter, 1);
        uint256 due = _m(id, 0).dueAt;
        vm.warp(due + GRACE);
        _submit(id, 0);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Submitted);
    }

    function test_Submit_FirstSubmissionRevertsAfterWindow() public {
        uint256 id = _createAccepted(arbiter, 1);
        uint256 due = _m(id, 0).dueAt;
        vm.warp(due + GRACE + 1);
        vm.prank(payee);
        vm.expectRevert(TrustoraEscrow.SubmissionWindowClosed.selector);
        escrow.submit(id, 0, "ipfs://x", H);
        assertFalse(_m(id, 0).everSubmitted);
    }

    function test_Submit_ResubmissionAllowedAfterChangesEvenPastWindow() public {
        uint256 id = _createAccepted(arbiter, 1);
        _submit(id, 0);
        _changes(id, 0);
        uint256 due = _m(id, 0).dueAt;
        vm.warp(due + GRACE + 365 days);
        vm.prank(payee);
        escrow.submit(id, 0, "ipfs://v2", keccak256("v2"));
        TrustoraEscrow.Milestone memory m = _m(id, 0);
        assertTrue(m.status == TrustoraEscrow.Status.Submitted);
        assertEq(m.deliverableUri, "ipfs://v2");
        assertEq(m.deliverableHash, keccak256("v2"));
    }

    // --------------------------------------------------------- requestChanges

    function test_RequestChanges_ReturnsToFundedKeepingHistory() public {
        uint256 id = _toSubmitted(arbiter);
        skip(2 days);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit TrustoraEscrow.ChangesRequested(id, 0, "please fix");
        _changes(id, 0);

        TrustoraEscrow.Milestone memory m = _m(id, 0);
        assertTrue(m.status == TrustoraEscrow.Status.Funded);
        assertTrue(m.everSubmitted);
        assertEq(m.submittedAt, 0);
        assertEq(m.deliverableHash, bytes32(0));
        assertEq(m.deliverableUri, "");
        assertEq(m.stateAt, block.timestamp);
        assertEq(_bal(address(escrow)), 2 * AMT);
    }

    function test_RequestChanges_OnlyPayer() public {
        uint256 id = _toSubmitted(arbiter);
        address[3] memory who = [payee, arbiter, other];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.requestChanges(id, 0, "no");
        }
    }

    function test_RequestChanges_OnlyWhenSubmitted() public {
        uint256 id = _createAccepted(arbiter, 3);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Funded
        escrow.requestChanges(id, 0, "no");

        _submit(id, 1);
        _disputeBy(payer, id, 1);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Disputed
        escrow.requestChanges(id, 1, "no");

        _submit(id, 2);
        _approve(id, 2);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector); // Released
        escrow.requestChanges(id, 2, "no");
    }

    function test_RequestChanges_ReasonLimit() public {
        uint256 id = _createAccepted(arbiter, 1);
        _submit(id, 0);
        string memory bad = _s(141);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.ReasonTooLong.selector);
        escrow.requestChanges(id, 0, bad);
        string memory ok = _s(140);
        vm.prank(payer);
        escrow.requestChanges(id, 0, ok);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Funded);
    }

    function test_RequestChanges_EmptyReasonAllowed() public {
        uint256 id = _toSubmitted(arbiter);
        vm.prank(payer);
        escrow.requestChanges(id, 0, "");
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Funded);
    }

    function test_RequestChanges_InvalidIndexAndUnknownId() public {
        uint256 id = _toSubmitted(arbiter);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.requestChanges(id, 5, "x");
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.requestChanges(50, 0, "x");
    }

    function test_RequestChanges_CanLoopMultipleTimes() public {
        uint256 id = _createAccepted(arbiter, 1);
        for (uint256 r; r < 3; ++r) {
            _submit(id, 0);
            _changes(id, 0);
            assertTrue(_m(id, 0).everSubmitted);
        }
    }

    // ---------------------------------------------------------------- approve

    function test_Approve_PaysPayeeAndEmits() public {
        uint256 id = _toSubmitted(arbiter);
        uint256 before = _bal(payee);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.MilestoneReleased(id, 0, payee, AMT, 0);
        _approve(id, 0);
        assertEq(_bal(payee), before + AMT);
        assertEq(_bal(address(escrow)), AMT);
        assertTrue(_st(id, 0) == TrustoraEscrow.Status.Released);
        assertEq(_m(id, 0).stateAt, block.timestamp);
        _assertSolvent();
    }

    function test_Approve_WorksOnDisputedWithAndWithoutArbiter() public {
        uint256 a = _toDisputed(arbiter);
        _approve(a, 0);
        assertTrue(_st(a, 0) == TrustoraEscrow.Status.Released);
        uint256 b = _toDisputed(address(0));
        _approve(b, 0);
        assertTrue(_st(b, 0) == TrustoraEscrow.Status.Released);
        assertEq(_bal(payee), 2 * AMT);
    }

    function test_Approve_OnlyPayer() public {
        uint256 id = _toSubmitted(arbiter);
        address[4] memory who = [payee, arbiter, other, address(0)];
        for (uint256 i; i < who.length; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
            escrow.approve(id, 0);
        }
        assertEq(_bal(payee), 0);
    }

    function test_Approve_NeverSubmittedCannotBeApproved() public {
        uint256 id = _createAccepted(arbiter, 1);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approve(id, 0);
    }

    function test_Approve_AfterChangesRequestedRevertsUntilResubmitted() public {
        uint256 id = _toSubmitted(arbiter);
        _changes(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approve(id, 0);
        _submit(id, 0);
        _approve(id, 0);
        assertEq(_bal(payee), AMT);
    }

    function test_Approve_DoubleApproveReverts() public {
        uint256 id = _toSubmitted(arbiter);
        _approve(id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approve(id, 0);
        assertEq(_bal(payee), AMT);
    }

    function test_Approve_RevertsOnRefunded() public {
        uint256 id = _toSubmitted(arbiter);
        _refundBy(payee, id, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        escrow.approve(id, 0);
    }

    function test_Approve_InvalidIndexUnknownId() public {
        uint256 id = _toSubmitted(arbiter);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidIndex.selector);
        escrow.approve(id, 2);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.approve(id + 1, 0);
    }

    function test_Approve_AllMilestonesDrainsEscrow() public {
        uint256 id = _createAccepted(address(0), 3);
        for (uint256 i; i < 3; ++i) {
            _submit(id, i);
            _approve(id, i);
        }
        assertEq(_bal(address(escrow)), 0);
        assertEq(_bal(payee), 3 * AMT);
    }
}

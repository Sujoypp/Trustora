// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {
    TrustoraEscrowTestBase,
    FeeToken,
    ReturnFalseToken,
    NoReturnToken,
    ITok
} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowCreateTest is TrustoraEscrowTestBase {
    // ------------------------------------------------------------ constructor

    function test_Constructor_RevertsOnZeroToken() public {
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        new TrustoraEscrow(address(0));
    }

    function test_Constructor_StoresTokenAndConstants() public view {
        assertEq(escrow.usdc(), address(usdc));
        assertEq(escrow.nextId(), 1);
        assertEq(escrow.MAX_MILESTONES(), 10);
        assertEq(escrow.MAX_TITLE_BYTES(), 80);
        assertEq(escrow.MAX_DESCRIPTION_BYTES(), 140);
        assertEq(escrow.MAX_URI_BYTES(), 200);
        assertEq(escrow.MAX_REASON_BYTES(), 140);
        assertEq(escrow.REVIEW_WINDOW(), 7 days);
        assertEq(escrow.GRACE_PERIOD(), 7 days);
        assertEq(escrow.DISPUTE_TIMEOUT(), 30 days);
    }

    // ------------------------------------------------------------- happy path

    function test_Create_StoresAgreementAndMilestonesAndFunds() public {
        uint128[] memory a = new uint128[](3);
        a[0] = 100e6;
        a[1] = 250e6;
        a[2] = 1;
        uint256 total = 350e6 + 1;
        uint256 payerBefore = _bal(payer);

        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.AgreementCreated(1, payer, payee, arbiter, total, 3, TITLE);
        uint256 id = _createFull(payer, payee, arbiter, a);

        assertEq(id, 1);
        assertEq(escrow.nextId(), 2);
        TrustoraEscrow.Agreement memory ag = escrow.getAgreement(id);
        assertEq(ag.payer, payer);
        assertEq(ag.payee, payee);
        assertEq(ag.arbiter, arbiter);
        assertFalse(ag.accepted);
        assertFalse(ag.cancelled);
        assertEq(ag.createdAt, block.timestamp);
        assertEq(ag.createdBlock, block.number);
        assertEq(ag.milestoneCount, 3);
        assertEq(ag.total, total);
        assertEq(ag.title, TITLE);

        TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
        assertEq(ms.length, 3);
        for (uint256 i; i < 3; ++i) {
            assertEq(ms[i].amount, a[i]);
            assertEq(ms[i].dueAt, block.timestamp + DUE);
            assertEq(ms[i].stateAt, block.timestamp);
            assertEq(ms[i].submittedAt, 0);
            assertTrue(ms[i].status == TrustoraEscrow.Status.Funded);
            assertFalse(ms[i].everSubmitted);
            assertEq(ms[i].description, "Milestone");
        }
        assertEq(_bal(address(escrow)), total);
        assertEq(_bal(payer), payerBefore - total);
        _assertSolvent();
    }

    function test_Create_AllowsNoArbiter() public {
        uint256 id = _create(address(0), 1);
        assertEq(escrow.getAgreement(id).arbiter, address(0));
    }

    function test_Create_IdsIncrement() public {
        assertEq(_create(address(0), 1), 1);
        assertEq(_create(address(0), 1), 2);
        assertEq(_create(arbiter, 2), 3);
        assertEq(escrow.nextId(), 4);
    }

    function test_Create_AllowsTenMilestones() public {
        uint256 id = _create(address(0), 10);
        assertEq(escrow.getAgreement(id).milestoneCount, 10);
        assertEq(_bal(address(escrow)), 10 * AMT);
    }

    // ------------------------------------------------------------- addresses

    function test_Create_RevertsZeroPayee() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        escrow.create(address(0), address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsSelfPayee() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        escrow.create(payer, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsContractPayee() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        escrow.create(address(escrow), address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsArbiterIsPayer() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArbiter.selector);
        escrow.create(payee, payer, TITLE, d, a, t);
    }

    function test_Create_RevertsArbiterIsPayee() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArbiter.selector);
        escrow.create(payee, payee, TITLE, d, a, t);
    }

    function test_Create_RevertsArbiterIsContract() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArbiter.selector);
        escrow.create(payee, address(escrow), TITLE, d, a, t);
    }

    // ----------------------------------------------------------------- title

    function test_Create_RevertsEmptyTitle() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidTitle.selector);
        escrow.create(payee, address(0), "", d, a, t);
    }

    function test_Create_TitleLimit80Bytes() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        string memory ok80 = _str(80);
        vm.prank(payer);
        uint256 id = escrow.create(payee, address(0), ok80, d, a, t);
        assertEq(bytes(escrow.getAgreement(id).title).length, 80);

        string memory bad81 = _str(81);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidTitle.selector);
        escrow.create(payee, address(0), bad81, d, a, t);
    }

    function test_Create_TitleLimitCountsBytesNotChars() public {
        (string[] memory d, uint64[] memory t) = _build(_amts(1, 1e6), uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(1, 1e6);
        // 41 two-byte characters = 82 bytes
        bytes memory raw = new bytes(82);
        for (uint256 i; i < 41; ++i) {
            raw[2 * i] = 0xC3;
            raw[2 * i + 1] = 0xA9;
        }
        string memory title = string(raw);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidTitle.selector);
        escrow.create(payee, address(0), title, d, a, t);
    }

    // ---------------------------------------------------------------- arrays

    function test_Create_RevertsZeroMilestones() public {
        uint128[] memory a = new uint128[](0);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsElevenMilestones() public {
        uint128[] memory a = _amts(11, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsDescriptionsLengthMismatch() public {
        uint128[] memory a = _amts(2, 1e6);
        (, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        string[] memory d = new string[](1);
        d[0] = "x";
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsDeadlinesLengthMismatch() public {
        uint128[] memory a = _amts(2, 1e6);
        (string[] memory d,) = _build(a, uint64(block.timestamp + DUE));
        uint64[] memory t = new uint64[](3);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsAmountsShorterThanOthers() public {
        uint128[] memory a3 = _amts(3, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a3, uint64(block.timestamp + DUE));
        uint128[] memory a = _amts(2, 1e6);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    // ---------------------------------------------------- amounts and deadlines

    function test_Create_RevertsZeroAmount() public {
        uint128[] memory a = _amts(2, 1e6);
        a[1] = 0;
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.InvalidAmount.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsDeadlineInPast() public {
        uint128[] memory a = _amts(1, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp - 1));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsDeadlineEqualsNow() public {
        uint128[] memory a = _amts(1, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsZeroDeadline() public {
        uint128[] memory a = _amts(1, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, 0);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_RevertsIfAnySingleDeadlineInvalid() public {
        uint128[] memory a = _amts(3, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        t[2] = 0;
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_AcceptsDeadlineOneSecondAhead() public {
        uint128[] memory a = _amts(1, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + 1));
        vm.prank(payer);
        uint256 id = escrow.create(payee, address(0), TITLE, d, a, t);
        assertEq(_m(id, 0).dueAt, block.timestamp + 1);
    }

    function test_Create_DescriptionLimit140Bytes() public {
        uint128[] memory a = _amts(1, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        d[0] = _str(140);
        vm.prank(payer);
        uint256 id = escrow.create(payee, address(0), TITLE, d, a, t);
        assertEq(bytes(_m(id, 0).description).length, 140);

        d[0] = _str(141);
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.DescriptionTooLong.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_EmptyDescriptionAllowed() public {
        uint128[] memory a = _amts(1, 1e6);
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        d[0] = "";
        vm.prank(payer);
        uint256 id = escrow.create(payee, address(0), TITLE, d, a, t);
        assertEq(_m(id, 0).description, "");
    }

    // --------------------------------------------------------------- funding

    function test_Create_RevertsWithoutAllowance() public {
        vm.prank(payer);
        usdc.approve(address(escrow), AMT - 1);
        uint128[] memory a = _amts(1, uint128(AMT));
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
        assertEq(escrow.nextId(), 1);
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Create_RevertsWithoutBalance() public {
        uint128[] memory a = _amts(1, uint128(2_000_000e6));
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
        assertEq(escrow.nextId(), 1);
        assertEq(escrow.idsOf(payer).length, 0);
    }

    function test_Create_RevertsFeeOnTransferToken() public {
        _use(address(new FeeToken()));
        uint128[] memory a = _amts(1, uint128(AMT));
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.IncorrectDeposit.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
        assertEq(_bal(address(escrow)), 0);
    }

    function test_Create_RevertsWhenTokenReturnsFalse() public {
        ReturnFalseToken tok = new ReturnFalseToken();
        _use(address(tok));
        tok.setFail(false, true);
        uint128[] memory a = _amts(1, uint128(AMT));
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    function test_Create_WorksWithNoReturnDataToken() public {
        _use(address(new NoReturnToken()));
        uint256 id = _create(arbiter, 2);
        assertEq(_bal(address(escrow)), 2 * AMT);
        assertEq(escrow.getAgreement(id).total, 2 * AMT);
    }

    function test_Create_RevertsWhenTokenHasNoBalanceOf() public {
        // an EOA as the token: staticcall succeeds with empty return data
        escrow = new TrustoraEscrow(makeAddr("notAToken"));
        uint128[] memory a = _amts(1, uint128(AMT));
        (string[] memory d, uint64[] memory t) = _build(a, uint64(block.timestamp + DUE));
        vm.prank(payer);
        vm.expectRevert(TrustoraEscrow.BalanceQueryFailed.selector);
        escrow.create(payee, address(0), TITLE, d, a, t);
    }

    // ----------------------------------------------------------------- views

    function test_IdsOf_ReturnsIdsForBothParties() public {
        usdc.mint(other, 10e6);
        usdc.mint(payee, 10e6);
        vm.prank(other);
        usdc.approve(address(escrow), type(uint256).max);
        vm.prank(payee);
        usdc.approve(address(escrow), type(uint256).max);
        uint256 id1 = _create(address(0), 1);
        uint256 id2 = _createFull(other, payee, address(0), _amts(1, 1e6));
        uint256 id3 = _createFull(payee, payer, address(0), _amts(1, 1e6));

        uint256[] memory p = escrow.idsOf(payer);
        assertEq(p.length, 2);
        assertEq(p[0], id1);
        assertEq(p[1], id3);

        uint256[] memory q = escrow.idsOf(payee);
        assertEq(q.length, 3);
        assertEq(q[0], id1);
        assertEq(q[1], id2);
        assertEq(q[2], id3);

        assertEq(escrow.idsOf(other).length, 1);
        assertEq(escrow.idsOf(arbiter).length, 0);
        assertEq(escrow.idsOf(stranger).length, 0);
    }

    function test_Views_RevertForUnknownId() public {
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getAgreement(1);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getMilestones(0);
        _create(address(0), 1);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getAgreement(2);
    }

    function _str(uint256 n) internal pure returns (string memory) {
        bytes memory b = new bytes(n);
        for (uint256 i; i < n; ++i) b[i] = "a";
        return string(b);
    }
}

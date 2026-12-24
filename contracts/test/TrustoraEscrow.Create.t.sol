// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {
    EscrowBase,
    MockERC20,
    NoReturnERC20,
    FalseERC20,
    WeirdReturnERC20,
    FeeERC20,
    DummyContract
} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowCreateTest is EscrowBase {
    // ------------------------------------------------------------ constructor

    function test_Constructor_StoresUsdcAndConstants() public view {
        assertEq(escrow.usdc(), address(token));
        assertEq(escrow.nextId(), 1);
        assertEq(escrow.MAX_MILESTONES(), 10);
        assertEq(escrow.MAX_TITLE_BYTES(), 80);
        assertEq(escrow.MAX_DESCRIPTION_BYTES(), 140);
        assertEq(escrow.MAX_URI_BYTES(), 200);
        assertEq(escrow.MAX_REASON_BYTES(), 140);
        assertEq(escrow.GRACE_PERIOD(), 7 days);
    }

    function test_Constructor_RevertsOnZeroToken() public {
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        new TrustoraEscrow(address(0));
    }

    // ------------------------------------------------------------ happy path

    function test_CreateDeal_HappyPath() public {
        uint256 total = _total(3);
        uint256 buyerBefore = _bal(buyer);
        uint256 id = _create(3);

        assertEq(id, 1);
        assertEq(escrow.nextId(), 2);
        assertEq(_bal(address(escrow)), total);
        assertEq(_bal(buyer), buyerBefore - total);

        TrustoraEscrow.Deal memory d = escrow.getDeal(id);
        assertEq(d.buyer, buyer);
        assertEq(d.seller, seller);
        assertFalse(d.accepted);
        assertFalse(d.cancelled);
        assertEq(d.createdAt, T0);
        assertEq(d.createdBlock, block.number);
        assertEq(d.milestoneCount, 3);
        assertEq(d.total, total);
        assertEq(d.title, "Deal");

        TrustoraEscrow.Milestone[] memory ms = escrow.getMilestones(id);
        assertEq(ms.length, 3);
        for (uint256 i; i < 3; ++i) {
            assertEq(ms[i].amount, _amt(i));
            assertEq(ms[i].dueAt, _due(i));
            assertEq(ms[i].deliveredAt, 0);
            assertEq(ms[i].stateAt, T0);
            assertEq(uint8(ms[i].status), uint8(TrustoraEscrow.Status.Funded));
            assertEq(ms[i].description, "milestone");
            assertEq(bytes(ms[i].deliverableUri).length, 0);
            assertEq(bytes(ms[i].refundReason).length, 0);
        }
    }

    function test_CreateDeal_EmitsDealCreated() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(2);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit TrustoraEscrow.DealCreated(1, buyer, seller, _total(2), 2, "Deal");
        vm.prank(buyer);
        escrow.createDeal(seller, "Deal", d, a, t);
    }

    function test_CreateDeal_IdsIncrementAndViewsTrackBothParties() public {
        uint256 id1 = _create(1);
        uint256 id2 = _createOn(escrow, buyer, other, 1);
        _fund(token, escrow, other, 1_000e6);
        uint256 id3 = _createOn(escrow, other, seller, 1);
        assertEq(id1, 1);
        assertEq(id2, 2);
        assertEq(id3, 3);

        uint256[] memory b = escrow.dealIdsOf(buyer);
        assertEq(b.length, 2);
        assertEq(b[0], 1);
        assertEq(b[1], 2);

        uint256[] memory s = escrow.dealIdsOf(seller);
        assertEq(s.length, 2);
        assertEq(s[0], 1);
        assertEq(s[1], 3);

        uint256[] memory o = escrow.dealIdsOf(other);
        assertEq(o.length, 2);
        assertEq(o[0], 2);
        assertEq(o[1], 3);

        assertEq(escrow.dealIdsOf(stranger).length, 0);
    }

    function test_CreateDeal_TenMilestonesAllowed() public {
        uint256 id = _create(10);
        assertEq(escrow.getDeal(id).milestoneCount, 10);
        assertEq(_bal(address(escrow)), _total(10));
    }

    function test_CreateDeal_ContractSellerAllowed() public {
        address c = address(new DummyContract());
        uint256 id = _createOn(escrow, buyer, c, 1);
        assertEq(escrow.getDeal(id).seller, c);
    }

    function test_CreateDeal_BoundaryTitleAndDescription() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        d[0] = _str(140);
        vm.prank(buyer);
        escrow.createDeal(seller, _str(80), d, a, t);
        assertEq(bytes(escrow.getDeal(1).title).length, 80);
        assertEq(bytes(_ms(1, 0).description).length, 140);
    }

    function test_CreateDeal_EmptyDescriptionAllowed() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        d[0] = "";
        vm.prank(buyer);
        escrow.createDeal(seller, "T", d, a, t);
        assertEq(bytes(_ms(1, 0).description).length, 0);
    }

    // ------------------------------------------------------------ validation

    function test_RevertWhen_SellerZero() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        escrow.createDeal(address(0), "T", d, a, t);
    }

    function test_RevertWhen_SellerIsBuyer() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        escrow.createDeal(buyer, "T", d, a, t);
    }

    function test_RevertWhen_SellerIsEscrow() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        address e = address(escrow);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        escrow.createDeal(e, "T", d, a, t);
    }

    function test_RevertWhen_TitleEmpty() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidTitle.selector);
        escrow.createDeal(seller, "", d, a, t);
    }

    function test_RevertWhen_TitleTooLong() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        string memory title = _str(81);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidTitle.selector);
        escrow.createDeal(seller, title, d, a, t);
    }

    function test_RevertWhen_NoMilestones() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_ElevenMilestones() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(11);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_DescriptionsLengthMismatch() public {
        (, uint128[] memory a, uint64[] memory t) = _arrays(2);
        (string[] memory d3,,) = _arrays(3);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d3, a, t);
        (string[] memory d1,,) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d1, a, t);
    }

    function test_RevertWhen_DueAtsLengthMismatch() public {
        (string[] memory d, uint128[] memory a,) = _arrays(2);
        (,, uint64[] memory t3) = _arrays(3);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d, a, t3);
        (,, uint64[] memory t1) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d, a, t1);
    }

    function test_RevertWhen_AmountsLongerThanOthers() public {
        (string[] memory d,, uint64[] memory t) = _arrays(2);
        (, uint128[] memory a3,) = _arrays(3);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidArrays.selector);
        escrow.createDeal(seller, "T", d, a3, t);
    }

    function test_RevertWhen_AnyAmountZero() public {
        for (uint256 k; k < 3; ++k) {
            (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(3);
            a[k] = 0;
            vm.prank(buyer);
            vm.expectRevert(TrustoraEscrow.InvalidAmount.selector);
            escrow.createDeal(seller, "T", d, a, t);
        }
    }

    function test_RevertWhen_DeadlineZero() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(2);
        t[1] = 0;
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_DeadlineInPastOrNow() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        t[0] = uint64(T0 - 1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.createDeal(seller, "T", d, a, t);
        t[0] = uint64(T0); // == block.timestamp is not in the future
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.DeadlineRequired.selector);
        escrow.createDeal(seller, "T", d, a, t);
        t[0] = uint64(T0 + 1); // strictly future is OK
        vm.prank(buyer);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_DescriptionTooLong() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(2);
        d[1] = _str(141);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.DescriptionTooLong.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    // ------------------------------------------------------------ funding

    function test_RevertWhen_NoAllowance() public {
        vm.prank(buyer);
        token.approve(address(escrow), 0);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_AllowanceOneShort() public {
        vm.prank(buyer);
        token.approve(address(escrow), _total(2) - 1);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(2);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_BalanceInsufficient() public {
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(stranger);
        token.approve(address(escrow), type(uint256).max);
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        escrow.createDeal(seller, "T", d, a, t);
    }

    function test_FailedCreateLeavesNoState() public {
        vm.prank(buyer);
        token.approve(address(escrow), 0);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert();
        escrow.createDeal(seller, "T", d, a, t);
        assertEq(escrow.nextId(), 1);
        assertEq(escrow.dealIdsOf(buyer).length, 0);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getDeal(1);
    }

    function test_RevertWhen_FeeOnTransferToken() public {
        FeeERC20 fee = new FeeERC20();
        TrustoraEscrow e = new TrustoraEscrow(address(fee));
        _fund(fee, e, buyer, 1_000e6);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.IncorrectDeposit.selector);
        e.createDeal(seller, "T", d, a, t);
    }

    function test_FeeToken_ZeroFeeBehavesNormally() public {
        FeeERC20 fee = new FeeERC20();
        fee.setFee(0);
        TrustoraEscrow e = new TrustoraEscrow(address(fee));
        _fund(fee, e, buyer, 1_000e6);
        uint256 id = _createOn(e, buyer, seller, 1);
        assertEq(fee.balanceOf(address(e)), AMT);
        assertEq(e.getDeal(id).total, AMT);
    }

    function test_RevertWhen_TokenReturnsFalseOnTransferFrom() public {
        FalseERC20 f = new FalseERC20();
        TrustoraEscrow e = new TrustoraEscrow(address(f));
        _fund(f, e, buyer, 1_000e6);
        f.setFail(false, true);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        e.createDeal(seller, "T", d, a, t);
    }

    function test_RevertWhen_TokenReturnsNonCanonicalTrue() public {
        WeirdReturnERC20 w = new WeirdReturnERC20(); // returns 2
        TrustoraEscrow e = new TrustoraEscrow(address(w));
        _fund(w, e, buyer, 1_000e6);
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        e.createDeal(seller, "T", d, a, t);
        w.setWord(1);
        vm.prank(buyer);
        e.createDeal(seller, "T", d, a, t);
    }

    function test_NoReturnDataToken_FullFlowWorks() public {
        NoReturnERC20 n = new NoReturnERC20();
        TrustoraEscrow e = new TrustoraEscrow(address(n));
        _fund(n, e, buyer, 1_000e6);
        uint256 id = _createOn(e, buyer, seller, 2);
        assertEq(n.balanceOf(address(e)), _total(2));
        vm.prank(seller);
        e.acceptDeal(id);
        vm.prank(buyer);
        e.releasePayment(id, 0);
        assertEq(n.balanceOf(seller), _amt(0));
        vm.prank(seller);
        e.approveRefund(id, 1);
        assertEq(n.balanceOf(buyer), 1_000e6 - _total(2) + _amt(1));
        assertEq(n.balanceOf(address(e)), 0);
        assertEq(e.claimable(seller), 0);
    }

    function test_RevertWhen_UsdcIsNotAContract() public {
        TrustoraEscrow e = new TrustoraEscrow(makeAddr("eoaToken"));
        (string[] memory d, uint128[] memory a, uint64[] memory t) = _arrays(1);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.BalanceQueryFailed.selector);
        e.createDeal(seller, "T", d, a, t);
    }

    // ------------------------------------------------------------ views

    function test_Getters_RevertNotFound() public {
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getDeal(0);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getDeal(1);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getMilestones(1);
        _create(1);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.getDeal(2);
    }

    function test_DealIdsOf_EmptyForUnknown() public view {
        assertEq(escrow.dealIdsOf(address(0)).length, 0);
        assertEq(escrow.dealIdsOf(buyer).length, 0);
    }

    function test_ContractAcceptsNoEther() public {
        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        (bool ok,) = address(escrow).call{value: 1}("");
        assertFalse(ok);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TrustoraEscrow} from "../TrustoraEscrow.sol";
import {EscrowBase, BlocklistERC20, FalseERC20} from "./TrustoraEscrow.Base.t.sol";

contract TrustoraEscrowPayoutTest is EscrowBase {
    BlocklistERC20 internal bt;
    TrustoraEscrow internal be; // escrow on the blocklist token

    function setUp() public override {
        super.setUp();
        bt = new BlocklistERC20();
        be = new TrustoraEscrow(address(bt));
        _fund(bt, be, buyer, 1_000_000e6);
    }

    function _bAccepted(uint256 n) internal returns (uint256 id) {
        id = _createOn(be, buyer, seller, n);
        vm.prank(seller);
        be.acceptDeal(id);
    }

    // ================================================================ credits

    function test_BlockedSeller_ReleaseCreditsInsteadOfReverting() public {
        uint256 id = _bAccepted(1);
        bt.setBlocked(seller, true);
        vm.expectEmit(true, false, false, true, address(be));
        emit TrustoraEscrow.PayoutCredited(seller, _amt(0));
        vm.expectEmit(true, true, true, true, address(be));
        emit TrustoraEscrow.PaymentReleased(id, 0, seller, _amt(0));
        vm.prank(buyer);
        be.releasePayment(id, 0);

        assertEq(be.claimable(seller), _amt(0));
        assertEq(bt.balanceOf(seller), 0);
        assertEq(bt.balanceOf(address(be)), _amt(0)); // funds stay in escrow as credit
        assertEq(uint8(be.getMilestones(id)[0].status), uint8(TrustoraEscrow.Status.Released));
    }

    function test_PausedToken_ReleaseCredits() public {
        uint256 id = _bAccepted(1);
        bt.setPaused(true);
        vm.prank(buyer);
        be.releasePayment(id, 0);
        assertEq(be.claimable(seller), _amt(0));
    }

    function test_BlockedBuyer_ApproveRefundCredits() public {
        uint256 id = _bAccepted(1);
        bt.setBlocked(buyer, true);
        vm.expectEmit(true, false, false, true, address(be));
        emit TrustoraEscrow.PayoutCredited(buyer, _amt(0));
        vm.prank(seller);
        be.approveRefund(id, 0);
        assertEq(be.claimable(buyer), _amt(0));
        assertEq(uint8(be.getMilestones(id)[0].status), uint8(TrustoraEscrow.Status.Refunded));
    }

    function test_BlockedBuyer_ReclaimOverdueCredits() public {
        uint256 id = _bAccepted(1);
        bt.setBlocked(buyer, true);
        vm.warp(uint256(_due(0)) + GRACE + 1);
        vm.prank(buyer);
        be.reclaimOverdue(id, 0);
        assertEq(be.claimable(buyer), _amt(0));
    }

    function test_CreditsAccumulateAcrossPayouts() public {
        uint256 id = _bAccepted(3);
        bt.setBlocked(seller, true);
        vm.startPrank(buyer);
        be.releasePayment(id, 0);
        be.releasePayment(id, 2);
        vm.stopPrank();
        assertEq(be.claimable(seller), _amt(0) + _amt(2));
    }

    function test_CreditsAreIndependentPerAddress() public {
        uint256 id = _bAccepted(2);
        bt.setBlocked(seller, true);
        bt.setBlocked(buyer, true);
        vm.prank(buyer);
        be.releasePayment(id, 0);
        vm.prank(seller);
        be.approveRefund(id, 1);
        assertEq(be.claimable(seller), _amt(0));
        assertEq(be.claimable(buyer), _amt(1));
        assertEq(be.claimable(stranger), 0);
    }

    function test_FalseReturningToken_PayoutCredits() public {
        FalseERC20 f = new FalseERC20();
        TrustoraEscrow e = new TrustoraEscrow(address(f));
        _fund(f, e, buyer, 1_000e6);
        uint256 id = _createOn(e, buyer, seller, 1);
        vm.prank(seller);
        e.acceptDeal(id);
        f.setFail(true, false);
        vm.prank(buyer);
        e.releasePayment(id, 0);
        assertEq(e.claimable(seller), _amt(0));
        assertEq(f.balanceOf(seller), 0);

        // claim fails with false -> reverts and keeps the credit
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        e.claim(seller);
        assertEq(e.claimable(seller), _amt(0));

        f.setFail(false, false);
        vm.prank(seller);
        e.claim(seller);
        assertEq(f.balanceOf(seller), _amt(0));
        assertEq(e.claimable(seller), 0);
    }

    // ================================================================ claim

    function _creditSeller() internal returns (uint256 id) {
        id = _bAccepted(1);
        bt.setBlocked(seller, true);
        vm.prank(buyer);
        be.releasePayment(id, 0);
    }

    function test_Claim_ToAnotherAddressWhileSelfBlocked() public {
        _creditSeller();
        vm.expectEmit(true, true, false, true, address(be));
        emit TrustoraEscrow.Claimed(seller, other, _amt(0));
        vm.prank(seller);
        be.claim(other);
        assertEq(bt.balanceOf(other), _amt(0));
        assertEq(bt.balanceOf(address(be)), 0);
        assertEq(be.claimable(seller), 0);
    }

    function test_Claim_ToSelfAfterUnblock() public {
        _creditSeller();
        bt.setBlocked(seller, false);
        vm.prank(seller);
        be.claim(seller);
        assertEq(bt.balanceOf(seller), _amt(0));
        assertEq(be.claimable(seller), 0);
    }

    function test_Claim_FailureRevertsAndKeepsCredit() public {
        _creditSeller();
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        be.claim(seller); // seller is still blocked
        assertEq(be.claimable(seller), _amt(0));
        assertEq(bt.balanceOf(address(be)), _amt(0));

        bt.setBlocked(other, true);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        be.claim(other);
        assertEq(be.claimable(seller), _amt(0));

        address fresh = makeAddr("fresh");
        bt.setPaused(true);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.TokenTransferFailed.selector);
        be.claim(fresh);
        assertEq(be.claimable(seller), _amt(0));

        bt.setPaused(false);
        vm.prank(seller);
        be.claim(fresh);
        assertEq(bt.balanceOf(fresh), _amt(0));
    }

    function test_Claim_NothingToClaim() public {
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.NothingToClaim.selector);
        be.claim(stranger);
        _creditSeller();
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.NothingToClaim.selector);
        be.claim(buyer);
        vm.prank(seller);
        be.claim(other);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.NothingToClaim.selector);
        be.claim(other); // cannot claim twice
    }

    function test_Claim_RevertsForZeroAndSelfDestination() public {
        _creditSeller();
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        be.claim(address(0));
        address b = address(be);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        be.claim(b);
        assertEq(be.claimable(seller), _amt(0));
    }

    function test_Claim_AddressChecksPrecedeNothingToClaim() public {
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.InvalidAddress.selector);
        be.claim(address(0));
    }

    function test_Claim_OnlyCallersOwnCredit() public {
        _creditSeller();
        // a stranger cannot pull the seller's credit
        vm.prank(stranger);
        vm.expectRevert(TrustoraEscrow.NothingToClaim.selector);
        be.claim(stranger);
        assertEq(be.claimable(seller), _amt(0));
    }

    function test_Claim_AccumulatedCreditPaidInOneClaim() public {
        uint256 id = _bAccepted(3);
        bt.setBlocked(seller, true);
        vm.startPrank(buyer);
        be.releasePayment(id, 0);
        be.releasePayment(id, 1);
        vm.stopPrank();
        vm.prank(seller);
        be.claim(other);
        assertEq(bt.balanceOf(other), _amt(0) + _amt(1));
        assertEq(bt.balanceOf(address(be)), _amt(2));
    }

    // ================================================================ decline credits

    function test_Decline_CreditedBuyerCanClaimElsewhere() public {
        uint256 id = _createOn(be, buyer, seller, 2);
        bt.setBlocked(buyer, true);
        vm.prank(buyer);
        be.declineDeal(id);
        assertEq(be.claimable(buyer), _total(2));
        vm.prank(buyer);
        be.claim(other);
        assertEq(bt.balanceOf(other), _total(2));
        assertEq(bt.balanceOf(address(be)), 0);
    }

    // ================================================================ double payout

    /// @dev kind: 0 release, 1 approveRefund, 2 reclaimOverdue, 3 decline (buyer)
    function _try(uint256 kind, uint256 id, uint256 i) internal returns (bool ok, bytes memory ret) {
        if (kind == 0) {
            vm.prank(buyer);
            (ok, ret) = address(escrow).call(abi.encodeCall(escrow.releasePayment, (id, i)));
        } else if (kind == 1) {
            vm.prank(seller);
            (ok, ret) = address(escrow).call(abi.encodeCall(escrow.approveRefund, (id, i)));
        } else if (kind == 2) {
            vm.prank(buyer);
            (ok, ret) = address(escrow).call(abi.encodeCall(escrow.reclaimOverdue, (id, i)));
        } else {
            vm.prank(buyer);
            (ok, ret) = address(escrow).call(abi.encodeCall(escrow.declineDeal, (id)));
        }
    }

    function _sel(bytes memory ret) internal pure returns (bytes4 s) {
        if (ret.length >= 4) {
            assembly { s := mload(add(ret, 32)) }
        }
    }

    function test_DoublePayout_AnySettlementThenAnyOtherReverts() public {
        // kinds 0..2 on an accepted, overdue, never-delivered milestone
        for (uint256 a; a < 3; ++a) {
            for (uint256 b; b < 4; ++b) {
                uint256 snap = vm.snapshotState();
                uint256 id = _createAccepted(2);
                vm.warp(uint256(_due(1)) + GRACE + 1);
                uint256 sum = _bal(buyer) + _bal(seller) + _bal(address(escrow));
                (bool ok,) = _try(a, id, 0);
                assertTrue(ok, "first settlement must work");
                uint256 escrowAfterFirst = _bal(address(escrow));
                (bool ok2, bytes memory ret) = _try(b, id, 0);
                assertFalse(ok2, "second settlement must revert");
                if (b == 3) assertEq(_sel(ret), TrustoraEscrow.AlreadyAccepted.selector);
                else if (b == 2) assertEq(_sel(ret), TrustoraEscrow.NotOverdue.selector);
                else assertEq(_sel(ret), TrustoraEscrow.InvalidStatus.selector);
                assertEq(_bal(address(escrow)), escrowAfterFirst);
                assertEq(_bal(buyer) + _bal(seller) + _bal(address(escrow)), sum);
                assertEq(_bal(address(escrow)), _amt(1));
                vm.revertToState(snap);
            }
        }
    }

    function test_DoublePayout_AfterRefundRequestedAndDelivered() public {
        uint256 id = _createAccepted(3);
        // milestone 0: delivered -> requested -> released; then refund attempts
        _deliver(id, 0);
        _request(id, 0);
        _release(id, 0);
        // milestone 1: requested -> approved; then release attempts
        _request(id, 1);
        _approveRefund(id, 1);
        // milestone 2: delivered -> released
        _deliver(id, 2);
        _release(id, 2);

        for (uint256 i; i < 3; ++i) {
            for (uint256 k; k < 3; ++k) {
                (bool ok,) = _try(k, id, i);
                assertFalse(ok);
            }
            vm.prank(buyer);
            (bool ok2,) = address(escrow).call(abi.encodeCall(escrow.cancelRefundRequest, (id, i)));
            assertFalse(ok2);
            vm.prank(seller);
            (bool ok3,) = address(escrow).call(abi.encodeCall(escrow.rejectRefund, (id, i)));
            assertFalse(ok3);
            vm.prank(buyer);
            (bool ok4,) = address(escrow).call(abi.encodeCall(escrow.requestRefund, (id, i, "x")));
            assertFalse(ok4);
            vm.prank(seller);
            (bool ok5,) = address(escrow).call(abi.encodeCall(escrow.markDelivered, (id, i, "x")));
            assertFalse(ok5);
        }
        assertEq(_bal(seller), _amt(0) + _amt(2));
        assertEq(_bal(address(escrow)), 0);
    }

    function test_DoublePayout_DeclineThenEverythingElse() public {
        uint256 id = _create(2);
        vm.prank(buyer);
        escrow.declineDeal(id);
        for (uint256 k; k < 4; ++k) {
            for (uint256 i; i < 2; ++i) {
                (bool ok,) = _try(k, id, i);
                assertFalse(ok);
            }
        }
        assertEq(_bal(address(escrow)), 0);
        assertEq(_bal(buyer), 1_000_000e6);
    }

    function test_DoublePayout_ClaimAfterCreditCannotBeRepeated() public {
        uint256 id = _bAccepted(1);
        bt.setBlocked(seller, true);
        vm.prank(buyer);
        be.releasePayment(id, 0);
        vm.prank(buyer);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        be.releasePayment(id, 0);
        vm.prank(seller);
        vm.expectRevert(TrustoraEscrow.InvalidStatus.selector);
        be.approveRefund(id, 0);
        assertEq(be.claimable(seller), _amt(0));
    }

    // ================================================================ access control matrix

    function test_AccessControl_StrangerCannotCallAnyRestrictedFunction() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.startPrank(stranger);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.acceptDeal(id);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.declineDeal(id);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.markDelivered(id, 0, "u");
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.releasePayment(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.requestRefund(id, 0, "r");
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.cancelRefundRequest(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.rejectRefund(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.approveRefund(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.reclaimOverdue(id, 0);
        vm.stopPrank();
        assertEq(_bal(address(escrow)), _total(1));
    }

    function test_AccessControl_BuyerCannotCallSellerFunctions() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.startPrank(buyer);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.acceptDeal(id);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.markDelivered(id, 0, "u");
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.rejectRefund(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.approveRefund(id, 0);
        vm.stopPrank();
    }

    function test_AccessControl_SellerCannotCallBuyerFunctions() public {
        uint256 id = _createAccepted(1);
        _request(id, 0);
        vm.startPrank(seller);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.releasePayment(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.requestRefund(id, 0, "r");
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.cancelRefundRequest(id, 0);
        vm.expectRevert(TrustoraEscrow.Unauthorized.selector);
        escrow.reclaimOverdue(id, 0);
        vm.stopPrank();
    }

    function test_AccessControl_UnknownDealIsNotFoundForEveryFunction() public {
        vm.startPrank(buyer);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.acceptDeal(1);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.declineDeal(1);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.markDelivered(1, 0, "u");
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.releasePayment(1, 0);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.requestRefund(1, 0, "r");
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.cancelRefundRequest(1, 0);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.rejectRefund(1, 0);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.approveRefund(1, 0);
        vm.expectRevert(TrustoraEscrow.NotFound.selector);
        escrow.reclaimOverdue(1, 0);
        vm.stopPrank();
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title TrustoraEscrow — Smart Escrow V1
/// @notice V1 has no arbiter and no dispute process. Funds move only by the rules
/// below: only the buyer can release payment; the seller can always refund an
/// unsettled milestone. After acceptance, the buyer can only reclaim work that
/// was never delivered, after its deadline plus a seven-day grace period.
/// Before acceptance, either party may decline and refund outstanding funding.
/// A blocklisted recipient cannot lock a payout: failed payments become credits
/// claimable by that recipient to another address.
/// @dev Limitation: a delivered milestone stays locked until the buyer releases
/// it or the seller approves a refund. Later versions address this limitation
/// with automation and dispute resolution. No owner, admin, pause, upgrades,
/// native-currency receiver, or discretionary withdrawal mechanism exists.
contract TrustoraEscrow {
    uint256 public constant MAX_MILESTONES = 10;
    uint256 public constant MAX_TITLE_BYTES = 80;
    uint256 public constant MAX_DESCRIPTION_BYTES = 140;
    uint256 public constant MAX_URI_BYTES = 200;
    uint256 public constant MAX_REASON_BYTES = 140;
    uint256 public constant GRACE_PERIOD = 7 days;

    address public immutable usdc;
    uint256 public nextId = 1;
    uint256 private _status = 1;

    enum Status { Funded, Delivered, RefundRequested, Released, Refunded }

    struct Milestone {
        uint128 amount;
        uint64 dueAt;
        uint64 deliveredAt;
        uint64 stateAt;
        Status status;
        string description;
        string deliverableUri;
        string refundReason;
    }

    struct Deal {
        address buyer;
        address seller;
        bool accepted;
        bool cancelled;
        uint64 createdAt;
        uint64 createdBlock;
        uint32 milestoneCount;
        uint256 total;
        string title;
    }

    mapping(uint256 => Deal) private _deals;
    mapping(uint256 => mapping(uint256 => Milestone)) private _milestones;
    mapping(address => uint256[]) private _ids;
    mapping(address => uint256) public claimable;

    error Reentrancy();
    error InvalidAddress();
    error InvalidArrays();
    error InvalidAmount();
    error DeadlineRequired();
    error InvalidTitle();
    error DescriptionTooLong();
    error InvalidUri();
    error InvalidReason();
    error NotFound();
    error InvalidIndex();
    error Unauthorized();
    error AlreadyAccepted();
    error NotAccepted();
    error Cancelled();
    error InvalidStatus();
    error DeliveryWindowClosed();
    error NotOverdue();
    error NothingToClaim();
    error TokenTransferFailed();
    error BalanceQueryFailed();
    error IncorrectDeposit();

    event DealCreated(uint256 indexed id, address indexed buyer, address indexed seller, uint256 total, uint256 milestoneCount, string title);
    event DealAccepted(uint256 indexed id, address indexed seller);
    event DealCancelled(uint256 indexed id, address indexed by, uint256 refunded);
    event MilestoneDelivered(uint256 indexed id, uint256 indexed index, string uri);
    event PaymentReleased(uint256 indexed id, uint256 indexed index, address indexed to, uint256 amount);
    event RefundRequested(uint256 indexed id, uint256 indexed index, string reason);
    event RefundRequestCancelled(uint256 indexed id, uint256 indexed index);
    event RefundRejected(uint256 indexed id, uint256 indexed index);
    event MilestoneRefunded(uint256 indexed id, uint256 indexed index, address indexed to, uint256 amount, uint8 reason);
    event PayoutCredited(address indexed to, uint256 amount);
    event Claimed(address indexed from, address indexed to, uint256 amount);

    /// @dev Guards every state-changing external function against reentrancy.
    modifier nonReentrant() {
        if (_status != 1) revert Reentrancy();
        _status = 2;
        _;
        _status = 1;
    }

    /// @notice Permanently selects the non-zero USDC token address.
    constructor(address _usdc) {
        if (_usdc == address(0)) revert InvalidAddress();
        usdc = _usdc;
    }

    /// @notice Creates a deal and funds all its milestones with an exact USDC deposit.
    /// @dev The buyer must approve the total first. All deadlines must be future timestamps.
    function createDeal(
        address seller,
        string calldata title,
        string[] calldata descriptions,
        uint128[] calldata amounts,
        uint64[] calldata dueAts
    ) external nonReentrant returns (uint256 id) {
        if (seller == address(0) || seller == msg.sender || seller == address(this)) revert InvalidAddress();
        if (bytes(title).length == 0 || bytes(title).length > MAX_TITLE_BYTES) revert InvalidTitle();

        id = nextId++;
        Deal storage d = _deals[id];
        d.buyer = msg.sender;
        d.seller = seller;
        d.createdAt = uint64(block.timestamp);
        d.createdBlock = uint64(block.number);
        d.title = title;
        _initializeMilestones(id, descriptions, amounts, dueAts);
        _ids[msg.sender].push(id);
        _ids[seller].push(id);

        _deposit(d.total);
        emit DealCreated(id, d.buyer, d.seller, d.total, d.milestoneCount, d.title);
    }

    /// @notice Allows only the seller to accept an uncancelled deal once.
    function acceptDeal(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.seller) revert Unauthorized();
        if (d.cancelled) revert Cancelled();
        if (d.accepted) revert AlreadyAccepted();
        d.accepted = true;
        emit DealAccepted(id, msg.sender);
    }

    /// @notice Lets either party cancel before acceptance and refund Funded milestones.
    /// @dev Reports only amounts settled by this call, including credited payouts;
    /// earlier voluntary refunds are excluded. All effects precede the payout.
    function declineDeal(uint256 id) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.buyer && msg.sender != d.seller) revert Unauthorized();
        if (d.cancelled) revert Cancelled();
        if (d.accepted) revert AlreadyAccepted();
        d.cancelled = true;
        uint256 refundedAmount;
        for (uint256 i; i < d.milestoneCount; ++i) {
            Milestone storage m = _milestones[id][i];
            if (m.status == Status.Funded) {
                refundedAmount += m.amount;
                m.status = Status.Refunded;
                m.stateAt = uint64(block.timestamp);
                emit MilestoneRefunded(id, i, d.buyer, m.amount, 2);
            }
        }
        _pay(d.buyer, refundedAmount);
        emit DealCancelled(id, msg.sender, refundedAmount);
    }

    /// @notice Lets the seller deliver or update the URI of Funded, Delivered, or
    /// RefundRequested work on an accepted, uncancelled deal.
    /// @dev First delivery is allowed through the deadline plus the grace period.
    /// The first delivery timestamp is preserved on URI updates. Pending refund
    /// requests remain pending, but delivery prevents overdue reclaim.
    function markDelivered(uint256 id, uint256 index, string calldata uri) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.seller) revert Unauthorized();
        _active(d);
        Milestone storage m = _milestone(id, index, d);
        _requireUnsettled(m);
        if (bytes(uri).length == 0 || bytes(uri).length > MAX_URI_BYTES) revert InvalidUri();
        if (m.deliveredAt == 0 && block.timestamp > uint256(m.dueAt) + GRACE_PERIOD) {
            revert DeliveryWindowClosed();
        }
        if (m.status == Status.Funded) m.status = Status.Delivered;
        if (m.deliveredAt == 0) m.deliveredAt = uint64(block.timestamp);
        m.stateAt = uint64(block.timestamp);
        m.deliverableUri = uri;
        emit MilestoneDelivered(id, index, uri);
    }

    /// @notice Lets only the buyer release an accepted milestone in full to the seller.
    /// @dev Release is final, including when a refund request was pending.
    function releasePayment(uint256 id, uint256 index) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.buyer) revert Unauthorized();
        _active(d);
        Milestone storage m = _milestone(id, index, d);
        _requireUnsettled(m);
        m.status = Status.Released;
        m.stateAt = uint64(block.timestamp);
        _pay(d.seller, m.amount);
        emit PaymentReleased(id, index, d.seller, m.amount);
    }

    /// @notice Lets the buyer request a refund for Funded or Delivered accepted work.
    /// @dev A request alone does not transfer funds or erase delivery history.
    function requestRefund(uint256 id, uint256 index, string calldata reason) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.buyer) revert Unauthorized();
        _active(d);
        Milestone storage m = _milestone(id, index, d);
        if (m.status != Status.Funded && m.status != Status.Delivered) revert InvalidStatus();
        if (bytes(reason).length == 0 || bytes(reason).length > MAX_REASON_BYTES) revert InvalidReason();
        m.status = Status.RefundRequested;
        m.stateAt = uint64(block.timestamp);
        m.refundReason = reason;
        emit RefundRequested(id, index, reason);
    }

    /// @notice Lets the buyer cancel a pending refund request and restore its prior state.
    function cancelRefundRequest(uint256 id, uint256 index) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.buyer) revert Unauthorized();
        Milestone storage m = _milestone(id, index, d);
        _restoreAfterRefundRequest(m);
        emit RefundRequestCancelled(id, index);
    }

    /// @notice Lets the seller reject a pending refund request and restore its prior state.
    /// @dev The reason remains in the original RefundRequested event after storage is cleared;
    /// RefundRejected identifies the corresponding deal and milestone.
    function rejectRefund(uint256 id, uint256 index) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.seller) revert Unauthorized();
        Milestone storage m = _milestone(id, index, d);
        _restoreAfterRefundRequest(m);
        emit RefundRejected(id, index);
    }

    /// @notice Lets the seller refund any unsettled milestone, even before acceptance.
    /// @dev Reason code zero denotes a voluntary or requested seller-approved refund.
    function approveRefund(uint256 id, uint256 index) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.seller) revert Unauthorized();
        Milestone storage m = _milestone(id, index, d);
        _requireUnsettled(m);
        m.status = Status.Refunded;
        m.stateAt = uint64(block.timestamp);
        _pay(d.buyer, m.amount);
        emit MilestoneRefunded(id, index, d.buyer, m.amount, 0);
    }

    /// @notice Lets the buyer reclaim accepted, Funded work never delivered, strictly
    /// after its deadline plus seven days. Previously delivered work is never eligible.
    function reclaimOverdue(uint256 id, uint256 index) external nonReentrant {
        Deal storage d = _deal(id);
        if (msg.sender != d.buyer) revert Unauthorized();
        _active(d);
        Milestone storage m = _milestone(id, index, d);
        if (m.status != Status.Funded || m.deliveredAt != 0 || block.timestamp <= uint256(m.dueAt) + GRACE_PERIOD) {
            revert NotOverdue();
        }
        m.status = Status.Refunded;
        m.stateAt = uint64(block.timestamp);
        _pay(d.buyer, m.amount);
        emit MilestoneRefunded(id, index, d.buyer, m.amount, 1);
    }

    /// @notice Withdraws the caller's entire credited payout to a valid destination.
    /// @dev Clears credit before transfer; transfer failure reverts and restores the credit.
    function claim(address to) external nonReentrant {
        if (to == address(0) || to == address(this)) revert InvalidAddress();
        uint256 amount = claimable[msg.sender];
        if (amount == 0) revert NothingToClaim();
        claimable[msg.sender] = 0;
        if (!_transfer(to, amount)) revert TokenTransferFailed();
        emit Claimed(msg.sender, to, amount);
    }

    /// @notice Returns a deal, reverting NotFound for an unknown ID.
    function getDeal(uint256 id) external view returns (Deal memory) {
        return _deal(id);
    }

    /// @notice Returns all milestones of an existing deal in index order.
    function getMilestones(uint256 id) external view returns (Milestone[] memory result) {
        Deal storage d = _deal(id);
        result = new Milestone[](d.milestoneCount);
        for (uint256 i; i < result.length; ++i) result[i] = _milestones[id][i];
    }

    /// @notice Returns the user's buyer and seller deal IDs in creation order.
    function dealIdsOf(address user) external view returns (uint256[] memory) {
        return _ids[user];
    }

    /// @dev Validates and stores the bounded milestone arrays and their checked total.
    function _initializeMilestones(uint256 id, string[] calldata descriptions, uint128[] calldata amounts, uint64[] calldata dueAts) internal {
        uint256 count = amounts.length;
        if (count == 0 || count > MAX_MILESTONES || descriptions.length != count || dueAts.length != count) revert InvalidArrays();
        uint256 total;
        for (uint256 i; i < count; ++i) {
            if (amounts[i] == 0) revert InvalidAmount();
            if (dueAts[i] <= block.timestamp) revert DeadlineRequired();
            if (bytes(descriptions[i]).length > MAX_DESCRIPTION_BYTES) revert DescriptionTooLong();
            Milestone storage m = _milestones[id][i];
            m.amount = amounts[i];
            m.dueAt = dueAts[i];
            m.stateAt = uint64(block.timestamp);
            m.status = Status.Funded;
            m.description = descriptions[i];
            total += amounts[i];
        }
        _deals[id].milestoneCount = uint32(count);
        _deals[id].total = total;
    }

    /// @dev Returns an existing deal's storage reference or reverts NotFound.
    function _deal(uint256 id) internal view returns (Deal storage d) {
        d = _deals[id];
        if (d.buyer == address(0)) revert NotFound();
    }

    /// @dev Returns a milestone after checking its index against the existing deal.
    function _milestone(uint256 id, uint256 index, Deal storage d) internal view returns (Milestone storage) {
        if (index >= d.milestoneCount) revert InvalidIndex();
        return _milestones[id][index];
    }

    /// @dev Requires an accepted, uncancelled deal.
    function _active(Deal storage d) internal view {
        if (d.cancelled) revert Cancelled();
        if (!d.accepted) revert NotAccepted();
    }

    /// @dev Requires one of the three nonterminal milestone states.
    function _requireUnsettled(Milestone storage m) internal view {
        if (m.status != Status.Funded && m.status != Status.Delivered && m.status != Status.RefundRequested) {
            revert InvalidStatus();
        }
    }

    /// @dev Restores the pre-request state without clearing delivery history or URI.
    function _restoreAfterRefundRequest(Milestone storage m) internal {
        if (m.status != Status.RefundRequested) revert InvalidStatus();
        m.status = m.deliveredAt != 0 ? Status.Delivered : Status.Funded;
        m.stateAt = uint64(block.timestamp);
        delete m.refundReason;
    }

    /// @dev Pulls the buyer's deposit and verifies an exact balance increase.
    function _deposit(uint256 amount) internal {
        uint256 beforeBalance = _balance();
        (bool success, bytes memory result) = usdc.call(
            abi.encodeWithSelector(bytes4(0x23b872dd), msg.sender, address(this), amount)
        );
        if (!_returnedTrue(success, result)) revert TokenTransferFailed();
        uint256 afterBalance = _balance();
        if (afterBalance < beforeBalance || afterBalance - beforeBalance != amount) revert IncorrectDeposit();
    }

    /// @dev Reads this contract's USDC balance; balanceOf must return a uint256.
    function _balance() internal view returns (uint256) {
        (bool success, bytes memory result) = usdc.staticcall(
            abi.encodeWithSelector(bytes4(0x70a08231), address(this))
        );
        if (!success || result.length < 32) revert BalanceQueryFailed();
        return abi.decode(result, (uint256));
    }

    /// @dev Accepts successful empty returns or a canonical ABI true word.
    /// Malformed boolean returns count as failure rather than causing a decoding revert.
    function _returnedTrue(bool success, bytes memory result) internal pure returns (bool) {
        if (!success) return false;
        if (result.length == 0) return true;
        if (result.length < 32) return false;
        uint256 word;
        assembly { word := mload(add(result, 32)) }
        return word == 1;
    }

    /// @dev Attempts a low-level USDC transfer, reporting failure without reverting.
    function _transfer(address to, uint256 amount) internal returns (bool) {
        (bool success, bytes memory result) = usdc.call(
            abi.encodeWithSelector(bytes4(0xa9059cbb), to, amount)
        );
        return _returnedTrue(success, result);
    }

    /// @dev Pays immediately or credits a failed payout; callers settle status first.
    function _pay(address to, uint256 amount) internal {
        if (amount == 0) return;
        if (!_transfer(to, amount)) {
            claimable[to] += amount;
            emit PayoutCredited(to, amount);
        }
    }
}

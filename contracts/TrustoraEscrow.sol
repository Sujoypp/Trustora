// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title TrustoraEscrow
/// @notice Milestone USDC escrow for Arc Testnet. Every milestone has a deadline;
/// there is no admin. On an accepted agreement, the payer alone can only reclaim
/// never-submitted work after its deadline plus seven days. Submitted work is only
/// paid out by payer approval, arbiter resolution, the 30-day 50/50 dispute fallback,
/// or the payee's own refund. Either party can dispute stalled revisions after seven
/// days, even without an arbiter. Failed payments are credited to a claimable
/// balance that the recipient can claim to another address.
/// @dev For testnet use only until independently audited. No owner, pause, upgrades,
/// native-currency receiver, or discretionary withdrawal mechanism exists.
contract TrustoraEscrow {
    uint256 public constant MAX_MILESTONES = 10;
    uint256 public constant MAX_TITLE_BYTES = 80;
    uint256 public constant MAX_DESCRIPTION_BYTES = 140;
    uint256 public constant MAX_URI_BYTES = 200;
    uint256 public constant MAX_REASON_BYTES = 140;
    uint256 public constant REVIEW_WINDOW = 7 days;
    uint256 public constant GRACE_PERIOD = 7 days;
    uint256 public constant DISPUTE_TIMEOUT = 30 days;

    address public immutable usdc;
    uint256 public nextId = 1;
    uint256 private _status = 1;

    enum Status { Funded, Submitted, Disputed, Released, Refunded }

    struct Milestone {
        uint128 amount;
        uint64 dueAt;
        uint64 submittedAt;
        uint64 stateAt;
        Status status;
        bytes32 deliverableHash;
        string description;
        string deliverableUri;
        /// @dev Set on first submission and never cleared, including when changes are requested.
        bool everSubmitted;
    }

    struct Agreement {
        address payer;
        address payee;
        address arbiter;
        bool accepted;
        bool cancelled;
        uint64 createdAt;
        uint64 createdBlock;
        uint32 milestoneCount;
        uint256 total;
        string title;
    }

    mapping(uint256 => Agreement) private _agreements;
    mapping(uint256 => mapping(uint256 => Milestone)) private _milestones;
    mapping(address => uint256[]) private _ids;
    mapping(address => uint256) public claimable;

    error Reentrancy();
    error InvalidAddress();
    error InvalidArbiter();
    error InvalidArrays();
    error InvalidAmount();
    error InvalidDeadline();
    error DeadlineRequired();
    error InvalidTitle();
    error DescriptionTooLong();
    error InvalidUri();
    error ReasonTooLong();
    error NotFound();
    error InvalidIndex();
    error Unauthorized();
    error AlreadyAccepted();
    error NotAccepted();
    error Cancelled();
    error InvalidStatus();
    error NoArbiter();
    error ReviewWindowOpen();
    error DisputeTimeoutOpen();
    error GracePeriodOpen();
    error SubmissionWindowClosed();
    error NothingToClaim();
    error TokenTransferFailed();
    error BalanceQueryFailed();
    error IncorrectDeposit();

    event AgreementCreated(uint256 indexed id, address indexed payer, address indexed payee, address arbiter, uint256 total, uint256 milestoneCount, string title);
    event AgreementAccepted(uint256 indexed id, address indexed payee);
    /// @notice Reports cancellation and only the outstanding amount refunded by that call.
    /// @param refunded Amount refunded by this cancellation, excluding earlier refunds; failed payouts are credited.
    event AgreementCancelled(uint256 indexed id, address indexed by, uint256 refunded);
    event WorkSubmitted(uint256 indexed id, uint256 indexed index, string uri, bytes32 deliverableHash);
    event ChangesRequested(uint256 indexed id, uint256 indexed index, string reason);
    event MilestoneDisputed(uint256 indexed id, uint256 indexed index, address indexed by);
    event DisputeResolved(uint256 indexed id, uint256 indexed index, uint256 payeeAmount, uint256 payerAmount);
    event MilestoneSettled(uint256 indexed id, uint256 indexed index, uint256 payeeAmount, uint256 payerAmount);
    event MilestoneReleased(uint256 indexed id, uint256 indexed index, address indexed to, uint256 amount, uint8 reason);
    event MilestoneRefunded(uint256 indexed id, uint256 indexed index, address indexed to, uint256 amount, uint8 reason);
    event PayoutCredited(address indexed to, uint256 amount);
    event Claimed(address indexed from, address indexed to, uint256 amount);

    /// @dev Guards every state-changing external entry point against reentrancy.
    modifier nonReentrant() {
        if (_status != 1) revert Reentrancy();
        _status = 2;
        _;
        _status = 1;
    }

    /// @notice Selects the non-zero USDC token address permanently.
    constructor(address _usdc) {
        if (_usdc == address(0)) revert InvalidAddress();
        usdc = _usdc;
    }

    /// @notice Creates an agreement and deposits the exact sum of its milestones.
    /// @dev The payer must first approve this contract to spend the total USDC.
    /// Every deadline must be strictly in the future, otherwise DeadlineRequired reverts.
    function create(
        address payee,
        address arbiter,
        string calldata title,
        string[] calldata descriptions,
        uint128[] calldata amounts,
        uint64[] calldata dueAts
    ) external nonReentrant returns (uint256 id) {
        if (payee == address(0) || payee == msg.sender || payee == address(this)) revert InvalidAddress();
        if (arbiter != address(0) && (arbiter == msg.sender || arbiter == payee || arbiter == address(this))) {
            revert InvalidArbiter();
        }
        if (bytes(title).length == 0 || bytes(title).length > MAX_TITLE_BYTES) revert InvalidTitle();

        id = nextId++;
        Agreement storage a = _agreements[id];
        a.payer = msg.sender;
        a.payee = payee;
        a.arbiter = arbiter;
        a.createdAt = uint64(block.timestamp);
        a.createdBlock = uint64(block.number);
        a.title = title;
        _initializeMilestones(id, descriptions, amounts, dueAts);
        _ids[msg.sender].push(id);
        _ids[payee].push(id);

        _deposit(a.total);
        emit AgreementCreated(id, a.payer, a.payee, a.arbiter, a.total, a.milestoneCount, a.title);
    }

    /// @notice Allows only the payee to accept an uncancelled agreement once.
    function accept(uint256 id) external nonReentrant {
        Agreement storage a = _agreement(id);
        if (msg.sender != a.payee) revert Unauthorized();
        if (a.cancelled) revert Cancelled();
        if (a.accepted) revert AlreadyAccepted();
        a.accepted = true;
        emit AgreementAccepted(id, msg.sender);
    }

    /// @notice Cancels an unaccepted agreement and refunds all outstanding milestones.
    /// @dev Already refunded milestones are not paid twice; the cancellation event
    /// reports only the outstanding amount refunded by this call, excluding earlier refunds.
    /// Failed payouts are credited to the payer's claimable balance.
    function decline(uint256 id) external nonReentrant {
        Agreement storage a = _agreement(id);
        _participant(a);
        if (a.cancelled) revert Cancelled();
        if (a.accepted) revert AlreadyAccepted();
        a.cancelled = true;
        uint256 outstanding;
        // Complete every status update before the first external token interaction.
        for (uint256 i; i < a.milestoneCount; ++i) {
            Milestone storage m = _milestones[id][i];
            if (m.status == Status.Funded) {
                outstanding += m.amount;
                m.status = Status.Refunded;
                m.stateAt = uint64(block.timestamp);
                emit MilestoneRefunded(id, i, a.payer, m.amount, 3);
            }
        }
        emit AgreementCancelled(id, msg.sender, outstanding);
        _pay(a.payer, outstanding);
    }

    /// @notice Submits work for a funded milestone of an accepted agreement.
    /// @dev A first submission is allowed through dueAt + GRACE_PERIOD.
    /// Resubmissions remain allowed while Funded, even after the seven-day changes grace period.
    /// Submission history is permanent and is never cleared by a request for changes.
    function submit(uint256 id, uint256 index, string calldata deliverableUri, bytes32 deliverableHash) external nonReentrant {
        Agreement storage a = _agreement(id);
        if (msg.sender != a.payee) revert Unauthorized();
        _active(a);
        Milestone storage m = _milestone(id, index, a);
        if (m.status != Status.Funded) revert InvalidStatus();
        if (!m.everSubmitted && block.timestamp > uint256(m.dueAt) + GRACE_PERIOD) {
            revert SubmissionWindowClosed();
        }
        if (bytes(deliverableUri).length == 0 || bytes(deliverableUri).length > MAX_URI_BYTES) revert InvalidUri();
        m.everSubmitted = true;
        m.status = Status.Submitted;
        m.submittedAt = uint64(block.timestamp);
        m.stateAt = uint64(block.timestamp);
        m.deliverableUri = deliverableUri;
        m.deliverableHash = deliverableHash;
        emit WorkSubmitted(id, index, deliverableUri, deliverableHash);
    }

    /// @notice Returns submitted work to Funded and clears the current submission data.
    /// @dev Preserves everSubmitted and resets stateAt to start a seven-day resubmission
    /// grace period, after which either party may dispute. The payer cannot unilaterally
    /// refund this work. Resubmission remains allowed while Funded.
    function requestChanges(uint256 id, uint256 index, string calldata reason) external nonReentrant {
        Agreement storage a = _agreement(id);
        if (msg.sender != a.payer) revert Unauthorized();
        Milestone storage m = _milestone(id, index, a);
        if (m.status != Status.Submitted) revert InvalidStatus();
        if (bytes(reason).length > MAX_REASON_BYTES) revert ReasonTooLong();
        m.status = Status.Funded;
        m.stateAt = uint64(block.timestamp);
        m.submittedAt = 0;
        m.deliverableHash = bytes32(0);
        delete m.deliverableUri;
        emit ChangesRequested(id, index, reason);
    }

    /// @notice Lets the payer approve submitted or disputed work for full payment.
    function approve(uint256 id, uint256 index) external nonReentrant {
        Agreement storage a = _agreement(id);
        if (msg.sender != a.payer) revert Unauthorized();
        _active(a);
        Milestone storage m = _milestone(id, index, a);
        if (m.status != Status.Submitted && m.status != Status.Disputed) revert InvalidStatus();
        m.status = Status.Released;
        m.stateAt = uint64(block.timestamp);
        _pay(a.payee, m.amount);
        emit MilestoneReleased(id, index, a.payee, m.amount, 0);
    }

    /// @notice Opens a dispute over submitted work or a stalled revision, with or without an arbiter.
    /// @dev For Submitted work, the payer may dispute any time; the payee must wait
    /// until REVIEW_WINDOW ends. For Funded, everSubmitted work, either party may
    /// dispute strictly after stateAt + GRACE_PERIOD following a request for changes.
    /// Without an arbiter, approval, voluntary refund, or the 30-day fallback can settle it.
    function dispute(uint256 id, uint256 index) external nonReentrant {
        Agreement storage a = _agreement(id);
        _participant(a);
        Milestone storage m = _milestone(id, index, a);
        if (m.status == Status.Submitted) {
            if (msg.sender == a.payee && block.timestamp < uint256(m.submittedAt) + REVIEW_WINDOW) revert ReviewWindowOpen();
        } else if (m.status == Status.Funded && m.everSubmitted) {
            if (block.timestamp <= uint256(m.stateAt) + GRACE_PERIOD) revert GracePeriodOpen();
        } else {
            revert InvalidStatus();
        }
        m.status = Status.Disputed;
        m.stateAt = uint64(block.timestamp);
        emit MilestoneDisputed(id, index, msg.sender);
    }

    /// @notice Lets only the designated non-zero arbiter split a disputed milestone.
    /// @dev Agreements without an arbiter cannot use this function.
    function resolve(uint256 id, uint256 index, uint256 payeeAmount) external nonReentrant {
        Agreement storage a = _agreement(id);
        if (a.arbiter == address(0)) revert NoArbiter();
        if (msg.sender != a.arbiter) revert Unauthorized();
        Milestone storage m = _milestone(id, index, a);
        if (m.status != Status.Disputed) revert InvalidStatus();
        if (payeeAmount > m.amount) revert InvalidAmount();
        uint256 payerAmount = uint256(m.amount) - payeeAmount;
        m.status = payeeAmount == 0 ? Status.Refunded : Status.Released;
        m.stateAt = uint64(block.timestamp);
        _pay(a.payee, payeeAmount);
        _pay(a.payer, payerAmount);
        emit DisputeResolved(id, index, payeeAmount, payerAmount);
    }

    /// @notice Settles an expired dispute equally, assigning an odd unit to the payee.
    /// @dev Either party may settle after DISPUTE_TIMEOUT, whether or not an arbiter exists.
    function settleExpiredDispute(uint256 id, uint256 index) external nonReentrant {
        Agreement storage a = _agreement(id);
        _participant(a);
        Milestone storage m = _milestone(id, index, a);
        if (m.status != Status.Disputed) revert InvalidStatus();
        if (block.timestamp < uint256(m.stateAt) + DISPUTE_TIMEOUT) revert DisputeTimeoutOpen();
        uint256 payerShare = uint256(m.amount) / 2;
        uint256 payeeShare = uint256(m.amount) - payerShare;
        m.status = Status.Released;
        m.stateAt = uint64(block.timestamp);
        _pay(a.payee, payeeShare);
        _pay(a.payer, payerShare);
        emit MilestoneSettled(id, index, payeeShare, payerShare);
    }

    /// @notice Allows voluntary payee refunds, or overdue never-submitted refunds by the payer.
    /// @dev Payer refunds require an accepted, uncancelled agreement, Funded status,
    /// no prior submission, and time strictly after dueAt + GRACE_PERIOD. Previously
    /// submitted work cannot be refunded by the payer alone, including after changes.
    /// The payee may voluntarily refund Funded, Submitted, or Disputed work.
    function refund(uint256 id, uint256 index) external nonReentrant {
        Agreement storage a = _agreement(id);
        _participant(a);
        Milestone storage m = _milestone(id, index, a);
        uint8 reason;
        if (msg.sender == a.payee) {
            if (m.status != Status.Funded && m.status != Status.Submitted && m.status != Status.Disputed) revert InvalidStatus();
        } else {
            _active(a);
            if (m.status != Status.Funded || m.everSubmitted) revert InvalidStatus();
            if (block.timestamp <= uint256(m.dueAt) + GRACE_PERIOD) revert GracePeriodOpen();
            reason = 1;
        }
        m.status = Status.Refunded;
        m.stateAt = uint64(block.timestamp);
        _pay(a.payer, m.amount);
        emit MilestoneRefunded(id, index, a.payer, m.amount, reason);
    }

    /// @notice Withdraws the caller's entire credited payout to a valid destination.
    /// @dev A failed transfer reverts and restores the caller's credit atomically.
    function claim(address to) external nonReentrant {
        if (to == address(0) || to == address(this)) revert InvalidAddress();
        uint256 amount = claimable[msg.sender];
        if (amount == 0) revert NothingToClaim();
        claimable[msg.sender] = 0;
        if (!_transfer(to, amount)) revert TokenTransferFailed();
        emit Claimed(msg.sender, to, amount);
    }

    /// @notice Returns an existing agreement, reverting for an unknown ID.
    function getAgreement(uint256 id) external view returns (Agreement memory) {
        return _agreement(id);
    }

    /// @notice Returns all milestones in index order for an existing agreement.
    function getMilestones(uint256 id) external view returns (Milestone[] memory result) {
        Agreement storage a = _agreement(id);
        result = new Milestone[](a.milestoneCount);
        for (uint256 i; i < result.length; ++i) result[i] = _milestones[id][i];
    }

    /// @notice Returns IDs in which the user is the payer or payee, in creation order.
    function idsOf(address user) external view returns (uint256[] memory) {
        return _ids[user];
    }

    /// @dev Validates and stores the bounded milestone array and its checked total.
    /// Each deadline must be strictly greater than block.timestamp; zero is invalid.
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
        _agreements[id].milestoneCount = uint32(count);
        _agreements[id].total = total;
    }

    /// @dev Returns an existing agreement's storage reference.
    function _agreement(uint256 id) internal view returns (Agreement storage a) {
        a = _agreements[id];
        if (a.payer == address(0)) revert NotFound();
    }

    /// @dev Returns a milestone after checking its index against the agreement.
    function _milestone(uint256 id, uint256 index, Agreement storage a) internal view returns (Milestone storage) {
        if (index >= a.milestoneCount) revert InvalidIndex();
        return _milestones[id][index];
    }

    /// @dev Requires the caller to be one of the agreement's two counterparties.
    function _participant(Agreement storage a) internal view {
        if (msg.sender != a.payer && msg.sender != a.payee) revert Unauthorized();
    }

    /// @dev Requires an accepted, uncancelled agreement.
    function _active(Agreement storage a) internal view {
        if (a.cancelled) revert Cancelled();
        if (!a.accepted) revert NotAccepted();
    }

    /// @dev Pulls the payer's deposit and verifies the exact balance increase.
    function _deposit(uint256 amount) internal {
        uint256 beforeBalance = _balance();
        (bool success, bytes memory result) = usdc.call(
            abi.encodeWithSelector(bytes4(0x23b872dd), msg.sender, address(this), amount)
        );
        if (!_returnedTrue(success, result)) revert TokenTransferFailed();
        uint256 afterBalance = _balance();
        if (afterBalance < beforeBalance || afterBalance - beforeBalance != amount) revert IncorrectDeposit();
    }

    /// @dev Reads the escrow's token balance; unlike transfers, balanceOf returns a uint256.
    function _balance() internal view returns (uint256) {
        (bool success, bytes memory result) = usdc.staticcall(
            abi.encodeWithSelector(bytes4(0x70a08231), address(this))
        );
        if (!success || result.length < 32) revert BalanceQueryFailed();
        return abi.decode(result, (uint256));
    }

    /// @dev Accepts only successful empty returns or a canonical ABI true word.
    /// Malformed return values are failures, never decoding reverts on payout paths.
    function _returnedTrue(bool success, bytes memory result) internal pure returns (bool) {
        if (!success) return false;
        if (result.length == 0) return true;
        if (result.length < 32) return false;
        uint256 word;
        assembly { word := mload(add(result, 32)) }
        return word == 1;
    }

    /// @dev Attempts a low-level ERC-20 transfer and reports failure without reverting.
    function _transfer(address to, uint256 amount) internal returns (bool) {
        (bool success, bytes memory result) = usdc.call(
            abi.encodeWithSelector(bytes4(0xa9059cbb), to, amount)
        );
        return _returnedTrue(success, result);
    }

    /// @dev Pays non-zero amounts immediately, or credits them if the token rejects payment.
    function _pay(address to, uint256 amount) internal {
        if (amount == 0) return;
        if (!_transfer(to, amount)) {
            claimable[to] += amount;
            emit PayoutCredited(to, amount);
        }
    }
}

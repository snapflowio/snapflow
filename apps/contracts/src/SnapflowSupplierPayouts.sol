// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { AccessControl } from "@openzeppelin-contracts/access/AccessControl.sol";
import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin-contracts/token/ERC20/utils/SafeERC20.sol";
import { EIP712 } from "@openzeppelin-contracts/utils/cryptography/EIP712.sol";
import { SignatureChecker } from "@openzeppelin-contracts/utils/cryptography/SignatureChecker.sol";
import { Math } from "@openzeppelin-contracts/utils/math/Math.sol";
import { SafeCast } from "@openzeppelin-contracts/utils/math/SafeCast.sol";
import { ReentrancyGuardTransient } from "@openzeppelin-contracts/utils/ReentrancyGuardTransient.sol";
import { ISnapflowSupplierPayouts } from "./interfaces/ISnapflowSupplierPayouts.sol";
import { EarningsLocks } from "./libraries/EarningsLocks.sol";
import { PayoutPins } from "./libraries/PayoutPins.sol";
import { PayoutsHashing } from "./libraries/PayoutsHashing.sol";
import { PayoutsLimits } from "./libraries/PayoutsLimits.sol";
import {
    HostEarnings,
    HostEarningsSummary,
    HostWithdrawal,
    PayoutAddress,
    PayoutPin,
    Posting,
    PostingLimit,
    PayoutsRoles,
    PayoutsWindows,
    ReductionReason
} from "./types/PayoutsTypes.sol";

contract SnapflowSupplierPayouts is ISnapflowSupplierPayouts, AccessControl, EIP712, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;
    using EarningsLocks for HostEarnings;

    bytes32 public constant POSTER_ROLE = keccak256("POSTER_ROLE");
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");

    string private constant DOMAIN_NAME = "SnapflowSupplierPayouts";
    string private constant DOMAIN_VERSION = "1";

    IERC20 public immutable token;

    uint64 public immutable releaseDelay;

    uint64 public immutable payoutChangeDelay;

    uint64 private immutable _lockPeriod;

    address public treasury;

    uint256 public outstanding;

    mapping(address host => uint256) public nonces;

    mapping(bytes32 collectionRef => bool) public posted;

    mapping(address host => HostEarnings) private _earnings;

    mapping(address host => PayoutPin) private _pins;

    PostingLimit private _postingLimit;

    constructor(
        IERC20 token_,
        PayoutsRoles memory roles,
        PayoutsWindows memory windows,
        uint128 dailyPostingLimit
    )
        EIP712(DOMAIN_NAME, DOMAIN_VERSION)
    {
        if (address(token_) == address(0)) revert ZeroAddress();
        if (
            roles.admin == address(0) || roles.poster == address(0) || roles.guardian == address(0)
                || roles.poster == roles.admin || roles.poster == roles.guardian
        ) revert InvalidRoles();
        _requireWindow(windows.releaseDelay, PayoutsLimits.MIN_RELEASE_DELAY, PayoutsLimits.MAX_RELEASE_DELAY);
        _requireWindow(
            windows.payoutChangeDelay, PayoutsLimits.MIN_PAYOUT_CHANGE_DELAY, PayoutsLimits.MAX_PAYOUT_CHANGE_DELAY
        );
        token = token_;
        releaseDelay = windows.releaseDelay;
        payoutChangeDelay = windows.payoutChangeDelay;
        _lockPeriod = SafeCast.toUint64(Math.ceilDiv(windows.releaseDelay, PayoutsLimits.LOCK_PERIODS));
        _grantRole(DEFAULT_ADMIN_ROLE, roles.admin);
        _grantRole(GUARDIAN_ROLE, roles.admin);
        _grantRole(GUARDIAN_ROLE, roles.guardian);
        _grantRole(POSTER_ROLE, roles.poster);
        _setTreasury(roles.treasury);
        _setPostingLimit(dailyPostingLimit);
    }

    function postEarnings(Posting[] calldata postings, bytes32 collectionRef) external onlyRole(POSTER_ROLE) {
        if (posted[collectionRef]) revert CollectionAlreadyPosted(collectionRef);
        uint256 count = postings.length;
        if (count == 0) revert NoPostings();
        if (count > PayoutsLimits.MAX_POSTINGS_PER_CALL) {
            revert TooManyPostings(count, PayoutsLimits.MAX_POSTINGS_PER_CALL);
        }
        uint256 total = _postingTotal(postings);
        _usePostingLimit(total);
        uint256 free = freeMargin();
        if (total > free) revert InsufficientCollected(free, total);

        posted[collectionRef] = true;
        outstanding += total;
        uint64 now_ = _now64();
        uint64 period = _lockPeriod;
        for (uint256 i; i < count; ++i) {
            Posting calldata posting = postings[i];
            uint64 unlockAt = _earnings[posting.host].credit(posting.amount, period, now_);
            emit PostingRecorded(posting.host, posting.amount, unlockAt, collectionRef);
        }
        emit EarningsPosted(collectionRef, count, total);
    }

    function reduceLocked(
        address host,
        uint128 amount,
        ReductionReason reason,
        bytes32 ref
    )
        external
        onlyRole(POSTER_ROLE)
        returns (uint128 reduced)
    {
        if (amount == 0) revert ZeroAmount();
        if (_postingLimit.daily == 0) revert PosterHalted();
        HostEarnings storage earnings = _earnings[host];
        uint64 now_ = _now64();
        uint128 locked = earnings.summarize(now_).locked;
        if (locked == 0) revert NothingLocked(host);
        reduced = amount < locked ? amount : locked;
        earnings.reduceNewestFirst(reduced, _lockPeriod, now_);
        outstanding -= reduced;
        emit EarningsReduced(host, reduced, reason, ref);
    }

    function withdrawHost(address host) external nonReentrant {
        _withdraw(host, address(0), 0);
    }

    function withdrawHostWithSig(HostWithdrawal calldata withdrawal, bytes calldata signature) external nonReentrant {
        uint256 relayFee = withdrawal.relayFee;
        if (relayFee > PayoutsLimits.MAX_RELAY_FEE) revert RelayFeeTooHigh(relayFee, PayoutsLimits.MAX_RELAY_FEE);
        if (relayFee != 0 && withdrawal.relayer == address(0)) revert ZeroAddress();
        _useSignature(
            withdrawal.host,
            withdrawal.nonce,
            withdrawal.deadline,
            PayoutsHashing.hostWithdrawalStructHash(withdrawal),
            signature
        );
        _withdraw(withdrawal.host, withdrawal.relayer, relayFee);
    }

    function setPayoutAddressWithSig(PayoutAddress calldata change, bytes calldata signature) external {
        address host = change.host;
        address payout = change.payout;
        if (payout == address(0)) revert ZeroAddress();
        if (payout == address(this)) revert InvalidPayout(payout);
        _useSignature(host, change.nonce, change.deadline, PayoutsHashing.payoutAddressStructHash(change), signature);
        PayoutPin memory pin = _promotedPin(host);
        if (pin.current == address(0)) {
            _pins[host].current = payout;
            emit PayoutAddressSet(host, payout);
            return;
        }
        if (payout == pin.current) {
            if (pin.pending == address(0)) revert PayoutUnchanged(host);
            _clearPendingPayout(host, pin.pending);
            return;
        }
        uint64 effectiveAt = _now64() + payoutChangeDelay;
        _pins[host] = PayoutPin({ current: pin.current, effectiveAt: effectiveAt, pending: payout });
        emit PayoutChangeScheduled(host, pin.current, payout, effectiveAt);
    }

    function cancelPayoutChange(address host) external {
        PayoutPin memory pin = _promotedPin(host);
        if (msg.sender != pin.current) revert NotCurrentPayout(msg.sender);
        if (pin.pending == address(0)) revert NoPayoutChangePending(host);
        _clearPendingPayout(host, pin.pending);
    }

    function withdrawMargin(uint256 amount) external nonReentrant {
        if (msg.sender != treasury) revert NotTreasury(msg.sender);
        if (amount == 0) revert ZeroAmount();
        uint256 free = freeMargin();
        if (amount > free) revert MarginExceedsFree(amount, free);
        emit MarginWithdrawn(amount, outstanding);
        token.safeTransfer(msg.sender, amount);
    }

    function setPostingLimit(uint128 daily) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setPostingLimit(daily);
    }

    function lowerPostingLimit(uint128 daily) external onlyRole(GUARDIAN_ROLE) {
        uint128 current = _postingLimit.daily;
        if (daily >= current) revert PostingLimitNotLowered(daily, current);
        _setPostingLimit(daily);
    }

    function setTreasury(address treasury_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setTreasury(treasury_);
    }

    function freeMargin() public view returns (uint256) {
        uint256 balance = token.balanceOf(address(this));
        uint256 owed = outstanding;
        return balance > owed ? balance - owed : 0;
    }

    function hostEarningsOf(address host) external view returns (HostEarningsSummary memory) {
        return _earnings[host].summarize(_now64());
    }

    function hostEarningsMany(address[] calldata hosts) external view returns (HostEarningsSummary[] memory summaries) {
        uint64 now_ = _now64();
        summaries = new HostEarningsSummary[](hosts.length);
        for (uint256 i; i < hosts.length; ++i) {
            summaries[i] = _earnings[hosts[i]].summarize(now_);
        }
    }

    function payoutOf(address host) external view returns (PayoutPin memory) {
        return _pins[host];
    }

    function postingLimit() external view returns (PostingLimit memory) {
        return _postingLimit;
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    function renounceRole(bytes32 role, address account) public override {
        if (role == DEFAULT_ADMIN_ROLE) revert AdminRoleLocked();
        super.renounceRole(role, account);
    }

    function revokeRole(bytes32 role, address account) public override {
        if (role == DEFAULT_ADMIN_ROLE && account == msg.sender) revert AdminRoleLocked();
        super.revokeRole(role, account);
    }

    function _withdraw(address host, address relayer, uint256 relayFee) private {
        address payout = _promotedPin(host).current;
        if (payout == address(0)) revert PayoutNotPinned(host);
        uint256 amount = _earnings[host].takeAvailable(_now64());
        if (amount == 0) revert NothingToWithdraw(host);
        if (relayFee > amount) revert RelayFeeTooHigh(relayFee, amount);
        outstanding -= amount;
        uint256 net = amount - relayFee;
        emit HostWithdrawn(host, payout, net);
        if (relayFee != 0) {
            emit RelayFeePaid(host, relayer, relayFee);
            token.safeTransfer(relayer, relayFee);
        }
        if (net != 0) token.safeTransfer(payout, net);
    }

    function _useSignature(
        address signer,
        uint256 nonce,
        uint256 deadline,
        bytes32 structHash,
        bytes calldata signature
    )
        private
    {
        if (deadline <= block.timestamp) revert ExpiredSignature(deadline);
        uint256 expectedNonce = nonces[signer]++;
        if (nonce != expectedNonce) revert InvalidNonce(signer, nonce, expectedNonce);
        if (!SignatureChecker.isValidSignatureNowCalldata(signer, _hashTypedDataV4(structHash), signature)) {
            revert InvalidSignature(signer);
        }
    }

    function _postingTotal(Posting[] calldata postings) private pure returns (uint256 total) {
        for (uint256 i; i < postings.length; ++i) {
            Posting calldata posting = postings[i];
            // forge-lint: disable-next-line(require-revert-in-loop)
            if (posting.host == address(0)) revert ZeroAddress();
            // forge-lint: disable-next-line(require-revert-in-loop)
            if (posting.amount == 0) revert ZeroAmount();
            total += posting.amount;
        }
    }

    function _usePostingLimit(uint256 amount) private {
        PostingLimit memory limit = _postingLimit;
        uint64 epoch = _now64() / PayoutsLimits.POSTING_LIMIT_WINDOW;
        uint128 used = limit.epoch == epoch ? limit.used : 0;
        uint256 remaining = used >= limit.daily ? 0 : limit.daily - used;
        if (amount > remaining) revert PostingLimitExceeded(amount, remaining);
        _postingLimit.epoch = epoch;
        // forge-lint: disable-next-line(unsafe-typecast)
        _postingLimit.used = used + uint128(amount);
    }

    function _setPostingLimit(uint128 daily) private {
        _postingLimit.daily = daily;
        emit PostingLimitSet(msg.sender, daily);
    }

    function _setTreasury(address treasury_) private {
        if (treasury_ == address(0) || treasury_ == address(this)) revert InvalidTreasury(treasury_);
        emit TreasurySet(treasury, treasury_);
        treasury = treasury_;
    }

    function _promotedPin(address host) private returns (PayoutPin memory pin) {
        pin = _pins[host];
        if (!PayoutPins.matured(pin, block.timestamp)) return pin;
        pin = PayoutPin({ current: pin.pending, effectiveAt: 0, pending: address(0) });
        _pins[host] = pin;
        emit PayoutAddressSet(host, pin.current);
    }

    function _clearPendingPayout(address host, address pending) private {
        PayoutPin storage pin = _pins[host];
        pin.pending = address(0);
        pin.effectiveAt = 0;
        emit PayoutChangeCancelled(host, pending);
    }

    function _now64() private view returns (uint64) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint64(block.timestamp);
    }

    function _requireWindow(uint64 window, uint64 minWindow, uint64 maxWindow) private pure {
        if (window < minWindow || window > maxWindow) revert InvalidWindow(window);
    }
}

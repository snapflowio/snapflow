// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { Math } from "@openzeppelin-contracts/utils/math/Math.sol";
import { SafeCast } from "@openzeppelin-contracts/utils/math/SafeCast.sol";
import { EscrowHashing } from "../libraries/EscrowHashing.sol";
import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { PaymentMath } from "../libraries/PaymentMath.sol";
import { ClaimItem, HostWithdrawal, Voucher } from "../types/EscrowTypes.sol";
import { EscrowAccounts } from "./EscrowAccounts.sol";
import { EscrowClaimLimits } from "./EscrowClaimLimits.sol";
import { EscrowFees } from "./EscrowFees.sol";
import { EscrowPayouts } from "./EscrowPayouts.sol";
import { EscrowSigners } from "./EscrowSigners.sol";

abstract contract EscrowClaims is EscrowAccounts, EscrowSigners, EscrowPayouts, EscrowFees, EscrowClaimLimits {
    mapping(bytes32 channelId => uint128) private _claimed;

    function claim(
        Voucher calldata voucher,
        bytes calldata signature,
        address signer,
        uint128 maxAmount
    )
        external
        returns (uint128 paid)
    {
        _requireClaimsNotFrozen();
        bytes32 channelId = EscrowHashing.channelIdOf(voucher, address(this));
        _requireValidVoucher(voucher, channelId);
        uint256 signerRoom = _authorizeVoucherSigner(signer, voucher, _voucherDigest(voucher), signature);
        address customer = voucher.customer;
        address host = voucher.host;
        uint256 amount = _payable(channelId, voucher, maxAmount, signerRoom, signer);
        if (signer != customer && host != address(this)) amount = _takeClaimRoom(host, amount);
        paid = SafeCast.toUint128(amount);

        uint128 claimedBefore = _claimed[channelId];
        uint128 claimed = claimedBefore + paid;
        _claimed[channelId] = claimed;
        _debitForClaim(customer, paid);
        if (signer != customer) _chargeSigner(signer, paid);

        uint256 fee = host == address(this) ? paid : PaymentMath.feeBetween(claimedBefore, claimed, platformMarkupBps);
        emit Claimed(
            channelId,
            customer,
            host,
            signer,
            paid,
            SafeCast.toUint128(fee),
            claimed,
            voucher.cumulativeAmount,
            voucher.metadata
        );
        _creditHost(host, paid - fee);
        _creditFee(fee);
    }

    function claimBatch(ClaimItem[] calldata items) external returns (uint256 totalPaid) {
        return _claimBatch(items);
    }

    function claimBatchAndWithdraw(
        ClaimItem[] calldata items,
        HostWithdrawal calldata withdrawal,
        bytes calldata hostSignature
    )
        external
        nonReentrant
        returns (uint256 totalPaid)
    {
        _verifyHostWithdrawal(withdrawal, hostSignature);
        totalPaid = _claimBatch(items);
        // slither-disable-next-line reentrancy-benign
        _withdrawHost(withdrawal.host, withdrawal.relayFee);
    }

    function claimedOf(bytes32 channelId) external view returns (uint128) {
        return _claimed[channelId];
    }

    function claimDeadlineOf(address customer, address signer) external view returns (uint64 deadline) {
        uint64 frozen = _frozenSeconds();
        uint64 unlockAt = _unlockAtOf(customer);
        deadline = unlockAt == 0 ? type(uint64).max : unlockAt + frozen;
        if (signer == customer) return deadline;
        uint64 signerDeadline = _signerClaimDeadline(customer, signer) + frozen;
        return signerDeadline < deadline ? signerDeadline : deadline;
    }

    function _voucherDigest(Voucher calldata voucher) private view returns (bytes32) {
        return _hashTypedDataV4(EscrowHashing.voucherStructHash(voucher));
    }

    // forge-lint: disable-next-item(calls-loop) the loop's only external call is the bounded self-call per item
    function _claimBatch(ClaimItem[] calldata items) private returns (uint256 totalPaid) {
        uint256 count = items.length;
        if (count == 0) revert EmptyBatch();
        if (count > EscrowLimits.MAX_BATCH_SIZE) revert BatchTooLarge(count, EscrowLimits.MAX_BATCH_SIZE);
        for (uint256 i; i < count; ++i) {
            // forge-lint: disable-next-line(require-revert-in-loop)
            if (gasleft() < EscrowLimits.BATCH_ITEM_GAS_REQUIRED) revert InsufficientBatchGas(i);
            ClaimItem calldata item = items[i];
            bytes32 channelId = EscrowHashing.channelIdOf(item.voucher, address(this));
            // slither-disable-start calls-loop,reentrancy-events
            try this.claim{ gas: EscrowLimits.BATCH_ITEM_GAS }(
                item.voucher, item.signature, item.signer, item.maxAmount
            ) returns (
                uint128 paid
            ) {
                totalPaid += paid;
                emit ClaimResult(channelId, paid, "");
            } catch (bytes memory reason) {
                emit ClaimResult(
                    channelId, 0, reason.length == 0 ? abi.encodeWithSelector(ClaimItemOutOfGas.selector) : reason
                );
            }
            // slither-disable-end calls-loop,reentrancy-events
        }
    }

    function _requireValidVoucher(Voucher calldata voucher, bytes32 channelId) private view {
        if (voucher.customer == address(0) || voucher.host == address(0) || voucher.customer == voucher.host) {
            revert InvalidVoucherTerms(channelId);
        }
        uint64 timestamp = voucher.timestamp;
        if (timestamp > block.timestamp) revert VoucherFromFuture(timestamp);
        uint64 customerBlockedAt = blockedAt(voucher.customer);
        if (customerBlockedAt != 0) revert CustomerBlockedForVoucher(voucher.customer, customerBlockedAt);
    }

    function _payable(
        bytes32 channelId,
        Voucher calldata voucher,
        uint128 maxAmount,
        uint256 signerRoom,
        address signer
    )
        private
        view
        returns (uint256)
    {
        if (maxAmount == 0) revert ZeroAmount();
        uint128 claimed = _claimed[channelId];
        if (voucher.cumulativeAmount <= claimed) revert NothingToClaim(channelId);
        if (signerRoom == 0) revert SignerCapReached(signer);
        uint256 available = availableOf(voucher.customer);
        if (available == 0) revert InsufficientBalance(voucher.customer);
        uint256 amount = Math.min(maxAmount, voucher.cumulativeAmount - claimed);
        return Math.min(Math.min(amount, signerRoom), available);
    }
}

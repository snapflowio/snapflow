// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { SignatureChecker } from "@openzeppelin-contracts/utils/cryptography/SignatureChecker.sol";
import { EscrowHashing } from "../libraries/EscrowHashing.sol";
import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { PayoutPins } from "../libraries/PayoutPins.sol";
import { HostWithdrawal, PayoutPin } from "../types/EscrowTypes.sol";
import { EscrowCompliance } from "./EscrowCompliance.sol";

abstract contract EscrowPayouts is EscrowCompliance {
    mapping(address host => uint256) private _hostBalances;
    mapping(address host => PayoutPin) private _payouts;
    mapping(address host => uint256) private _payoutNonces;
    mapping(address host => uint256) private _hostWithdrawalNonces;

    function setPayoutAddressWithSig(
        address host,
        address payout,
        uint256 deadline,
        bytes calldata signature
    )
        external
    {
        if (deadline <= block.timestamp) revert PayoutSignatureExpired(deadline);
        bytes32 digest = _payoutAddressDigest(host, payout, _payoutNonces[host]++, deadline);
        if (!SignatureChecker.isValidSignatureNowCalldata(host, digest, signature)) {
            revert InvalidPayoutSignature(host);
        }
        if (payout == address(0)) revert ZeroAddress();
        if (payout == address(this)) revert InvalidPayout(payout);
        _requireNotBlocked(host);
        _requireNotBlocked(payout);
        PayoutPin memory pin = _promotedPin(host);
        if (pin.current == address(0)) {
            _payouts[host].current = payout;
            emit PayoutAddressSet(host, payout);
            return;
        }
        if (payout == pin.current) {
            if (pin.pending == address(0)) revert PayoutUnchanged(host);
            _clearPendingPayout(host, pin.pending);
            return;
        }
        uint64 effectiveAt = _now64() + payoutChangeDelay;
        _payouts[host] = PayoutPin({ current: pin.current, effectiveAt: effectiveAt, pending: payout });
        emit PayoutChangeScheduled(host, pin.current, payout, effectiveAt);
    }

    function cancelPayoutChange(address host) external {
        PayoutPin memory pin = _promotedPin(host);
        if (msg.sender != pin.current) revert NotAuthorized(msg.sender);
        if (pin.pending == address(0)) revert NoPayoutChangePending(host);
        _clearPendingPayout(host, pin.pending);
    }

    function withdrawHost(address host) external nonReentrant {
        _withdrawHost(host, 0);
    }

    function withdrawHostWithSig(HostWithdrawal calldata withdrawal, bytes calldata signature) external nonReentrant {
        _verifyHostWithdrawal(withdrawal, signature);
        _withdrawHost(withdrawal.host, withdrawal.relayFee);
    }

    function hostBalanceOf(address host) external view returns (uint256) {
        return _hostBalances[host];
    }

    function hostWithdrawalNonceOf(address host) external view returns (uint256) {
        return _hostWithdrawalNonces[host];
    }

    function payoutOf(address host) external view returns (PayoutPin memory) {
        return _payouts[host];
    }

    function payoutNonceOf(address host) external view returns (uint256) {
        return _payoutNonces[host];
    }

    function _verifyHostWithdrawal(HostWithdrawal calldata withdrawal, bytes calldata signature) internal {
        address host = withdrawal.host;
        if (withdrawal.deadline <= block.timestamp) revert HostWithdrawalSignatureExpired(withdrawal.deadline);
        if (withdrawal.relayer != address(0) && withdrawal.relayer != msg.sender) {
            revert RelayerMismatch(withdrawal.relayer);
        }
        if (withdrawal.relayFee > EscrowLimits.MAX_RELAY_FEE) {
            revert RelayFeeTooHigh(withdrawal.relayFee, EscrowLimits.MAX_RELAY_FEE);
        }
        uint256 expectedNonce = _hostWithdrawalNonces[host]++;
        if (withdrawal.nonce != expectedNonce) {
            revert InvalidHostWithdrawalNonce(host, withdrawal.nonce, expectedNonce);
        }
        if (!SignatureChecker.isValidSignatureNowCalldata(host, _hostWithdrawalDigest(withdrawal), signature)) {
            revert InvalidHostWithdrawalSignature(host);
        }
    }

    function _withdrawHost(address host, uint256 relayFee) internal {
        address payout = _promotedPin(host).current;
        if (payout == address(0)) revert PayoutNotSet(host);
        _requireNotBlocked(host);
        _requireNotBlocked(payout);
        uint256 amount = _takeHostEarnings(host);
        if (amount == 0) revert NothingToWithdraw(host);
        if (relayFee > amount) revert RelayFeeTooHigh(relayFee, amount);
        emit HostWithdrawn(host, payout, amount - relayFee);
        if (relayFee != 0) {
            _requireNotBlocked(msg.sender);
            emit RelayFeePaid(msg.sender, host, relayFee);
            _pushTokens(msg.sender, relayFee);
        }
        if (amount != relayFee) _pushTokens(payout, amount - relayFee);
    }

    function _creditHost(address host, uint256 amount) internal {
        if (amount == 0 || _divertHostEarningsIfBlocked(host, amount)) return;
        _hostBalances[host] += amount;
    }

    function _takeHostEarnings(address host) internal override returns (uint256 amount) {
        amount = _hostBalances[host];
        _hostBalances[host] = 0;
    }

    function _creditReleasedHostEarnings(address host, uint256 amount) internal override {
        _hostBalances[host] += amount;
    }

    function _payoutAddressDigest(
        address host,
        address payout,
        uint256 nonce,
        uint256 deadline
    )
        private
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(EscrowHashing.payoutAddressStructHash(host, payout, nonce, deadline));
    }

    function _hostWithdrawalDigest(HostWithdrawal calldata withdrawal) private view returns (bytes32) {
        return _hashTypedDataV4(EscrowHashing.hostWithdrawalStructHash(withdrawal));
    }

    function _promotedPin(address host) private returns (PayoutPin memory pin) {
        pin = _payouts[host];
        if (!PayoutPins.matured(pin, block.timestamp)) return pin;
        pin = PayoutPin({ current: pin.pending, effectiveAt: 0, pending: address(0) });
        _payouts[host] = pin;
        emit PayoutAddressSet(host, pin.current);
    }

    function _clearPendingPayout(address host, address pending) private {
        PayoutPin storage pin = _payouts[host];
        pin.pending = address(0);
        pin.effectiveAt = 0;
        emit PayoutChangeCancelled(host, pending);
    }
}

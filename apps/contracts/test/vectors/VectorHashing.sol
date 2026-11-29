// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EscrowHashing } from "../../src/libraries/EscrowHashing.sol";
import { PaymentMath } from "../../src/libraries/PaymentMath.sol";
import { HostWithdrawal, Voucher } from "../../src/types/EscrowTypes.sol";

contract VectorHashing {
    function voucherStructHash(Voucher calldata voucher) external pure returns (bytes32) {
        return EscrowHashing.voucherStructHash(voucher);
    }

    function channelIdOf(Voucher calldata voucher, address escrow) external view returns (bytes32) {
        return EscrowHashing.channelIdOf(voucher, escrow);
    }

    function hostWithdrawalStructHash(HostWithdrawal calldata withdrawal) external pure returns (bytes32) {
        return EscrowHashing.hostWithdrawalStructHash(withdrawal);
    }

    function payoutAddressStructHash(
        address host,
        address payout,
        uint256 nonce,
        uint256 deadline
    )
        external
        pure
        returns (bytes32)
    {
        return EscrowHashing.payoutAddressStructHash(host, payout, nonce, deadline);
    }

    function feeBetween(uint256 claimedBefore, uint256 claimedAfter, uint16 markupBps) external pure returns (uint256) {
        return PaymentMath.feeBetween(claimedBefore, claimedAfter, markupBps);
    }
}

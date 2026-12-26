// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { HostWithdrawal, PayoutAddress } from "../types/PayoutsTypes.sol";

library PayoutsHashing {
    bytes32 internal constant PAYOUT_ADDRESS_TYPEHASH =
        keccak256("PayoutAddress(address host,address payout,uint256 nonce,uint256 deadline)");

    bytes32 internal constant HOST_WITHDRAWAL_TYPEHASH =
        keccak256("HostWithdrawal(address host,address relayer,uint256 relayFee,uint256 nonce,uint256 deadline)");

    function payoutAddressStructHash(PayoutAddress calldata change) internal pure returns (bytes32) {
        return keccak256(abi.encode(PAYOUT_ADDRESS_TYPEHASH, change.host, change.payout, change.nonce, change.deadline));
    }

    function hostWithdrawalStructHash(HostWithdrawal calldata withdrawal) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(
                HOST_WITHDRAWAL_TYPEHASH,
                withdrawal.host,
                withdrawal.relayer,
                withdrawal.relayFee,
                withdrawal.nonce,
                withdrawal.deadline
            )
        );
    }
}

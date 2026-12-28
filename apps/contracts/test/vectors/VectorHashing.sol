// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EscrowHashing } from "../../src/libraries/EscrowHashing.sol";
import { PayoutsHashing } from "../../src/libraries/PayoutsHashing.sol";
import { Voucher } from "../../src/types/EscrowTypes.sol";
import { HostWithdrawal, PayoutAddress } from "../../src/types/PayoutsTypes.sol";

contract VectorHashing {
    function voucherStructHash(Voucher calldata voucher) external pure returns (bytes32) {
        return EscrowHashing.voucherStructHash(voucher);
    }

    function channelIdOf(Voucher calldata voucher, address escrow) external view returns (bytes32) {
        return EscrowHashing.channelIdOf(voucher, escrow);
    }

    function hostWithdrawalStructHash(HostWithdrawal calldata withdrawal) external pure returns (bytes32) {
        return PayoutsHashing.hostWithdrawalStructHash(withdrawal);
    }

    function payoutAddressStructHash(PayoutAddress calldata change) external pure returns (bytes32) {
        return PayoutsHashing.payoutAddressStructHash(change);
    }
}

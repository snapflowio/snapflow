// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { ReductionReason } from "../types/PayoutsTypes.sol";

interface ISnapflowSupplierPayoutsEvents {
    event EarningsPosted(bytes32 indexed collectionRef, uint256 count, uint256 total);
    event PostingRecorded(address indexed host, uint128 amount, uint64 unlockAt, bytes32 indexed collectionRef);
    event EarningsReduced(address indexed host, uint128 amount, ReductionReason reason, bytes32 indexed ref);

    event HostWithdrawn(address indexed host, address indexed payout, uint256 amount);
    event RelayFeePaid(address indexed host, address indexed relayer, uint256 fee);

    event PayoutAddressSet(address indexed host, address indexed payout);
    event PayoutChangeScheduled(address indexed host, address current, address pending, uint64 effectiveAt);
    event PayoutChangeCancelled(address indexed host, address pending);

    event MarginWithdrawn(uint256 amount, uint256 outstanding);
    event PostingLimitSet(address indexed by, uint128 daily);
    event TreasurySet(address indexed previous, address indexed treasury);
}

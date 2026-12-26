// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EscrowLimits } from "./EscrowLimits.sol";

uint64 constant LOCK_SLOTS = 5;

library PayoutsLimits {
    uint64 internal constant MIN_RELEASE_DELAY = 48 hours;
    uint64 internal constant MAX_RELEASE_DELAY = 7 days;

    uint64 internal constant MIN_PAYOUT_CHANGE_DELAY = 48 hours;
    uint64 internal constant MAX_PAYOUT_CHANGE_DELAY = 72 hours;

    uint64 internal constant POSTING_LIMIT_WINDOW = 1 days;

    uint256 internal constant MAX_POSTINGS_PER_CALL = 100;

    uint64 internal constant LOCK_PERIODS = LOCK_SLOTS - 1;

    uint256 internal constant MAX_RELAY_FEE = EscrowLimits.USDC_UNIT;
}

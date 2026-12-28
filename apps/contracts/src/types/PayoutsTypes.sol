// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { LOCK_SLOTS } from "../libraries/PayoutsLimits.sol";

struct Posting {
    address host;
    uint128 amount;
}

struct EarningsLock {
    uint128 amount;
    uint64 unlockAt;
}

struct HostEarnings {
    EarningsLock[LOCK_SLOTS] locks;
    uint128 available;
    uint256 postedTotal;
    uint256 withdrawnTotal;
}

struct HostEarningsSummary {
    uint128 locked;
    uint128 available;
    uint64 nextUnlockAt;
    uint256 postedTotal;
    uint256 withdrawnTotal;
}

struct PayoutPin {
    address current;
    uint64 effectiveAt;
    address pending;
}

struct PostingLimit {
    uint128 daily;
    uint128 used;
    uint64 epoch;
}

struct HostWithdrawal {
    address host;
    address relayer;
    uint256 relayFee;
    uint256 nonce;
    uint256 deadline;
}

struct PayoutAddress {
    address host;
    address payout;
    uint256 nonce;
    uint256 deadline;
}

enum ReductionReason {
    FailedSupply,
    Fraud,
    PaymentReversed,
    MeteringError,
    SanctionsBlock
}

struct PayoutsRoles {
    address admin;
    address treasury;
    address poster;
    address guardian;
}

struct PayoutsWindows {
    uint64 releaseDelay;
    uint64 payoutChangeDelay;
}

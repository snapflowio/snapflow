// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { HOST_EARNINGS_LOCKS } from "../libraries/EscrowLimits.sol";

struct Voucher {
    address customer;
    address host;
    bytes32 salt;
    uint128 cumulativeAmount;
    uint64 timestamp;
    bytes32 metadata;
}

struct ClaimItem {
    Voucher voucher;
    bytes signature;
    address signer;
    uint128 maxAmount;
}

struct HostWithdrawal {
    address host;
    address relayer;
    uint256 relayFee;
    uint256 nonce;
    uint256 deadline;
}

struct PayoutPin {
    address current;
    uint64 effectiveAt;
    address pending;
}

struct Account {
    uint128 free;
    uint128 pending;
    uint64 unlockAt;
}

struct AutoTopUp {
    uint32 minInterval;
    uint64 lastTopUpAt;
    uint128 amount;
    uint128 threshold;
    uint128 maxRelayFee;
}

struct AutoSweep {
    uint128 reserve;
    uint128 minAmount;
    uint128 maxRelayFee;
}

struct SignerScope {
    uint96 hourlyCap;
    uint128 spendCap;
    uint64 expiry;
    address host;
}

struct SignerGrant {
    address customer;
    uint64 expiry;
    bool revoked;
    uint96 hourlyCap;
    uint96 pendingHourlyCap;
    uint64 updatedAt;
    uint128 available;
    uint64 pendingEffectiveAt;
    uint64 thawEnd;
    uint64 freezeOffset;
    uint16 remainder;
    address host;
    uint128 spendCap;
    uint128 spent;
}

enum BlockReason {
    Sanctions,
    Fraud
}

struct AccountBlock {
    uint64 blockedAt;
    uint64 until;
    BlockReason reason;
}

struct ClaimsFreeze {
    uint64 since;
    uint64 until;
    uint64 accumulated;
    bool armed;
}

struct EscrowRoles {
    address admin;
    address guardian;
}

struct EscrowWindows {
    uint64 withdrawalDelay;
    uint64 claimWindow;
    uint64 signerThawPeriod;
    uint64 payoutChangeDelay;
}

struct DepositCaps {
    uint128 total;
    uint128 perAccount;
}

struct FeeTerms {
    address receiver;
    uint16 markupBps;
}

struct ClaimLimits {
    uint128 globalHourly;
    uint128 hostHourly;
    uint128 customerHourly;
}

struct EarningsLock {
    uint64 unlockAt;
    uint128 amount;
}

struct HostEarnings {
    uint128 available;
    uint64 withdrawnUntil;
    EarningsLock[HOST_EARNINGS_LOCKS] locks;
}

struct EpochUsage {
    uint64 epoch;
    uint128 used;
}

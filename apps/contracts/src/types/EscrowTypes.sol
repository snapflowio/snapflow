// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

struct Voucher {
    address customer;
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

struct Account {
    uint128 free;
    uint128 pending;
    uint64 unlockAt;
}

struct AutoTopUp {
    uint32 minInterval;
    uint64 lastTopUpAt;
    uint128 amount;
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
    uint128 spendCap;
    uint128 spent;
}

enum SuspensionReason {
    Fraud,
    UnauthorizedUse
}

struct Suspension {
    uint64 endsAt;
    SuspensionReason reason;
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
}

struct DepositCaps {
    uint128 total;
    uint128 perAccount;
}

struct ClaimLimits {
    uint128 globalHourly;
    uint128 customerHourly;
}

struct EpochUsage {
    uint64 epoch;
    uint128 used;
}

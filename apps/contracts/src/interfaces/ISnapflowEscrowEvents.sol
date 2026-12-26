// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { SuspensionReason } from "../types/EscrowTypes.sol";

interface ISnapflowEscrowEvents {
    event Deposited(address indexed customer, address indexed payer, uint256 amount);
    event DepositCapsSet(uint128 total, uint128 perAccount);
    event WithdrawalRequested(address indexed account, uint256 amount, uint128 pending, uint64 unlockAt);
    event WithdrawalCancelled(address indexed account, uint128 amount);
    event Withdrawn(address indexed account, uint256 amount);

    event SignerAuthorized(
        address indexed customer, address indexed signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry
    );
    event SignerLimitRaised(
        address indexed customer, address indexed signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry
    );
    event SignerLimitLowerScheduled(
        address indexed customer, address indexed signer, uint96 hourlyCap, uint64 effectiveAt
    );
    event SignerThawed(address indexed customer, address indexed signer, uint64 thawEnd);
    event SignerRevoked(address indexed customer, address indexed signer);

    event Claimed(
        bytes32 indexed channelId, address indexed customer, bytes32 salt, uint128 amount, uint128 cumulativeAmount
    );
    event ClaimResult(bytes32 indexed channelId, uint128 paid, bytes reason);
    event Collected(uint256 total);
    event ClaimLimitsSet(address indexed by, uint128 globalHourly, uint128 customerHourly);

    event AccountSuspended(address indexed account, SuspensionReason reason, uint64 endsAt);
    event SuspensionLifted(address indexed account);
    event DepositsDenied(address indexed account);
    event DepositsAllowed(address indexed account);

    event ClaimsFrozen(address indexed by, uint64 until);
    event ClaimsFreezeRearmed();

    event SurplusRecovered(address indexed to, uint256 amount);
}

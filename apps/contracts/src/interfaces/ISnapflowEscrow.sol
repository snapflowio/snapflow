// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import {
    Account,
    ClaimItem,
    ClaimLimits,
    ClaimsFreeze,
    DepositCaps,
    SignerGrant,
    SignerScope,
    Suspension,
    SuspensionReason,
    Voucher
} from "../types/EscrowTypes.sol";
import { ISnapflowEscrowErrors } from "./ISnapflowEscrowErrors.sol";
import { ISnapflowEscrowEvents } from "./ISnapflowEscrowEvents.sol";

interface ISnapflowEscrow is ISnapflowEscrowEvents, ISnapflowEscrowErrors {
    function depositFor(address customer, uint256 amount) external;
    function requestWithdrawal(uint256 amount) external;
    function cancelWithdrawal() external;
    function completeWithdrawal() external;

    function authorizeSigner(
        address signer,
        SignerScope calldata scope,
        uint256 proofDeadline,
        bytes calldata proof
    )
        external;
    function raiseSignerLimit(address signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry) external;
    function lowerSignerLimit(address signer, uint96 hourlyCap) external;
    function thawSigner(address signer) external;
    function revokeSigner(address signer) external;

    function claim(
        Voucher calldata voucher,
        bytes calldata signature,
        address signer,
        uint128 maxAmount
    )
        external
        returns (uint128 paid);
    function claimBatch(ClaimItem[] calldata items) external returns (uint256 totalPaid);

    function setClaimLimits(ClaimLimits calldata limits) external;
    function lowerClaimLimits(ClaimLimits calldata limits) external;

    function pause() external;
    function unpause() external;
    function freezeClaims(uint64 duration) external;
    function rearmClaimsFreeze() external;
    function suspendAccount(address account, SuspensionReason reason) external;
    function liftSuspension(address account) external;
    function denyDeposits(address account) external;
    function allowDeposits(address account) external;
    function recoverSurplus() external;
    function setDepositCaps(DepositCaps calldata caps) external;

    function token() external view returns (IERC20);
    function collector() external view returns (address);
    function withdrawalDelay() external view returns (uint64);
    function claimWindow() external view returns (uint64);
    function signerThawPeriod() external view returns (uint64);
    function claimLimits() external view returns (ClaimLimits memory);
    function claimRoomOf(address customer) external view returns (uint256 globalRoom, uint256 customerRoom);
    function totalHeld() external view returns (uint256);
    function depositCaps() external view returns (DepositCaps memory);
    function maxDepositOf(address customer) external view returns (uint256);
    function accountOf(address account) external view returns (Account memory);
    function availableOf(address customer) external view returns (uint256);
    function claimedOf(bytes32 channelId) external view returns (uint128);
    function claimDeadlineOf(address customer, address signer) external view returns (uint64 deadline);
    function signerOf(address signer) external view returns (SignerGrant memory);
    function suspensionOf(address account) external view returns (Suspension memory);
    function suspensionUsed(address account) external view returns (bool);
    function isSuspended(address account) external view returns (bool);
    function depositAllowed(address account) external view returns (bool);
    function claimsFreeze() external view returns (ClaimsFreeze memory);
    function unfrozenTime() external view returns (uint64);
}

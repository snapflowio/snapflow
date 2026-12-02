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
    AccountBlock,
    BlockReason,
    ClaimItem,
    ClaimLimits,
    ClaimsFreeze,
    DepositCaps,
    HostWithdrawal,
    PayoutPin,
    SignerGrant,
    SignerScope,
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
    function claimBatchAndWithdraw(
        ClaimItem[] calldata items,
        HostWithdrawal calldata withdrawal,
        bytes calldata hostSignature
    )
        external
        returns (uint256 totalPaid);

    function setPayoutAddressWithSig(address host, address payout, uint256 deadline, bytes calldata signature) external;
    function cancelPayoutChange(address host) external;
    function withdrawHost(address host) external;
    function withdrawHostWithSig(HostWithdrawal calldata withdrawal, bytes calldata signature) external;
    function sweepFees() external;
    function setFeeReceiver(address receiver) external;
    function setClaimLimits(ClaimLimits calldata limits) external;
    function lowerClaimLimits(ClaimLimits calldata limits) external;

    function pause() external;
    function unpause() external;
    function freezeClaims(uint64 duration) external;
    function rearmClaimsFreeze() external;
    function blockAccount(address account, BlockReason reason, uint64 duration) external;
    function unblockAccount(address account) external;
    function releaseFrozen(address account) external;
    function recoverSurplus() external;
    function setDepositCaps(DepositCaps calldata caps) external;

    function token() external view returns (IERC20);
    function withdrawalDelay() external view returns (uint64);
    function claimWindow() external view returns (uint64);
    function signerThawPeriod() external view returns (uint64);
    function payoutChangeDelay() external view returns (uint64);
    function platformMarkupBps() external view returns (uint16);
    function feeReceiver() external view returns (address);
    function feesAccrued() external view returns (uint256);
    function claimLimits() external view returns (ClaimLimits memory);
    function claimRoomOf(
        address customer,
        address host
    )
        external
        view
        returns (uint256 globalRoom, uint256 hostRoom, uint256 customerRoom);
    function totalHeld() external view returns (uint256);
    function depositCaps() external view returns (DepositCaps memory);
    function maxDepositOf(address customer) external view returns (uint256);
    function accountOf(address account) external view returns (Account memory);
    function availableOf(address customer) external view returns (uint256);
    function claimedOf(bytes32 channelId) external view returns (uint128);
    function claimDeadlineOf(address customer, address signer) external view returns (uint64 deadline);
    function signerOf(address signer) external view returns (SignerGrant memory);
    function hostEarningsOf(address host) external view returns (uint256 available, uint256 locked, uint64 nextUnlockAt);
    function payoutOf(address host) external view returns (PayoutPin memory);
    function payoutNonceOf(address host) external view returns (uint256);
    function hostWithdrawalNonceOf(address host) external view returns (uint256);
    function frozenBalanceOf(address account) external view returns (uint256);
    function blockedAt(address account) external view returns (uint64);
    function blockOf(address account) external view returns (AccountBlock memory);
    function claimsFreeze() external view returns (ClaimsFreeze memory);
    function unfrozenTime() external view returns (uint64);
}

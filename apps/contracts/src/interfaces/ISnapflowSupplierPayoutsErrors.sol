// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

interface ISnapflowSupplierPayoutsErrors {
    error InvalidWindow(uint64 window);
    error InvalidRoles();
    error InvalidTreasury(address treasury);
    error AdminRoleLocked();

    error ZeroAddress();
    error ZeroAmount();

    error NoPostings();
    error TooManyPostings(uint256 count, uint256 maxCount);
    error CollectionAlreadyPosted(bytes32 collectionRef);
    error PostingLimitExceeded(uint256 requested, uint256 remaining);
    error PostingLimitNotLowered(uint128 daily, uint128 current);
    error InsufficientCollected(uint256 available, uint256 requested);
    error NothingLocked(address host);
    error PosterHalted();

    error PayoutNotPinned(address host);
    error NothingToWithdraw(address host);
    error RelayFeeTooHigh(uint256 relayFee, uint256 maxRelayFee);

    error InvalidSignature(address signer);
    error ExpiredSignature(uint256 deadline);
    error InvalidNonce(address signer, uint256 nonce, uint256 expectedNonce);

    error InvalidPayout(address payout);
    error PayoutUnchanged(address host);
    error NoPayoutChangePending(address host);
    error NotCurrentPayout(address caller);

    error NotTreasury(address caller);
    error MarginExceedsFree(uint256 amount, uint256 free);
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import { AutoSweep, AutoTopUp } from "../types/EscrowTypes.sol";
import { ISnapflowEscrow } from "./ISnapflowEscrow.sol";

interface ISnapflowDepositRouter {
    event RoutedDeposit(address indexed customer, address indexed payer, uint256 amount);
    event RelayFeePaid(address indexed relayer, address indexed payer, uint256 amount);
    event AutoTopUpSet(
        address indexed payer,
        address indexed customer,
        uint128 amount,
        uint128 threshold,
        uint128 maxRelayFee,
        uint32 minInterval
    );
    event AutoTopUpDisabled(address indexed payer, address indexed customer);
    event AutoTopUpExecuted(
        address indexed payer, address indexed customer, address relayer, uint256 amount, uint256 relayFee
    );
    event AutoSweepSet(address indexed customer, uint128 reserve, uint128 minAmount, uint128 maxRelayFee);
    event AutoSweepDisabled(address indexed customer);
    event Swept(address indexed customer, address indexed relayer, uint256 amount, uint256 relayFee);

    error ZeroAddress();
    error ZeroAmount();
    error NotAuthorized(address caller);
    error Blocked(address account);
    error RelayFeeTooHigh(uint256 relayFee, uint256 maxRelayFee);
    error AutoTopUpIntervalTooShort(uint32 interval, uint32 minInterval);
    error AutoTopUpNotEnabled(address payer, address customer);
    error AutoTopUpTooSoon(address payer, address customer, uint64 nextAt);
    error AutoTopUpNotNeeded(address customer, uint256 available);
    error AutoTopUpNoDepositRoom(address customer, uint256 room);
    error AutoSweepNotEnabled(address customer);
    error SweepBelowMinimum(address customer, uint256 amount, uint256 minAmount);

    function depositWithPermit(uint256 amount, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external;
    function depositWithAuthorization(
        address payer,
        address customer,
        uint256 amount,
        uint256 relayFee,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 salt,
        bytes calldata signature
    )
        external;
    function setAutoTopUp(
        address customer,
        uint128 amount,
        uint128 threshold,
        uint128 maxRelayFee,
        uint32 minInterval
    )
        external;
    function disableAutoTopUp(address customer) external;
    function autoTopUp(address payer, address customer, uint256 relayFee) external;
    function setAutoSweep(uint128 reserve, uint128 minAmount, uint128 maxRelayFee) external;
    function disableAutoSweep() external;
    function sweep(address customer, uint256 relayFee) external;

    function escrow() external view returns (ISnapflowEscrow);
    function token() external view returns (IERC20);
    function autoTopUpOf(address payer, address customer) external view returns (AutoTopUp memory);
    function autoSweepOf(address customer) external view returns (AutoSweep memory);
    function sweepableOf(address customer) external view returns (uint256);
    function isRelayer(address account) external view returns (bool);
}

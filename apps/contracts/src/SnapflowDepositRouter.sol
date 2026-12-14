// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { IAccessControl } from "@openzeppelin-contracts/access/IAccessControl.sol";
import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import { IERC20Permit } from "@openzeppelin-contracts/token/ERC20/extensions/IERC20Permit.sol";
import { SafeERC20 } from "@openzeppelin-contracts/token/ERC20/utils/SafeERC20.sol";
import { Math } from "@openzeppelin-contracts/utils/math/Math.sol";
import { ReentrancyGuardTransient } from "@openzeppelin-contracts/utils/ReentrancyGuardTransient.sol";
import { IERC3009 } from "./interfaces/IERC3009.sol";
import { ISnapflowDepositRouter } from "./interfaces/ISnapflowDepositRouter.sol";
import { ISnapflowEscrow } from "./interfaces/ISnapflowEscrow.sol";
import { EscrowHashing } from "./libraries/EscrowHashing.sol";
import { EscrowLimits } from "./libraries/EscrowLimits.sol";
import { AutoSweep, AutoTopUp } from "./types/EscrowTypes.sol";

contract SnapflowDepositRouter is ISnapflowDepositRouter, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    ISnapflowEscrow public immutable escrow;

    IERC20 public immutable token;

    mapping(address payer => mapping(address customer => AutoTopUp)) private _autoTopUps;

    mapping(address customer => AutoSweep) private _autoSweeps;

    constructor(ISnapflowEscrow escrow_) {
        if (address(escrow_) == address(0)) revert ZeroAddress();
        escrow = escrow_;
        token = escrow_.token();
        token.forceApprove(address(escrow_), type(uint256).max);
    }

    function depositWithPermit(uint256 amount, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external nonReentrant {
        // slither-disable-next-line reentrancy-events,reentrancy-benign
        try IERC20Permit(address(token)).permit(msg.sender, address(this), amount, deadline, v, r, s) { } catch { }
        _requireNotBlocked(msg.sender);
        token.safeTransferFrom(msg.sender, address(this), amount);
        _deposit(msg.sender, msg.sender, amount);
    }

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
        external
        nonReentrant
    {
        if (relayFee > EscrowLimits.MAX_RELAY_FEE) revert RelayFeeTooHigh(relayFee, EscrowLimits.MAX_RELAY_FEE);
        if (amount <= relayFee) revert RelayFeeTooHigh(relayFee, amount);
        _requireNotBlocked(payer);
        _requireNotBlocked(msg.sender);
        bytes32 nonce = EscrowHashing.depositNonce(
            address(this), payer, customer, msg.sender, amount, relayFee, validAfter, validBefore, salt
        );
        IERC3009(address(token))
            .receiveWithAuthorization(payer, address(this), amount, validAfter, validBefore, nonce, signature);
        _deposit(customer, payer, amount - relayFee);
        _payRelayFee(payer, relayFee);
    }

    function setAutoTopUp(
        address customer,
        uint128 amount,
        uint128 threshold,
        uint128 maxRelayFee,
        uint32 minInterval
    )
        external
    {
        if (customer == address(0)) revert ZeroAddress();
        _requireNotBlocked(msg.sender);
        _requireNotBlocked(customer);
        if (amount == 0 || threshold == 0) revert ZeroAmount();
        if (maxRelayFee > EscrowLimits.MAX_RELAY_FEE) revert RelayFeeTooHigh(maxRelayFee, EscrowLimits.MAX_RELAY_FEE);
        if (maxRelayFee >= amount) revert RelayFeeTooHigh(maxRelayFee, amount);
        if (minInterval < EscrowLimits.MIN_AUTO_TOP_UP_INTERVAL) {
            revert AutoTopUpIntervalTooShort(minInterval, EscrowLimits.MIN_AUTO_TOP_UP_INTERVAL);
        }
        AutoTopUp storage config = _autoTopUps[msg.sender][customer];
        config.amount = amount;
        config.threshold = threshold;
        config.maxRelayFee = maxRelayFee;
        config.minInterval = minInterval;
        emit AutoTopUpSet(msg.sender, customer, amount, threshold, maxRelayFee, minInterval);
    }

    function disableAutoTopUp(address customer) external {
        delete _autoTopUps[msg.sender][customer];
        emit AutoTopUpDisabled(msg.sender, customer);
    }

    // forge-lint: disable-next-item(arbitrary-send-erc20)
    function autoTopUp(address payer, address customer, uint256 relayFee) external nonReentrant {
        if (!isRelayer(msg.sender)) revert NotAuthorized(msg.sender);
        AutoTopUp storage config = _autoTopUps[payer][customer];
        if (config.amount == 0) revert AutoTopUpNotEnabled(payer, customer);
        if (relayFee > config.maxRelayFee) revert RelayFeeTooHigh(relayFee, config.maxRelayFee);
        _requireNotBlocked(msg.sender);
        _requireNotBlocked(payer);
        _requireNotBlocked(customer);
        uint256 available = escrow.availableOf(customer);
        if (available >= config.threshold) revert AutoTopUpNotNeeded(customer, available);
        // forge-lint: disable-next-line(unsafe-typecast)
        uint64 now64 = uint64(block.timestamp);
        uint64 nextAt = config.lastTopUpAt + config.minInterval;
        if (now64 < nextAt) revert AutoTopUpTooSoon(payer, customer, nextAt);

        uint256 room = escrow.maxDepositOf(customer);
        if (room <= config.maxRelayFee) revert AutoTopUpNoDepositRoom(customer, room);
        uint256 deposit = Math.min(config.amount - relayFee, room);
        config.lastTopUpAt = now64;
        emit AutoTopUpExecuted(payer, customer, msg.sender, deposit + relayFee, relayFee);
        // slither-disable-next-line arbitrary-send-erc20
        token.safeTransferFrom(payer, address(this), deposit + relayFee);
        _deposit(customer, payer, deposit);
        _payRelayFee(payer, relayFee);
    }

    function setAutoSweep(uint128 reserve, uint128 minAmount, uint128 maxRelayFee) external {
        _requireNotBlocked(msg.sender);
        if (minAmount == 0) revert ZeroAmount();
        if (maxRelayFee > EscrowLimits.MAX_RELAY_FEE) revert RelayFeeTooHigh(maxRelayFee, EscrowLimits.MAX_RELAY_FEE);
        if (maxRelayFee >= minAmount) revert RelayFeeTooHigh(maxRelayFee, minAmount);
        _autoSweeps[msg.sender] = AutoSweep({ reserve: reserve, minAmount: minAmount, maxRelayFee: maxRelayFee });
        emit AutoSweepSet(msg.sender, reserve, minAmount, maxRelayFee);
    }

    function disableAutoSweep() external {
        delete _autoSweeps[msg.sender];
        emit AutoSweepDisabled(msg.sender);
    }

    // forge-lint: disable-next-item(arbitrary-send-erc20)
    function sweep(address customer, uint256 relayFee) external nonReentrant {
        if (!isRelayer(msg.sender)) revert NotAuthorized(msg.sender);
        AutoSweep memory config = _autoSweeps[customer];
        if (config.minAmount == 0) revert AutoSweepNotEnabled(customer);
        if (relayFee > config.maxRelayFee) revert RelayFeeTooHigh(relayFee, config.maxRelayFee);
        _requireNotBlocked(msg.sender);
        _requireNotBlocked(customer);
        uint256 amount = Math.min(_sweepable(customer, config.reserve), escrow.maxDepositOf(customer) + relayFee);
        if (amount < config.minAmount) revert SweepBelowMinimum(customer, amount, config.minAmount);

        emit Swept(customer, msg.sender, amount, relayFee);
        // slither-disable-next-line arbitrary-send-erc20
        token.safeTransferFrom(customer, address(this), amount);
        _deposit(customer, customer, amount - relayFee);
        _payRelayFee(customer, relayFee);
    }

    function autoTopUpOf(address payer, address customer) external view returns (AutoTopUp memory) {
        return _autoTopUps[payer][customer];
    }

    function autoSweepOf(address customer) external view returns (AutoSweep memory) {
        return _autoSweeps[customer];
    }

    function sweepableOf(address customer) external view returns (uint256) {
        AutoSweep memory config = _autoSweeps[customer];
        if (config.minAmount == 0) return 0;
        return Math.min(_sweepable(customer, config.reserve), escrow.maxDepositOf(customer));
    }

    function isRelayer(address account) public view returns (bool) {
        return IAccessControl(address(escrow)).hasRole(PAUSER_ROLE, account);
    }

    function _deposit(address customer, address payer, uint256 amount) private {
        emit RoutedDeposit(customer, payer, amount);
        escrow.depositFor(customer, amount);
    }

    function _payRelayFee(address payer, uint256 relayFee) private {
        if (relayFee == 0) return;
        emit RelayFeePaid(msg.sender, payer, relayFee);
        token.safeTransfer(msg.sender, relayFee);
    }

    function _sweepable(address customer, uint256 reserve) private view returns (uint256) {
        uint256 balance = token.balanceOf(customer);
        if (balance <= reserve) return 0;
        return Math.min(balance - reserve, token.allowance(customer, address(this)));
    }

    function _requireNotBlocked(address account) private view {
        if (escrow.blockedAt(account) != 0) revert Blocked(account);
    }
}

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
import { ReentrancyGuardTransient } from "@openzeppelin-contracts/utils/ReentrancyGuardTransient.sol";
import { IERC3009 } from "./interfaces/IERC3009.sol";
import { ISnapflowDepositRouter } from "./interfaces/ISnapflowDepositRouter.sol";
import { ISnapflowEscrow } from "./interfaces/ISnapflowEscrow.sol";
import { EscrowHashing } from "./libraries/EscrowHashing.sol";
import { EscrowLimits } from "./libraries/EscrowLimits.sol";
import { AutoTopUp } from "./types/EscrowTypes.sol";

contract SnapflowDepositRouter is ISnapflowDepositRouter, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    ISnapflowEscrow public immutable escrow;

    IERC20 public immutable token;

    mapping(address customer => AutoTopUp) private _autoTopUps;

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

    function setAutoTopUp(uint128 amount, uint128 threshold, uint128 maxRelayFee, uint32 minInterval) external {
        _requireNotBlocked(msg.sender);
        if (amount == 0 || threshold == 0) revert ZeroAmount();
        if (maxRelayFee > EscrowLimits.MAX_RELAY_FEE) revert RelayFeeTooHigh(maxRelayFee, EscrowLimits.MAX_RELAY_FEE);
        if (maxRelayFee >= amount) revert RelayFeeTooHigh(maxRelayFee, amount);
        if (minInterval < EscrowLimits.MIN_AUTO_TOP_UP_INTERVAL) {
            revert AutoTopUpIntervalTooShort(minInterval, EscrowLimits.MIN_AUTO_TOP_UP_INTERVAL);
        }
        AutoTopUp storage config = _autoTopUps[msg.sender];
        config.amount = amount;
        config.threshold = threshold;
        config.maxRelayFee = maxRelayFee;
        config.minInterval = minInterval;
        emit AutoTopUpSet(msg.sender, amount, threshold, maxRelayFee, minInterval);
    }

    function disableAutoTopUp() external {
        if (_autoTopUps[msg.sender].amount == 0) revert AutoTopUpNotEnabled(msg.sender);
        delete _autoTopUps[msg.sender];
        emit AutoTopUpDisabled(msg.sender);
    }

    // forge-lint: disable-next-item(arbitrary-send-erc20)
    function autoTopUp(address customer, uint256 relayFee) external nonReentrant {
        if (!isRelayer(msg.sender)) revert NotAuthorized(msg.sender);
        AutoTopUp storage config = _autoTopUps[customer];
        if (config.amount == 0) revert AutoTopUpNotEnabled(customer);
        if (relayFee > config.maxRelayFee) revert RelayFeeTooHigh(relayFee, config.maxRelayFee);
        _requireNotBlocked(msg.sender);
        uint256 available = escrow.availableOf(customer);
        if (available >= config.threshold) revert AutoTopUpNotNeeded(customer, available);
        // forge-lint: disable-next-line(unsafe-typecast)
        uint64 now64 = uint64(block.timestamp);
        uint64 nextAt = config.lastTopUpAt + config.minInterval;
        if (now64 < nextAt) revert AutoTopUpTooSoon(customer, nextAt);

        uint256 amount = config.amount;
        config.lastTopUpAt = now64;
        emit AutoTopUpExecuted(customer, msg.sender, amount, relayFee);
        // slither-disable-next-line arbitrary-send-erc20
        token.safeTransferFrom(customer, address(this), amount);
        _deposit(customer, customer, amount - relayFee);
        _payRelayFee(customer, relayFee);
    }

    function autoTopUpOf(address customer) external view returns (AutoTopUp memory) {
        return _autoTopUps[customer];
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

    function _requireNotBlocked(address account) private view {
        if (escrow.blockedAt(account) != 0) revert Blocked(account);
    }
}

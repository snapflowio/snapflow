// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { AccessControl } from "@openzeppelin-contracts/access/AccessControl.sol";
import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin-contracts/token/ERC20/utils/SafeERC20.sol";
import { EIP712 } from "@openzeppelin-contracts/utils/cryptography/EIP712.sol";
import { Pausable } from "@openzeppelin-contracts/utils/Pausable.sol";
import { ReentrancyGuardTransient } from "@openzeppelin-contracts/utils/ReentrancyGuardTransient.sol";
import { ISnapflowEscrow } from "../interfaces/ISnapflowEscrow.sol";
import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { EscrowRoles, EscrowWindows } from "../types/EscrowTypes.sol";

abstract contract EscrowBase is ISnapflowEscrow, AccessControl, EIP712, Pausable, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant CLAIMS_FREEZE_ROLE = keccak256("CLAIMS_FREEZE_ROLE");
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");

    string private constant DOMAIN_NAME = "SnapflowEscrow";
    string private constant DOMAIN_VERSION = "4";

    IERC20 public immutable token;

    uint64 public immutable withdrawalDelay;

    uint64 public immutable claimWindow;

    uint64 public immutable signerThawPeriod;

    uint64 public immutable payoutChangeDelay;

    uint256 private _totalHeld;

    constructor(
        IERC20 token_,
        EscrowRoles memory roles,
        EscrowWindows memory windows
    )
        EIP712(DOMAIN_NAME, DOMAIN_VERSION)
    {
        if (address(token_) == address(0)) revert ZeroAddress();
        if (roles.admin == address(0) || roles.guardian == address(0) || roles.guardian == roles.admin) {
            revert InvalidRoles();
        }
        _validateWindows(windows);
        token = token_;
        withdrawalDelay = windows.withdrawalDelay;
        claimWindow = windows.claimWindow;
        signerThawPeriod = windows.signerThawPeriod;
        payoutChangeDelay = windows.payoutChangeDelay;
        _grantRole(DEFAULT_ADMIN_ROLE, roles.admin);
        _grantRole(PAUSER_ROLE, roles.admin);
        _grantRole(CLAIMS_FREEZE_ROLE, roles.admin);
        _grantRole(COMPLIANCE_ROLE, roles.admin);
        _grantRole(PAUSER_ROLE, roles.guardian);
    }

    function totalHeld() public view returns (uint256) {
        return _totalHeld;
    }

    function _pullTokens(uint256 amount) internal {
        _totalHeld += amount;
        token.safeTransferFrom(msg.sender, address(this), amount);
    }

    function _pushTokens(address to, uint256 amount) internal {
        _totalHeld -= amount;
        token.safeTransfer(to, amount);
    }

    function _grantRole(bytes32 role, address account) internal override returns (bool) {
        if (account == _feeReceiver()) revert InvalidFeeReceiver(account);
        return super._grantRole(role, account);
    }

    function _feeReceiver() internal view virtual returns (address);

    function _isSolvent() internal view returns (bool) {
        return token.balanceOf(address(this)) >= _totalHeld;
    }

    function _requireSolvent() internal view {
        uint256 balance = token.balanceOf(address(this));
        if (balance < _totalHeld) revert EscrowInsolvent(balance, _totalHeld);
    }

    function renounceRole(bytes32 role, address account) public override {
        if (role == DEFAULT_ADMIN_ROLE) revert AdminRoleLocked();
        super.renounceRole(role, account);
    }

    function revokeRole(bytes32 role, address account) public override {
        if (role == DEFAULT_ADMIN_ROLE && account == msg.sender) revert AdminRoleLocked();
        super.revokeRole(role, account);
    }

    function _now64() internal view returns (uint64) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint64(block.timestamp);
    }

    function _validateWindows(EscrowWindows memory windows) private pure {
        if (
            windows.withdrawalDelay < EscrowLimits.MIN_WITHDRAWAL_DELAY
                || windows.withdrawalDelay > EscrowLimits.MAX_WITHDRAWAL_DELAY
        ) revert WithdrawalDelayOutOfRange(windows.withdrawalDelay);
        if (windows.claimWindow < EscrowLimits.MIN_CLAIM_WINDOW || windows.claimWindow > EscrowLimits.MAX_CLAIM_WINDOW)
        {
            revert ClaimWindowOutOfRange(windows.claimWindow);
        }
        if (
            windows.signerThawPeriod < windows.withdrawalDelay
                || windows.signerThawPeriod > EscrowLimits.MAX_SIGNER_THAW_PERIOD
        ) revert SignerThawPeriodOutOfRange(windows.signerThawPeriod);
        if (
            windows.payoutChangeDelay < EscrowLimits.MIN_PAYOUT_CHANGE_DELAY
                || windows.payoutChangeDelay > EscrowLimits.MAX_PAYOUT_CHANGE_DELAY
        ) revert PayoutChangeDelayOutOfRange(windows.payoutChangeDelay);
    }
}

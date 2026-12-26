// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EscrowBase } from "./EscrowBase.sol";

abstract contract EscrowDepositDenials is EscrowBase {
    mapping(address account => bool) private _depositsDenied;

    function denyDeposits(address account) external onlyRole(PAUSER_ROLE) {
        if (account == address(0)) revert ZeroAddress();
        if (_depositsDenied[account]) revert DepositsAlreadyDenied(account);
        _depositsDenied[account] = true;
        emit DepositsDenied(account);
    }

    function allowDeposits(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!_depositsDenied[account]) revert DepositsNotDenied(account);
        delete _depositsDenied[account];
        emit DepositsAllowed(account);
    }

    function depositAllowed(address account) public view returns (bool) {
        return !_depositsDenied[account];
    }

    function _requireDepositAllowed(address account) internal view {
        if (_depositsDenied[account]) revert DepositsRefused(account);
    }

    function _requireNotDenied(address account) internal view {
        if (_depositsDenied[account]) revert AccountDenied(account);
    }
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { Suspension, SuspensionReason } from "../types/EscrowTypes.sol";
import { EscrowBase } from "./EscrowBase.sol";

abstract contract EscrowSuspensions is EscrowBase {
    mapping(address account => Suspension) private _suspensions;

    mapping(address account => bool) public suspensionUsed;

    function suspendAccount(address account, SuspensionReason reason) external onlyRole(COMPLIANCE_ROLE) {
        if (account == address(0)) revert ZeroAddress();
        if (suspensionUsed[account]) revert SuspensionAlreadyUsed(account);
        suspensionUsed[account] = true;
        uint64 endsAt = _now64() + EscrowLimits.FRAUD_SUSPENSION_PERIOD;
        _suspensions[account] = Suspension({ endsAt: endsAt, reason: reason });
        emit AccountSuspended(account, reason, endsAt);
    }

    function liftSuspension(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!isSuspended(account)) revert AccountNotSuspended(account);
        delete _suspensions[account];
        emit SuspensionLifted(account);
    }

    function suspensionOf(address account) external view returns (Suspension memory) {
        return _suspensions[account];
    }

    function isSuspended(address account) public view returns (bool) {
        return block.timestamp < _suspensions[account].endsAt;
    }

    function _requireNotSuspended(address account) internal view {
        uint64 endsAt = _suspensions[account].endsAt;
        if (block.timestamp < endsAt) revert Suspended(account, endsAt);
    }
}

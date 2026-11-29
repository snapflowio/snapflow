// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin-contracts/token/ERC20/utils/SafeERC20.sol";
import { EscrowBase } from "./abstracts/EscrowBase.sol";
import { EscrowClaimLimits } from "./abstracts/EscrowClaimLimits.sol";
import { EscrowClaims } from "./abstracts/EscrowClaims.sol";
import { EscrowFees } from "./abstracts/EscrowFees.sol";
import { ClaimLimits, DepositCaps, EscrowRoles, EscrowWindows, FeeTerms } from "./types/EscrowTypes.sol";

contract SnapflowEscrow is EscrowClaims {
    using SafeERC20 for IERC20;

    constructor(
        IERC20 token_,
        EscrowRoles memory roles,
        EscrowWindows memory windows,
        FeeTerms memory fees,
        DepositCaps memory caps,
        ClaimLimits memory limits
    )
        EscrowBase(token_, roles, windows)
        EscrowFees(fees)
        EscrowClaimLimits(limits)
    {
        _setDepositCaps(caps);
    }

    function recoverSurplus() external nonReentrant onlyRole(DEFAULT_ADMIN_ROLE) {
        uint256 balance = token.balanceOf(address(this));
        uint256 held = totalHeld();
        if (balance <= held) revert NoSurplus();
        uint256 surplus = balance - held;
        address receiver = feeReceiver;
        emit SurplusRecovered(receiver, surplus);
        token.safeTransfer(receiver, surplus);
    }

    function _takeBalancesOf(address account) internal override returns (uint256) {
        return _takeAccount(account) + _takeHostBalance(account);
    }
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { FeeTerms } from "../types/EscrowTypes.sol";
import { EscrowCompliance } from "./EscrowCompliance.sol";

abstract contract EscrowFees is EscrowCompliance {
    uint16 public immutable platformMarkupBps;

    address public feeReceiver;

    uint256 private _feesAccrued;

    constructor(FeeTerms memory terms) {
        if (terms.markupBps == 0 || terms.markupBps > EscrowLimits.MAX_MARKUP_BPS) {
            revert InvalidPlatformMarkup(terms.markupBps);
        }
        platformMarkupBps = terms.markupBps;
        _setFeeReceiver(terms.receiver);
    }

    function setFeeReceiver(address receiver) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setFeeReceiver(receiver);
    }

    function sweepFees() external nonReentrant {
        uint256 amount = _feesAccrued;
        address receiver = feeReceiver;
        if (amount == 0) revert NothingToWithdraw(receiver);
        _requireNotBlocked(receiver);
        _feesAccrued = 0;
        emit FeesSwept(receiver, amount);
        _pushTokens(receiver, amount);
    }

    function feesAccrued() external view returns (uint256) {
        return _feesAccrued;
    }

    function _feeReceiver() internal view override returns (address) {
        return feeReceiver;
    }

    function _creditFee(uint256 amount) internal {
        _feesAccrued += amount;
    }

    function _setFeeReceiver(address receiver) private {
        if (
            receiver == address(0) || receiver == address(this) || hasRole(DEFAULT_ADMIN_ROLE, receiver)
                || hasRole(PAUSER_ROLE, receiver) || hasRole(CLAIMS_FREEZE_ROLE, receiver)
                || hasRole(COMPLIANCE_ROLE, receiver)
        ) revert InvalidFeeReceiver(receiver);
        emit FeeReceiverSet(feeReceiver, receiver);
        feeReceiver = receiver;
    }
}

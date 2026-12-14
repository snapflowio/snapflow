// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { PayoutPin } from "../types/EscrowTypes.sol";

library PayoutPins {
    function matured(PayoutPin memory pin, uint256 now_) internal pure returns (bool) {
        return pin.effectiveAt != 0 && pin.effectiveAt <= now_;
    }

    function effective(PayoutPin memory pin, uint256 now_) internal pure returns (address) {
        return matured(pin, now_) ? pin.pending : pin.current;
    }
}

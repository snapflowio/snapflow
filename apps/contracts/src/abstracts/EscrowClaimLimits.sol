// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { Math } from "@openzeppelin-contracts/utils/math/Math.sol";
import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { ClaimLimits, EpochUsage } from "../types/EscrowTypes.sol";
import { EscrowBase } from "./EscrowBase.sol";

abstract contract EscrowClaimLimits is EscrowBase {
    ClaimLimits private _claimLimits;

    EpochUsage private _globalUsage;

    mapping(address host => EpochUsage) private _hostUsage;

    mapping(address customer => EpochUsage) private _customerUsage;

    constructor(ClaimLimits memory limits) {
        _setClaimLimits(limits);
    }

    function setClaimLimits(ClaimLimits calldata limits) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setClaimLimits(limits);
    }

    function lowerClaimLimits(ClaimLimits calldata limits) external onlyRole(PAUSER_ROLE) {
        ClaimLimits memory current = _claimLimits;
        if (
            limits.globalHourly > current.globalHourly || limits.hostHourly > current.hostHourly
                || limits.customerHourly > current.customerHourly
                || (limits.globalHourly == current.globalHourly
                    && limits.hostHourly == current.hostHourly
                    && limits.customerHourly == current.customerHourly)
        ) revert InvalidClaimLimits();
        _setClaimLimits(limits);
    }

    function claimLimits() external view returns (ClaimLimits memory) {
        return _claimLimits;
    }

    function claimRoomOf(
        address customer,
        address host
    )
        external
        view
        returns (uint256 globalRoom, uint256 hostRoom, uint256 customerRoom)
    {
        uint64 epoch = _claimEpoch();
        ClaimLimits memory limits = _claimLimits;
        return (
            _room(limits.globalHourly, _globalUsage, epoch),
            _room(limits.hostHourly, _hostUsage[host], epoch),
            _room(limits.customerHourly, _customerUsage[customer], epoch)
        );
    }

    function _takeClaimRoom(address customer, address host, uint256 amount) internal returns (uint256 taken) {
        uint64 epoch = _claimEpoch();
        ClaimLimits memory limits = _claimLimits;
        uint256 globalRoom = _room(limits.globalHourly, _globalUsage, epoch);
        if (globalRoom == 0) revert GlobalClaimLimitReached();
        uint256 hostRoom = _room(limits.hostHourly, _hostUsage[host], epoch);
        if (hostRoom == 0) revert HostClaimLimitReached(host);
        uint256 customerRoom = _room(limits.customerHourly, _customerUsage[customer], epoch);
        if (customerRoom == 0) revert CustomerClaimLimitReached(customer);
        taken = Math.min(amount, Math.min(globalRoom, Math.min(hostRoom, customerRoom)));
        _use(_globalUsage, epoch, taken);
        _use(_hostUsage[host], epoch, taken);
        _use(_customerUsage[customer], epoch, taken);
    }

    function _setClaimLimits(ClaimLimits memory limits) private {
        if (
            limits.hostHourly < EscrowLimits.MIN_CLAIM_LIMIT || limits.hostHourly > limits.globalHourly
                || limits.customerHourly < EscrowLimits.MIN_CLAIM_LIMIT || limits.customerHourly > limits.globalHourly
        ) revert InvalidClaimLimits();
        _claimLimits = limits;
        emit ClaimLimitsSet(msg.sender, limits.globalHourly, limits.hostHourly, limits.customerHourly);
    }

    function _claimEpoch() private view returns (uint64) {
        return _now64() / EscrowLimits.CLAIM_LIMIT_WINDOW;
    }

    function _room(uint128 limit, EpochUsage storage usage, uint64 epoch) private view returns (uint256) {
        uint128 used = usage.epoch == epoch ? usage.used : 0;
        return used >= limit ? 0 : limit - used;
    }

    function _use(EpochUsage storage usage, uint64 epoch, uint256 amount) private {
        uint128 used = usage.epoch == epoch ? usage.used : 0;
        usage.epoch = epoch;
        // forge-lint: disable-next-line(unsafe-typecast)
        usage.used = used + uint128(amount);
    }
}

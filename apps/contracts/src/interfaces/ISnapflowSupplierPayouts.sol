// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import {
    HostEarningsSummary,
    HostWithdrawal,
    PayoutAddress,
    PayoutPin,
    Posting,
    PostingLimit,
    ReductionReason
} from "../types/PayoutsTypes.sol";
import { ISnapflowSupplierPayoutsErrors } from "./ISnapflowSupplierPayoutsErrors.sol";
import { ISnapflowSupplierPayoutsEvents } from "./ISnapflowSupplierPayoutsEvents.sol";

interface ISnapflowSupplierPayouts is ISnapflowSupplierPayoutsEvents, ISnapflowSupplierPayoutsErrors {
    function postEarnings(Posting[] calldata postings, bytes32 collectionRef) external;
    function reduceLocked(
        address host,
        uint128 amount,
        ReductionReason reason,
        bytes32 ref
    )
        external
        returns (uint128 reduced);

    function withdrawHost(address host) external;
    function withdrawHostWithSig(HostWithdrawal calldata withdrawal, bytes calldata signature) external;
    function setPayoutAddressWithSig(PayoutAddress calldata change, bytes calldata signature) external;
    function cancelPayoutChange(address host) external;

    function withdrawMargin(uint256 amount) external;
    function setPostingLimit(uint128 daily) external;
    function lowerPostingLimit(uint128 daily) external;
    function setTreasury(address treasury) external;

    function token() external view returns (IERC20);
    function releaseDelay() external view returns (uint64);
    function payoutChangeDelay() external view returns (uint64);
    function treasury() external view returns (address);
    function outstanding() external view returns (uint256);
    function nonces(address host) external view returns (uint256);
    function posted(bytes32 collectionRef) external view returns (bool);
    function freeMargin() external view returns (uint256);
    function hostEarningsOf(address host) external view returns (HostEarningsSummary memory);
    function hostEarningsMany(address[] calldata hosts) external view returns (HostEarningsSummary[] memory);
    function payoutOf(address host) external view returns (PayoutPin memory);
    function postingLimit() external view returns (PostingLimit memory);
    function domainSeparator() external view returns (bytes32);
}

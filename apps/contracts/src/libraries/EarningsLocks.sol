// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { EarningsLock, HostEarnings, HostEarningsSummary } from "../types/PayoutsTypes.sol";
import { LOCK_SLOTS } from "./PayoutsLimits.sol";

library EarningsLocks {
    function credit(
        HostEarnings storage earnings,
        uint128 amount,
        uint64 period,
        uint64 now_
    )
        internal
        returns (uint64 unlockAt)
    {
        uint64 slot = now_ / period + LOCK_SLOTS;
        unlockAt = slot * period;
        EarningsLock storage lock = earnings.locks[slot % LOCK_SLOTS];
        earnings.postedTotal += amount;
        if (lock.unlockAt == unlockAt) {
            lock.amount += amount;
            return unlockAt;
        }
        earnings.available += lock.amount;
        lock.unlockAt = unlockAt;
        lock.amount = amount;
    }

    function takeAvailable(HostEarnings storage earnings, uint64 now_) internal returns (uint128 amount) {
        amount = earnings.available;
        for (uint256 i; i < LOCK_SLOTS; ++i) {
            EarningsLock storage lock = earnings.locks[i];
            if (lock.unlockAt > now_) continue;
            amount += lock.amount;
            lock.amount = 0;
        }
        earnings.available = 0;
        earnings.withdrawnTotal += amount;
    }

    function reduceNewestFirst(HostEarnings storage earnings, uint128 amount, uint64 period, uint64 now_) internal {
        uint64 oldest = now_ / period;
        uint128 remaining = amount;
        for (uint64 slot = oldest + LOCK_SLOTS; slot > oldest && remaining != 0; --slot) {
            EarningsLock storage lock = earnings.locks[slot % LOCK_SLOTS];
            if (lock.unlockAt != slot * period) continue;
            uint128 taken = lock.amount < remaining ? lock.amount : remaining;
            lock.amount -= taken;
            remaining -= taken;
        }
    }

    function summarize(
        HostEarnings storage earnings,
        uint64 now_
    )
        internal
        view
        returns (HostEarningsSummary memory summary)
    {
        summary.available = earnings.available;
        summary.postedTotal = earnings.postedTotal;
        summary.withdrawnTotal = earnings.withdrawnTotal;
        for (uint256 i; i < LOCK_SLOTS; ++i) {
            EarningsLock memory lock = earnings.locks[i];
            if (lock.amount == 0) continue;
            if (lock.unlockAt <= now_) {
                summary.available += lock.amount;
                continue;
            }
            summary.locked += lock.amount;
            if (summary.nextUnlockAt == 0 || lock.unlockAt < summary.nextUnlockAt) {
                summary.nextUnlockAt = lock.unlockAt;
            }
        }
    }
}

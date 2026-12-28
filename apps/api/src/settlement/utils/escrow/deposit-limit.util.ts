/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DepositCaps } from '@snapflow/contracts/escrow';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { EscrowDepositLimit } from '../../enums/escrow/escrow-deposit-limit.enum';

export interface DepositRoomReading {
	room: bigint;
	caps: DepositCaps;
	totalHeld: bigint;
	teamHeld: bigint;
}

export function depositLimitOf(
	reading: DepositRoomReading
): EscrowDepositLimit {
	const totalRoom = maxBigInt(0n, reading.caps.total - reading.totalHeld);
	const teamRoom = maxBigInt(0n, reading.caps.perAccount - reading.teamHeld);
	if (reading.room === 0n && totalRoom > 0n && teamRoom > 0n) {
		return EscrowDepositLimit.CLOSED;
	}
	return totalRoom < teamRoom
		? EscrowDepositLimit.TOTAL_CAP
		: EscrowDepositLimit.TEAM_CAP;
}

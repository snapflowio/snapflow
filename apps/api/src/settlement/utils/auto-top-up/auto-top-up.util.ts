/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_DAY } from '../../../common/constants/time.constants';
import { addSeconds } from '../../../common/utils/time.util';
import { AUTO_TOP_UP_TIMES_PER_DAY } from '../../constants/auto-top-up.constants';
import type { AutoTopUp } from '../../entities/auto-top-up.entity';
import type { EscrowAccount } from '../../entities/escrow-account.entity';
import type { EscrowAutoTopUp } from '../../entities/escrow-auto-top-up.entity';
import { AutoTopUpStatus } from '../../enums/auto-top-up-status.enum';
import { microUsd } from '../escrow/escrow-amount.util';

export type AutoTopUpLimits = Pick<
	EscrowAutoTopUp,
	| 'amountMicroUsd'
	| 'thresholdMicroUsd'
	| 'maxRelayFeeMicroUsd'
	| 'minIntervalSeconds'
	| 'lastTopUpAt'
	| 'termsSetAt'
>;

type AutoTopUpOperation = Pick<
	AutoTopUp,
	'pausedAt' | 'lastFailedAt' | 'failure'
>;

function afterTerms(
	at: Date | null,
	limits: Pick<AutoTopUpLimits, 'termsSetAt'>
): boolean {
	return at !== null && at > limits.termsSetAt;
}

export function autoTopUpPaused(
	operation: Pick<AutoTopUpOperation, 'pausedAt'> | null,
	limits: Pick<AutoTopUpLimits, 'termsSetAt'>
): boolean {
	return afterTerms(operation?.pausedAt ?? null, limits);
}

export function autoTopUpStatus(
	operation: AutoTopUpOperation | null,
	limits: Pick<AutoTopUpLimits, 'termsSetAt'> | null
): AutoTopUpStatus {
	if (limits === null) return AutoTopUpStatus.OFF;
	if (autoTopUpPaused(operation, limits)) return AutoTopUpStatus.PAUSED;
	return operation?.failure && afterTerms(operation.lastFailedAt, limits)
		? AutoTopUpStatus.FAILING
		: AutoTopUpStatus.ON;
}

export function nextTopUpAt(limits: AutoTopUpLimits): Date | null {
	return limits.lastTopUpAt === null
		? null
		: addSeconds(limits.lastTopUpAt, limits.minIntervalSeconds);
}

export function autoTopUpDue(
	limits: AutoTopUpLimits,
	account: Pick<EscrowAccount, 'freeMicroUsd' | 'pendingMicroUsd'> | null,
	now: Date
): boolean {
	const next = nextTopUpAt(limits);
	if (next !== null && now < next) return false;
	const available = account
		? microUsd(account.freeMicroUsd) + microUsd(account.pendingMicroUsd)
		: 0n;
	return available < microUsd(limits.thresholdMicroUsd);
}

export function autoTopUpMinInterval(timesPerDay: number): number {
	return Math.floor(SECONDS_PER_DAY / timesPerDay);
}

export function autoTopUpTimesPerDay(minIntervalSeconds: number): number {
	return Math.max(
		AUTO_TOP_UP_TIMES_PER_DAY.minimum,
		Math.floor(SECONDS_PER_DAY / minIntervalSeconds)
	);
}

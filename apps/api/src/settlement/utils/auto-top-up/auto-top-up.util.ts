/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MIN_AUTO_TOP_UPS_PER_DAY } from '@snapflow/contracts/escrow';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { addSeconds } from '../../../common/utils/time.util';
import type { AutoTopUp } from '../../entities/auto-top-up/auto-top-up.entity';
import type { EscrowAutoTopUp } from '../../entities/escrow/escrow-auto-top-up.entity';
import { AutoTopUpStatus } from '../../enums/auto-top-up/auto-top-up-status.enum';

export type AutoTopUpTerms = Pick<
	EscrowAutoTopUp,
	'amountMicroUsd' | 'maxRelayFeeMicroUsd' | 'minIntervalSeconds'
>;

export type AutoTopUpLimits = AutoTopUpTerms &
	Pick<EscrowAutoTopUp, 'lastTopUpAt' | 'lastTransactionHash' | 'termsSetAt'>;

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
	operation: Pick<AutoTopUpOperation, 'pausedAt'> | null
): boolean {
	return operation !== null && operation.pausedAt !== null;
}

export function autoTopUpStatus(
	operation: AutoTopUpOperation | null,
	limits: Pick<AutoTopUpLimits, 'termsSetAt'> | null
): AutoTopUpStatus {
	if (limits === null) return AutoTopUpStatus.OFF;
	if (operation === null) return AutoTopUpStatus.NOT_ENABLED;
	if (autoTopUpPaused(operation)) return AutoTopUpStatus.PAUSED;
	return operation?.failure && afterTerms(operation.lastFailedAt, limits)
		? AutoTopUpStatus.FAILING
		: AutoTopUpStatus.ON;
}

export function nextTopUpAt(limits: AutoTopUpLimits): Date | null {
	return limits.lastTopUpAt === null
		? null
		: addSeconds(limits.lastTopUpAt, limits.minIntervalSeconds);
}

export function autoTopUpInFlight(
	operation: Pick<
		AutoTopUp,
		'lastAttemptAt' | 'lastTransactionHash' | 'failure'
	>,
	limits: Pick<AutoTopUpLimits, 'lastTransactionHash' | 'termsSetAt'>
): boolean {
	return (
		operation.failure === null &&
		operation.lastTransactionHash !== null &&
		operation.lastTransactionHash !== limits.lastTransactionHash &&
		afterTerms(operation.lastAttemptAt, limits)
	);
}

export function autoTopUpMinInterval(timesPerDay: number): number {
	return Math.floor(SECONDS_PER_DAY / timesPerDay);
}

export function autoTopUpTimesPerDay(minIntervalSeconds: number): number {
	return Math.max(
		MIN_AUTO_TOP_UPS_PER_DAY,
		Math.floor(SECONDS_PER_DAY / minIntervalSeconds)
	);
}

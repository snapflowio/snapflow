/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { AutoSweepFailure } from '../enums/auto-sweep-failure.enum';

export const AUTO_SWEEP = {
	JOB: 'sweep-team-wallets',
	LOCK_TTL_SECONDS: 2 * SECONDS_PER_MINUTE,
	RETRY_SECONDS: 10 * SECONDS_PER_MINUTE,
	CUSTOMERS_PER_MULTICALL: 100,
} as const;

export const AUTO_SWEEP_WAKE = {
	topic: 'settlement-auto-sweep',
	id: 'team-wallets',
} as const;

export const AUTO_SWEEP_FAILURE_REASONS = {
	[AutoSweepFailure.RELAY_FEE_ABOVE_CAP]:
		'the relay fee for the gas at the current price is above the maximum relay fee',
	[AutoSweepFailure.REVERTED]: 'the deposit router refused the sweep',
	[AutoSweepFailure.TRANSACTION_FAILED]:
		'the sweep transaction did not go through',
} as const satisfies Record<AutoSweepFailure, string>;

export const AUTO_SWEEP_DEFERRED_REVERTS: ReadonlySet<string> = new Set([
	'SweepBelowMinimum',
	'AutoSweepNotEnabled',
	'EnforcedPause',
]);

export const AUTO_SWEEP_OPERATOR_REVERTS: ReadonlySet<string> = new Set([
	'NotAuthorized',
]);

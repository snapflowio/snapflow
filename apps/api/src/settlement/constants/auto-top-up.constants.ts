/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAX_RELAY_FEE, MIN_AUTO_TOP_UP_INTERVAL } from '@snapflow/contracts';
import { SECONDS_PER_DAY } from '../../common/constants/time.constants';
import { AutoTopUpFailure } from '../enums/auto-top-up-failure.enum';

export const AUTO_TOP_UP_TIMES_PER_DAY = {
	minimum: 1,
	maximum: Math.floor(SECONDS_PER_DAY / MIN_AUTO_TOP_UP_INTERVAL),
	default: 4,
} as const;

export const AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD = MAX_RELAY_FEE;

export const AUTO_TOP_UP_FAILURE_REASONS = {
	[AutoTopUpFailure.ALLOWANCE_TOO_LOW]:
		'the funding wallet allowance for the deposit router is below one top-up',
	[AutoTopUpFailure.BALANCE_TOO_LOW]:
		'the funding wallet holds less USDC than one top-up',
	[AutoTopUpFailure.RELAY_FEE_ABOVE_CAP]:
		'the relay fee for the gas at the current price is above the maximum relay fee',
	[AutoTopUpFailure.REVERTED]: 'the deposit router refused the top-up',
	[AutoTopUpFailure.TRANSACTION_FAILED]:
		'the top-up transaction did not go through',
} as const satisfies Record<AutoTopUpFailure, string>;

export const AUTO_TOP_UP_DEFERRED_REVERTS: ReadonlySet<string> = new Set([
	'AutoTopUpNotNeeded',
	'AutoTopUpTooSoon',
	'EnforcedPause',
]);

export const AUTO_TOP_UP_OPERATOR_REVERTS: ReadonlySet<string> = new Set([
	'NotAuthorized',
]);

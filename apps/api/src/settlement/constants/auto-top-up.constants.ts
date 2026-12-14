/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAX_RELAY_FEE } from '@snapflow/contracts/escrow';
import { AutoTopUpFailure } from '../enums/auto-top-up-failure.enum';

export const AUTO_TOP_UP_DEFAULT_TIMES_PER_DAY = 4;

export const AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD = MAX_RELAY_FEE;

export const AUTO_TOP_UP_FAILURE_REASONS = {
	[AutoTopUpFailure.ALLOWANCE_TOO_LOW]:
		'the paying wallet allowance for the deposit router is below one top-up',
	[AutoTopUpFailure.BALANCE_TOO_LOW]:
		'the paying wallet holds less USDC than one top-up',
	[AutoTopUpFailure.PAYER_SANCTIONED]:
		'the paying wallet appears on a sanctions list',
	[AutoTopUpFailure.RELAY_FEE_ABOVE_CAP]:
		'the relay fee for the gas at the current price is above the maximum relay fee',
	[AutoTopUpFailure.REVERTED]: 'the deposit router refused the top-up',
	[AutoTopUpFailure.TRANSACTION_FAILED]:
		'the top-up transaction did not go through',
} as const satisfies Record<AutoTopUpFailure, string>;

export const AUTO_TOP_UP_DEFERRED_REVERTS: ReadonlySet<string> = new Set([
	'AutoTopUpNotNeeded',
	'AutoTopUpNoDepositRoom',
	'AutoTopUpTooSoon',
	'EnforcedPause',
]);

export const AUTO_TOP_UP_OPERATOR_REVERTS: ReadonlySet<string> = new Set([
	'NotAuthorized',
]);

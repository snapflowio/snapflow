/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAX_RELAY_FEE } from '@snapflow/contracts/escrow';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { AutoTopUpFailure } from '../enums/auto-top-up/auto-top-up-failure.enum';
import { AutoTopUpStatus } from '../enums/auto-top-up/auto-top-up-status.enum';

export const AUTO_TOP_UP_DEFAULT_TIMES_PER_DAY = 4;

export const AUTO_TOP_UP_LEAD_SECONDS = {
	REQUIRED: SECONDS_PER_HOUR,
	RECOMMENDED: SECONDS_PER_DAY,
} as const;

export const AUTO_TOP_UP_THRESHOLD = {
	PATTERN: /^[1-9]\d*$/,
	MAXIMUM_DIGITS: 40,
} as const;

export const AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD = MAX_RELAY_FEE;

export const AUTO_TOP_UP_FAILURE_REASONS = {
	[AutoTopUpFailure.ALLOWANCE_TOO_LOW]:
		'the paying wallet allowance for the deposit router is below one top-up',
	[AutoTopUpFailure.BALANCE_TOO_LOW]:
		'the paying wallet holds less USDC than one top-up',
	[AutoTopUpFailure.NO_DEPOSIT_ROOM]:
		'the escrow deposit limit leaves no room for another deposit',
	[AutoTopUpFailure.PAYER_SANCTIONED]:
		'the paying wallet appears on a sanctions list',
	[AutoTopUpFailure.RELAY_FEE_ABOVE_CAP]:
		'the relay fee for the gas at the current price is above the maximum relay fee',
	[AutoTopUpFailure.REVERTED]: 'the deposit router refused the top-up',
	[AutoTopUpFailure.TRANSACTION_FAILED]:
		'the top-up transaction did not go through',
} as const satisfies Record<AutoTopUpFailure, string>;

export const AUTO_TOP_UP_DEFERRED_REVERTS: ReadonlySet<string> = new Set([
	'AutoTopUpTooSoon',
	'EnforcedPause',
]);

export const AUTO_TOP_UP_NO_DEPOSIT_ROOM_REVERT = 'AutoTopUpNoDepositRoom';

export const AUTO_TOP_UP_TURN_OFF_PURPOSE = 'auto-top-up-turn-off';

export const AutoTopUpEvents = {
	CONFIRM_CONSENT: 'auto-top-up.confirm-consent',
} as const;

export const AUTO_TOP_UP_CONSENT_EMAIL = {
	NOTICE_KEY: 'auto-top-up-consent',
	NOTE: 'Turning it off stops future top-ups at once and needs no wallet transaction. You can also remove the limits on chain with disableAutoTopUp on the deposit router.',
	ACTION_LABEL: 'Turn off auto top-up',
	BY_STATUS: {
		[AutoTopUpStatus.ON]: {
			subject: 'Auto top-up is on',
			heading: 'You turned on auto top-up',
			state: 'Auto top-up is on for the paying wallet.',
		},
		[AutoTopUpStatus.FAILING]: {
			subject: 'Auto top-up is on',
			heading: 'You turned on auto top-up',
			state:
				'Auto top-up is on for the paying wallet, but the last top-up did not go through. Check the paying wallet under Billing.',
		},
		[AutoTopUpStatus.OFF]: {
			subject: 'You agreed to auto top-up',
			heading: 'Auto top-up is not on yet',
			state:
				'It starts when the paying wallet has set its top-up limits on the deposit router. Until then nothing is deposited automatically.',
		},
		[AutoTopUpStatus.NOT_ENABLED]: {
			subject: 'You agreed to auto top-up',
			heading: 'Auto top-up is not on',
			state:
				'Auto top-up is not turned on for the paying wallet right now. Nothing is deposited automatically until you turn it on under Billing.',
		},
		[AutoTopUpStatus.PAUSED]: {
			subject: 'You agreed to auto top-up',
			heading: 'Auto top-up is paused',
			state:
				'Auto top-up was paused after you agreed. Nothing is deposited automatically while it is paused.',
		},
	},
} as const satisfies {
	NOTICE_KEY: string;
	NOTE: string;
	ACTION_LABEL: string;
	BY_STATUS: Record<
		AutoTopUpStatus,
		{ subject: string; heading: string; state: string }
	>;
};

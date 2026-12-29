/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type AutoSweep, AutoSweepFailure } from '@snapflow/api-client';
import { USDC_UNIT } from '@snapflow/contracts/escrow';
import type { AutoSweepSetup } from '@snapflow/sdk';
import { maxUint256 } from 'viem';
import { formatUsd } from '#lib/utils/usd.ts';
import { PAYMENT_OFF, type PaymentStatus } from './payment-status.ts';

const RESERVE_USDC = 2n;
const MIN_AMOUNT_USDC = 5n;
const RELAY_FEE_DIVISOR = 4n;

export const AUTO_SWEEP_SETUP: AutoSweepSetup = {
	limits: {
		reserve: RESERVE_USDC * USDC_UNIT,
		minAmount: MIN_AMOUNT_USDC * USDC_UNIT,
		maxRelayFee: USDC_UNIT / RELAY_FEE_DIVISOR,
	},
	allowance: maxUint256,
};

const AUTO_SWEEP_FAILURES = {
	[AutoSweepFailure.RelayFeeAboveCap]:
		'Gas costs more than the relay fee allows right now. It retries once gas is cheaper.',
	[AutoSweepFailure.Reverted]:
		'The deposit router refused to move the USDC. It retries later.',
	[AutoSweepFailure.TransactionFailed]:
		'Moving the USDC failed. It retries later.',
} as const satisfies Record<AutoSweepFailure, string>;

export interface AutoSweepStatus extends PaymentStatus {
	info: string | undefined;
}

export function autoSweepNeedsFix(sweep: AutoSweep | null): boolean {
	return sweep !== null && (!sweep.enabled || sweep.failure !== null);
}

export function autoSweepStatus(sweep: AutoSweep): AutoSweepStatus {
	if (!sweep.enabled || !sweep.terms) {
		return {
			...PAYMENT_OFF,
			info: 'USDC sent to the team wallet stays there until you turn this on.',
		};
	}
	if (sweep.failure) {
		return {
			label: 'Failing',
			shape: 'cross',
			tone: 'error',
			info: AUTO_SWEEP_FAILURES[sweep.failure],
		};
	}
	return {
		label: `On · keeps ${formatUsd(sweep.terms.reserve)} for fees`,
		shape: 'check',
		tone: 'success',
		info: `Moves ${formatUsd(sweep.terms.minAmount)} or more at a time. The relay fee is at most ${formatUsd(sweep.terms.maxRelayFee)}.`,
	};
}

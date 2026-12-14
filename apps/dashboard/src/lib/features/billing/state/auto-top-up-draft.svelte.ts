/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AutoTopUp, AutoTopUpTerms } from '@snapflow/api-client';
import {
	MAX_AUTO_TOP_UPS_PER_DAY,
	MIN_AUTO_TOP_UPS_PER_DAY,
} from '@snapflow/contracts/escrow';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import type { AutoTopUpSetup } from '@snapflow/sdk';
import { type Address, maxUint256 } from 'viem';
import { parseWholeNumber } from '#lib/utils/format.ts';
import {
	formatMicroUsdAmount,
	formatUsd,
	usdcInputUnits,
} from '#lib/utils/usd.ts';

const INVALID_AMOUNT = 'Enter the top-up amount as a dollar amount, like 50.';
const INVALID_THRESHOLD = 'Enter the balance as a dollar amount, like 20.';
const INVALID_TIMES = `Enter a whole number of top-ups a day from ${MIN_AUTO_TOP_UPS_PER_DAY} to ${MAX_AUTO_TOP_UPS_PER_DAY}.`;
const INVALID_ALLOWANCE = 'Enter the allowance as a dollar amount, like 500.';
const ALLOWANCE_BELOW_AMOUNT = 'The allowance cannot be below one top-up.';

function belowMinimumMessage(minimum: bigint): string {
	return `Each top-up must be at least ${formatUsd(minimum.toString())}.`;
}

function notAboveFeeMessage(maxRelayFee: string): string {
	return `Each top-up must be above the ${formatUsd(maxRelayFee)} relay fee.`;
}

function validTimes(value: string): number | null {
	return parseWholeNumber(
		value,
		MIN_AUTO_TOP_UPS_PER_DAY,
		MAX_AUTO_TOP_UPS_PER_DAY
	);
}

export function autoTopUpStartingTerms(
	current: AutoTopUp | null,
	defaults: AutoTopUpTerms
): AutoTopUpTerms {
	return current?.terms ?? current?.previousTerms ?? defaults;
}

export interface AutoTopUpDraftInputs {
	current: () => AutoTopUp | null;
	defaults: () => AutoTopUpTerms;
	minimum: () => bigint | null;
	unlimitedAllowance: () => boolean;
}

export class AutoTopUpDraft {
	readonly #inputs: AutoTopUpDraftInputs;
	amount = $state('');
	threshold = $state('');
	timesPerDay = $state('');
	allowance = $state('');

	readonly minInterval = $derived.by(() => {
		const times = validTimes(this.timesPerDay);
		return times === null ? null : Math.floor(SECONDS_PER_DAY / times);
	});

	readonly error = $derived.by(() => {
		const amount = usdcInputUnits(this.amount);
		if (amount === null) return INVALID_AMOUNT;
		const minimum = this.#inputs.minimum();
		if (minimum !== null && amount < minimum) {
			return belowMinimumMessage(minimum);
		}
		if (amount <= BigInt(this.maxRelayFee)) {
			return notAboveFeeMessage(this.maxRelayFee);
		}
		if (usdcInputUnits(this.threshold) === null) return INVALID_THRESHOLD;
		if (validTimes(this.timesPerDay) === null) return INVALID_TIMES;
		if (this.#inputs.unlimitedAllowance()) return null;
		const allowance = usdcInputUnits(this.allowance);
		if (allowance === null) return INVALID_ALLOWANCE;
		return allowance < amount ? ALLOWANCE_BELOW_AMOUNT : null;
	});

	constructor(inputs: AutoTopUpDraftInputs) {
		this.#inputs = inputs;
		this.reset();
	}

	get maxRelayFee(): string {
		return this.#terms().maxRelayFee;
	}

	#terms(): AutoTopUpTerms {
		return autoTopUpStartingTerms(
			this.#inputs.current(),
			this.#inputs.defaults()
		);
	}

	reset = (): void => {
		const terms = this.#terms();
		this.amount = formatMicroUsdAmount(terms.amount);
		this.threshold = formatMicroUsdAmount(terms.threshold);
		this.timesPerDay = String(terms.timesPerDay);
		this.allowance = formatMicroUsdAmount(
			(BigInt(terms.amount) * BigInt(terms.timesPerDay)).toString()
		);
	};

	setup(customer: Address): AutoTopUpSetup | null {
		const amount = usdcInputUnits(this.amount);
		const threshold = usdcInputUnits(this.threshold);
		const timesPerDay = validTimes(this.timesPerDay);
		const allowance = this.#inputs.unlimitedAllowance()
			? maxUint256
			: usdcInputUnits(this.allowance);
		if (
			this.error !== null ||
			amount === null ||
			threshold === null ||
			timesPerDay === null ||
			allowance === null
		) {
			return null;
		}
		return {
			customer,
			limits: {
				amount,
				threshold,
				maxRelayFee: BigInt(this.maxRelayFee),
				timesPerDay,
			},
			allowance,
		};
	}
}

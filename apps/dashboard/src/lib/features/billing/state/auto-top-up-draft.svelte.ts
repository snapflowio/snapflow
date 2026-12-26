/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AutoTopUp,
	AutoTopUpCoverage,
	AutoTopUpStatus,
	type AutoTopUps,
	type AutoTopUpTerms,
	type UpdateAutoTopUp,
} from '@snapflow/api-client';
import {
	MAX_AUTO_TOP_UPS_PER_DAY,
	MIN_AUTO_TOP_UPS_PER_DAY,
} from '@snapflow/contracts/escrow';
import { type AutoTopUpSetup, autoTopUpInterval } from '@snapflow/sdk';
import { type Address, maxUint256 } from 'viem';
import { parseWholeNumber } from '#lib/utils/format.ts';
import {
	formatMicroUsdAmount,
	formatUsd,
	usdcInputUnits,
} from '#lib/utils/usd.ts';
import { FieldReveal } from './field-reveal.svelte.ts';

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

export const TopUpLevel = {
	Automatic: 'automatic',
	Own: 'own',
} as const;
export type TopUpLevel = (typeof TopUpLevel)[keyof typeof TopUpLevel];

export const AutoTopUpField = {
	Threshold: 'threshold',
	Amount: 'amount',
	TimesPerDay: 'timesPerDay',
	Allowance: 'allowance',
} as const;
export type AutoTopUpField =
	(typeof AutoTopUpField)[keyof typeof AutoTopUpField];

const FIELD_ORDER = Object.values(AutoTopUpField);

type AutoTopUpErrors = Record<AutoTopUpField, string | null>;

function dailyTotal({ amount, timesPerDay }: AutoTopUpTerms): bigint {
	return BigInt(amount) * BigInt(timesPerDay);
}

export interface AutoTopUpDraftInputs {
	current: () => AutoTopUp | null;
	autoTopUps: () => AutoTopUps;
	minimum: () => bigint | null;
	unlimitedAllowance: () => boolean;
}

export class AutoTopUpDraft {
	readonly #inputs: AutoTopUpDraftInputs;
	amount = $state('');
	level = $state<TopUpLevel>(TopUpLevel.Automatic);
	ownThreshold = $state('');
	timesPerDay = $state('');
	allowance = $state('');
	readonly #amount = $derived(usdcInputUnits(this.amount));
	readonly #threshold = $derived(usdcInputUnits(this.ownThreshold));
	readonly #times = $derived(validTimes(this.timesPerDay));
	readonly #allowance = $derived.by(() =>
		this.#inputs.unlimitedAllowance()
			? maxUint256
			: usdcInputUnits(this.allowance)
	);
	readonly #terms = $derived.by((): AutoTopUpTerms => {
		const current = this.#inputs.current();
		return (
			current?.terms ??
			current?.previousTerms ??
			this.#inputs.autoTopUps().defaultTerms
		);
	});
	readonly amountMicroUsd = $derived(this.#amount?.toString() ?? null);
	readonly maxRelayFee = $derived(this.#terms.maxRelayFee);
	readonly minInterval = $derived(
		this.#times === null ? null : autoTopUpInterval(this.#times)
	);
	readonly threshold: UpdateAutoTopUp['threshold'] = $derived(
		this.level === TopUpLevel.Own ? (this.#threshold?.toString() ?? null) : null
	);
	readonly belowRequired = $derived.by(
		() =>
			this.threshold !== null &&
			BigInt(this.threshold) <
				BigInt(this.#inputs.autoTopUps().requiredThreshold)
	);
	readonly errors = $derived.by((): AutoTopUpErrors => {
		const threshold =
			this.level === TopUpLevel.Own && this.#threshold === null
				? INVALID_THRESHOLD
				: null;
		if (!this.changesTerms) {
			return { threshold, amount: null, timesPerDay: null, allowance: null };
		}
		return {
			threshold,
			amount: this.#amountError(),
			timesPerDay: this.#times === null ? INVALID_TIMES : null,
			allowance: this.#allowanceError(),
		};
	});
	readonly errorField: AutoTopUpField | null = $derived(
		FIELD_ORDER.find((field) => this.errors[field] !== null) ?? null
	);
	readonly error = $derived(
		this.errorField === null ? null : this.errors[this.errorField]
	);
	readonly reveal = new FieldReveal<AutoTopUpField>(() => ({
		threshold: this.ownThreshold,
		amount: this.amount,
		timesPerDay: this.timesPerDay,
		allowance: this.allowance,
	}));
	readonly changesTerms = $derived.by(() => {
		const current = this.#inputs.current();
		if (!current?.terms || current.status === AutoTopUpStatus.Failing) {
			return true;
		}
		return (
			this.#amount !== BigInt(current.terms.amount) ||
			this.#times !== current.terms.timesPerDay ||
			(!this.#inputs.unlimitedAllowance() &&
				this.#allowance !== dailyTotal(current.terms))
		);
	});
	readonly coverage = $derived.by((): AutoTopUpCoverage | null => {
		const current = this.#inputs.current();
		const rateStillLow =
			current?.terms &&
			current.coverage === AutoTopUpCoverage.RateTooLow &&
			this.#amount !== null &&
			this.#times !== null &&
			this.#amount * BigInt(this.#times) <= dailyTotal(current.terms);
		return rateStillLow ? AutoTopUpCoverage.RateTooLow : null;
	});

	constructor(inputs: AutoTopUpDraftInputs) {
		this.#inputs = inputs;
		this.reset();
	}

	#amountError(): string | null {
		const amount = this.#amount;
		if (amount === null) return INVALID_AMOUNT;
		const minimum = this.#inputs.minimum();
		if (minimum !== null && amount < minimum) {
			return belowMinimumMessage(minimum);
		}
		return amount <= BigInt(this.maxRelayFee)
			? notAboveFeeMessage(this.maxRelayFee)
			: null;
	}

	#allowanceError(): string | null {
		if (this.#allowance === null) return INVALID_ALLOWANCE;
		return this.#amount !== null && this.#allowance < this.#amount
			? ALLOWANCE_BELOW_AMOUNT
			: null;
	}

	reset = (): void => {
		const { recommendedThreshold } = this.#inputs.autoTopUps();
		const own = this.#inputs.current()?.threshold ?? null;
		this.level = own === null ? TopUpLevel.Automatic : TopUpLevel.Own;
		this.ownThreshold = formatMicroUsdAmount(own ?? recommendedThreshold);
		this.#fill(this.#terms);
		this.reveal.reset();
	};

	useSuggested = (): void => {
		this.#fill(this.#inputs.autoTopUps().defaultTerms);
	};

	#fill(terms: AutoTopUpTerms): void {
		this.amount = formatMicroUsdAmount(terms.amount);
		this.timesPerDay = String(terms.timesPerDay);
		this.allowance = formatMicroUsdAmount(dailyTotal(terms).toString());
	}

	setup(customer: Address): AutoTopUpSetup | null {
		if (
			this.error !== null ||
			this.#amount === null ||
			this.#times === null ||
			this.#allowance === null
		) {
			return null;
		}
		return {
			customer,
			limits: {
				amount: this.#amount,
				maxRelayFee: BigInt(this.maxRelayFee),
				timesPerDay: this.#times,
			},
			allowance: this.#allowance,
		};
	}
}

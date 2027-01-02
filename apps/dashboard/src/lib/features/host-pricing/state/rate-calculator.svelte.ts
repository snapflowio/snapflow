/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import {
	allHostMachinesQueryOptions,
	machineMarketQueryOptions,
} from '#lib/api/listings.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import {
	type CalculatorSpec,
	CUSTOM_MACHINE,
	CUSTOM_SPEC_DEFAULTS,
	type CustomSpecInputs,
	hostMachineCalculatorSpec,
	parseCustomSpec,
} from '#lib/features/host-pricing/lib/calculator.ts';
import {
	computeHourMicroUsd,
	DEFAULT_INTERRUPTIBLE_PERCENT,
	HOST_RATE_KEYS,
	type HostRates,
	initialInterruptiblePercent,
	interruptibleRates,
	machineShape,
	parseInterruptibleBasisPoints,
	parseRateInputs,
	type RateInputs,
	rateInputs,
	suggestedRateInputs,
} from '#lib/features/host-pricing/lib/host-rates.ts';
import {
	EMPTY_POWER_INPUTS,
	type PowerInputs,
	type PowerProfit,
	powerCostHourMicroUsd,
	powerProfit,
} from '#lib/features/host-pricing/lib/power.ts';
import {
	type RateExample,
	rateExamples,
} from '#lib/features/host-pricing/lib/rate-examples.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { formatBasisPointsPercent } from '#lib/utils/format.ts';

const CUSTOM_MACHINE_OPTION: ChipOption = {
	label: 'Custom spec',
	value: CUSTOM_MACHINE,
};

export class RateCalculator {
	readonly #permission = getOrganizationPermission();
	readonly #canRead = $derived(this.#permission.can({ listings: ['read'] }));

	#picked = false;

	machineId = $state<string>(CUSTOM_MACHINE);
	rates = $state<RateInputs>(rateInputs(null));
	interruptiblePercent = $state(DEFAULT_INTERRUPTIBLE_PERCENT);
	customSpec = $state<CustomSpecInputs>({ ...CUSTOM_SPEC_DEFAULTS });

	power = $state<PowerInputs>({ ...EMPTY_POWER_INPUTS });

	readonly machinesQuery = createQuery(() => ({
		...allHostMachinesQueryOptions(),
		enabled: this.#canRead,
	}));

	readonly machine = $derived(
		this.machinesQuery.data?.find(
			(candidate) => candidate.machineId === this.machineId
		) ?? null
	);
	readonly machineOptions: readonly ChipOption[] = $derived([
		CUSTOM_MACHINE_OPTION,
		...(this.machinesQuery.data ?? []).map((machine) => ({
			label: machine.name,
			value: machine.machineId,
		})),
	]);
	readonly marketQuery = createQuery(() => ({
		...machineMarketQueryOptions(this.machine?.machineId ?? CUSTOM_MACHINE),
		enabled: this.machine !== null,
	}));

	readonly spec: CalculatorSpec | null = $derived(
		this.machine
			? hostMachineCalculatorSpec(this.machine)
			: parseCustomSpec(this.customSpec)
	);
	readonly hasGpus = $derived((this.spec?.gpuCount ?? 0) > 0);
	readonly parsedRates: HostRates | null = $derived(
		parseRateInputs(this.rates, this.hasGpus)
	);
	readonly interruptibleBasisPoints = $derived(
		parseInterruptibleBasisPoints(this.interruptiblePercent)
	);
	readonly wholeMachineHourMicroUsd: bigint | null = $derived(
		this.parsedRates && this.spec
			? computeHourMicroUsd(this.parsedRates, machineShape(this.spec))
			: null
	);
	readonly powerCostHourMicroUsd = $derived(powerCostHourMicroUsd(this.power));
	readonly powerProfit: PowerProfit | null = $derived(
		this.powerCostHourMicroUsd !== null &&
			this.parsedRates &&
			this.wholeMachineHourMicroUsd !== null
			? powerProfit(
					this.powerCostHourMicroUsd,
					this.wholeMachineHourMicroUsd,
					this.parsedRates
				)
			: null
	);
	readonly examples: readonly RateExample[] = $derived.by(() => {
		if (!(this.parsedRates && this.spec)) return [];
		const examples = rateExamples(this.parsedRates, this.spec);
		if (this.interruptibleBasisPoints === null) return examples;
		return [
			...examples,
			{
				label: 'Interruptible',
				shape: `${formatBasisPointsPercent(this.interruptibleBasisPoints)} of the whole machine`,
				hostHourMicroUsd: computeHourMicroUsd(
					interruptibleRates(this.parsedRates, this.interruptibleBasisPoints),
					machineShape(this.spec)
				),
			},
		];
	});

	constructor() {
		watch(
			() => this.machinesQuery.data,
			(machines) => {
				const first = machines?.find(({ offered }) => offered) ?? machines?.[0];
				if (!this.#picked && first) this.selectMachine(first.machineId);
			}
		);
		watch(
			() => this.marketQuery.data,
			(market) => {
				if (!market || this.machine?.currentPriceCard) return;
				if (HOST_RATE_KEYS.every((key) => this.rates[key] === '')) {
					this.rates = suggestedRateInputs(market.suggestedRates);
				}
			}
		);
	}

	selectMachine = (machineId: string): void => {
		this.#picked = true;
		this.machineId = machineId;
		if (!this.machine) return;
		const card = this.machine.currentPriceCard;
		if (!card) {
			this.rates = suggestedRateInputs(this.marketQuery.data?.suggestedRates);
			return;
		}
		this.rates = rateInputs(card);
		this.interruptiblePercent = initialInterruptiblePercent(card);
	};
}

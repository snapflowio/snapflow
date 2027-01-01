<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const RATE_INFO =
	'A sandbox pays your rates for the vCPUs, memory, GPUs and disk it uses, per second while it runs. Its disk keeps paying while it stays on your machine.';
const WHOLE_MACHINE_INFO =
	'What Snapflow pays you for one sandbox using the whole machine. New rates apply to new sandboxes; running ones keep their price until the repricing notice ends.';
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	CUSTOM_SPEC_FIELDS,
	customSpecError,
} from '#lib/features/host-pricing/lib/calculator.ts';
import {
	INTERRUPTIBLE_PERCENT_ERROR,
	rateInputError,
} from '#lib/features/host-pricing/lib/host-rates.ts';
import {
	hostRateFields,
	marketRateHint,
} from '#lib/features/host-pricing/lib/rate-fields.ts';
import type { RateCalculator } from '#lib/features/host-pricing/state/rate-calculator.svelte.ts';
import RateInput from './rate-input.svelte';

interface RateCalculatorSectionProps {
	calculator: RateCalculator;
}

let { calculator }: RateCalculatorSectionProps = $props();

const fields = $derived(hostRateFields(calculator.hasGpus));
const market = $derived(calculator.marketQuery.data);
const interruptibleError = $derived(
	calculator.interruptibleBasisPoints === null
		? INTERRUPTIBLE_PERCENT_ERROR
		: null
);
</script>

<SectionCard title="Machine">
	<SettingsRow
		label="Machine"
		description="Start from one of your machines, or describe one."
		layout="split"
	>
		{#snippet control(id, describedBy)}
			<ChipDropdown
				{id}
				aria-describedby={describedBy}
				fullWidth
				align="end"
				aria-label="Machine"
				options={calculator.machineOptions}
				value={calculator.machineId}
				onChange={calculator.selectMachine}
			/>
		{/snippet}
	</SettingsRow>
	{#if calculator.machine === null}
		{#each CUSTOM_SPEC_FIELDS as specField (specField.key)}
			<SettingsRow
				label={specField.label}
				error={customSpecError(calculator.customSpec, specField.key)}
			>
				{#snippet control(id, describedBy)}
					<RateInput
						class={FIELD_WIDTH_CLASS.short}
						{id}
						aria-describedby={describedBy}
						prefix=""
						suffix={specField.unit}
						inputmode="numeric"
						error={customSpecError(calculator.customSpec, specField.key) !==
							null}
						bind:value={calculator.customSpec[specField.key]}
					/>
				{/snippet}
			</SettingsRow>
		{/each}
	{/if}
</SectionCard>

<SectionCard title="Rates" info={RATE_INFO}>
	{#each fields as rateField (rateField.key)}
		<SettingsRow
			label={`${rateField.label} rate`}
			description={market
				? marketRateHint(market, rateField.key, rateField.unit)
				: undefined}
			error={rateInputError(calculator.rates[rateField.key])}
		>
			{#snippet control(id, describedBy)}
				<RateInput
					class={FIELD_WIDTH_CLASS.medium}
					{id}
					aria-describedby={describedBy}
					suffix={`/${rateField.unit}`}
					error={rateInputError(calculator.rates[rateField.key]) !== null}
					bind:value={calculator.rates[rateField.key]}
				/>
			{/snippet}
		</SettingsRow>
	{/each}
	<SettingsRow
		label="Interruptible share"
		description="Share of your compute rates interruptible sandboxes pay."
		info="On-demand sandboxes stop interruptible ones when they need the machine."
		error={interruptibleError}
	>
		{#snippet control(id, describedBy)}
			<RateInput
				class={FIELD_WIDTH_CLASS.medium}
				{id}
				aria-describedby={describedBy}
				prefix=""
				suffix="%"
				inputmode="decimal"
				error={interruptibleError !== null}
				bind:value={calculator.interruptiblePercent}
			/>
		{/snippet}
	</SettingsRow>
	<SettingsRow label="Whole machine" info={WHOLE_MACHINE_INFO} layout="stacked">
		<Stat size="lg" label="Snapflow pays you / hour">
			{#if calculator.wholeMachineHourMicroUsd === null}
				<EmptyCell />
			{:else}
				<Money
					microUsd={calculator.wholeMachineHourMicroUsd.toString()}
					precise
				/>
			{/if}
		</Stat>
	</SettingsRow>
</SectionCard>

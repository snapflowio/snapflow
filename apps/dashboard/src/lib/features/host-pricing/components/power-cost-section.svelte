<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const POWER_COST_COLUMNS = 3;
const POWER_INFO =
	'Assumes the machine draws this much all day. Disk earnings and payout network fees are not included.';
const PROFIT_INFO = 'While the whole machine is rented.';
const BREAK_EVEN_INFO =
	'How much of the time the whole machine must be rented at your rates to pay for its power all day.';
const LOWEST_RATES_INFO =
	'Your rates, lowered evenly until a fully rented machine only pays for its power. Below these you lose money.';
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Money from '#lib/components/ui/money.svelte';
import { rateInputError } from '#lib/features/host-pricing/lib/host-rates.ts';
import {
	breakEvenRatesLabel,
	breakEvenShareLabel,
	wattsError,
} from '#lib/features/host-pricing/lib/power.ts';
import type { RateCalculator } from '#lib/features/host-pricing/state/rate-calculator.svelte.ts';
import RateInput from './rate-input.svelte';

interface PowerCostSectionProps {
	calculator: RateCalculator;
}

let { calculator }: PowerCostSectionProps = $props();

const powerDrawError = $derived(wattsError(calculator.power.watts));
const powerPriceError = $derived(
	rateInputError(calculator.power.kilowattHourPrice)
);
const profit = $derived(calculator.powerProfit);
</script>

<SectionCard title="Electricity" info={POWER_INFO}>
	<SettingsRow
		label="Power draw"
		description="Average for the whole machine, measured at the wall."
		error={powerDrawError}
	>
		{#snippet control(id, describedBy)}
			<RateInput
				class={FIELD_WIDTH_CLASS.medium}
				{id}
				aria-describedby={describedBy}
				prefix=""
				suffix="W"
				inputmode="numeric"
				error={powerDrawError !== null}
				bind:value={calculator.power.watts}
			/>
		{/snippet}
	</SettingsRow>
	<SettingsRow
		label="Electricity price"
		description="From your power bill or your data center."
		error={powerPriceError}
	>
		{#snippet control(id, describedBy)}
			<RateInput
				class={FIELD_WIDTH_CLASS.medium}
				{id}
				aria-describedby={describedBy}
				suffix="/kWh"
				error={powerPriceError !== null}
				bind:value={calculator.power.kilowattHourPrice}
			/>
		{/snippet}
	</SettingsRow>
	<SettingsRow label="After electricity" layout="stacked">
		<StatGroup columns={POWER_COST_COLUMNS} label="Power cost">
			<Stat size="lg" label="Power cost / hour">
				{#if calculator.powerCostHourMicroUsd === null}
					<EmptyCell />
				{:else}
					<Money microUsd={calculator.powerCostHourMicroUsd} precise />
				{/if}
			</Stat>
			<Stat size="lg" label="Profit / hour" info={PROFIT_INFO}>
				{#if profit}
					<Money microUsd={profit.profitHourMicroUsd} precise />
				{:else}
					<EmptyCell />
				{/if}
			</Stat>
			<Stat size="lg" label="Break-even" info={BREAK_EVEN_INFO}>
				{#if profit}
					{breakEvenShareLabel(profit)}
				{:else}
					<EmptyCell />
				{/if}
			</Stat>
		</StatGroup>
	</SettingsRow>
	{#if profit}
		<SettingsRow
			label="Lowest rates that break even"
			info={LOWEST_RATES_INFO}
			description={breakEvenRatesLabel(profit, calculator.hasGpus)}
			layout="stacked"
		/>
	{/if}
</SectionCard>

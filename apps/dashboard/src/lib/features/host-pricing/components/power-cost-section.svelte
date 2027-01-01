<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const POWER_INFO =
	'Assumes the machine draws this much all day. Disk earnings and payout network fees are not included.';
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { rateInputError } from '#lib/features/host-pricing/lib/host-rates.ts';
import { wattsError } from '#lib/features/host-pricing/lib/power.ts';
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
</SectionCard>

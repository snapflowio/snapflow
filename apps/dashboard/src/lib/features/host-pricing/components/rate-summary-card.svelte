<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { RateCalculator } from '#lib/features/host-pricing/state/rate-calculator.svelte.ts';

const WHOLE_MACHINE_INFO =
	'What Snapflow pays you for one sandbox using the whole machine. New rates apply to new sandboxes; running ones keep their price until the repricing notice ends.';
const WHOLE_MACHINE_CAPTION = 'While the whole machine is rented.';
const BREAK_EVEN_INFO =
	'How much of the time the whole machine must be rented at your rates to pay for its power all day.';
const LOWEST_RATES_INFO =
	'Your rates, lowered evenly until a fully rented machine only pays for its power. Below these you lose money.';
const RATES_MISSING = 'Enter your rates to see what Snapflow pays you.';
const POWER_MISSING =
	'Add your power draw and electricity price to see your profit.';

interface RateSummaryCardProps {
	calculator: RateCalculator;
}
</script>

<script lang="ts">
import DetailItem from '#lib/components/detail/detail-item.svelte';
import SectionCard from '#lib/components/detail/section-card.svelte';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	breakEvenRatesLabel,
	breakEvenShareLabel,
} from '#lib/features/host-pricing/lib/power.ts';

let { calculator }: RateSummaryCardProps = $props();

const earned = $derived(calculator.wholeMachineHourMicroUsd);
const profit = $derived(calculator.powerProfit);
</script>

<SectionCard title="Snapflow pays you" info={WHOLE_MACHINE_INFO}>
	<div class="flex flex-col gap-1">
		<p class="heading-m">
			{#if earned === null}
				<EmptyCell />
			{:else}
				<Money microUsd={earned} precise unit="/h" />
			{/if}
		</p>
		<p class="text-pretty text-(--text-muted) text-sm">
			{earned === null ? RATES_MISSING : WHOLE_MACHINE_CAPTION}
		</p>
	</div>
	{#if profit}
		<dl class="flex flex-col">
			<DetailItem label="Electricity">
				<Money microUsd={profit.costHourMicroUsd} precise unit="/h" />
			</DetailItem>
			<DetailItem label="Profit">
				<Money microUsd={profit.profitHourMicroUsd} precise unit="/h" />
			</DetailItem>
			<DetailItem
				label="Break-even"
				info={BREAK_EVEN_INFO}
				value={breakEvenShareLabel(profit)}
			/>
		</dl>
		<div class="flex flex-col gap-1 text-sm">
			<span class="flex items-center gap-1.5 text-(--text-muted)">
				Lowest rates that break even
				<InfoTooltip
					content={LOWEST_RATES_INFO}
					label="About the lowest rates"
				/>
			</span>
			<span class="text-pretty text-(--text-primary) tabular-nums">
				{breakEvenRatesLabel(profit, calculator.hasGpus)}
			</span>
		</div>
	{:else if earned !== null}
		<p class="text-pretty text-(--text-muted) text-sm">{POWER_MISSING}</p>
	{/if}
</SectionCard>

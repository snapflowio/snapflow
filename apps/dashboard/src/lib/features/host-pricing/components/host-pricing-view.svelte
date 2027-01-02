<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const EXAMPLES_INFO =
	'Per hour while each runs. Disk is charged on top at your disk rate.';
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import { HOST_PRICE_SHARE_NOTE } from '#lib/features/host-pricing/lib/rate-fields.ts';
import { RateCalculator } from '#lib/features/host-pricing/state/rate-calculator.svelte.ts';
import PowerCostSection from './power-cost-section.svelte';
import RateCalculatorSection from './rate-calculator-section.svelte';
import RateExamplesList from './rate-examples-list.svelte';
import RateSummaryCard from './rate-summary-card.svelte';

const calculator = new RateCalculator();
</script>

<SettingsPage title="Pricing" description={HOST_PRICE_SHARE_NOTE}>
	<div class="@container/pricing">
		<div
			class="grid items-start gap-4 @4xl/pricing:grid-cols-[minmax(0,1fr)_22rem]"
		>
			<div class="flex min-w-0 flex-col gap-4">
				<RateCalculatorSection {calculator} />
				<PowerCostSection {calculator} />
			</div>
			<div
				class="flex min-w-0 flex-col gap-4 @4xl/pricing:sticky @4xl/pricing:top-0"
			>
				<RateSummaryCard {calculator} />
				{#if calculator.examples.length > 0}
					<SectionCard title="Examples" info={EXAMPLES_INFO}>
						<RateExamplesList examples={calculator.examples} />
					</SectionCard>
				{/if}
			</div>
		</div>
	</div>
</SettingsPage>

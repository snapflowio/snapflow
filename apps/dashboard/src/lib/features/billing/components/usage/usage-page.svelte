<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { UsageSelection } from '#lib/features/billing/state/usage-selection.svelte.ts';

const PREVIOUS_MONTH = -1;
const NEXT_MONTH = 1;

interface UsagePageProps {
	title: string;
	selection: UsageSelection;
	query: {
		readonly isPlaceholderData: boolean;
		readonly dataUpdatedAt: number;
	};
	empty: boolean;
	children: Snippet;
}
</script>

<script lang="ts">
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import IconButton from '#lib/components/ui/icon-button.svelte';
import UsageExport from '#lib/features/billing/components/usage-export.svelte';
import UsagePeriodPicker from '#lib/features/billing/components/usage-period-picker.svelte';
import { BILLING_USAGE_PERIOD_OPTIONS } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import ChevronLeft from '~icons/keyline-icons/chevron-left-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';

let { title, selection, query, empty, children }: UsagePageProps = $props();

const updatedAt = $derived(
	query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt) : null
);
</script>

{#snippet toolbar()}
	<div class="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2">
		<div class="flex items-center gap-1">
			<IconButton
				variant="ghost"
				size="md"
				label="Previous month"
				icon={ChevronLeft}
				onclick={() => selection.stepMonth(PREVIOUS_MONTH)}
			/>
			<span
				aria-live="polite"
				class="min-w-20 text-center text-(--text-primary) text-sm tabular-nums"
			>
				{selection.calendarMonth
					? selection.monthLabel
					: EMPTY_CELL_PLACEHOLDER}
			</span>
			<IconButton
				variant="ghost"
				size="md"
				label="Next month"
				icon={ChevronRight}
				onclick={() => selection.stepMonth(NEXT_MONTH)}
			/>
		</div>
		<UsagePeriodPicker
			options={BILLING_USAGE_PERIOD_OPTIONS}
			selection={selection.current}
			onChange={selection.select}
		/>
		<UsageExport
			disabled={empty || query.isPlaceholderData}
			period={selection.exportPeriod}
			range={selection.range}
			{updatedAt}
		/>
	</div>
{/snippet}

<ResourceListPage {title} trailing={toolbar}>
	{@render children()}
</ResourceListPage>

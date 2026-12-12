<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Utilization';
const RESOURCE = 'utilization';
const AVERAGE_CAPTION = 'rented on average';
const RENTED_SUFFIX = 'rented over the last 7 days';
const EMPTY_NOTE = 'No listed machines to show yet';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { allHostMachinesQueryOptions } from '#lib/api/listings.ts';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Meter from '#lib/components/ui/meter.svelte';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import {
	averageUtilizationLabel,
	FULL_UTILIZATION_BASIS_POINTS,
	utilizationRows,
} from '#lib/features/home/lib/machine-utilization-rows.ts';
import { listedMachinesHref } from '#lib/features/machines/lib/machine-listing-link.ts';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface MachineUtilizationWidgetProps {
	allowed: boolean;
}

let { allowed }: MachineUtilizationWidgetProps = $props();

const machines = createQuery(() => ({
	...allHostMachinesQueryOptions(),
	enabled: allowed,
}));
const rows = $derived(machines.data ? utilizationRows(machines.data) : []);
const average = $derived(averageUtilizationLabel(rows));
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={machines.data !== undefined}
		available={allowed && !(machines.isError && !machines.data)}
		caption={AVERAGE_CAPTION}
	>
		{average}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.LAST_7_DAYS}
	href={allowed ? listedMachinesHref() : undefined}
	hrefLabel="Open listed machines"
	{headline}
>
	<WidgetState
		query={machines}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.MACHINES}
	>
		{#if rows.length === 0}
			<WidgetEmptyNote text={EMPTY_NOTE} />
		{:else}
			<ul class="flex flex-col">
				{#each rows as row (row.machineId)}
					<WidgetListRow href={row.href}>
						<span class="truncate text-(--text-primary)">{row.name}</span>
						<span class="shrink-0 text-(--text-muted) tabular-nums">
							{row.percentLabel}
						</span>
						{#snippet below()}
							<Meter
								variant="compact"
								tone="default"
								label={`${row.name} ${RENTED_SUFFIX}`}
								value={row.basisPoints}
								maximum={FULL_UTILIZATION_BASIS_POINTS}
								valueText={row.percentLabel}
							/>
						{/snippet}
					</WidgetListRow>
				{/each}
			</ul>
		{/if}
	</WidgetState>
</WidgetCell>

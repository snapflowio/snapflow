<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Machines online';
const RESOURCE = 'machines';
const EMPTY_NOTE = 'No machines added yet';
const ONLINE_LABEL = 'Online';
const OFFLINE_LABEL = 'Offline';
const DRAINING_LABEL = 'Draining';
const WORKLOADS_LABEL = 'Workloads running';
const RENTED_LABEL = 'Rented, last 7 days';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { allHostMachinesQueryOptions } from '#lib/api/listings.ts';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import Meter from '#lib/components/ui/meter.svelte';
import {
	averageUtilizationBasisPoints,
	FULL_UTILIZATION_BASIS_POINTS,
} from '#lib/features/home/lib/fleet-utilization.ts';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { machineFleet } from '#lib/features/home/lib/machine-fleet.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatBasisPointsPercent, formatCount } from '#lib/utils/format.ts';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface MachinesOnlineWidgetProps {
	allowed: boolean;
}

let { allowed }: MachinesOnlineWidgetProps = $props();

const machines = createQuery(() => ({
	...allMachinesQueryOptions(),
	enabled: allowed,
}));
const hostMachines = createQuery(() => ({
	...allHostMachinesQueryOptions(),
	enabled: allowed,
}));
const fleet = $derived(machines.data ? machineFleet(machines.data) : null);
const rented = $derived(averageUtilizationBasisPoints(hostMachines.data ?? []));
</script>

<Stat
	size="lg"
	label={TITLE}
	context={WidgetWindow.NOW}
	href={allowed ? resolvePath(Path.MACHINES) : undefined}
	hrefLabel="Open machines"
	loading={fleet === null}
	unavailable={!(allowed && !(machines.isError && !fleet))}
	unit={fleet ? `of ${formatCount(fleet.total)}` : null}
>
	{#snippet children()}
		{fleet ? formatCount(fleet.online) : null}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={machines}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.MACHINES}
		>
			{#if fleet && fleet.total === 0}
				<WidgetEmptyNote text={EMPTY_NOTE} class="mt-auto" />
			{:else if fleet}
				<dl class="mt-auto flex flex-col">
					<DetailItem label={ONLINE_LABEL} value={formatCount(fleet.online)} />
					<DetailItem
						label={OFFLINE_LABEL}
						value={formatCount(fleet.offline)}
					/>
					<DetailItem
						label={DRAINING_LABEL}
						value={formatCount(fleet.draining)}
					/>
					<DetailItem
						label={WORKLOADS_LABEL}
						value={formatCount(fleet.runningWorkloads)}
					/>
				</dl>
				{#if rented !== null}
					{const average = $derived(formatBasisPointsPercent(rented))}
					<div class="flex flex-col gap-1.5 pt-2">
						<div class="flex items-center justify-between gap-2 text-xs">
							<span class="text-(--text-muted)">{RENTED_LABEL}</span>
							<span class="text-(--text-primary) tabular-nums">{average}</span>
						</div>
						<Meter
							variant="compact"
							tone="default"
							label={RENTED_LABEL}
							value={rented}
							maximum={FULL_UTILIZATION_BASIS_POINTS}
							valueText={average}
						/>
					</div>
				{/if}
			{/if}
		</WidgetState>
	{/snippet}
</Stat>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const NO_DEPLOYMENT_LABEL = 'None';
const NO_DEPLOYMENTS_CAPTION = 'No deployments recorded';
const TILE_COUNT = 3;
const TILE_COUNT_WITHOUT_DEPLOYMENTS = 2;
</script>

<script lang="ts">
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';
import { machineHref } from '#lib/features/machines/lib/machine-routes.ts';
import {
	serviceDeployTargetLabel,
	serviceReplicasLabel,
} from '#lib/features/services/lib/service-details.ts';
import { vcpuLabel } from '#lib/features/workloads/lib/cpu-class.ts';
import { workloadMachineLabel } from '#lib/features/workloads/lib/workload-machine.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';

let { detail }: { detail: ServiceDetail } = $props();

const service = $derived(detail.service);
const last = $derived(detail.lastDeployment);
const lastLoaded = $derived(detail.latestDeploymentsQuery.data !== undefined);
const lastValue = $derived.by(() => {
	if (last)
		return formatRelativeTime(last.createdAt, new Date(minuteClock.now));
	return lastLoaded ? NO_DEPLOYMENT_LABEL : null;
});
const machineCaption = $derived(
	(detail.machine && formatLocation(detail.machine.location)) ||
		serviceDeployTargetLabel(
			service,
			detail.environmentQuery.data?.deployTarget
		)
);
</script>

{#snippet lastStatus()}
	{#if last}
		<DeploymentStatusBadge status={last.status} />
	{/if}
{/snippet}

<StatGroup
	columns={statColumns(
		detail.canReadDeployments ? TILE_COUNT : TILE_COUNT_WITHOUT_DEPLOYMENTS
	)}
	label="Service summary"
>
	{#if detail.canReadDeployments}
		<Stat
			label="Last deployment"
			status={lastStatus}
			value={lastValue}
			caption={last?.title ?? (lastLoaded ? NO_DEPLOYMENTS_CAPTION : null)}
			href={last ? detail.deploymentHref(last.id) : undefined}
			hrefLabel="Open the last deployment"
		/>
	{/if}
	<Stat
		label="Machine"
		value={workloadMachineLabel(detail.machineId, detail.machine)}
		caption={machineCaption}
		href={detail.machine ? machineHref(detail.machine.id) : undefined}
		hrefLabel="Open the machine"
	/>
	<Stat
		label="Resources"
		value={vcpuLabel(service.resources.cpu, service.resources.cpuClass)}
		caption={`${service.resources.memoryGiB} GiB memory · ${service.resources.diskGiB} GiB disk · ${serviceReplicasLabel(service)}`}
	/>
</StatGroup>

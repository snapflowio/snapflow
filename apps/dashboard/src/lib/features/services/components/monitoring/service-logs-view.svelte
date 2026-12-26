<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ALL_CONTAINERS = '';
const ALL_VERSIONS = '';
const NO_LOGS_MESSAGE =
	'No logs yet. Output appears here once the service runs.';
</script>

<script lang="ts">
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { ServiceLogs } from '#lib/features/services/state/service-logs.svelte.ts';
import WorkloadLogsPane from '#lib/features/workloads/components/workload-logs-pane.svelte';
import { formatDateTime } from '#lib/utils/format.ts';

const detail = getServiceDetail();
const logs = new ServiceLogs(() => ({
	serviceId: detail.serviceId,
	running: !detail.stopped,
	canReadDeployments: detail.canReadDeployments,
}));
const containerOptions = $derived([
	{ value: ALL_CONTAINERS, label: 'All containers' },
	...logs.containers.map((name) => ({ value: name, label: name })),
]);
const versionOptions = $derived([
	{ value: ALL_VERSIONS, label: 'All versions' },
	...logs.versions.map(({ id, createdAt, title }) => ({
		value: id,
		label: formatDateTime(createdAt),
		description: title,
	})),
]);
</script>

{#snippet sourceFilters()}
	{#if logs.version !== undefined || logs.versions.length > 1}
		<ChipDropdown
			size="compact"
			aria-label="Version"
			matchTriggerWidth={false}
			placeholder="Deleted version"
			options={versionOptions}
			value={logs.version ?? ALL_VERSIONS}
			onChange={logs.selectVersion}
		/>
	{/if}
	{#if logs.containers.length > 1}
		<ChipDropdown
			size="compact"
			aria-label="Container"
			options={containerOptions}
			value={logs.container ?? ALL_CONTAINERS}
			onChange={logs.selectContainer}
		/>
	{/if}
{/snippet}

<ServicePageFrame page={ServicePage.Logs}>
	<WorkloadLogsPane
		{logs}
		filename={`${detail.service.appName}.log`}
		emptyMessage={NO_LOGS_MESSAGE}
		source={sourceFilters}
	/>
</ServicePageFrame>

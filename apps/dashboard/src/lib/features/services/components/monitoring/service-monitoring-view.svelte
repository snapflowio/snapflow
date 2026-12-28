<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ContainerMetricSeries } from '@snapflow/api-client';
import { replicaNumber } from '#lib/features/services/lib/containers/service-container.ts';

function seriesLabel({
	container,
	replicaIndex,
}: ContainerMetricSeries): string {
	return `${container} · replica ${replicaNumber(replicaIndex)}`;
}
</script>

<script lang="ts">
import { ServiceKind } from '@snapflow/api-client';
import { METRIC_SINCE_DEFAULT } from '@snapflow/schemas/metric/constants/metric.constants';
import { createQuery } from '@tanstack/svelte-query';
import { serviceMetricsQueryOptions } from '#lib/api/services/runtime.ts';
import ServiceContainersSection from '#lib/features/services/components/containers/service-containers-section.svelte';
import ServiceRequestsSection from '#lib/features/services/components/monitoring/service-requests-section.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import WorkloadMetricControls from '#lib/features/workloads/components/metrics/workload-metric-controls.svelte';
import WorkloadMetricsPanel from '#lib/features/workloads/components/metrics/workload-metrics-panel.svelte';

const detail = getServiceDetail();
let since = $state<string>(METRIC_SINCE_DEFAULT);
let seriesKey = $state('');

const query = createQuery(() =>
	serviceMetricsQueryOptions(detail.serviceId, { since })
);
</script>

{#snippet controls()}
	<WorkloadMetricControls
		series={query.data?.series ?? []}
		{seriesLabel}
		bind:seriesKey
		bind:since
	/>
{/snippet}

<ServicePageFrame page={ServicePage.Metrics} actions={controls}>
	<WorkloadMetricsPanel
		{query}
		series={query.data?.series}
		{seriesKey}
		cpu={detail.service.resources.cpu}
		emptyDescription="Metrics appear a minute after the service starts."
	/>
	{#if detail.kind !== ServiceKind.Database}
		<ServiceRequestsSection serviceId={detail.serviceId} {since} />
	{/if}
	{#if !(detail.isCompose || detail.stopped)}
		<ServiceContainersSection />
	{/if}
</ServicePageFrame>

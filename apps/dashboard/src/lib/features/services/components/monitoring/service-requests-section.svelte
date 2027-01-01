<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const REQUEST_COLUMNS = 4;
const SMALLEST_COUNT_SCALE = 4;
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { serviceRequestMetricsQueryOptions } from '#lib/api/services/runtime.ts';
import PageSection from '#lib/components/detail/page-section.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import {
	formatResponseTime,
	requestCharts,
	requestCount,
	serverErrorPercent,
} from '#lib/features/services/lib/monitoring/request-metrics.ts';
import WorkloadChartCard from '#lib/features/workloads/components/metrics/workload-chart-card.svelte';
import { formatMetricPercent } from '#lib/features/workloads/lib/workload-metrics.ts';
import { countLabel, formatCount } from '#lib/utils/format.ts';
import ArrowLeftRight from '~icons/keyline-icons/arrow-left-right-two-tone';

interface ServiceRequestsSectionProps {
	serviceId: string;
	since: string;
}

let { serviceId, since }: ServiceRequestsSectionProps = $props();

const query = createQuery(() =>
	serviceRequestMetricsQueryOptions(serviceId, { since })
);
const charts = $derived(requestCharts(query.data?.points ?? []));

function responseTime(milliseconds: number | null): string | null {
	return milliseconds === null ? null : formatResponseTime(milliseconds);
}
</script>

<PageSection
	title="Requests"
	description="Web requests to the domains of this service."
>
	<QueryView
		{query}
		errorMessage="Couldn't load the requests"
		loadingMessage="Loading requests"
	>
		{#snippet children({ totals })}
			{#if requestCount(totals) === 0}
				<EmptyState
					icon={ArrowLeftRight}
					title="No requests in this period"
					description="Requests appear here about a minute after they arrive."
				/>
			{:else}
				<div class="flex flex-col gap-6">
					<StatGroup columns={REQUEST_COLUMNS} label="Requests in this period">
						<Stat
							label="Requests"
							value={formatCount(requestCount(totals))}
							caption="In this period"
						/>
						<Stat
							label="Server errors"
							value={formatMetricPercent(serverErrorPercent(totals))}
							caption={countLabel(totals.serverErrors, 'request')}
						/>
						<Stat
							label="Typical response"
							value={responseTime(totals.typicalLatencyMilliseconds)}
							caption="Half are faster"
						/>
						<Stat
							label="Slow response"
							value={responseTime(totals.slowLatencyMilliseconds)}
							caption="95% are faster"
						/>
					</StatGroup>
					<WorkloadChartCard
						title="Requests over time"
						series={charts.requests}
						smallestScale={SMALLEST_COUNT_SCALE}
						valueFormat={formatCount}
					/>
					<div class="grid gap-6 xl:grid-cols-2">
						<WorkloadChartCard
							title="Failed requests"
							series={charts.failures}
							smallestScale={SMALLEST_COUNT_SCALE}
							valueFormat={formatCount}
						/>
						<WorkloadChartCard
							title="Response time"
							series={charts.responseTime}
							valueFormat={formatResponseTime}
						/>
					</div>
				</div>
			{/if}
		{/snippet}
	</QueryView>
</PageSection>

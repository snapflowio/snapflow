<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const USAGE_COLUMNS = 4;
const SMALLEST_CPU_SCALE_PERCENT = 1.5;
</script>

<script lang="ts">
import type { ContainerMetricSeries } from '@snapflow/api-client';
import {
	formatByteRate,
	formatBytes,
} from '@snapflow/schemas/common/utils/format-bytes.util';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import WorkloadChartCard from '#lib/features/workloads/components/metrics/workload-chart-card.svelte';
import {
	formatMetricPercent,
	latestRates,
	metricCharts,
	selectedMetricSeries,
} from '#lib/features/workloads/lib/workload-metrics.ts';
import ChartLine from '~icons/keyline-icons/chart-line-two-tone';

interface WorkloadMetricsPanelProps {
	query: ViewedQuery;
	series: readonly ContainerMetricSeries[] | undefined;
	seriesKey: string;
	cpu: number;
	emptyDescription: string;
}

let {
	query,
	series,
	seriesKey,
	cpu,
	emptyDescription,
}: WorkloadMetricsPanelProps = $props();

const points = $derived(
	selectedMetricSeries(series ?? [], seriesKey)?.points ?? []
);
const charts = $derived(metricCharts(points));
const latest = $derived(points.at(-1));
</script>

<QueryView
	{query}
	errorMessage="Couldn't load the metrics"
	loadingMessage="Loading metrics"
>
	{#if !latest}
		<EmptyState
			icon={ChartLine}
			title="No metrics in this period"
			description={emptyDescription}
		/>
	{:else}
		<div class="flex flex-col gap-6">
			<StatGroup columns={USAGE_COLUMNS} label="Current usage">
				<Stat
					label="CPU"
					value={formatMetricPercent(latest.cpuPercent)}
					caption={`${cpu} vCPU`}
				/>
				<Stat
					label="Memory"
					value={formatBytes(latest.memoryBytes)}
					caption={`of ${formatBytes(latest.memoryLimitBytes)}`}
				/>
				<Stat
					label="Network"
					value={latestRates(charts.network)}
					caption="In / out"
				/>
				<Stat
					label="Disk"
					value={latestRates(charts.disk)}
					caption="Read / write"
				/>
			</StatGroup>
			<div class="grid gap-6 xl:grid-cols-2">
				<WorkloadChartCard
					title="CPU usage"
					series={charts.cpu}
					smallestScale={SMALLEST_CPU_SCALE_PERCENT}
					valueFormat={formatMetricPercent}
				/>
				<WorkloadChartCard
					title="Memory usage"
					series={charts.memory}
					maximum={latest.memoryLimitBytes}
					valueFormat={formatBytes}
					byteScale
				/>
				<WorkloadChartCard
					title="Network I/O"
					series={charts.network}
					valueFormat={formatByteRate}
					byteScale
				/>
				<WorkloadChartCard
					title="Block I/O"
					series={charts.disk}
					valueFormat={formatByteRate}
					byteScale
				/>
			</div>
		</div>
	{/if}
</QueryView>

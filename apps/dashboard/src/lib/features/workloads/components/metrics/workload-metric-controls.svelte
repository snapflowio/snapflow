<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ContainerMetricSeries } from '@snapflow/api-client';
import { METRIC_SINCE_PRESETS } from '@snapflow/schemas/metric/constants/metric.constants';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import {
	metricSeriesKey,
	selectedMetricSeries,
} from '#lib/features/workloads/lib/workload-metrics.ts';

interface WorkloadMetricControlsProps {
	series: readonly ContainerMetricSeries[];
	seriesLabel: (series: ContainerMetricSeries) => string;
	seriesKey: string;
	since: string;
}

let {
	series,
	seriesLabel,
	seriesKey = $bindable(),
	since = $bindable(),
}: WorkloadMetricControlsProps = $props();

const selected = $derived(selectedMetricSeries(series, seriesKey));
const options = $derived(
	series.map((entry) => ({
		value: metricSeriesKey(entry),
		label: seriesLabel(entry),
	}))
);
</script>

{#if selected && options.length > 1}
	<ChipDropdown
		size="compact"
		aria-label="Container"
		{options}
		value={metricSeriesKey(selected)}
		onChange={(value: string) => {
			seriesKey = value;
		}}
	/>
{/if}
<ChipDropdown
	size="compact"
	aria-label="Time range"
	options={METRIC_SINCE_PRESETS}
	value={since}
	onChange={(value: string) => {
		since = value;
	}}
/>

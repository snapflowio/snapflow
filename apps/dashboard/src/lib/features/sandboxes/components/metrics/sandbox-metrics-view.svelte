<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { METRIC_SINCE_DEFAULT } from '@snapflow/schemas/metric/constants/metric.constants';
import { createQuery } from '@tanstack/svelte-query';
import { sandboxMetricsQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import WorkloadMetricControls from '#lib/features/workloads/components/metrics/workload-metric-controls.svelte';
import WorkloadMetricsPanel from '#lib/features/workloads/components/metrics/workload-metrics-panel.svelte';

const detail = getSandboxDetail();
let since = $state<string>(METRIC_SINCE_DEFAULT);
let seriesKey = $state('');

const query = createQuery(() =>
	sandboxMetricsQueryOptions(detail.sandboxId, { since })
);
</script>

{#snippet controls()}
	<WorkloadMetricControls
		series={query.data?.series ?? []}
		seriesLabel={({ container }) => container}
		bind:seriesKey
		bind:since
	/>
{/snippet}

<SandboxPageFrame page={SandboxPage.Metrics} actions={controls}>
	<WorkloadMetricsPanel
		{query}
		series={query.data?.series}
		{seriesKey}
		cpu={detail.sandbox.cpu}
		emptyDescription="Metrics appear a minute after the sandbox starts."
	/>
</SandboxPageFrame>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { MachineLocalBenchmark } from '@snapflow/api-client';
import PageSection from '#lib/components/detail/page-section.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { localBenchmarkMetrics } from '#lib/features/machines/lib/detail/machine-health.ts';
import Gauge from '~icons/keyline-icons/gauge-two-tone';

const RUN_HINT = 'Run this command on the machine to measure it.';
const RUN_COMMAND = 'snapflow doctor --benchmark';

interface MachineLocalBenchmarkSectionProps {
	benchmark: MachineLocalBenchmark | null;
	onOpen: () => void;
}

let { benchmark, onOpen }: MachineLocalBenchmarkSectionProps = $props();

const metrics = $derived(benchmark ? localBenchmarkMetrics(benchmark) : []);
</script>

{#snippet resultsAction()}
	{#if benchmark}
		<span class="text-(--text-subtle) text-sm">
			{formatRelativeTime(benchmark.recordedAt)}
		</span>
		<Chip
			variant="secondary"
			size="compact"
			aria-label="Local benchmark details"
			onclick={onOpen}
			>Details</Chip
		>
	{/if}
{/snippet}

{#snippet command()}
	<code class="font-mono text-(--text-primary) text-sm">{RUN_COMMAND}</code>
{/snippet}

<PageSection
	title="Local benchmark"
	info="Results of the last benchmark the host ran on the machine."
	actions={resultsAction}
>
	{#if benchmark}
		<StatGroup
			label="Local benchmark results"
			columns={statColumns(metrics.length)}
		>
			{#each metrics as metric (metric.label)}
				<Stat
					size="lg"
					label={metric.label}
					context="p50"
					value={metric.median}
					caption={metric.tail}
				/>
			{/each}
		</StatGroup>
	{:else}
		<StatusBlock
			bordered
			icon={Gauge}
			title="No local benchmark yet"
			description={RUN_HINT}
			details={command}
		/>
	{/if}
</PageSection>

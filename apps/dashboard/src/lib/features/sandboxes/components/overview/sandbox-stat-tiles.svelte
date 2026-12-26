<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';

interface SandboxStatTilesProps {
	detail: SandboxDetail;
}

const NOT_RUNNING_LABEL = 'Not running';
const CHARGED_CAPTION = 'While it runs';
const TILE_COUNT = 3;
</script>

<script lang="ts">
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Money from '#lib/components/ui/money.svelte';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';
import { machineHref } from '#lib/features/machines/lib/machine-routes.ts';
import { sandboxGpuLabel } from '#lib/features/sandboxes/lib/sandbox-gpu.ts';
import { isSandboxInteractive } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { vcpuLabel } from '#lib/features/workloads/lib/cpu-class.ts';
import { workloadMachineLabel } from '#lib/features/workloads/lib/workload-machine.ts';

let { detail }: SandboxStatTilesProps = $props();

const sandbox = $derived(detail.sandbox);
const running = $derived(isSandboxInteractive(sandbox));
const price = $derived(running ? detail.priceQuery.data : undefined);
const sizeCaption = $derived(
	[
		`${sandbox.memory} GiB memory`,
		`${sandbox.disk} GiB disk`,
		...(sandbox.gpu > 0 ? [sandboxGpuLabel(sandbox)] : []),
	].join(' · ')
);
</script>

<StatGroup columns={statColumns(TILE_COUNT)} label="Sandbox summary">
	<Stat
		label="Machine"
		value={workloadMachineLabel(detail.machineId, detail.machine)}
		caption={formatLocation(sandbox.location)}
		href={detail.machine ? machineHref(detail.machine.id) : undefined}
		hrefLabel="Open the machine"
	/>
	<Stat
		label="Resources"
		value={vcpuLabel(sandbox.cpu, sandbox.cpuClass)}
		caption={sizeCaption}
	/>
	<Stat
		label="Current rate"
		caption={price ? CHARGED_CAPTION : null}
		loading={running && !price}
		unavailable={running && !price && detail.priceQuery.isError}
	>
		{#if !running}
			{NOT_RUNNING_LABEL}
		{:else if price}
			<Money microUsd={price.hourlyPriceMicroUsd} unit="/h" />
		{/if}
	</Stat>
</StatGroup>

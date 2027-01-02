<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Deployment } from '@snapflow/api-client';

const ROW_LINK_CLASS =
	"outline-none after:absolute after:inset-0 after:rounded-md after:content-[''] focus-visible:after:focus-ring-inset";

interface RunRowsProps {
	runs: readonly Deployment[];
	runHref: ((deploymentId: string) => string) | null;
	runLabel?: (run: Deployment) => string;
	emptyMessage: string;
}
</script>

<script lang="ts">
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import {
	deploymentDurationLabel,
	deploymentKindLabel,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { secondClock } from '#lib/utils/clock.svelte.ts';

let {
	runs,
	runHref,
	runLabel = ({ kind }) => deploymentKindLabel(kind),
	emptyMessage,
}: RunRowsProps = $props();

const ROW_CLASS =
	'grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-2 text-sm';
</script>

{#snippet row(run: Deployment, href: string | null)}
	<span class="flex"><DeploymentStatusBadge status={run.status} /></span>
	<span class="flex min-w-0 flex-col">
		{#if href}
			<a {href} class={['truncate text-(--text-primary)', ROW_LINK_CLASS]}>
				{runLabel(run)}
			</a>
		{:else}
			<span class="truncate text-(--text-primary)">{runLabel(run)}</span>
		{/if}
		{#if run.errorMessage}
			<span
				class="truncate text-(--text-error) text-xs"
				title={run.errorMessage}
			>
				{run.errorMessage}
			</span>
		{:else}
			<span class="truncate text-(--text-muted) text-xs tabular-nums">
				{deploymentDurationLabel(run, secondClock.now) ??
					EMPTY_CELL_PLACEHOLDER}
			</span>
		{/if}
	</span>
	<span class="relative z-1 text-(--text-muted)">
		<Timestamp value={run.createdAt} />
	</span>
{/snippet}

<ul class="-mx-2 flex flex-col">
	{#each runs as run (run.id)}
		<li>
			<div
				class={[
					ROW_CLASS,
					runHref &&
						'relative transition-colors duration-(--motion-quick) hover-hover:bg-surface-hover',
				]}
			>
				{@render row(run, runHref?.(run.id) ?? null)}
			</div>
		</li>
	{:else}
		<li class="px-2 text-(--text-muted) text-sm">{emptyMessage}</li>
	{/each}
</ul>

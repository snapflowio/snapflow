<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DeploymentListItem } from '@snapflow/api-client';

interface RecentDeploymentsCardProps {
	deployments: readonly DeploymentListItem[];
	loading: boolean;
	failed: boolean;
	viewAllHref: string;
	deploymentHref: (deploymentId: string) => string;
}
</script>

<script lang="ts">
import SquareStack from '@lucide/svelte/icons/square-stack';
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import {
	deploymentDurationLabel,
	deploymentKindLabel,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { secondClock } from '#lib/utils/clock.svelte.ts';

let {
	deployments,
	loading,
	failed,
	viewAllHref,
	deploymentHref,
}: RecentDeploymentsCardProps = $props();
</script>

{#snippet actions()}
	<Chip size="compact" variant="secondary" href={viewAllHref}>View all</Chip>
{/snippet}

<SectionCard title="Recent deployments" body="flush" {actions} {loading}>
	{#if failed}
		<EmptyState
			icon={SquareStack}
			title="Couldn't load deployments"
			size="sm"
			bordered={false}
			role="alert"
		/>
	{:else if deployments.length === 0}
		<EmptyState
			icon={SquareStack}
			title="No deployments yet"
			description="Deployments of this service will appear here."
			size="sm"
			bordered={false}
		/>
	{:else}
		{#each deployments as deployment (deployment.id)}
			{const duration = $derived(
				deploymentDurationLabel(deployment, secondClock.now)
			)}
			<div
				data-settings-row=""
				class="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 transition-colors duration-(--motion-quick) hover-hover:bg-surface-hover @xl/card:grid-cols-[7rem_minmax(0,1fr)_5rem_7rem]"
			>
				<span class="flex">
					<DeploymentStatusBadge status={deployment.status} />
				</span>
				<span class="flex min-w-0 items-baseline gap-2">
					<a
						href={deploymentHref(deployment.id)}
						class="truncate text-(--text-primary) text-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:focus-ring-inset"
					>
						{deployment.title}
					</a>
					<span class="shrink-0 text-(--text-muted) text-xs">
						{deploymentKindLabel(deployment.kind)}
					</span>
				</span>
				<span
					class="text-(--text-muted) text-sm tabular-nums @max-xl/card:hidden"
				>
					{duration ?? EMPTY_CELL_PLACEHOLDER}
				</span>
				<span class="relative z-1 text-right text-(--text-muted) text-sm">
					<Timestamp value={deployment.createdAt} />
				</span>
			</div>
		{/each}
	{/if}
</SectionCard>

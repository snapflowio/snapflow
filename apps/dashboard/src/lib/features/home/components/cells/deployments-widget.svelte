<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Deployments';
const RESOURCE = 'deployments';
const EMPTY_NOTE = 'No deployments yet';
const PERIOD_CAPTION = 'in the last 7 days';
const COMPARISON = 'compared to the 7 days before';

interface DeploymentsWidgetProps {
	allowed: boolean;
	canReadStatistics: boolean;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { latestDeploymentsQueryOptions } from '#lib/api/deployments.ts';
import { projectStatisticsQueryOptions } from '#lib/api/projects.ts';
import { periodChange } from '#lib/components/stat/period-change.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatDelta from '#lib/components/stat/stat-delta.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import { DEPLOYMENT_PANEL_PARAM } from '#lib/features/deployments/lib/deployment-status.ts';
import {
	RECENT_DEPLOYMENT_ROWS,
	WidgetAccess,
} from '#lib/features/home/lib/home-widgets.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatCount } from '#lib/utils/format.ts';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

let { allowed, canReadStatistics }: DeploymentsWidgetProps = $props();

const statistics = createQuery(() => ({
	...projectStatisticsQueryOptions(),
	enabled: canReadStatistics,
}));
const latest = createQuery(() => ({
	...latestDeploymentsQueryOptions(RECENT_DEPLOYMENT_ROWS),
	enabled: allowed,
}));
const counts = $derived(statistics.data?.deployments);
const change = $derived(
	counts && counts.recent > 0
		? periodChange(BigInt(counts.recent), BigInt(counts.previous))
		: null
);
const rows = $derived(latest.data?.items ?? []);

function deploymentHref(deploymentId: string): string {
	const search = new URLSearchParams({
		[DEPLOYMENT_PANEL_PARAM]: deploymentId,
	});
	return `${resolvePath(Path.DEPLOYMENTS)}?${search}`;
}
</script>

{#snippet trailing()}
	{#if change}
		<StatDelta {change} comparison={COMPARISON} />
	{/if}
{/snippet}

<Stat
	size="lg"
	label={TITLE}
	unit={PERIOD_CAPTION}
	href={allowed ? resolvePath(Path.DEPLOYMENTS) : undefined}
	hrefLabel="Open deployments"
	loading={counts === undefined}
	unavailable={!(canReadStatistics && !(statistics.isError && !counts))}
	{trailing}
>
	{#snippet children()}
		{counts && formatCount(counts.recent)}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={latest}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.DEPLOYMENTS}
		>
			{#if rows.length === 0}
				<WidgetEmptyNote text={EMPTY_NOTE} />
			{:else}
				<ul class="flex flex-col">
					{#each rows as deployment (deployment.id)}
						<WidgetListRow href={deploymentHref(deployment.id)}>
							<span class="flex min-w-0 items-baseline gap-2">
								<span class="truncate text-(--text-primary)">
									{deployment.service?.name ?? deployment.title}
								</span>
								<span class="shrink-0 text-(--text-muted) text-xs">
									<Timestamp value={deployment.createdAt} />
								</span>
							</span>
							<DeploymentStatusBadge status={deployment.status} />
						</WidgetListRow>
					{/each}
				</ul>
			{/if}
		</WidgetState>
	{/snippet}
</Stat>

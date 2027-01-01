<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Services';
const RESOURCE = 'services';
const EMPTY_NOTE = 'No services yet';

interface ServicesWidgetProps {
	allowed: boolean;
}
</script>

<script lang="ts">
import { ServiceRuntimeState } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { projectStatisticsQueryOptions } from '#lib/api/projects.ts';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import { WidgetAccess } from '#lib/features/home/lib/home-widgets.ts';
import {
	countsByState,
	serviceTotal,
} from '#lib/features/home/lib/service-counts.ts';
import { serviceStateLabel } from '#lib/features/services/lib/service-details.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatCount } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

let { allowed }: ServicesWidgetProps = $props();

const statistics = createQuery(() => ({
	...projectStatisticsQueryOptions(),
	enabled: allowed,
}));
const data = $derived(statistics.data);
const rows = $derived(data ? countsByState(data.services) : []);
const running = $derived(
	rows.find(({ state }) => state === ServiceRuntimeState.Running)?.count ?? 0
);
</script>

<Stat
	size="lg"
	label={TITLE}
	context={data && pluralize(data.projects, 'project')}
	href={allowed ? resolvePath(Path.OVERVIEW) : undefined}
	hrefLabel="Open services"
	loading={data === undefined}
	unavailable={!(allowed && !(statistics.isError && !data))}
	unit={data && `of ${formatCount(serviceTotal(data.services))} running`}
>
	{#snippet children()}
		{formatCount(running)}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={statistics}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.SERVICES}
		>
			{#if rows.length === 0}
				<WidgetEmptyNote text={EMPTY_NOTE} />
			{:else}
				<ul class="flex flex-col">
					{#each rows as { state, count } (state)}
						<WidgetListRow
							href={`${resolvePath(Path.OVERVIEW)}?${new URLSearchParams({ state })}`}
						>
							<ResourceStateBadge
								{state}
								label={serviceStateLabel(state)}
								variant="inline"
							/>
							<span class="text-(--text-muted) tabular-nums">
								{formatCount(count)}
							</span>
						</WidgetListRow>
					{/each}
				</ul>
			{/if}
		</WidgetState>
	{/snippet}
</Stat>

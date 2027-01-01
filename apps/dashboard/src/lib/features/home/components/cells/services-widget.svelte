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

interface ServicesWidgetProps {
	allowed: boolean;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { projectStatisticsQueryOptions } from '#lib/api/projects.ts';
import Stat from '#lib/components/stat/stat.svelte';
import { WidgetAccess } from '#lib/features/home/lib/home-widgets.ts';
import {
	countsByKind,
	serviceTotal,
} from '#lib/features/home/lib/service-counts.ts';
import {
	SERVICE_KIND_ICON,
	serviceKindLabel,
} from '#lib/features/services/lib/service-kind.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatCount } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

let { allowed }: ServicesWidgetProps = $props();

const statistics = createQuery(() => ({
	...projectStatisticsQueryOptions(),
	enabled: allowed,
}));
const data = $derived(statistics.data);
</script>

<Stat
	size="lg"
	label={TITLE}
	href={allowed ? resolvePath(Path.OVERVIEW) : undefined}
	hrefLabel="Open services"
	loading={data === undefined}
	unavailable={!(allowed && !(statistics.isError && !data))}
	unit={data && `in ${pluralize(data.projects, 'project')}`}
>
	{#snippet children()}
		{data && formatCount(serviceTotal(data.services))}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={statistics}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.SERVICES}
		>
			{#if data}
				<ul class="flex flex-col">
					{#each countsByKind(data.services) as { kind, count } (kind)}
						{const Icon = $derived(SERVICE_KIND_ICON[kind])}
						<WidgetListRow
							href={`${resolvePath(Path.OVERVIEW)}?${new URLSearchParams({ kind })}`}
						>
							<span
								class="flex min-w-0 items-center gap-2 text-(--text-primary)"
							>
								<Icon aria-hidden="true" class="size-4 text-(--text-icon)" />
								<span class="truncate">{serviceKindLabel(kind)}</span>
							</span>
							<span class="text-(--text-muted) tabular-nums">
								{formatCount(count)}
							</span>
						</WidgetListRow>
					{/each}
					<WidgetListRow href={resolvePath(Path.SANDBOXES)}>
						<span class="flex min-w-0 items-center gap-2 text-(--text-primary)">
							<AppWindowTerminal
								aria-hidden="true"
								class="size-4 text-(--text-icon)"
							/>
							<span class="truncate">Sandboxes in projects</span>
						</span>
						<span class="text-(--text-muted) tabular-nums">
							{formatCount(data.sandboxes)}
						</span>
					</WidgetListRow>
					<WidgetListRow href={resolvePath(Path.PROJECTS)}>
						<span class="flex min-w-0 items-center gap-2 text-(--text-primary)">
							<Layers aria-hidden="true" class="size-4 text-(--text-icon)" />
							<span class="truncate">Environments</span>
						</span>
						<span class="text-(--text-muted) tabular-nums">
							{formatCount(data.environments)}
						</span>
					</WidgetListRow>
				</ul>
			{/if}
		</WidgetState>
	{/snippet}
</Stat>

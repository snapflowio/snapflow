<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Running sandboxes';
const RESOURCE = 'running sandboxes';
const EMPTY_NOTE = 'No sandboxes running';
const MORE_SUFFIX = '+';
const RUNNING_CAPTION = 'running';
const CPU_UNIT = 'vCPU';
const MEMORY_UNIT = 'GiB';
</script>

<script lang="ts">
import { WorkloadState } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import Stat from '#lib/components/stat/stat.svelte';
import {
	RUNNING_SANDBOX_LIMIT,
	RUNNING_SANDBOX_ROWS,
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { sandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatCount } from '#lib/utils/format.ts';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface RunningSandboxesWidgetProps {
	allowed: boolean;
}

let { allowed }: RunningSandboxesWidgetProps = $props();

const running = createQuery(() => ({
	...sandboxListQueryOptions({
		states: [WorkloadState.Started],
		limit: RUNNING_SANDBOX_LIMIT,
	}),
	enabled: allowed,
}));
const page = $derived(running.data);
const countLabel = $derived(
	page
		? `${formatCount(page.items.length)}${page.nextCursor ? MORE_SUFFIX : ''}`
		: null
);
const rows = $derived(page?.items.slice(0, RUNNING_SANDBOX_ROWS) ?? []);
</script>

<Stat
	size="lg"
	label={TITLE}
	context={WidgetWindow.NOW}
	href={allowed ? resolvePath(Path.SANDBOXES) : undefined}
	hrefLabel="Open sandboxes"
	loading={countLabel === null}
	unavailable={!allowed || (running.isError && !page)}
	unit={RUNNING_CAPTION}
>
	{#snippet children()}
		{countLabel}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={running}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.SANDBOXES}
		>
			{#if rows.length === 0}
				<WidgetEmptyNote text={EMPTY_NOTE} />
			{:else}
				<ul class="flex flex-col">
					{#each rows as sandbox (sandbox.id)}
						<WidgetListRow href={sandboxHref(sandbox.id)}>
							<span class="truncate text-(--text-primary)">{sandbox.name}</span>
							<span class="shrink-0 text-(--text-muted) tabular-nums">
								{formatCount(sandbox.cpu)}
								{CPU_UNIT}
								· {formatCount(sandbox.memory)}
								{MEMORY_UNIT}
							</span>
						</WidgetListRow>
					{/each}
				</ul>
			{/if}
		</WidgetState>
	{/snippet}
</Stat>

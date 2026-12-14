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
import { SandboxState } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import {
	RUNNING_SANDBOX_LIMIT,
	RUNNING_SANDBOX_ROWS,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatCount } from '#lib/utils/format.ts';
import { resolve } from '$app/paths';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

const running = createQuery(() =>
	sandboxListQueryOptions({
		states: [SandboxState.Started],
		limit: RUNNING_SANDBOX_LIMIT,
	})
);
const page = $derived(running.data);
const countLabel = $derived(
	page
		? `${formatCount(page.items.length)}${page.nextCursor ? MORE_SUFFIX : ''}`
		: null
);
const rows = $derived(page?.items.slice(0, RUNNING_SANDBOX_ROWS) ?? []);
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={countLabel !== null}
		available={!(running.isError && !page)}
		caption={RUNNING_CAPTION}
	>
		{countLabel}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.NOW}
	href={resolvePath(Path.SANDBOXES)}
	hrefLabel="Open sandboxes"
	{headline}
>
	<WidgetState query={running} resource={RESOURCE}>
		{#if rows.length === 0}
			<WidgetEmptyNote text={EMPTY_NOTE} />
		{:else}
			<ul class="flex flex-col">
				{#each rows as sandbox (sandbox.id)}
					<WidgetListRow
						href={resolve('/(app)/(dashboard)/sandboxes/[sandboxId]', {
							sandboxId: sandbox.id,
						})}
					>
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
</WidgetCell>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Machines online';
const RESOURCE = 'machines';
const EMPTY_NOTE = 'No machines added yet';
const ONLINE_LABEL = 'Online';
const OFFLINE_LABEL = 'Offline';
const DRAINING_LABEL = 'Draining';
const SANDBOXES_LABEL = 'Sandboxes running';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { machineFleet } from '#lib/features/home/lib/machine-fleet.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatCount } from '#lib/utils/format.ts';
import WidgetEmptyNote from '../widgets/widget-empty-note.svelte';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface MachinesOnlineWidgetProps {
	allowed: boolean;
}

let { allowed }: MachinesOnlineWidgetProps = $props();

const machines = createQuery(() => ({
	...allMachinesQueryOptions(),
	enabled: allowed,
}));
const fleet = $derived(machines.data ? machineFleet(machines.data) : null);
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={fleet !== null}
		available={allowed && !(machines.isError && !fleet)}
		caption={fleet ? `of ${formatCount(fleet.total)}` : null}
	>
		{fleet ? formatCount(fleet.online) : null}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.NOW}
	href={allowed ? resolvePath(Path.MACHINES) : undefined}
	hrefLabel="Open machines"
	{headline}
>
	<WidgetState
		query={machines}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.MACHINES}
	>
		{#if fleet && fleet.total === 0}
			<WidgetEmptyNote text={EMPTY_NOTE} class="mt-auto" />
		{:else if fleet}
			<dl class="mt-auto flex flex-col">
				<DetailItem label={ONLINE_LABEL} value={formatCount(fleet.online)} />
				<DetailItem label={OFFLINE_LABEL} value={formatCount(fleet.offline)} />
				<DetailItem
					label={DRAINING_LABEL}
					value={formatCount(fleet.draining)}
				/>
				<DetailItem
					label={SANDBOXES_LABEL}
					value={formatCount(fleet.runningSandboxes)}
				/>
			</dl>
		{/if}
	</WidgetState>
</WidgetCell>

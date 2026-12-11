<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Quota usage';
const RESOURCE = 'quota usage';
const IN_USE_SUFFIX = 'in use';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { organizationUsageQueryOptions } from '#lib/api/organizations/limits.ts';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Meter from '#lib/components/ui/meter.svelte';
import { WidgetWindow } from '#lib/features/home/lib/home-widgets.ts';
import {
	busiestMeter,
	quotaMeters,
} from '#lib/features/home/lib/quota-meters.ts';
import { formatSharePercent } from '#lib/features/home/lib/share.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetState from '../widgets/widget-state.svelte';

const usage = createQuery(() => organizationUsageQueryOptions());
const meters = $derived(usage.data ? quotaMeters(usage.data) : []);
const busiest = $derived(busiestMeter(meters));
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={usage.data !== undefined}
		available={!(usage.isError && !usage.data) &&
			!(usage.data && busiest === null)}
		caption={busiest ? `${busiest.label} ${IN_USE_SUFFIX}` : null}
	>
		{busiest ? formatSharePercent(busiest.percent) : null}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.NOW}
	href={resolvePath(Path.SETTINGS_LIMITS)}
	hrefLabel="Open limits"
	{headline}
>
	<WidgetState query={usage} resource={RESOURCE}>
		<ul class="mt-auto flex flex-col">
			{#each meters as meter (meter.id)}
				<li
					class="flex min-w-0 flex-col gap-1.5 border-border border-t py-2 text-sm"
				>
					<span class="flex min-w-0 items-baseline justify-between gap-3">
						<span class="text-(--text-muted)">{meter.label}</span>
						<span class="truncate text-(--text-primary) tabular-nums">
							{meter.valueText}
						</span>
					</span>
					<Meter
						variant="compact"
						label={`${meter.label} ${IN_USE_SUFFIX}`}
						value={meter.current}
						maximum={meter.maximum}
						valueText={meter.valueText}
					/>
				</li>
			{/each}
		</ul>
	</WidgetState>
</WidgetCell>

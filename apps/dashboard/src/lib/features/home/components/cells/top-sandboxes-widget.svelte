<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Top sandboxes';
const RESOURCE = 'top sandboxes';
const SHARE_CAPTION = 'of spend';
const EMPTY_TITLE = 'No spend yet';
const EMPTY_DESCRIPTION =
	'Sandboxes that cost the most this month show up here.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { topSandboxUsageQueryOptions } from '#lib/api/billing/usage.ts';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	TOP_SANDBOX_LIMIT,
	utcMonthStartIso,
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { formatSharePercent } from '#lib/features/home/lib/share.ts';
import {
	topSandboxesShare,
	topSandboxRows,
} from '#lib/features/home/lib/top-sandboxes.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import ShareBar from '../widgets/share-bar.svelte';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetListRow from '../widgets/widget-list-row.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface TopSandboxesWidgetProps {
	allowed: boolean;
}

let { allowed }: TopSandboxesWidgetProps = $props();

const monthStart = utcMonthStartIso(new Date());
const usage = createQuery(() => ({
	...topSandboxUsageQueryOptions({
		from: monthStart,
		limit: TOP_SANDBOX_LIMIT,
	}),
	enabled: allowed,
}));
const page = $derived(usage.data);
const rows = $derived(page ? topSandboxRows(page) : []);
const share = $derived(
	page && rows.length > 0 ? formatSharePercent(topSandboxesShare(page)) : null
);
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={page !== undefined}
		available={allowed &&
			!(usage.isError && !page) &&
			!(page && rows.length === 0)}
		caption={SHARE_CAPTION}
	>
		{share}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.THIS_MONTH}
	href={allowed ? resolvePath(Path.BILLING_USAGE) : undefined}
	hrefLabel="Open usage"
	{headline}
>
	<WidgetState
		query={usage}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.BILLING}
		empty={rows.length === 0}
		emptyTitle={EMPTY_TITLE}
		emptyDescription={EMPTY_DESCRIPTION}
	>
		<ul class="flex flex-col">
			{#each rows as row (row.id)}
				<WidgetListRow href={row.href}>
					<span class="truncate text-(--text-primary)">{row.name}</span>
					<span class="shrink-0 tabular-nums">
						<Money microUsd={row.totalMicroUsd} />
					</span>
					{#snippet below()}
						<ShareBar percent={row.sharePercent} />
					{/snippet}
				</WidgetListRow>
			{/each}
		</ul>
	</WidgetState>
</WidgetCell>

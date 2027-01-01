<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TileVisual } from '#lib/components/ui/avatar/icon-tile.svelte';

interface UsageRow {
	name: string;
	tile: TileVisual;
	secondary?: string;
	microUsd: string;
}
</script>

<script lang="ts">
import type { BillingProjectUsage } from '@snapflow/api-client';
import { ServiceKind } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import NameCell from '#lib/components/resource/table/name-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import { DELETED_SANDBOX_LABEL } from '#lib/features/billing/lib/usage/billing-usage.ts';
import {
	DELETED_ENVIRONMENT_LABEL,
	DELETED_SERVICE_LABEL,
} from '#lib/features/billing/lib/usage/project-usage.ts';
import {
	SERVICE_KIND_ICON,
	serviceTile,
	serviceTypeLabel,
} from '#lib/features/services/lib/service-kind.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import UsageShare from './usage-share.svelte';

let { usage }: { usage: BillingProjectUsage } = $props();
</script>

{#snippet usageRow({ name, tile, secondary, microUsd }: UsageRow)}
	<li class="flex min-h-11 min-w-0 items-center gap-4">
		<span class="min-w-0 flex-1">
			<NameCell {name} {tile} {secondary} />
		</span>
		<UsageShare {microUsd} totalMicroUsd={usage.totalMicroUsd} />
		<Money
			class="w-20 shrink-0 text-right text-(--text-primary) text-sm"
			{microUsd}
		/>
	</li>
{/snippet}

<div class="flex flex-col">
	<PanelSection>
		<KeyValueList framed={false}>
			<KeyValueRow label="Total">
				<Money microUsd={usage.totalMicroUsd} />
			</KeyValueRow>
		</KeyValueList>
	</PanelSection>
	{#each usage.environments as { environment, services, sandboxes, totalMicroUsd }, index (environment?.id ??
		index)}
		{#snippet environmentTotal()}
			<Money class="text-(--text-muted) text-sm" microUsd={totalMicroUsd} />
		{/snippet}
		<PanelSection
			title={environment?.name ?? DELETED_ENVIRONMENT_LABEL}
			action={environmentTotal}
		>
			<ul class="flex flex-col gap-1 text-sm">
				{#each services as { service, totalMicroUsd }, position (service?.id ??
					position)}
					{@render usageRow({
						name: service?.name ?? DELETED_SERVICE_LABEL,
						tile: service
							? serviceTile(service)
							: { icon: SERVICE_KIND_ICON[ServiceKind.Application] },
						secondary: service ? serviceTypeLabel(service) : undefined,
						microUsd: totalMicroUsd,
					})}
				{/each}
				{#each sandboxes as { sandbox, totalMicroUsd }, position (sandbox?.id ??
					position)}
					{@render usageRow({
						name: sandbox?.name ?? DELETED_SANDBOX_LABEL,
						tile: { icon: AppWindowTerminal },
						secondary: 'Sandbox',
						microUsd: totalMicroUsd,
					})}
				{/each}
			</ul>
		</PanelSection>
	{/each}
</div>

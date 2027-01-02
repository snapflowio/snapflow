<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CUSTOM_TIER_LABEL = 'Custom';
const CUSTOM_TIER_DESCRIPTION =
	'Limits above the highest tier, set by Snapflow after you request them.';
const REQUIREMENT_SEPARATOR = ' · ';
</script>

<script lang="ts">
import type { OrganizationQuotaTier } from '@snapflow/api-client';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import {
	tierLabel,
	tierLimitCells,
	tierRequirements,
} from '#lib/features/organizations/lib/quota-tiers.ts';
import { cn } from '#lib/utils/utils.ts';

interface OrganizationTierLadderProps {
	standing: OrganizationQuotaTier;
}

let { standing }: OrganizationTierLadderProps = $props();
</script>

<ModalHeader>Compare tiers</ModalHeader>
<ModalBody>
	<ol class="flex flex-col gap-3">
		{#each standing.tiers as tier (tier.tier)}
			{const current = $derived(tier.tier === standing.tier)}
			{const requirements = $derived(
				tierRequirements(tier, standing.trailingWindowDays)
			)}
			<li
				class={cn(
					'flex flex-col gap-4 surface-card p-5',
					current && 'surface-selected'
				)}
				aria-current={current ? 'step' : undefined}
			>
				<div class="flex flex-col gap-1">
					<div class="flex flex-wrap items-center gap-2">
						<span
							class={cn(
								'font-medium text-sm',
								current ? 'text-(--text-primary)' : 'text-(--text-body)'
							)}
						>
							{tierLabel(tier.tier)}
						</span>
						{#if current}
							<StatusLabel label="Current" shape="check" tone="success" />
						{:else if tier.tier < standing.tier}
							<StatusLabel label="Unlocked" shape="check" />
						{/if}
					</div>
					{#if requirements.length > 0}
						<p class="text-pretty text-(--text-muted) text-sm">
							{requirements.join(REQUIREMENT_SEPARATOR)}
						</p>
					{/if}
				</div>
				<dl class="grid grid-cols-2 gap-x-6 gap-y-3">
					{#each tierLimitCells(tier.limits) as cell (cell.label)}
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-(--text-muted) text-xs">{cell.label}</dt>
							<dd class="text-(--text-primary) text-sm tabular-nums">
								{cell.total}
							</dd>
							{#if cell.perWorkload}
								<dd class="text-(--text-subtle) text-xs tabular-nums">
									{cell.perWorkload}
								</dd>
							{/if}
						</div>
					{/each}
				</dl>
			</li>
		{/each}
		<li class="flex flex-col gap-1 surface-card p-5">
			<span class="font-medium text-(--text-body) text-sm"
				>{CUSTOM_TIER_LABEL}</span
			>
			<p class="text-pretty text-(--text-muted) text-sm">
				{CUSTOM_TIER_DESCRIPTION}
			</p>
		</li>
	</ol>
</ModalBody>
<ModalFooter cancelLabel="Close" />

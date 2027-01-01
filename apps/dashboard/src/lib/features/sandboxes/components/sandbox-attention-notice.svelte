<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { PlacementAlternative } from '@snapflow/api-client';
import type { ClassValue } from 'svelte/elements';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { CONTAINER_ISOLATION_LABEL } from '#lib/features/listings/lib/listing-format.ts';
import { locationLabel } from '#lib/features/locations/lib/location-format.ts';
import type { SandboxAttention } from '#lib/features/sandboxes/lib/sandbox-attention.ts';

interface SandboxAttentionNoticeProps {
	attention: SandboxAttention;
	onUseMachine?: (alternative: PlacementAlternative) => void;
	class?: ClassValue;
}

let {
	attention,
	onUseMachine,
	class: className,
}: SandboxAttentionNoticeProps = $props();

const alternatives = $derived(attention.alternatives ?? []);

function useLabel({
	containerIsolation,
	location,
}: PlacementAlternative): string {
	const label = `Use the machine in ${locationLabel(location)}`;
	return containerIsolation ? `${label}, ${CONTAINER_ISOLATION_LABEL}` : label;
}
</script>

{#snippet fix()}
	{#if attention.action}
		<Chip variant="secondary" href={attention.action.href}>
			{attention.action.label}
		</Chip>
	{/if}
{/snippet}

<div class={['flex flex-col gap-3', className]}>
	<Notice
		tone={attention.tone}
		title={attention.title}
		info={attention.info}
		action={attention.action ? fix : undefined}
	/>
	{#if alternatives.length > 0}
		<KeyValueList>
			{#each alternatives as alternative (alternative.machineId)}
				<KeyValueRow
					label={locationLabel(alternative.location)}
					align="end"
					action={onUseMachine ? useAction : undefined}
				>
					{#if alternative.containerIsolation}
						<span class="text-(--text-muted)">
							{CONTAINER_ISOLATION_LABEL}
							·
						</span>
					{/if}
					<Money microUsd={alternative.hourlyPriceMicroUsd} unit="/h" />
				</KeyValueRow>
				{#snippet useAction()}
					<Chip
						size="compact"
						aria-label={useLabel(alternative)}
						onclick={() => onUseMachine?.(alternative)}
					>
						Use
					</Chip>
				{/snippet}
			{/each}
		</KeyValueList>
	{/if}
</div>

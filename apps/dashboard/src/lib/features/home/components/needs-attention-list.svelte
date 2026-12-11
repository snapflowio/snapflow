<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	ATTENTION_SEVERITY_LABELS,
	ATTENTION_SEVERITY_ORDER,
	type AttentionItem,
	AttentionSeverity,
	type SetupProgress,
} from '#lib/features/home/lib/attention-item.ts';

const GROUP_SEPARATOR = '·';

interface NeedsAttentionListProps {
	items: readonly AttentionItem[];
	setup: SetupProgress;
}
</script>

<script lang="ts">
import AttentionRow from './attention-row.svelte';

let { items, setup }: NeedsAttentionListProps = $props();

const titleId = $props.id();
const groups = $derived(
	ATTENTION_SEVERITY_ORDER.map((severity) => ({
		severity,
		items: items.filter((item) => item.severity === severity),
	})).filter((group) => group.items.length > 0)
);
</script>

{#if groups.length > 0}
	<section aria-labelledby={titleId} class="flex flex-col gap-3">
		<h2 id={titleId} class="heading-xxs flex items-baseline gap-2">
			Needs attention
			<span class="font-normal text-(--text-muted) text-sm tabular-nums">
				{items.length}
			</span>
		</h2>
		<div
			class="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border"
		>
			{#each groups as group (group.severity)}
				{const labelId = $derived(`${titleId}-${group.severity}`)}
				<div class="flex flex-col">
					<p
						id={labelId}
						class="bg-surface-3 px-6 py-2 text-(--text-muted) text-xs"
					>
						{ATTENTION_SEVERITY_LABELS[group.severity]}
						{#if group.severity === AttentionSeverity.Setup}
							<span aria-hidden="true">{GROUP_SEPARATOR}</span>
							<span class="tabular-nums"
								>{setup.done}
								of {setup.total} done</span
							>
						{/if}
					</p>
					<ul
						aria-labelledby={labelId}
						class="flex flex-col divide-y divide-border"
					>
						{#each group.items as item (item.id)}
							<AttentionRow {item} />
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	</section>
{/if}

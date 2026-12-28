<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TaxReturnFacts } from '@snapflow/api-client';
import type { Snippet } from 'svelte';

const CHANGED_PREFIX = 'Was';
const NOTHING_BEFORE = 'nothing';
const NUMBER_CHANGED = 'The full number changed';

interface TaxReturnFactsSectionProps {
	title: string;
	facts: TaxReturnFacts;
	previous?: TaxReturnFacts | null;
	taxpayerIdChanged?: boolean;
	children?: Snippet;
}
</script>

<script lang="ts">
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import { taxReturnFactRows } from '#lib/features/admin/lib/lists/tax-year-list.ts';

let {
	title,
	facts,
	previous = null,
	taxpayerIdChanged = false,
	children,
}: TaxReturnFactsSectionProps = $props();

const rows = $derived(taxReturnFactRows(facts, previous, taxpayerIdChanged));
</script>

<ModalReviewSection {title}>
	{#each rows as row (row.key)}
		{#if row.changed || row.value !== null || row.empty !== undefined}
			<KeyValueRow label={row.label} empty={row.empty}>
				<span class="flex min-w-0 flex-col gap-y-0.5">
					<span
						class={[
							'wrap-break-word',
							row.mono && 'font-mono text-xs',
							row.changed && 'font-medium',
						]}
					>
						{row.value ?? row.empty}
					</span>
					{#if row.changed}
						<span class="wrap-break-word text-(--text-subtle) text-xs">
							{row.value === row.before
								? NUMBER_CHANGED
								: `${CHANGED_PREFIX} ${row.before ?? row.empty ?? NOTHING_BEFORE}`}
						</span>
					{/if}
				</span>
			</KeyValueRow>
		{/if}
	{/each}
	{@render children?.()}
</ModalReviewSection>

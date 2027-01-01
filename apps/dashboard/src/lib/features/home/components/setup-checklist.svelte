<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SetupChecklistCard from '#lib/components/detail/setup-checklist-card.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import type { SetupStep } from '#lib/features/home/lib/setup-attention.ts';
import ListChecks from '~icons/keyline-icons/list-checks-two-tone';

let { steps }: { steps: readonly SetupStep[] } = $props();

const current = $derived(steps.find((step) => !step.done) ?? null);
const done = $derived(steps.filter((step) => step.done).length);
</script>

{#if current}
	<SetupChecklistCard
		icon={ListChecks}
		title="Finish setting up"
		summary={`${done} of ${steps.length} done. Up next: ${current.description ?? current.title}`}
		{steps}
		{current}
	>
		{#snippet actions()}
			{#if current.action}
				<Chip variant="primary" href={current.action.href}>
					{current.action.label}
				</Chip>
			{/if}
		{/snippet}
	</SetupChecklistCard>
{/if}

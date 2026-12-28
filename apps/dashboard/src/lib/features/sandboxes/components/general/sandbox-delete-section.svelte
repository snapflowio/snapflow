<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import Trash from '#lib/components/icons/trash.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { getSandboxDetailActions } from '#lib/features/sandboxes/state/sandbox-detail-actions.svelte.ts';

const detail = getSandboxDetail();
const actions = getSandboxDetailActions();
</script>

{#snippet deleteButton(label: string, onclick: () => void)}
	<Chip
		variant="destructive-secondary"
		leftIcon={Trash}
		disabled={actions.deleteBlockedReason !== null}
		disabledReason={actions.deleteBlockedReason ?? undefined}
		{onclick}
	>
		{label}
	</Chip>
{/snippet}

{#if detail.canDelete}
	<SectionCard id="delete">
		<SettingsRow
			label="Delete sandbox"
			description="Deletes the sandbox and its disk."
		>
			{@render deleteButton(
				'Delete sandbox',
				() => void actions.confirmDelete()
			)}
		</SettingsRow>
		{#if detail.liveForkCount > 0}
			<SettingsRow
				label="Delete sandbox and forks"
				description="Deletes the sandbox and every fork made from it."
			>
				{@render deleteButton('Delete with forks', () => {
					void actions.recovery.recursiveDelete.open();
				})}
			</SettingsRow>
		{/if}
	</SectionCard>
{/if}

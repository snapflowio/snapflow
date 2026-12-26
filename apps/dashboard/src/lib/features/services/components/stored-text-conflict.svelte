<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { watch } from 'runed';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import type { StoredText } from '#lib/features/services/state/stored-text.svelte.ts';

let { text }: { text: StoredText } = $props();

watch(
	() => text.conflict,
	(conflict, hadConflict) => {
		if (hadConflict && !conflict) void recoverFocus();
	}
);
</script>

{#if text.conflict}
	<Notice
		tone="warning"
		title="Somebody else changed this text after you opened it."
		description="Your version is not saved. Copy what you need, then load the stored text."
	>
		{#snippet action()}
			<Chip
				variant="secondary"
				size="compact"
				loading={text.loading}
				onclick={text.load}
			>
				Load the stored text
			</Chip>
		{/snippet}
	</Notice>
{/if}

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import type { ToastInput } from '#lib/components/ui/toast/toast-model.ts';

interface ModalFailureNoticeProps {
	failure: ToastInput;
}

let { failure }: ModalFailureNoticeProps = $props();
</script>

<Notice tone="error" title={failure.message} description={failure.description}>
	{#snippet action()}
		{#if failure.action && 'to' in failure.action}
			<Chip size="compact" variant="secondary" href={failure.action.to}>
				{failure.action.label}
			</Chip>
		{:else if failure.action}
			<Chip size="compact" variant="secondary" onclick={failure.action.onClick}>
				{failure.action.label}
			</Chip>
		{/if}
	{/snippet}
</Notice>

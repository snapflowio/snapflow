<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ClassValue } from 'svelte/elements';

interface RefreshNoticeProps {
	message?: string;
	retrying?: boolean;
	onRetry?: () => unknown;
	class?: ClassValue;
}

const REFRESH_FAILED_MESSAGE =
	'Could not refresh. What you see may be out of date.';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import { cn } from '#lib/utils/utils.ts';
import TriangleAlert from '~icons/keyline-icons/triangle-alert-two-tone';

let {
	message = REFRESH_FAILED_MESSAGE,
	retrying = false,
	onRetry,
	class: className,
}: RefreshNoticeProps = $props();
</script>

<div
	role="status"
	data-settings-row=""
	class={cn('flex shrink-0 items-center gap-2 text-sm', className)}
>
	<TriangleAlert aria-hidden="true" class="size-4 shrink-0 text-(--warning)" />
	<p class="min-w-0 flex-1 text-pretty text-(--text-muted)">{message}</p>
	{#if onRetry}
		<Chip
			variant="secondary"
			size="compact"
			loading={retrying}
			onclick={() => void onRetry()}
		>
			Try again
		</Chip>
	{/if}
</div>

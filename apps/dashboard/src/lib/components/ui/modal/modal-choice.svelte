<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import { cn } from '#lib/utils/utils.ts';
import Check from '~icons/keyline-icons/check-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';

interface ModalChoiceProps {
	icon: IconComponent;
	title: string;
	meta: string;
	onSelect: () => void;
	selected?: boolean;
	disabled?: boolean;
	disabledReason?: string | null;
}

let {
	icon: Icon,
	title,
	meta,
	onSelect,
	selected = false,
	disabled = false,
	disabledReason = null,
}: ModalChoiceProps = $props();

const inactive = $derived(disabled || disabledReason !== null);
</script>

<button
	type="button"
	onclick={onSelect}
	disabled={inactive}
	aria-current={selected || undefined}
	class={cn(
		'flex w-full items-center gap-3 rounded-xl surface-card px-4 py-3 text-left outline-none focus-visible:focus-ring',
		inactive ? 'cursor-not-allowed' : 'cursor-pointer surface-interactive',
		selected && 'surface-selected'
	)}
>
	<Icon
		class={cn('size-4 shrink-0 text-(--text-icon)', inactive && 'opacity-50')}
	/>
	<span class="flex min-w-0 flex-1 flex-col">
		<span
			class={cn(
				'truncate font-medium text-(--text-primary) text-sm',
				inactive && 'opacity-50'
			)}
			>{title}</span
		>
		<span class="text-pretty text-(--text-muted) text-sm"
			>{(inactive && disabledReason) || meta}</span
		>
	</span>
	{#if selected}
		<Check class="size-4 shrink-0 text-(--accent)" />
	{:else if !inactive}
		<ChevronRight class="size-4 shrink-0 text-(--text-subtle)" />
	{/if}
</button>

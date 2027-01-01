<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import type { ChipIcon } from './chip-selection.ts';

export interface ChipRadioCard<TValue extends string = string> {
	value: TValue;
	title: string;
	meta?: string;
	icon?: ChipIcon;
	disabled?: boolean;
	disabledReason?: string;
}

export interface ChipRadioCardsProps<TValue extends string = string> {
	options: readonly ChipRadioCard<TValue>[];
	value?: TValue;
	onValueChange?: (value: TValue) => void;
	label: string;
	name?: string;
	disabled?: boolean;
	trailing?: Snippet<[ChipRadioCard<TValue>]>;
	class?: ClassValue;
}
</script>

<script lang="ts" generics="TValue extends string = string">
import { RadioGroup } from 'bits-ui';
import { cn } from '#lib/utils/utils.ts';

let {
	options,
	value = $bindable(),
	onValueChange,
	label,
	name,
	disabled = false,
	trailing,
	class: className,
}: ChipRadioCardsProps<TValue> = $props();

function select(next: string): void {
	const option = options.find((item) => item.value === next);
	if (!option) return;
	value = option.value;
	onValueChange?.(option.value);
}
</script>

{#snippet card(option: ChipRadioCard<TValue>)}
	<RadioGroup.Item
		value={option.value}
		disabled={option.disabled || Boolean(option.disabledReason)}
		class="group surface-card surface-interactive flex w-full cursor-pointer items-start gap-3 rounded-xl px-3.5 py-3 text-left outline-none focus-visible:focus-ring data-disabled:cursor-not-allowed data-[state=checked]:surface-selected"
	>
		{#snippet children({ checked })}
			<span
				aria-hidden="true"
				class={cn(
					'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors group-data-disabled:opacity-50',
					checked
						? 'border-(--accent-fill) bg-(--accent-fill) shadow-button-accent'
						: 'border-border-control bg-well shadow-(--shadow-field)'
				)}
			>
				{#if checked}
					<span
						class="size-1.5 rounded-full bg-(--text-on-accent) forced-colors:bg-[Highlight]"
					></span>
				{/if}
			</span>
			{#if option.icon}
				<option.icon
					class="mt-0.5 size-4 shrink-0 text-(--text-icon) group-data-disabled:opacity-50"
				/>
			{/if}
			<span class="flex min-w-0 flex-1 flex-col">
				<span
					class="truncate font-medium text-(--text-primary) text-sm group-data-disabled:opacity-50"
				>
					{option.title}
				</span>
				{#if option.disabledReason ?? option.meta}
					<span class="text-pretty text-(--text-muted) text-sm">
						{option.disabledReason ?? option.meta}
					</span>
				{/if}
			</span>
			{@render trailing?.(option)}
		{/snippet}
	</RadioGroup.Item>
{/snippet}

<RadioGroup.Root
	aria-label={label}
	{name}
	{disabled}
	value={value ?? ''}
	onValueChange={select}
	class={cn(
		'grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-2.5',
		className
	)}
>
	{#each options as option (option.value)}
		{@render card(option)}
	{/each}
</RadioGroup.Root>

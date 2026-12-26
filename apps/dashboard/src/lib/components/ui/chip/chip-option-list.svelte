<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipOption } from './chip-selection.ts';

interface ChipOptionListProps<T extends string = string> {
	options: readonly ChipOption<T>[];
	selectedValues: readonly T[];
	onSelect: (option: ChipOption<T>, event: Event) => void;
	multiple?: boolean;
	allLabel?: string;
	onSelectAll?: (event: Event) => void;
	search?: string;
}
</script>

<script lang="ts" generics="T extends string = string">
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import { SEARCH_RESULT_PROPS } from '#lib/components/ui/dropdown-menu/dropdown-menu-search-input.svelte';
import { filterOptions } from './chip-selection.ts';

let {
	options,
	selectedValues,
	onSelect,
	multiple = false,
	allLabel,
	onSelectAll,
	search = '',
}: ChipOptionListProps<T> = $props();

const visibleOptions = $derived(filterOptions(options, search));
</script>

{#if allLabel !== undefined}
	<DropdownMenuItem
		checked={selectedValues.length === 0}
		{multiple}
		onSelect={onSelectAll}
	>
		<span>{allLabel}</span>
	</DropdownMenuItem>
{/if}

{#each visibleOptions as option (option.value)}
	<DropdownMenuItem
		disabled={option.disabled}
		disabledReason={option.disabledReason}
		checked={selectedValues.includes(option.value)}
		{multiple}
		shortcut={option.shortcut}
		class={option.description ? 'h-auto py-1' : undefined}
		onSelect={(event: Event) => onSelect(option, event)}
		{...SEARCH_RESULT_PROPS}
	>
		{#if option.icon}
			<option.icon />
		{/if}
		{#if option.description}
			<span class="flex min-w-0 flex-col">
				<span class="truncate">{option.label}</span>
				<span class="truncate text-(--text-subtle) text-xs">
					{option.description}
				</span>
			</span>
		{:else}
			<span>{option.label}</span>
		{/if}
	</DropdownMenuItem>
{:else}
	<div class="px-2 py-4 text-center text-(--text-subtle) text-[13px]">
		{search.trim() ? `No results for “${search.trim()}”` : 'No results'}
	</div>
{/each}

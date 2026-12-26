<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { FieldContent } from './field-content.svelte';
import type { SearchSelect } from './search-select.svelte.ts';

interface SearchSelectPages {
	readonly isPending: boolean;
	readonly isFetching: boolean;
	readonly isFetchingNextPage: boolean;
	readonly isFetchNextPageError: boolean;
	readonly isLoadingError: boolean;
	readonly hasNextPage: boolean;
	readonly error: { readonly message: string } | null;
	fetchNextPage: () => unknown;
	refetch: () => unknown;
}

const RETRY_LABEL = 'Try again';

interface SearchSelectFieldProps {
	label: FieldContent;
	hint?: FieldContent;
	placeholder: string;
	searchPlaceholder: string;
	disabled?: boolean;
	select: SearchSelect;
	query: SearchSelectPages;
	options: readonly ChipOption[];
	valueLabel?: string;
}
</script>

<script lang="ts">
import LoadMoreSentinel from '#lib/components/resource/load-more-sentinel.svelte';
import ChipOptionList from '#lib/components/ui/chip/chip-option-list.svelte';
import ChipTrigger from '#lib/components/ui/chip/chip-trigger.svelte';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuSearchContent from '#lib/components/ui/dropdown-menu/dropdown-menu-search-content.svelte';
import { SEARCH_RESULT_PROPS } from '#lib/components/ui/dropdown-menu/dropdown-menu-search-input.svelte';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import Spinner from '#lib/components/ui/spinner.svelte';
import FieldFrame from './field-frame.svelte';
import { useFieldContext } from './form-context.ts';

let {
	label,
	hint,
	placeholder,
	searchPlaceholder,
	disabled,
	select,
	query,
	options,
	valueLabel,
}: SearchSelectFieldProps = $props();

const field = useFieldContext<string>();
const inputId = $props.id();

function retry(): void {
	if (query.isFetchNextPageError) void query.fetchNextPage();
	else void query.refetch();
}
</script>

<FieldFrame id={inputId} {label} {hint} errors={field.state.meta.errors}>
	{#snippet control({ invalid, describedBy, labelId })}
		<DropdownMenu bind:open={() => select.open, select.setOpen}>
			<DropdownMenuTrigger id={inputId} {disabled}>
				{#snippet child({ props })}
					<ChipTrigger
						{...props}
						fullWidth
						label={(field.state.value && valueLabel) ||
							field.state.value ||
							placeholder}
						muted={!field.state.value}
						{disabled}
						labelledBy={labelId}
						aria-haspopup="dialog"
						aria-describedby={describedBy}
						aria-invalid={invalid || undefined}
						onblur={field.handleBlur}
					/>
				{/snippet}
			</DropdownMenuTrigger>
			<DropdownMenuSearchContent
				label={searchPlaceholder}
				bind:search={select.search}
				align="start"
				class="w-(--bits-dropdown-menu-anchor-width) max-w-none"
			>
				{#if query.isPending}
					<div class="flex justify-center py-4"><Spinner /></div>
				{:else}
					{#if query.error}
						<p
							role="alert"
							class="px-2 pt-4 pb-2 text-(--text-error) text-[13px]"
						>
							{query.error.message}
						</p>
					{/if}
					<div role="menu" aria-label={searchPlaceholder}>
						{#if !query.isLoadingError}
							<ChipOptionList
								{options}
								selectedValues={[field.state.value]}
								onSelect={({ value }) => field.handleChange(value)}
							/>
							{#if query.hasNextPage && !query.error}
								<LoadMoreSentinel
									loading={query.isFetchingNextPage}
									loadedCount={options.length}
									onLoadMore={() => void query.fetchNextPage()}
								/>
							{/if}
						{/if}
						{#if query.error}
							<DropdownMenuItem
								closeOnSelect={false}
								disabled={query.isFetching}
								onSelect={retry}
								{...SEARCH_RESULT_PROPS}
							>
								{RETRY_LABEL}
							</DropdownMenuItem>
						{/if}
					</div>
				{/if}
			</DropdownMenuSearchContent>
		</DropdownMenu>
	{/snippet}
</FieldFrame>

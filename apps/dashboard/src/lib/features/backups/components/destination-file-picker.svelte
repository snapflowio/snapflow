<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const META_SEPARATOR = ' · ';
const FILE_LABEL = 'Backup file';
</script>

<script lang="ts">
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { Debounced, watch } from 'runed';
import { destinationFilesQueryOptions } from '#lib/api/destinations.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import FieldError from '#lib/components/form/field-error.svelte';
import {
	FIELD_HINT_CLASS,
	fieldClass,
} from '#lib/components/form/field-layout.ts';
import { useFieldContext } from '#lib/components/form/form-context.ts';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import Label from '#lib/components/ui/label.svelte';
import { SEARCH_DEBOUNCE_MILLISECONDS } from '#lib/routing/search-params.svelte.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

let { destinationId }: { destinationId: string } = $props();

const field = useFieldContext<string>();
const inputId = $props.id();
const errorId = `${inputId}-error`;
const hintId = `${inputId}-hint`;
let search = $state('');
const debouncedSearch = new Debounced(
	() => search.trim(),
	SEARCH_DEBOUNCE_MILLISECONDS
);
const query = createQuery(() => ({
	...destinationFilesQueryOptions(destinationId, debouncedSearch.current),
	placeholderData: keepPreviousData,
}));

watch(
	() => (query.isPlaceholderData ? undefined : query.data),
	(found) => {
		if (!(found && debouncedSearch.current)) return;
		announcer.announce(`${pluralize(found.files.length, 'file')} found`);
	}
);

const wrapperClass = fieldClass();
</script>

<div class={wrapperClass}>
	<Label for={inputId}>{FILE_LABEL}</Label>
	<ChipInput
		id={inputId}
		type="search"
		class="font-mono"
		placeholder="production/shop-db/backup"
		autocomplete="off"
		aria-describedby={hintId}
		bind:value={search}
	/>
	<p id={hintId} class={FIELD_HINT_CLASS}>
		Type a folder and the start of a file name. Everything up to the last slash
		is the folder.
	</p>
	<QueryView
		{query}
		errorMessage={query.error?.message ?? "Couldn't load the files"}
		loadingMessage="Loading files"
		variant="inline"
	>
		{#snippet children({ files })}
			<div
				role="radiogroup"
				aria-label={FILE_LABEL}
				aria-describedby={errorId}
				class="flex max-h-56 flex-col overflow-y-auto surface-card rounded-xl p-1.5"
			>
				{#each files as file (file.key)}
					<label
						class="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors duration-(--motion-quick) hover-hover:bg-surface-hover has-focus-visible:focus-ring-inset has-checked:surface-selected"
					>
						<input
							type="radio"
							class="accent-(--accent-fill)"
							name={field.name}
							value={file.key}
							checked={field.state.value === file.key}
							onchange={() => field.handleChange(file.key)}
						>
						<span class="flex min-w-0 flex-col">
							<span class="break-all font-mono text-(--text-primary) text-xs">
								{file.key}
							</span>
							<span class="text-(--text-muted) text-xs tabular-nums">
								{formatBytes(file.sizeBytes)}{META_SEPARATOR}<time
									datetime={file.modifiedAt}
									>{formatRelativeTime(
										file.modifiedAt,
										new Date(minuteClock.now)
									)}</time
								>
							</span>
						</span>
					</label>
				{:else}
					<p class="px-3 py-2 text-(--text-muted) text-sm">
						No backup files here.
					</p>
				{/each}
			</div>
		{/snippet}
	</QueryView>
	<FieldError id={errorId} errors={field.state.meta.errors} />
</div>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import { watch } from 'runed';
import { tick } from 'svelte';
import Trash from '#lib/components/icons/trash.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import type { FieldContent } from './field-content.svelte';
import FieldContentView from './field-content.svelte';
import FieldError from './field-error.svelte';
import { firstFieldError } from './field-errors.ts';
import {
	FIELD_HINT_CLASS,
	fieldClass,
	fieldLabelClass,
} from './field-layout.ts';
import { useFieldContext } from './form-context.ts';
import {
	emptyRow,
	filledRows,
	type KeyValueEntry,
	type KeyValueRow,
	type KeyValueRowProperty,
	parseEnvRows,
	parseRows,
	sameFilledRows,
} from './key-value-rows.ts';

interface KeyValueFieldProps {
	allowEnvFileImport?: boolean;
	concealValues?: boolean;
	disabled?: boolean;
	hint?: FieldContent;
	keyPlaceholder?: string;
	label: string;
	valuePlaceholder?: string;
}

let {
	allowEnvFileImport = false,
	concealValues = false,
	disabled = false,
	hint,
	keyPlaceholder = 'KEY',
	label,
	valuePlaceholder = 'value',
}: KeyValueFieldProps = $props();

const field = useFieldContext<KeyValueEntry[]>();
const idPrefix = $props.id();
const errorId = `${idPrefix}-error`;
const labelId = `${idPrefix}-label`;
let fileInput: HTMLInputElement | null = $state(null);
let nextId = 0;
let fileError = $state<string | null>(null);
const createId = () => `${idPrefix}-${nextId++}`;

function initialRows(entries: readonly KeyValueEntry[]): KeyValueRow[] {
	return entries.length > 0
		? entries.map(({ key, value }) => ({ id: createId(), key, value }))
		: [emptyRow(createId)];
}

let rows = $state.raw<KeyValueRow[]>(initialRows(field.state.value));
watch(
	() => field.state.value,
	(entries) => {
		if (!sameFilledRows(rows, entries)) rows = initialRows(entries);
	}
);
const hasError = $derived(Boolean(firstFieldError(field.state.meta.errors)));

function commit(nextRows: KeyValueRow[]) {
	rows = nextRows;
	field.handleChange(nextRows.map(({ key, value }) => ({ key, value })));
}

function updateRow(
	rowId: string,
	property: KeyValueRowProperty,
	value: string
) {
	commit(
		rows.map((row) => (row.id === rowId ? { ...row, [property]: value } : row))
	);
}

function keyInputId(rowId: string): string {
	return `${rowId}-key`;
}

function focusRow(row: KeyValueRow | undefined): void {
	if (!row) return;
	void tick().then(() => document.getElementById(keyInputId(row.id))?.focus());
}

function addRow(): void {
	const row = emptyRow(createId);
	commit([...rows, row]);
	focusRow(row);
}

function removeRow(rowId: string, index: number): void {
	const remaining = rows.filter((row) => row.id !== rowId);
	const next = remaining.length > 0 ? remaining : [emptyRow(createId)];
	commit(next);
	focusRow(next[index] ?? next.at(-1));
}

function pasteRows(event: ClipboardEvent, rowId: string) {
	const text = event.clipboardData?.getData('text') ?? '';
	if (!text.includes('\n')) return;
	const pastedRows = filledRows(
		allowEnvFileImport
			? parseEnvRows(text, createId)
			: parseRows(text, createId)
	);
	if (pastedRows.length === 0) return;
	event.preventDefault();
	const rowIndex = rows.findIndex((row) => row.id === rowId);
	commit(rows.toSpliced(rowIndex, 1, ...pastedRows));
}

async function importEnvFile(input: HTMLInputElement) {
	const file = input.files?.[0];
	input.value = '';
	if (!file) return;

	try {
		const importedRows = parseEnvRows(await file.text(), createId);
		if (importedRows.length === 0) {
			fileError = 'The selected file does not contain any variables.';
			return;
		}
		fileError = null;
		commit([...filledRows(rows), ...importedRows]);
	} catch {
		fileError = 'The selected environment file could not be read.';
	}
}

const wrapperClass = fieldClass();
</script>

<fieldset aria-labelledby={labelId} class={['min-w-0', wrapperClass]}>
	<div class="flex items-center justify-between gap-3">
		<span
			id={labelId}
			class={['font-medium text-sm leading-none', fieldLabelClass(hasError)]}
			>{label}</span
		>
		<Chip
			variant="secondary"
			size="compact"
			leftIcon={Plus}
			{disabled}
			onclick={addRow}
		>
			Add
		</Chip>
	</div>
	<div class="flex flex-col gap-1.5">
		{#each rows as row, index (row.id)}
			<div class="grid grid-cols-[1fr_1fr_auto] items-center gap-1.5">
				<ChipInput
					id={keyInputId(row.id)}
					aria-label={`${label} key ${index + 1}`}
					aria-invalid={hasError || undefined}
					aria-describedby={hasError ? errorId : undefined}
					placeholder={keyPlaceholder}
					{disabled}
					bind:value={() => row.key, (value) => updateRow(row.id, 'key', value)}
					onblur={field.handleBlur}
					onpaste={(event) => pasteRows(event, row.id)}
				/>
				<ChipInput
					aria-label={`${label} value ${index + 1}`}
					aria-invalid={hasError || undefined}
					aria-describedby={hasError ? errorId : undefined}
					placeholder={valuePlaceholder}
					concealable={concealValues}
					valueName={`${label} value ${index + 1}`}
					autocomplete={concealValues ? 'off' : undefined}
					{disabled}
					bind:value={
						() => row.value,
						(value) => updateRow(row.id, 'value', value)
					}
					onblur={field.handleBlur}
				/>
				<IconButton
					variant="quiet"
					size="md"
					label={`Remove ${label.toLowerCase()} row ${index + 1}`}
					{disabled}
					onclick={() => removeRow(row.id, index)}
				>
					<Trash class="size-3.5" />
				</IconButton>
			</div>
		{/each}
	</div>
	<p class={FIELD_HINT_CLASS}>
		{#if hint}
			<FieldContentView content={hint} />
		{:else if allowEnvFileImport}
			<button
				type="button"
				class="cursor-pointer text-link outline-none focus-visible:focus-ring"
				onclick={() => fileInput?.click()}
			>
				Import a .env file
			</button>
			or paste .env contents into a key field.
			<input
				bind:this={fileInput}
				type="file"
				accept=".env,text/plain"
				class="sr-only"
				tabindex="-1"
				aria-hidden="true"
				onchange={(event) => void importEnvFile(event.currentTarget)}
			>
		{:else}
			Paste multiple KEY=value lines into a key field to add them at once.
		{/if}
	</p>
	{#if fileError}
		<p role="alert" class="font-medium text-(--text-error) text-sm">
			{fileError}
		</p>
	{/if}
	<FieldError id={errorId} errors={field.state.meta.errors} />
</fieldset>

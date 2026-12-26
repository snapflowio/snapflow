<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EnvEditorHeight, EnvEditorState } from './env-editor.svelte.ts';

interface EnvTableProps {
	editor: EnvEditorState;
	ariaLabel: string;
	height: EnvEditorHeight;
}

const ROWS_HEIGHT_CLASS: Record<EnvEditorHeight, string> = {
	fill: 'flex-1',
	content: 'max-h-72',
};

const LINE_BREAK = '\n';
const MULTILINE_ROWS = 3;
const MASKED_CLASS = '[-webkit-text-security:disc]';
const ROW_CLASS =
	'grid grid-cols-[minmax(0,1fr)_2rem] items-start gap-2 @md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2rem]';
const VALUE_CLASS =
	'col-start-1 row-start-2 font-mono @md:col-start-2 @md:row-start-1';
const HEADER_CLASS = 'border-border border-b px-3 py-2.5';
const INVALID_KEY_MESSAGE =
	"Use letters, numbers and underscores, and don't start with a number.";
const DUPLICATE_KEY_MESSAGE = 'Set more than once. The last one is used.';
const MISSING_KEY_MESSAGE = 'Enter a name to keep this value.';
const UNSUPPORTED_VALUE_MESSAGE =
	'This value mixes every kind of quote. Edit it in the text view.';
</script>

<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import { ENV_NAME_PATTERN } from '@snapflow/schemas/service/fields/env-file.field';
import {
	appendEnvEntry,
	appendEnvText,
	removeEnvEntry,
	renameEnvKey,
	setEnvValue,
} from '@snapflow/schemas/service/utils/env-document.util';
import {
	type EnvFileEntry,
	parseEnvFileEntries,
} from '@snapflow/schemas/service/utils/env-file.util';
import type { Attachment } from 'svelte/attachments';
import { FIELD_ERROR_CLASS } from '#lib/components/form/field-layout.ts';
import Trash from '#lib/components/icons/trash.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';

type EntryField = 'name' | 'value';
type ValueElement = HTMLInputElement | HTMLTextAreaElement;

interface EntryError {
	index: number;
	field: EntryField;
	message: string;
}

let { editor, ariaLabel, height }: EnvTableProps = $props();

const entries = $derived(parseEnvFileEntries(editor.value));
const lastIndexByKey = $derived(
	new Map(entries.map(({ key }, index) => [key, index]))
);
const locked = $derived(editor.readOnly || editor.pending);
const masked = $derived(!editor.editable);

const draftErrorId = $props.id();
let failure = $state.raw<EntryError | null>(null);
let draftKey = $state('');
let draftValue = $state('');
let draftError = $state.raw<Omit<EntryError, 'index'> | null>(null);
let draftKeyInput = $state<HTMLInputElement | null>(null);

function insertInDraft(text: string): void {
	draftValue += text;
	if (draftKey.trim() === '') draftKeyInput?.focus();
}

const receiveReferences: Attachment = () => {
	editor.insertInTable = insertInDraft;
	return () => {
		editor.insertInTable = null;
	};
};

function apply(index: number, next: string | null): void {
	if (next === null) {
		failure = { index, field: 'value', message: UNSUPPORTED_VALUE_MESSAGE };
		return;
	}
	failure = null;
	editor.value = next;
}

function changeValue(index: number, value: string): void {
	const entry = entries[index];
	if (entry) apply(index, setEnvValue(editor.value, entry, value));
}

function rename(index: number, entry: EnvFileEntry, key: string): void {
	const name = key.trim();
	if (name === entry.key) {
		failure = null;
	} else if (ENV_NAME_PATTERN.test(name)) {
		apply(index, renameEnvKey(editor.value, entry, name));
	} else {
		failure = { index, field: 'name', message: INVALID_KEY_MESSAGE };
	}
}

function remove(entry: EnvFileEntry): void {
	failure = null;
	editor.value = removeEnvEntry(editor.value, entry);
	editor.insertInTable = insertInDraft;
	draftKeyInput?.focus();
}

function targetValue(index: number, element: ValueElement): void {
	editor.insertInTable = (text) => {
		const value = entries[index]?.value ?? '';
		const start = element.selectionStart ?? value.length;
		const end = element.selectionEnd ?? start;
		changeValue(index, `${value.slice(0, start)}${text}${value.slice(end)}`);
		element.focus();
	};
}

function commitDraft(key: string): boolean {
	if (!ENV_NAME_PATTERN.test(key)) {
		draftError = { field: 'name', message: INVALID_KEY_MESSAGE };
		return false;
	}
	const next = appendEnvEntry(editor.value, key, draftValue);
	if (next === null) {
		draftError = { field: 'value', message: UNSUPPORTED_VALUE_MESSAGE };
		return false;
	}
	editor.value = next;
	draftKey = '';
	draftValue = '';
	draftError = null;
	return true;
}

function addDraft(): void {
	if (commitDraft(draftKey.trim())) draftKeyInput?.focus();
}

function appendToValue(key: string, text: string): void {
	const index = lastIndexByKey.get(key);
	if (index === undefined) return;
	changeValue(index, `${entries[index]?.value ?? ''}${text}`);
}

function leaveDraft(
	event: FocusEvent & { currentTarget: HTMLDivElement }
): void {
	const key = draftKey.trim();
	const { currentTarget, relatedTarget } = event;
	if (relatedTarget instanceof Node && currentTarget.contains(relatedTarget)) {
		return;
	}
	if (key === '') {
		draftError =
			draftValue === ''
				? null
				: { field: 'name', message: MISSING_KEY_MESSAGE };
		return;
	}
	if (commitDraft(key)) {
		editor.insertInTable = (text) => appendToValue(key, text);
	}
}

function addOnEnter(event: KeyboardEvent): void {
	if (event.key !== 'Enter') return;
	event.preventDefault();
	addDraft();
}

function pasteLines(event: ClipboardEvent): void {
	const text = event.clipboardData?.getData('text') ?? '';
	if (!text.includes(LINE_BREAK)) return;
	event.preventDefault();
	draftError = null;
	editor.value = appendEnvText(editor.value, text);
}

function rowMessage(
	failed: EntryError | null,
	index: number,
	key: string
): string | null {
	if (failed) return failed.message;
	return lastIndexByKey.get(key) === index ? null : DUPLICATE_KEY_MESSAGE;
}
</script>

<fieldset
	aria-label={ariaLabel}
	{@attach receiveReferences}
	class="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface-3"
>
	<div class={[ROW_CLASS, HEADER_CLASS]}>
		<span class="font-medium text-(--text-muted) text-xs">Name</span>
		<span class="hidden font-medium text-(--text-muted) text-xs @md:inline">
			Value
		</span>
	</div>
	<div
		class={[
			'flex min-h-0 flex-col gap-2 overflow-y-auto p-3',
			ROWS_HEIGHT_CLASS[height],
		]}
	>
		{#each entries as entry, index (index)}
			{const failed = $derived(failure?.index === index ? failure : null)}
			{const message = $derived(rowMessage(failed, index, entry.key))}
			{const messageId = `${draftErrorId}-${index}`}
			{const describedBy = $derived(message ? messageId : undefined)}
			<div class={ROW_CLASS}>
				<ChipInput
					class="font-mono"
					aria-label={`Name of variable ${index + 1}`}
					aria-invalid={failed?.field === 'name' || undefined}
					aria-describedby={describedBy}
					autocomplete="off"
					spellcheck="false"
					readonly={locked}
					value={entry.key}
					onchange={(event) => rename(index, entry, event.currentTarget.value)}
				/>
				{#if entry.value.includes(LINE_BREAK)}
					<ChipTextarea
						class={[VALUE_CLASS, masked && MASKED_CLASS]}
						aria-label={`Value of ${entry.key}`}
						aria-invalid={failed?.field === 'value' || undefined}
						aria-describedby={describedBy}
						rows={MULTILINE_ROWS}
						spellcheck="false"
						readonly={locked}
						value={entry.value}
						onfocus={(event) => targetValue(index, event.currentTarget)}
						oninput={(event) => changeValue(index, event.currentTarget.value)}
					/>
				{:else}
					<ChipInput
						class={VALUE_CLASS}
						type={masked ? 'password' : 'text'}
						aria-label={`Value of ${entry.key}`}
						aria-invalid={failed?.field === 'value' || undefined}
						aria-describedby={describedBy}
						placeholder="Empty"
						autocomplete="off"
						spellcheck="false"
						readonly={locked}
						value={entry.value}
						onfocus={(event) => targetValue(index, event.currentTarget)}
						oninput={(event) => changeValue(index, event.currentTarget.value)}
					/>
				{/if}
				{#if !editor.readOnly}
					<IconButton
						size="md"
						class="mt-1"
						label={`Remove ${entry.key}`}
						icon={Trash}
						disabled={editor.pending}
						onclick={() => remove(entry)}
					/>
				{/if}
				{#if message}
					<p
						id={messageId}
						role={failed ? 'alert' : undefined}
						class={[FIELD_ERROR_CLASS, 'col-span-full']}
					>
						{message}
					</p>
				{/if}
			</div>
		{:else}
			<p class="px-1 py-2 text-(--text-muted) text-sm">No variables yet.</p>
		{/each}
	</div>
	{#if !editor.readOnly}
		<div class="flex flex-col gap-2 border-border border-t p-3">
			<div class={ROW_CLASS} onfocusout={leaveDraft}>
				<ChipInput
					bind:ref={draftKeyInput}
					bind:value={draftKey}
					class="font-mono"
					aria-label="Name of the new variable"
					aria-invalid={draftError?.field === 'name' || undefined}
					aria-describedby={draftError ? draftErrorId : undefined}
					placeholder="NEW_VARIABLE"
					autocomplete="off"
					spellcheck="false"
					readonly={locked}
					onkeydown={addOnEnter}
					onpaste={pasteLines}
				/>
				<ChipInput
					bind:value={draftValue}
					class={VALUE_CLASS}
					aria-label="Value of the new variable"
					aria-invalid={draftError?.field === 'value' || undefined}
					aria-describedby={draftError ? draftErrorId : undefined}
					placeholder="Value"
					autocomplete="off"
					spellcheck="false"
					readonly={locked}
					onfocus={() => {
						editor.insertInTable = insertInDraft;
					}}
					onkeydown={addOnEnter}
				/>
				<IconButton
					size="md"
					class="mt-1"
					label="Add variable"
					icon={Plus}
					disabled={locked || draftKey.trim() === ''}
					onclick={addDraft}
				/>
			</div>
			{#if draftError}
				<p id={draftErrorId} role="alert" class={FIELD_ERROR_CLASS}>
					{draftError.message}
				</p>
			{/if}
		</div>
	{/if}
</fieldset>

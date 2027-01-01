<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';

interface EmailTag {
	value: string;
	valid: boolean;
	error?: string;
}

const TRIGGER_KEYS = new Set(['Enter', ',', ' ']);
const PASTE_SEPARATORS = /[\s,;]+/;
const emailSchema = z.email();
const INVALID_EMAIL_MESSAGE = 'Invalid email format';
const ENTRY_HINT = 'Press Enter, comma or space to add each email.';

function normalizeEmail(value: string): string {
	return value.trim().toLowerCase();
}
</script>

<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import X from '@lucide/svelte/icons/x';
import { watch } from 'runed';
import { FIELD_ERROR_CLASS } from '#lib/components/form/field-layout.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import {
	chipFieldSurfaceClass,
	FIELD_FOCUS_WITHIN_CLASS,
} from '#lib/components/ui/chip/chip-chrome.ts';
import { cn } from '#lib/utils/utils.ts';

interface EmailsInputProps {
	value: string[];
	label: string;
	onChange: (emails: string[]) => void;
	draft?: string;
	validate?: (email: string) => string | null;
	placeholder?: string;
	disabled?: boolean;
	id?: string;
}

const fallbackId = $props.id();

let {
	value,
	label,
	onChange,
	draft = $bindable(''),
	validate,
	placeholder = 'Enter emails',
	disabled = false,
	id = fallbackId,
}: EmailsInputProps = $props();

let tags = $state<EmailTag[]>([]);
let inputRef = $state<HTMLInputElement | null>(null);
const hintId = $derived(`${id}-hint`);
const errorsId = $derived(`${id}-errors`);
const rejected = $derived(tags.filter((tag) => !tag.valid));

watch.pre(
	() => value,
	(accepted) => {
		const current = tags.filter((tag) => tag.valid).map((tag) => tag.value);
		if (
			accepted.length === current.length &&
			accepted.every((email, index) => email === current[index])
		) {
			return;
		}
		tags = accepted.map((email) => ({ value: email, valid: true }));
	}
);

const placeholderText = $derived(tags.length > 0 ? 'Add email' : placeholder);

function emit(next: EmailTag[]): void {
	onChange(next.filter((tag) => tag.valid).map((tag) => tag.value));
}

function addValues(rawValues: readonly string[]): void {
	const seen = new Set(tags.map((tag) => tag.value));
	const next = [...tags];
	const previousCount = tags.length;
	const rejections: string[] = [];
	let acceptedChanged = false;
	for (const raw of rawValues) {
		const email = normalizeEmail(raw);
		if (!email || seen.has(email)) continue;
		seen.add(email);
		const reason = emailSchema.safeParse(email).success
			? validate?.(email)
			: INVALID_EMAIL_MESSAGE;
		if (reason) {
			next.push({ value: email, valid: false, error: reason });
			rejections.push(`${email}: ${reason}`);
			continue;
		}
		next.push({ value: email, valid: true });
		acceptedChanged = true;
	}
	if (next.length === tags.length) return;
	tags = next;
	announcer.announce(
		rejections.length > 0
			? rejections.join('. ')
			: `${next
					.slice(-(next.length - previousCount))
					.map((tag) => tag.value)
					.join(', ')} added`
	);
	if (acceptedChanged) emit(next);
}

function commitDraft(): void {
	const value = draft.trim();
	if (!value) return;
	addValues([value]);
	draft = '';
}

function removeAt(index: number): void {
	const removed = tags[index];
	const next = tags.filter((_, position) => position !== index);
	tags = next;
	if (removed) announcer.announce(`${removed.value} removed`);
	if (removed?.valid) emit(next);
}

function handleKeydown(event: KeyboardEvent): void {
	if (TRIGGER_KEYS.has(event.key) && draft.trim()) {
		event.preventDefault();
		commitDraft();
		return;
	}
	if (event.key === 'Backspace' && !draft && tags.length > 0) {
		removeAt(tags.length - 1);
	}
}

function handlePaste(event: ClipboardEvent): void {
	const text = event.clipboardData?.getData('text') ?? '';
	if (draft && !PASTE_SEPARATORS.test(text.trim())) return;
	event.preventDefault();
	addValues([
		...new Set(
			text
				.split(PASTE_SEPARATORS)
				.map((part) => part.trim())
				.filter(Boolean)
		),
	]);
}
</script>

{#snippet tagChip(tag: EmailTag, index: number)}
	<span
		class={cn(
			'inline-flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded-md border px-2 text-sm leading-5 transition-colors',
			tag.valid
				? 'border-transparent bg-surface-active text-(--text-body)'
				: 'border-transparent bg-(--badge-error-bg) text-(--text-error)'
		)}
	>
		<span class="min-w-0 flex-1 translate-y-[0.5px] truncate text-sm leading-5">
			{tag.value}
		</span>
		{#if !disabled}
			<button
				type="button"
				aria-label={`Remove ${tag.value}`}
				class="relative flex size-3 shrink-0 cursor-pointer items-center justify-center rounded-sm opacity-70 outline-none focus-visible:focus-ring before:absolute before:-inset-2 before:content-[''] hover-hover:opacity-100 focus-visible:opacity-100"
				onclick={(event) => {
					event.stopPropagation();
					removeAt(index);
					inputRef?.focus();
				}}
			>
				<X class="size-3" />
			</button>
		{/if}
	</span>
{/snippet}

<label
	for={id}
	class={cn(
		chipFieldSurfaceClass,
		'relative flex max-h-48 min-h-28 w-full cursor-text flex-wrap content-start items-start gap-2 overflow-y-auto px-3 py-2.5',
		!disabled && FIELD_FOCUS_WITHIN_CLASS
	)}
>
	{#each tags as tag, index (tag.value)}
		{@render tagChip(tag, index)}
	{/each}
	<div
		class={cn(
			'flex h-6 min-w-0 max-w-full items-center',
			draft.trim() &&
				'gap-1.5 rounded-md border border-transparent bg-surface-active px-2 text-(--text-body)'
		)}
	>
		<div
			class="relative inline-flex h-6 min-w-0 max-w-full items-center overflow-hidden"
		>
			{#if draft.trim()}
				<span
					class="invisible whitespace-pre text-sm leading-5"
					aria-hidden="true"
				>
					{draft}
				</span>
			{/if}
			<input
				bind:this={inputRef}
				bind:value={draft}
				{id}
				type="text"
				data-enter-ignore
				aria-label={label}
				aria-invalid={rejected.length > 0 || undefined}
				aria-describedby={rejected.length > 0
					? `${hintId} ${errorsId}`
					: hintId}
				onkeydown={handleKeydown}
				onpaste={handlePaste}
				onblur={commitDraft}
				placeholder={placeholderText}
				size={placeholderText.length}
				{disabled}
				autocomplete="off"
				autocapitalize="off"
				spellcheck={false}
				class={cn(
					'appearance-none border-none bg-transparent align-middle outline-hidden placeholder:text-(--text-muted) disabled:cursor-not-allowed disabled:opacity-50',
					draft.trim()
						? 'absolute top-0 left-0 size-full p-0 text-inherit text-sm leading-5'
						: 'h-6 w-auto min-w-0 p-0 text-(--text-body) text-sm leading-5'
				)}
			>
		</div>
		{#if draft.trim()}
			<button
				type="button"
				aria-label="Add email"
				{disabled}
				class="relative flex shrink-0 items-center rounded-sm opacity-80 outline-none focus-visible:focus-ring transition-opacity before:absolute before:-inset-2.5 before:content-[''] hover-hover:opacity-100"
				onmousedown={(event) => event.preventDefault()}
				onclick={() => {
					commitDraft();
					inputRef?.focus();
				}}
			>
				<Plus class="size-3.5" />
			</button>
		{/if}
	</div>
</label>
<span id={hintId} class="sr-only">{ENTRY_HINT}</span>
{#if rejected.length > 0}
	<ul id={errorsId} class={cn(FIELD_ERROR_CLASS, 'flex flex-col gap-1')}>
		{#each rejected as tag (tag.value)}
			<li class="wrap-break-word">{tag.value}: {tag.error}</li>
		{/each}
	</ul>
{/if}

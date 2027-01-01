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
import type { EnvReferenceSources } from './env-completion.ts';
import type { EnvEditorHeight, EnvEditorState } from './env-editor.svelte.ts';

export interface EnvEditorProps {
	editor: EnvEditorState;
	ariaLabel: string;
	references?: EnvReferenceSources;
	height?: EnvEditorHeight;
	class?: ClassValue;
}

const CODE_HEIGHT_CLASS: Record<EnvEditorHeight, string> = {
	fill: 'h-full',
	content:
		'flex max-h-96 min-h-25 flex-col [&>.cm-editor]:min-h-0 [&>.cm-editor]:grow',
};
const ENV_PLACEHOLDER = 'NODE_ENV=production';
const SHOW_VALUES = 'Show values';
const HIDE_VALUES = 'Hide values';
const HIDDEN_VALUES_HINT = `Values are hidden. Choose "${SHOW_VALUES}" to edit them.`;
const TABLE_VIEW = 'Table view';
const TEXT_VIEW = 'Text view';
const SAVE_KEY_CODE = 'KeyS';
const MASKED_CLASS =
	'[&_.cm-content]:[-webkit-text-security:disc] [&_.cm-placeholder]:[-webkit-text-security:none]';
</script>

<script lang="ts">
import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { isModKey } from '#lib/utils/keyboard.ts';
import { cn } from '#lib/utils/utils.ts';
import CodeXml from '~icons/keyline-icons/code-xml-two-tone';
import EyeOff from '~icons/keyline-icons/eye-off-two-tone';
import Eye from '~icons/keyline-icons/eye-two-tone';
import Table from '~icons/keyline-icons/table-two-tone';
import { envCompletionSource } from './env-completion.ts';
import { EnvEditorMode } from './env-editor.svelte.ts';
import EnvTable from './env-table.svelte';

let {
	editor,
	ariaLabel,
	references = {},
	height = 'fill',
	class: className,
}: EnvEditorProps = $props();

const editorId = $props.id();
const hintId = `${editorId}-hint`;
const table = $derived(editor.mode === EnvEditorMode.Table);
const completionSource = envCompletionSource(() => references);

const saveShortcut: Attachment<HTMLElement> = (node) =>
	on(node, 'keydown', (event) => {
		if (!isModKey(event) || event.code !== SAVE_KEY_CODE) return;
		event.preventDefault();
		editor.save();
	});
</script>

<div
	class={cn('ph-no-capture relative flex min-h-0 flex-col', className)}
	{@attach saveShortcut}
>
	{#if table}
		<EnvTable {editor} {ariaLabel} {height} />
	{:else}
		<CodeEditor
			bind:value={editor.value}
			bind:view={editor.view}
			language={CodeEditorLanguage.Dotenv}
			{ariaLabel}
			describedBy={editor.editable ? undefined : hintId}
			readOnly={editor.readOnly || !editor.editable || editor.pending}
			placeholder={ENV_PLACEHOLDER}
			{completionSource}
			class={[
				CODE_HEIGHT_CLASS[height],
				'pr-18',
				!editor.editable && MASKED_CLASS,
			]}
		/>
		{#if !editor.editable}
			<p id={hintId} class="sr-only">{HIDDEN_VALUES_HINT}</p>
		{/if}
	{/if}
	<div class="absolute top-1.5 right-1.5 flex items-center gap-1">
		<IconButton
			label={table ? TEXT_VIEW : TABLE_VIEW}
			icon={table ? CodeXml : Table}
			onclick={editor.toggleMode}
		/>
		{#if editor.baseline !== ''}
			<IconButton
				label={editor.revealed ? HIDE_VALUES : SHOW_VALUES}
				icon={editor.revealed ? EyeOff : Eye}
				onclick={editor.toggleReveal}
			/>
		{/if}
	</div>
</div>

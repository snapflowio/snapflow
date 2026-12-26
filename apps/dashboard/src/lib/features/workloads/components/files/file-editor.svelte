<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EditorView } from '@codemirror/view';
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';

interface FileEditorProps {
	node: FilesystemNode;
	content: string;
	onSave: (node: FilesystemNode, content: string) => Promise<void>;
	onClose: () => void;
}

const SAVE_KEY = 's';
</script>

<script lang="ts">
import { onDestroy, untrack } from 'svelte';
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	editorLanguage,
	fromEditorText,
	toEditorText,
} from '#lib/features/workloads/lib/files/file-edit.ts';
import FileHeading from './file-heading.svelte';

let { node, content, onSave, onClose }: FileEditorProps = $props();

const original = untrack(() => content);
const baseline = toEditorText(original);
let draft = $state(baseline);
let saving = $state(false);
let view = $state.raw<EditorView | null>(null);
const dirty = $derived(draft !== baseline);

onDestroy(() => onClose());

$effect(() => view?.focus());

async function save(): Promise<void> {
	if (!dirty || saving) return;
	saving = true;
	try {
		await onSave(node, fromEditorText(draft, original));
	} catch {
		return;
	} finally {
		saving = false;
	}
	onClose();
}

function saveOnShortcut(event: KeyboardEvent): void {
	if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== SAVE_KEY)
		return;
	event.preventDefault();
	void save();
}

useUnsavedChanges(() => ({ dirty }));
</script>

<svelte:window onkeydown={saveOnShortcut} />

<div class="flex h-full min-h-0 flex-col">
	<div
		class="flex h-12 shrink-0 items-center justify-between gap-2 border-border border-b px-4"
	>
		<FileHeading {node} />
		<div class="flex shrink-0 items-center gap-2">
			<Chip size="compact" onclick={onClose} disabled={saving}>Cancel</Chip>
			<Chip
				size="compact"
				variant="primary"
				onclick={() => void save()}
				loading={saving}
				disabled={!dirty}
			>
				Save
			</Chip>
		</div>
	</div>
	<CodeEditor
		bind:value={draft}
		bind:view
		language={editorLanguage(node.path)}
		ariaLabel={`Contents of ${node.name}`}
		readOnly={saving}
		class="flex-1 rounded-none border-0 bg-transparent focus-within:ring-1 focus-within:ring-(--focus-ring) focus-within:ring-inset"
	/>
</div>

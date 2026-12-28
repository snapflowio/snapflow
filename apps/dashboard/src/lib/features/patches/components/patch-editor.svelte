<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface PatchEditorProps {
	path: string;
	content: string;
	isNewFile?: boolean;
}

const SAVE_KEY = 's';
const CONFLICT_DESCRIPTION =
	'Load the latest version to continue. Your changes here are lost, so copy what you need first.';
</script>

<script lang="ts">
import { untrack } from 'svelte';
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { patchConflictTitle } from '#lib/features/patches/lib/patch.ts';
import { PatchDraft } from '#lib/features/patches/state/patch-draft.svelte.ts';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import { editorLanguage } from '#lib/features/workloads/lib/files/file-edit.ts';
import { isModKey } from '#lib/utils/keyboard.ts';
import PatchFileHeader from './patch-file-header.svelte';

let { path, content, isNewFile = false }: PatchEditorProps = $props();

const workspace = getPatchWorkspace();
const draft = untrack(
	() =>
		new PatchDraft({
			serviceId: workspace.serviceId,
			filePath: path,
			content,
			patch: workspace.patch,
			isNewFile,
		})
);
const conflict = $derived(draft.failure && patchConflictTitle(draft.failure));

$effect(() => workspace.track(draft));

function saveOnShortcut(event: KeyboardEvent): void {
	if (!isModKey(event) || event.key !== SAVE_KEY) return;
	event.preventDefault();
	if (workspace.canWrite) void draft.save();
}

useUnsavedChanges(() => ({ dirty: draft.dirty }));
</script>

<svelte:window onkeydown={saveOnShortcut} />

{#snippet reloadAction()}
	<Chip
		size="compact"
		loading={workspace.list.query.isFetching}
		onclick={() => void workspace.reload()}
	>
		Load latest version
	</Chip>
{/snippet}

<PatchFileHeader
	{path}
	canMark={!isNewFile || !workspace.canBrowse}
	disabled={draft.saving}
>
	<Chip
		size="compact"
		variant="primary"
		loading={draft.saving}
		disabled={!draft.canSave}
		onclick={() => void draft.save()}
	>
		{workspace.patch ? 'Save' : 'Save as patch'}
	</Chip>
</PatchFileHeader>
{#if draft.failure}
	<Notice
		tone={conflict ? 'warning' : 'error'}
		title={conflict ?? "Couldn't save the patch."}
		description={conflict ? CONFLICT_DESCRIPTION : draft.failure.message}
		action={conflict ? reloadAction : undefined}
		class="m-3"
	/>
{/if}
<CodeEditor
	bind:value={draft.text}
	language={editorLanguage(path)}
	ariaLabel={`Contents of ${path}`}
	readOnly={draft.saving || !workspace.canWrite}
	class="flex-1 rounded-none border-0 bg-transparent focus-within:ring-1 focus-within:ring-(--focus-ring) focus-within:ring-inset"
/>

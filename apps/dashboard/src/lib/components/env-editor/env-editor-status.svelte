<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const UNSAVED_CHANGES = 'Unsaved changes';
const DISCARD = 'Discard';
</script>

<script lang="ts">
import { focusMainContent } from '#lib/components/layouts/main-content.ts';
import type { EnvEditorState } from './env-editor.svelte.ts';

let { editor }: { editor: EnvEditorState } = $props();

function discard(): void {
	editor.discard();
	if (editor.view) editor.view.focus();
	else focusMainContent();
}
</script>

<div class="flex min-w-0 items-center gap-2 text-xs">
	<span class="flex items-center gap-2" aria-live="polite">
		{#if editor.dirty}
			<span
				class="size-1.5 shrink-0 rounded-full bg-(--warning-text)"
				aria-hidden="true"
			></span>
			<span class="text-(--text-muted)">{UNSAVED_CHANGES}</span>
		{/if}
	</span>
	{#if editor.dirty}
		<button
			type="button"
			class="min-h-6 cursor-pointer rounded-sm text-(--text-subtle) underline-offset-2 outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) hover-hover:underline focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50"
			disabled={editor.pending}
			onclick={discard}
		>
			{DISCARD}
		</button>
	{/if}
</div>

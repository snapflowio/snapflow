<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EnvReferenceSources } from './env-completion.ts';
import type { EnvEditorState } from './env-editor.svelte.ts';

interface EnvReferencesProps {
	editor: Pick<EnvEditorState, 'insertAtCursor' | 'readOnly'>;
	reference: string;
	referenceDescription: string;
	sources?: EnvReferenceSources;
}
</script>

<script lang="ts">
import ContextCard from '#lib/components/detail/context-card.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import { EnvScope, envReference } from './env-completion.ts';
import { parseEnvKeys } from './env-keys.ts';

let {
	editor,
	reference,
	referenceDescription,
	sources = {},
}: EnvReferencesProps = $props();

const groups = $derived(
	Object.values(EnvScope)
		.map((scope) => ({ scope, keys: parseEnvKeys(sources[scope]) }))
		.filter(({ keys }) => keys.length > 0)
);
</script>

<div class="grid min-w-0 items-start gap-4">
	<ContextCard title="Reference syntax">
		<div
			class="flex min-w-0 items-center gap-2 rounded-lg bg-surface-3 py-1 pr-1 pl-3"
		>
			<code
				class="min-w-0 flex-1 truncate font-mono text-(--text-primary) text-xs"
			>
				{reference}
			</code>
			<CopyCodeButton code={reference} label="Copy reference" />
		</div>
		<p class="text-pretty text-(--text-muted) text-sm">
			{referenceDescription}
		</p>
	</ContextCard>
	{#each groups as { scope, keys } (scope)}
		<ContextCard title={`Available from ${scope}`}>
			<p class="text-pretty text-(--text-muted) text-sm">
				Insert a reference to a shared {scope} variable.
			</p>
			<div class="flex flex-wrap gap-1.5">
				{#each keys as key (key)}
					{#if editor.readOnly}
						<Badge size="pill" class="font-mono">{key}</Badge>
					{:else}
						<button
							type="button"
							class="rounded-full outline-none focus-visible:focus-ring"
							aria-label={`Insert reference to ${key}`}
							onclick={() => editor.insertAtCursor(envReference(scope, key))}
						>
							<Badge
								size="pill"
								class="cursor-pointer font-mono hover-hover:bg-surface-5"
							>
								{key}
							</Badge>
						</button>
					{/if}
				{/each}
			</div>
		</ContextCard>
	{/each}
</div>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { EnvReferenceSources } from '#lib/components/env-editor/env-completion.ts';
import type { ServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';

export interface EnvTab {
	value: string;
	label: string;
	description: string;
	note: string;
	editor: ServiceEnvEditor;
}

export type EnvTabs = readonly [EnvTab, ...EnvTab[]];

interface EnvCardProps {
	title: string;
	tabs: EnvTabs;
	references: EnvReferenceSources;
	children?: Snippet<[ServiceEnvEditor]>;
}

const UNSAVED_LABEL = 'Unsaved changes';
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import EnvEditor from '#lib/components/env-editor/env-editor.svelte';
import EnvEditorStatus from '#lib/components/env-editor/env-editor-status.svelte';
import EnvSaveButton from '#lib/components/env-editor/env-save-button.svelte';
import ChipSwitch from '#lib/components/ui/chip/chip-switch.svelte';
import StoredTextConflict from '../stored-text-conflict.svelte';

let { title, tabs, references, children }: EnvCardProps = $props();

let selected = $state<string | null>(null);
const active = $derived(
	tabs.find(({ value }) => value === selected) ?? tabs[0]
);
const options = $derived(
	tabs.map(({ value, label, editor }) => ({
		value,
		label,
		dotLabel: editor.dirty ? UNSAVED_LABEL : undefined,
	}))
);
</script>

{#snippet switcher()}
	<ChipSwitch
		{options}
		value={active.value}
		onChange={(value) => {
			selected = value;
		}}
		aria-label={title}
		class="gap-x-0"
	/>
{/snippet}

{#snippet note()}
	{#if active.editor.dirty}
		<EnvEditorStatus editor={active.editor} />
	{:else}
		{active.note}
	{/if}
{/snippet}

{#snippet footer()}
	<EnvSaveButton editor={active.editor} />
{/snippet}

<SectionCard
	{title}
	tabs={tabs.length > 1 ? switcher : undefined}
	footerNote={note}
	footer={active.editor.dirty || active.editor.pending ? footer : undefined}
>
	<p class="text-pretty text-(--text-muted) text-sm">{active.description}</p>
	<StoredTextConflict text={active.editor.text} />
	{#each tabs as tab (tab.value)}
		<div hidden={tab !== active}>
			<EnvEditor
				editor={tab.editor}
				{references}
				ariaLabel={tab.label}
				height="content"
			/>
		</div>
	{/each}
</SectionCard>
{@render children?.(active.editor)}

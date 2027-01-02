<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const FORK_TREE_INDENT_PIXELS = 16;
const FORK_TREE_BASE_PADDING_PIXELS = 4;
const TOGGLE_SLOT_CLASS = '-mr-1 size-6 shrink-0';
</script>

<script lang="ts">
import type { Sandbox } from '@snapflow/api-client';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import { sandboxStateLabel } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import ChevronDown from '~icons/keyline-icons/chevron-down-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import GitFork from '~icons/keyline-icons/git-fork-two-tone';
import LoaderCircle from '~icons/keyline-icons/loader-circle-two-tone';

interface SandboxTreeRowProps {
	canExpand?: boolean;
	current?: boolean;
	depth: number;
	expanded?: boolean;
	loading?: boolean;
	onToggle?: () => void;
	sandbox: Sandbox;
}

let {
	canExpand = false,
	current = false,
	depth,
	expanded = false,
	loading = false,
	onToggle,
	sandbox,
}: SandboxTreeRowProps = $props();
</script>

<div
	class={[
		'flex h-9 items-center gap-2 rounded-lg pr-2 transition-colors',
		current ? 'bg-surface-active' : 'hover-hover:bg-surface-hover',
	]}
	style:padding-left={`${depth * FORK_TREE_INDENT_PIXELS + FORK_TREE_BASE_PADDING_PIXELS}px`}
>
	{#if canExpand}
		<button
			type="button"
			class={[
				TOGGLE_SLOT_CLASS,
				'flex cursor-pointer items-center justify-center rounded-sm text-(--text-icon) outline-none focus-visible:focus-ring-inset',
			]}
			onclick={onToggle}
			aria-label={`Forks of ${sandbox.name}`}
			aria-expanded={expanded}
			aria-busy={loading || undefined}
		>
			{#if loading}
				<LoaderCircle class="size-3 animate-spin motion-reduce:animate-none" />
			{:else if expanded}
				<ChevronDown class="size-3" />
			{:else}
				<ChevronRight class="size-3" />
			{/if}
		</button>
	{:else}
		<span class={TOGGLE_SLOT_CLASS}></span>
	{/if}
	<GitFork class="size-3.5 shrink-0 text-(--text-icon)" />
	<OverflowText
		text={current ? `${sandbox.name} (current)` : sandbox.name}
		class="min-w-0 flex-1 text-(--text-body) text-sm"
	/>
	{#if sandbox.state}
		<ResourceStateBadge
			label={sandboxStateLabel(sandbox.state)}
			state={sandbox.state}
		/>
	{/if}
</div>

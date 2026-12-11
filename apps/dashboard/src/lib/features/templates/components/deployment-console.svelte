<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TemplateConsole } from '@snapflow/api-client';
import type { SandboxToolboxClient } from '#lib/api/sandboxes/toolbox.ts';

const PROMPT = '$';

interface DeploymentConsoleProps {
	toolbox: SandboxToolboxClient;
	definition: TemplateConsole | null | undefined;
}
</script>

<script lang="ts">
import CornerDownLeft from '@lucide/svelte/icons/corner-down-left';
import EmptyState from '#lib/components/empty-state.svelte';
import TerminalWindow from '#lib/components/icons/terminal-window.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import { DeploymentConsole } from '#lib/features/templates/state/deployment-console.svelte.ts';
import { cn } from '#lib/utils/utils.ts';

let { toolbox, definition }: DeploymentConsoleProps = $props();

const consoleState = new DeploymentConsole(
	() => toolbox,
	() => definition
);
const inputId = $props.id();
</script>

<div
	class="flex min-h-[28rem] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface-3"
>
	<div
		class="flex min-h-12 items-center justify-between gap-3 border-border border-b px-4 py-2"
	>
		<span class="text-(--text-subtle) text-xs">
			Commands run inside the app's sandbox
		</span>
		{#if consoleState.entries.length > 0}
			<Chip size="compact" onclick={consoleState.clear}>Clear</Chip>
		{/if}
	</div>
	<div
		role="log"
		aria-live="polite"
		class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 font-mono text-xs leading-5"
	>
		{#if consoleState.entries.length === 0}
			<EmptyState
				icon={TerminalWindow}
				bordered={false}
				title="No commands yet"
				description="Run a command to manage the app, for example its admin tool."
			/>
		{:else}
			{#each consoleState.entries as entry (entry.id)}
				<div class="flex flex-col gap-1">
					<span class="text-(--text-primary)">
						<span class="text-(--text-subtle)">{PROMPT}</span>
						{entry.command}
					</span>
					{#if entry.output}
						<pre
							class={cn(
								'wrap-break-word whitespace-pre-wrap',
								entry.exitCode === 0
									? 'text-(--text-secondary)'
									: 'text-(--text-error)'
							)}
						>{entry.output}</pre>
					{/if}
					{#if entry.exitCode !== null && entry.exitCode !== 0}
						<span class="text-(--text-subtle)">Exit code {entry.exitCode}</span>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
	<form
		class="flex items-center gap-2 border-border border-t p-3"
		onsubmit={consoleState.submit}
	>
		<label for={inputId} class="sr-only">Command</label>
		<ChipInput
			id={inputId}
			bind:value={consoleState.command}
			placeholder="Type a command"
			autocomplete="off"
			spellcheck="false"
			class="flex-1 font-mono"
			disabled={consoleState.running}
		/>
		<Chip
			type="submit"
			variant="primary"
			leftIcon={CornerDownLeft}
			loading={consoleState.running}
			disabled={consoleState.command.trim() === ''}
		>
			Run
		</Chip>
	</form>
</div>

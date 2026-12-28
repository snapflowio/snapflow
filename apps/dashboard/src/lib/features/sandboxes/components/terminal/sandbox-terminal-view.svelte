<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import SandboxStartPrompt from '#lib/features/sandboxes/components/sandbox-start-prompt.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { SandboxTerminal } from '#lib/features/sandboxes/state/sandbox-terminal.svelte.ts';
import WorkloadTerminalPane from '#lib/features/workloads/components/terminal/workload-terminal-pane.svelte';
import WorkloadPaneBox from '#lib/features/workloads/components/workload-pane-box.svelte';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';

const terminal = new SandboxTerminal();
const { detail, session } = terminal;
</script>

<SandboxPageFrame page={SandboxPage.Terminal}>
	<WorkloadPaneBox>
		{#if !detail.canWrite}
			<FeedbackState
				class="h-full"
				message="Sandbox write permission is required to access the terminal."
			/>
		{:else if !terminal.interactive}
			<SandboxStartPrompt
				message="Start this sandbox to access its terminal."
			/>
		{:else if session.query.isPending}
			<PaneConnecting />
		{:else if !session.query.data}
			<WorkloadPaneError
				message={session.query.error?.message ??
					'The terminal connection could not be established.'}
				onRetry={() => void session.refresh()}
			/>
		{:else}
			<WorkloadTerminalPane
				title={`Terminal for ${detail.sandbox.name}`}
				url={session.query.data.url}
				onOpenInNewTab={() => void terminal.openTerminal()}
			/>
		{/if}
	</WorkloadPaneBox>
</SandboxPageFrame>

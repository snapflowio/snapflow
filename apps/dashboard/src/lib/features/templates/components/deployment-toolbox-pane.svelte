<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Sandbox } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import type { SandboxToolboxClient } from '#lib/api/sandboxes/toolbox.ts';

const WRITE_REQUIRED = 'Sandbox write access is required here.';
const CONNECTION_FAILED = 'The connection to the app could not be established.';

interface DeploymentToolboxPaneProps {
	sandbox: Sandbox;
	canWrite: boolean;
	stoppedMessage: string;
	children: Snippet<[SandboxToolboxClient]>;
}
</script>

<script lang="ts">
import FeedbackState from '#lib/components/feedback-state.svelte';
import PaneConnecting from '#lib/components/pane-connecting.svelte';
import { isSandboxInteractive } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { SandboxToolbox } from '#lib/features/sandboxes/state/sandbox-toolbox.svelte.ts';

let {
	sandbox,
	canWrite,
	stoppedMessage,
	children,
}: DeploymentToolboxPaneProps = $props();

const interactive = $derived(canWrite && isSandboxInteractive(sandbox));
const toolbox = new SandboxToolbox(() => ({ enabled: interactive, sandbox }));
</script>

{#if !canWrite}
	<FeedbackState message={WRITE_REQUIRED} />
{:else if !interactive}
	<FeedbackState message={stoppedMessage} />
{:else if toolbox.isPending}
	<PaneConnecting />
{:else if !toolbox.client}
	<FeedbackState
		tone="error"
		message={toolbox.error?.message ?? CONNECTION_FAILED}
		onRetry={() => void toolbox.refresh()}
	/>
{:else}
	{@render children(toolbox.client)}
{/if}

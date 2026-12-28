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
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import SandboxStartPrompt from '#lib/features/sandboxes/components/sandbox-start-prompt.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { isSandboxInteractive } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { sandboxToolboxArgs } from '#lib/features/sandboxes/lib/sandbox-system-session.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import WorkloadFilesPane from '#lib/features/workloads/components/files/workload-files-pane.svelte';
import WorkloadPaneBox from '#lib/features/workloads/components/workload-pane-box.svelte';
import { WorkloadToolbox } from '#lib/features/workloads/state/workload-toolbox.svelte.ts';

const detail = getSandboxDetail();
const interactive = $derived(
	detail.canWrite && isSandboxInteractive(detail.sandbox)
);
const toolbox = new WorkloadToolbox(() =>
	sandboxToolboxArgs(interactive, detail.sandbox)
);
const volumePaths = $derived(
	(detail.sandbox.volumes ?? []).map(({ mountPath }) => mountPath)
);
</script>

<SandboxPageFrame page={SandboxPage.Files}>
	<WorkloadPaneBox>
		{#if !detail.canWrite}
			<FeedbackState
				class="h-full"
				message="Sandbox write permission is required to access the filesystem."
			/>
		{:else if !interactive}
			<SandboxStartPrompt
				message="Start this sandbox to browse its filesystem."
			/>
		{:else}
			<WorkloadFilesPane {toolbox} {volumePaths} />
		{/if}
	</WorkloadPaneBox>
</SandboxPageFrame>

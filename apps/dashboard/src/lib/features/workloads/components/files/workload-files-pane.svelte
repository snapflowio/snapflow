<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { WorkloadToolbox } from '#lib/features/workloads/state/workload-toolbox.svelte.ts';

interface WorkloadFilesPaneProps {
	toolbox: WorkloadToolbox;
	notice?: string;
	volumePaths?: readonly string[];
}

const CONNECTION_FAILED_MESSAGE = 'The files could not be opened.';
</script>

<script lang="ts">
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import FilesystemWorkspace from './filesystem-workspace.svelte';

let { toolbox, notice, volumePaths }: WorkloadFilesPaneProps = $props();
</script>

{#if toolbox.isPending}
	<PaneConnecting />
{:else if !toolbox.client}
	<WorkloadPaneError
		message={toolbox.error?.message ?? CONNECTION_FAILED_MESSAGE}
		onRetry={() => void toolbox.refresh()}
	/>
{:else}
	{#key toolbox.client.scope}
		<FilesystemWorkspace client={toolbox.client} {notice} {volumePaths} />
	{/key}
{/if}

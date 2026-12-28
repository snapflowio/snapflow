<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { RepositoryFileUnavailable } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { repositoryFileQueryOptions } from '#lib/api/services/repository.ts';
import { FILE_UNAVAILABLE_MESSAGE } from '#lib/features/patches/lib/patch.ts';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import PatchEditor from './patch-editor.svelte';
import PatchFileMessage from './patch-file-message.svelte';
import RepositoryLoading from './repository-loading.svelte';

let { path }: { path: string } = $props();

const workspace = getPatchWorkspace();
const file = createQuery(() =>
	repositoryFileQueryOptions(workspace.serviceId, path)
);
</script>

{#if file.data}
	{#if file.data.content === null}
		{const reason = $derived(
			file.data.unavailable ?? RepositoryFileUnavailable.Missing
		)}
		<PatchFileMessage
			{path}
			message={FILE_UNAVAILABLE_MESSAGE[reason]}
			canMark={reason !== RepositoryFileUnavailable.Missing}
		/>
	{:else}
		<PatchEditor {path} content={file.data.content} />
	{/if}
{:else if file.isError && !file.isFetching}
	<WorkloadPaneError
		inset={false}
		message={file.error.message}
		onRetry={() => void file.refetch()}
	/>
{:else}
	<RepositoryLoading
		label="Loading the file"
		startsBuilder={workspace.startsBuilder}
	/>
{/if}

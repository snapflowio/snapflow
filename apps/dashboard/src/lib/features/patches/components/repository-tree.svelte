<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import {
	REPOSITORY_ROOT,
	repositoryDirectoryQueryOptions,
} from '#lib/api/services/repository.ts';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { shortCommit } from '#lib/features/git-sources/lib/git-source.ts';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import RepositoryDirectory from './repository-directory.svelte';
import RepositoryLoading from './repository-loading.svelte';

const workspace = getPatchWorkspace();
const root = createQuery(() =>
	repositoryDirectoryQueryOptions(workspace.serviceId, REPOSITORY_ROOT)
);
</script>

<section
	aria-label="Repository files"
	class="flex min-h-0 min-w-0 flex-col border-border max-lg:border-b lg:border-r"
>
	<div
		class="flex h-12 shrink-0 items-center justify-between gap-2 border-border border-b px-4"
	>
		<div class="flex min-w-0 items-center gap-2">
			<h3 class="text-(--text-primary) text-sm">Files</h3>
			{#if root.data}
				<CopyableText
					value={root.data.commit}
					display={shortCommit(root.data.commit)}
					label="Copy commit"
				/>
			{/if}
		</div>
		<IconButton
			label="Refresh files"
			icon={RefreshCw}
			disabled={root.isFetching}
			onclick={() => void workspace.refreshRepository()}
		/>
	</div>
	{#if root.data}
		{#if root.isError}
			<RefreshNotice
				class="border-border border-b px-4 py-2"
				retrying={root.isFetching}
				onRetry={root.refetch}
			/>
		{/if}
		<div class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-2">
			<RepositoryDirectory path={REPOSITORY_ROOT} />
		</div>
	{:else if root.isError && !root.isFetching}
		<WorkloadPaneError
			inset={false}
			message={root.error.message}
			onRetry={() => void root.refetch()}
		/>
	{:else}
		<RepositoryLoading
			label="Reading the repository"
			startsBuilder={workspace.startsBuilder}
		/>
	{/if}
</section>

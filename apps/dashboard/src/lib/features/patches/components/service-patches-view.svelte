<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { type ApiError, GitProviderType } from '@snapflow/api-client';
import type { CreateQueryResult } from '@tanstack/svelte-query';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	type GitSourceService,
	SOURCE_PARAM,
} from '#lib/features/git-sources/lib/git-source.ts';
import { unpatchableSource } from '#lib/features/patches/lib/patch.ts';
import {
	PatchWorkspace,
	setPatchWorkspace,
} from '#lib/features/patches/state/patch-workspace.svelte.ts';
import { PatchesList } from '#lib/features/patches/state/patches-list.svelte.ts';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import PatchFilesPane from './patch-files-pane.svelte';
import PatchPageActions from './patch-page-actions.svelte';
import PatchesTable from './patches-table.svelte';

interface ServicePatchesViewProps {
	query: CreateQueryResult<GitSourceService, ApiError>;
}

let { query }: ServicePatchesViewProps = $props();

const service = getServiceDetail();
const list = new PatchesList(service);
const workspace = setPatchWorkspace(
	new PatchWorkspace({
		service,
		list,
		source: () => query.data ?? null,
	})
);
const gitSourceHref = $derived(
	`${servicePageHref(service.service, service.projectId, ServicePage.General)}?${new URLSearchParams({ [SOURCE_PARAM]: GitProviderType.Github })}`
);
provideModalContext();
</script>

{#snippet sourceAction()}
	<Chip variant="secondary" size="compact" href={gitSourceHref}>
		Open source settings
	</Chip>
{/snippet}

{#snippet pageActions()}
	<PatchPageActions
		{workspace}
		supported={query.data !== undefined && !unpatchableSource(query.data)}
	/>
{/snippet}

<ServicePageFrame page={ServicePage.Patches} actions={pageActions}>
	<QueryView
		{query}
		errorMessage="Couldn't load the service"
		loadingMessage="Loading the service"
	>
		{#snippet children(source)}
			{#if workspace.open}
				<PatchFilesPane />
			{:else}
				{@const unpatchable = unpatchableSource(source)}
				{#if unpatchable}
					<EmptyState
						icon={unpatchable.icon}
						title="Patches need source code"
						description={unpatchable.description}
						size="sm"
						actions={service.canWrite ? sourceAction : undefined}
					/>
				{/if}
				{#if !unpatchable || list.patches.length > 0}
					<PatchesTable
						{list}
						onOpen={workspace.edit}
						onDelete={workspace.requestDelete}
					/>
				{/if}
			{/if}
		{/snippet}
	</QueryView>
</ServicePageFrame>

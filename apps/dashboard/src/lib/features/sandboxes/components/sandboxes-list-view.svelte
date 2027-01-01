<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CREATE_SANDBOX_DRAFT_SNAPSHOT_ID = 'create-sandbox';
</script>

<script lang="ts">
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SandboxListFilters from '#lib/features/sandboxes/components/sandbox-list-filters.svelte';
import SandboxesTable from '#lib/features/sandboxes/components/sandboxes-table.svelte';
import { SANDBOX_SEARCH_PLACEHOLDER } from '#lib/features/sandboxes/lib/sandboxes-list.ts';
import type { SandboxCreationDraft } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';
import { SandboxesList } from '#lib/features/sandboxes/state/sandboxes-list.svelte.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import { afterNavigate, snapshot } from '$app/navigation';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';

const list = new SandboxesList();

afterNavigate(list.openCreateFromUrl);

snapshot<SandboxCreationDraft | null>({
	id: CREATE_SANDBOX_DRAFT_SNAPSHOT_ID,
	capture: list.captureCreateDraft,
	restore: list.restoreCreateDraft,
});

function showNew(): void {
	list.showNew();
	void recoverFocus();
}

const create = $derived<ResourceCreateAction>({
	label: list.createLabel,
	onSelect: list.openCreate,
	disabled: list.createDisabledReason !== null,
	disabledReason: list.createDisabledReason ?? undefined,
});
</script>

{#snippet filters()}
	<SandboxListFilters />
{/snippet}

{#snippet newSandboxes()}
	{#if list.newCount > 0}
		<Chip
			size="compact"
			variant="secondary"
			aria-label={`${list.newCount} new, show in the list`}
			onclick={showNew}
		>
			{`${list.newCount} new`}
		</Chip>
	{/if}
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		icon={AppWindowTerminal}
		message="No sandboxes yet"
		description="Sandboxes are isolated machines you start from a snapshot."
		search={list.appliedSearch}
		filterCount={list.narrowingCount}
		filters={list.narrowingTags}
		resource="sandboxes"
		onClear={list.clearSearchAndFilters}
		create={list.canWrite ? create : undefined}
	/>
{/snippet}

<ResourceListPage
	title="Sandboxes"
	filterTags={list.filterTags}
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: SANDBOX_SEARCH_PLACEHOLDER,
	}}
	filter={{ active: list.filterTags.length > 0, content: filters }}
	sort={list.sortConfig}
	views={{
		options: list.segments,
		value: list.view,
		onChange: list.changeView,
	}}
	trailing={newSandboxes}
	{create}
>
	<SandboxesTable
		sandboxes={list.sandboxes}
		bind:selectedRowIds={list.selectedRowIds}
		sortConfig={list.sortConfig}
		isLoading={list.sandboxesQuery.isLoading}
		isFetching={list.sandboxesQuery.isFetching}
		isError={list.sandboxesQuery.isError}
		onRetry={() => void list.sandboxesQuery.refetch()}
		permissions={{ canWrite: list.canWrite, canDelete: list.canDelete }}
		pagination={list.pagination}
		empty={emptyState}
		onCreate={list.openCreate}
		onAction={list.runAction}
		onDelete={list.requestDelete}
		onChangeEnvironment={list.canChangeEnvironment
			? list.changeEnvironment
			: undefined}
		onOpenTerminal={list.openTerminal}
	/>
</ResourceListPage>

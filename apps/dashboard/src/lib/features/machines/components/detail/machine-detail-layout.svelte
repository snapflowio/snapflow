<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import SectionError from '#lib/components/app/section-error.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import HeaderPendingBar from '#lib/components/page/header-pending-bar.svelte';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	MachineDetail,
	setMachineDetail,
} from '#lib/features/machines/state/machine-detail.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';
import ServerIcon from '~icons/keyline-icons/server-two-tone';

interface MachineDetailLayoutProps {
	machineId: string;
	children: Snippet;
}

let { machineId, children }: MachineDetailLayoutProps = $props();

const PENDING_LABEL = 'Machine';
const MACHINES_CRUMB = { label: 'Machines', href: resolve(Path.MACHINES) };

const detail = setMachineDetail(new MachineDetail(() => machineId));
const machine = $derived(detail.query.data);

useSidebarPane(() =>
	detail.query.isLoadingError
		? null
		: {
				label: machine?.name ?? PENDING_LABEL,
				back: MACHINES_CRUMB,
				groups: detail.paneGroups,
			}
);
provideModalContext();
</script>

{#if detail.query.isPending}
	<ResourceWorkspace breadcrumbs={[MACHINES_CRUMB]} title={PENDING_LABEL}>
		<QueryFeedbackState
			query={detail.query}
			errorMessage="Couldn't load this machine"
			loadingMessage="Loading the machine"
		/>
	</ResourceWorkspace>
{:else if !machine}
	<SectionError
		level={1}
		title="Couldn't load this machine"
		details={detail.query.error?.message}
		backHref={MACHINES_CRUMB.href}
		backLabel="Back to machines"
		onRetry={detail.query.refetch}
	/>
{:else}
	<ResourceWorkspace
		breadcrumbs={[
			MACHINES_CRUMB,
			{ label: machine.name, tile: { icon: ServerIcon } },
		]}
		title={machine.name}
		query={detail.query}
		actions={detail.headerActions}
	>
		{#snippet status()}
			<ResourceStateBadge
				variant="pill"
				state={machine.state}
				errorReason={machine.readinessReason}
			/>
		{/snippet}
		{#snippet trailing()}
			<ResourceRowActions
				label="Machine actions"
				actions={detail.menuActions}
			/>
		{/snippet}
		{@render children()}
	</ResourceWorkspace>
	<HeaderPendingBar pending={detail.query.isFetching} />
{/if}

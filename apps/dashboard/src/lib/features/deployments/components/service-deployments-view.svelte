<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
</script>

<script lang="ts">
import { DomainVerificationState } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { clearServiceDeploymentsMutationOptions } from '#lib/api/deployments.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import DeploymentLogsPanel from '#lib/features/deployments/components/deployment-logs-panel.svelte';
import DeploymentsTable from '#lib/features/deployments/components/deployments-table.svelte';
import LongDeploymentNotice from '#lib/features/deployments/components/long-deployment-notice.svelte';
import {
	canKillDeployment,
	clearDeploymentsCopy,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { DeploymentsList } from '#lib/features/deployments/state/deployments-list.svelte.ts';
import { ServiceRollbacks } from '#lib/features/deployments/state/service-rollbacks.svelte.ts';
import { domainUrl } from '#lib/features/domains/lib/domain-form.ts';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import Eraser from '~icons/keyline-icons/eraser-two-tone';
import Layers2 from '~icons/keyline-icons/layers-2-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';

let { actions = [] }: { actions?: readonly ResourceRowAction[] } = $props();

const detail = getServiceDetail();
const service = $derived(detail.service);
const list = new DeploymentsList(() => detail.service.id);
const rollbacks = new ServiceRollbacks(() => detail.service.id);
const clear = createMutation(() => clearServiceDeploymentsMutationOptions());
const running = $derived(list.deployments.find(canKillDeployment) ?? null);
const site = $derived(
	detail.domains.find(
		({ enabled, verificationState }) =>
			enabled && verificationState === DomainVerificationState.Active
	)
);

function requestClear(): void {
	const target = service;
	void confirm({
		...clearDeploymentsCopy(target.name),
		tone: ConfirmTone.Danger,
		action: () => clear.mutateAsync(target),
	});
}
</script>

{#snippet emptyState()}
	<EmptyState
		icon={Rocket}
		title="No deployments yet"
		description="Deployments of this service will appear here."
		bordered={false}
	/>
{/snippet}

{#snippet sectionActions()}
	<ResourceRowActions
		label="Deployment actions"
		icon={Layers2}
		actions={[
			...actions,
			{
				label: 'Kill build',
				icon: Square,
				destructive: true,
				visible: list.canCancel && running !== null,
				onSelect: () => {
					if (running) list.requestKill(running);
				},
			},
			{
				label: 'Clear deployments',
				icon: Eraser,
				destructive: true,
				visible: detail.canClearDeployments,
				onSelect: requestClear,
			},
		]}
	/>
{/snippet}

<ServicePageFrame page={ServicePage.Deployments} actions={sectionActions}>
	{#if running}
		<LongDeploymentNotice
			deployment={running}
			canCancel={list.canCancel}
			onViewLog={list.panel.open}
			onCancel={list.requestKill}
		/>
	{/if}
	<DeploymentsTable
		caption={`Deployments of ${service.name}`}
		deployments={list.deployments}
		showService={false}
		isLoading={list.query.isLoading}
		isFetching={list.query.isFetching}
		isError={list.query.isError}
		hasMore={list.query.hasNextPage}
		loadingMore={list.query.isFetchingNextPage}
		onLoadMore={list.loadMore}
		onRetry={() => void list.query.refetch()}
		openDeploymentId={list.panel.openId}
		onOpen={list.panel.open}
		rowActions={(deployment) => [
			...list.rowActions(deployment),
			rollbacks.rowAction(deployment),
		]}
		empty={emptyState}
	/>
	<DeploymentLogsPanel
		{list}
		showService={false}
		{rollbacks}
		siteUrl={site && !detail.stopped ? domainUrl(site) : undefined}
	/>
</ServicePageFrame>

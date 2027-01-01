<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DeploymentsList } from '#lib/features/deployments/state/deployments-list.svelte.ts';
import type { ServiceRollbacks } from '#lib/features/deployments/state/service-rollbacks.svelte.ts';

interface DeploymentLogsPanelProps {
	list: DeploymentsList;
	showService: boolean;
	rollbacks?: ServiceRollbacks;
	siteUrl?: string;
}

const NOT_STARTED_LABEL = 'Pending';
const SCOPE_SEPARATOR = ' / ';
const ERROR_NOTICE_CLASS =
	'[&_p]:max-h-40 [&_p]:overflow-y-auto [&_p]:wrap-anywhere';
</script>

<script lang="ts">
import { DeploymentStatus } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { untrack } from 'svelte';
import { deploymentLogsQueryOptions } from '#lib/api/deployments.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import LogViewer, {
	LOG_REFRESH_FAILED_MESSAGE,
	type LogViewerStatus,
} from '#lib/components/log-viewer/log-viewer.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import {
	canCancelDeployment,
	canKillDeployment,
	deploymentDurationLabel,
	deploymentKindLabel,
	deploymentOriginLabel,
	deploymentStatusLabel,
	isDeploymentActive,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { deploymentOwnerLink } from '#lib/features/deployments/state/deployments-list.svelte.ts';
import { SERVICE_KIND_ICON } from '#lib/features/services/lib/service-kind.ts';
import { secondClock } from '#lib/utils/clock.svelte.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';

let { list, showService, rollbacks, siteUrl }: DeploymentLogsPanelProps =
	$props();

const deployment = $derived(list.opened);
const deploymentId = $derived(deployment?.id);
const live = $derived(deployment !== null && isDeploymentActive(deployment));
let following = $derived(deploymentId !== undefined && untrack(() => live));

const logsQuery = createQuery(() => ({
	...deploymentLogsQueryOptions(deploymentId ?? '', live),
	enabled: deploymentId !== undefined,
}));
const lines = $derived(logsQuery.data?.lines.map(({ text }) => text) ?? []);
const status: LogViewerStatus = $derived.by(() => {
	if (logsQuery.isLoadingError) return 'error';
	if (logsQuery.isPending) return 'waiting';
	return live && lines.length === 0 ? 'waiting' : 'ready';
});
watch(
	[() => deploymentId, () => deployment?.status],
	([id, current], [previousId, previous]) => {
		if (id === undefined || id !== previousId) return;
		if (current && current !== previous) {
			announcer.announce(`Deployment ${deploymentStatusLabel(current)}`);
		}
	}
);

const owner = $derived(
	deployment && (showService || deployment.previewDeploymentId)
		? deploymentOwnerLink(deployment)
		: null
);
</script>

{#snippet actions()}
	{#if deployment}
		{const current = $derived(deployment)}
		{#if list.canCancel && canCancelDeployment(current)}
			<Chip
				variant="secondary"
				size="compact"
				leftIcon={Ban}
				loading={list.cancelMutation.isPending}
				onclick={() => list.cancelMutation.mutate(current)}
			>
				Cancel
			</Chip>
		{/if}
		{#if list.canCancel && canKillDeployment(current)}
			<Chip
				variant="destructive"
				size="compact"
				leftIcon={Square}
				onclick={() => list.requestKill(current)}
			>
				Kill
			</Chip>
		{/if}
		{#if rollbacks?.available(current)}
			<Chip
				variant="secondary"
				size="compact"
				leftIcon={History}
				onclick={() => rollbacks?.request(current)}
			>
				Rollback
			</Chip>
		{/if}
		{#if owner}
			<Chip
				variant="secondary"
				size="compact"
				rightIcon={SquareArrowOutUpRight}
				href={owner.href}
			>
				{owner.label}
			</Chip>
		{/if}
	{/if}
{/snippet}

<ResourceDetailsPanel
	open={deployment !== null || list.openError !== null}
	title={deployment?.title ?? 'Deployment'}
	resourceId={deployment?.id}
	resourceIdLabel="Copy deployment ID"
	width="wide"
	onClose={list.panel.close}
	onPrevious={list.panel.previous}
	onNext={list.panel.next}
	{actions}
>
	{#if deployment}
		<div class="flex h-full min-h-0 flex-col gap-3">
			<dl class="flex shrink-0 flex-col">
				<DetailItem label="Status">
					<DeploymentStatusBadge status={deployment.status} />
				</DetailItem>
				{#if showService && deployment.service}
					{const service = $derived(deployment.service)}
					<DetailItem label="Service">
						<IconTile icon={SERVICE_KIND_ICON[service.kind]} size="sm" />
						<span class="min-w-0 truncate">{service.name}</span>
						<span class="min-w-0 truncate text-(--text-muted)">
							{service.projectName}{SCOPE_SEPARATOR}{service.environmentName}
						</span>
					</DetailItem>
				{/if}
				<DetailItem label="Type" value={deploymentKindLabel(deployment.kind)} />
				<DetailItem
					label="Started by"
					value={deploymentOriginLabel(deployment)}
				/>
				<DetailItem
					label="Duration"
					value={deploymentDurationLabel(deployment, secondClock.now)}
				/>
				<DetailItem label="Started">
					{#if deployment.startedAt}
						<Timestamp value={deployment.startedAt} />
					{:else}
						{NOT_STARTED_LABEL}
					{/if}
				</DetailItem>
			</dl>
			{#if deployment.errorMessage}
				<Notice
					tone="error"
					announce={false}
					title={deployment.errorMessage}
					class={ERROR_NOTICE_CLASS}
				/>
			{/if}
			{#if siteUrl &&
				deployment.status === DeploymentStatus.Done &&
				!deployment.previewDeploymentId}
				<Notice
					tone="success"
					announce={false}
					title="This service is available on the internet"
				>
					{#snippet action()}
						<Chip
							variant="secondary"
							size="compact"
							rightIcon={SquareArrowOutUpRight}
							href={siteUrl}
							target="_blank"
							rel="noopener noreferrer"
						>
							Open site
						</Chip>
					{/snippet}
				</Notice>
			{/if}
			<LogViewer
				{lines}
				{status}
				{following}
				onToggleFollow={live || following
					? () => (following = !following)
					: undefined}
				filename={`deployment-${deployment.id}.log`}
				errorMessage="The deployment logs could not be loaded"
				notice={logsQuery.isRefetchError
					? LOG_REFRESH_FAILED_MESSAGE
					: undefined}
				noticeRetrying={logsQuery.isFetching}
				onNoticeRetry={logsQuery.refetch}
				class="min-h-80 flex-1"
			/>
		</div>
	{:else if list.openError}
		<Notice
			tone="error"
			title="Couldn't load this deployment"
			description={list.openError}
		/>
	{/if}
</ResourceDetailsPanel>

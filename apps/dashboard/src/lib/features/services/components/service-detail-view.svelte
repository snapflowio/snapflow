<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DatabaseEngine, ServiceKind } from '@snapflow/api-client';
import type { Snippet } from 'svelte';

interface ServiceDetailViewProps {
	kind: ServiceKind;
	projectId: string;
	environmentId: string;
	serviceId: string;
	databaseEngine?: DatabaseEngine;
	hasRepository?: boolean;
	children: Snippet;
}

const BACK_LABEL = 'Back to environment';
</script>

<script lang="ts">
import SectionError from '#lib/components/app/section-error.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import { environmentHref } from '#lib/features/environments/lib/environment-routes.ts';
import ServiceChangesBanner from '#lib/features/services/components/service-changes-banner.svelte';
import ServiceLinksMenu from '#lib/features/services/components/service-links-menu.svelte';
import {
	serviceDeployStatusBadge,
	serviceDeployStatusLabel,
	serviceDeployStatusVisible,
	serviceStateLabel,
} from '#lib/features/services/lib/service-details.ts';
import {
	ServiceDetail,
	setServiceDetail,
} from '#lib/features/services/state/service-detail.svelte.ts';

let {
	kind,
	projectId,
	environmentId,
	serviceId,
	databaseEngine,
	hasRepository = false,
	children,
}: ServiceDetailViewProps = $props();

const detail = setServiceDetail(
	new ServiceDetail(() => ({
		kind,
		projectId,
		environmentId,
		serviceId,
		databaseEngine,
		hasRepository,
	}))
);
const environmentPage = $derived(environmentHref(projectId, environmentId));

useSidebarPane(() =>
	detail.query.isLoadingError || detail.deleted
		? null
		: {
				label: detail.name,
				back: { label: detail.environmentName, href: environmentPage },
				groups: detail.paneGroups,
			}
);
provideModalContext();
</script>

{#if detail.deleted}
	<SectionError
		title="This service was deleted, or you can't see it any more"
		backHref={environmentPage}
		backLabel={BACK_LABEL}
	/>
{:else if detail.query.isLoadingError}
	<SectionError
		title="Couldn't load this service"
		details={detail.query.error?.message}
		backHref={environmentPage}
		backLabel={BACK_LABEL}
		onRetry={detail.query.refetch}
	/>
{:else if !detail.query.data}
	<ResourceWorkspace breadcrumbs={detail.breadcrumbs} title={detail.name}>
		<QueryFeedbackState
			query={detail.query}
			errorMessage="Couldn't load this service"
			loadingMessage="Loading the service"
		/>
	</ResourceWorkspace>
{:else}
	{@const service = detail.query.data}
	<ResourceWorkspace
		breadcrumbs={detail.breadcrumbs}
		title={service.name}
		query={detail.query}
		actions={detail.actions}
	>
		{#snippet status()}
			<ResourceStateBadge
				variant="pill"
				state={service.runtimeState}
				label={serviceStateLabel(service.runtimeState)}
			/>
			{#if serviceDeployStatusVisible(service)}
				<Badge variant={serviceDeployStatusBadge(service)} size="sm" dot>
					{serviceDeployStatusLabel(service)}
				</Badge>
			{/if}
		{/snippet}
		{#snippet trailing()}
			<ServiceLinksMenu {detail} />
			<ResourceRowActions actions={detail.moreActions} label="More actions" />
		{/snippet}
		<ServiceChangesBanner {detail} />
		{#if service.stateReason}
			<Notice tone="warning" title={service.stateReason} />
		{/if}
		{@render children()}
	</ResourceWorkspace>
{/if}

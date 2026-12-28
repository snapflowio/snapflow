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
import RecentDeploymentsCard from '#lib/features/deployments/components/recent-deployments-card.svelte';
import ServiceAccessCard from '#lib/features/services/components/overview/service-access-card.svelte';
import ServiceStatTiles from '#lib/features/services/components/overview/service-stat-tiles.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { access }: { access?: Snippet } = $props();

const detail = getServiceDetail();
</script>

<ServicePageFrame page={ServicePage.Overview}>
	<ServiceStatTiles {detail} />
	{#if access}
		{@render access()}
	{:else}
		<ServiceAccessCard {detail} />
	{/if}
	{#if detail.canReadDeployments}
		<RecentDeploymentsCard
			deployments={detail.latestDeployments}
			loading={detail.latestDeploymentsQuery.isPending}
			failed={detail.latestDeploymentsQuery.isLoadingError}
			viewAllHref={servicePageHref(
				detail.service,
				detail.projectId,
				ServicePage.Deployments
			)}
			deploymentHref={detail.deploymentHref}
		/>
	{/if}
</ServicePageFrame>

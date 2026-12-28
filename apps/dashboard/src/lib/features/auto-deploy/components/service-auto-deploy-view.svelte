<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application, Compose } from '@snapflow/api-client';
import type { ComponentProps } from 'svelte';
import type { SaveAutoDeploy } from '#lib/features/auto-deploy/lib/auto-deploy.ts';
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';

interface ServiceAutoDeployViewProps
	extends Pick<ComponentProps<typeof DeployWebhookCard>, 'refresh'> {
	detail: ServiceRecordDetail<Application | Compose> & {
		save: SaveAutoDeploy;
	};
	webhook: ComponentProps<typeof DeployWebhookCard>['query'];
}
</script>

<script lang="ts">
import AutoDeployCard from '#lib/features/auto-deploy/components/auto-deploy-card.svelte';
import DeployWebhookCard from '#lib/features/auto-deploy/components/deploy-webhook-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { detail, webhook, refresh }: ServiceAutoDeployViewProps = $props();

const service = getServiceDetail();
</script>

<ServicePageFrame page={ServicePage.AutoDeploy}>
	<ServiceRecordContent {detail}>
		{#snippet children(record)}
			<AutoDeployCard
				service={record}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
			{#if service.canDeploy}
				<DeployWebhookCard
					service={record}
					query={webhook}
					{refresh}
					canWrite={service.canWrite}
				/>
			{/if}
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>

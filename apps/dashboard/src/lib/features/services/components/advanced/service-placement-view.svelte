<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Service } from '@snapflow/api-client';
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';
import type { SaveServiceSettings } from '#lib/features/services/lib/service-settings.ts';

interface ServicePlacementViewProps {
	detail: ServiceRecordDetail<Service> & { save: SaveServiceSettings };
}
</script>

<script lang="ts">
import ServiceDeployTargetSection from '#lib/features/services/components/advanced/service-deploy-target-section.svelte';
import ServiceNetworkSection from '#lib/features/services/components/advanced/service-network-section.svelte';
import ServicePlacementSection from '#lib/features/services/components/advanced/service-placement-section.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { detail }: ServicePlacementViewProps = $props();

const service = getServiceDetail();
</script>

<ServicePageFrame page={ServicePage.Placement}>
	<ServicePlacementSection detail={service} />
	<ServiceRecordContent {detail}>
		{#snippet children(record)}
			<ServiceDeployTargetSection
				service={record}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
			<ServiceNetworkSection
				service={record}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application, Service } from '@snapflow/api-client';
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';

type RollbackSettings = Pick<Application, 'rollbackActive'>;

interface ServiceRollbackViewProps {
	detail: ServiceRecordDetail<Service & RollbackSettings> & {
		save: (change: RollbackSettings) => Promise<unknown>;
	};
}
</script>

<script lang="ts">
import RollbackSettingsCard from '#lib/features/deployments/components/rollback-settings-card.svelte';
import ServiceVersionsSection from '#lib/features/deployments/components/service-versions-section.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { detail }: ServiceRollbackViewProps = $props();

const service = getServiceDetail();
</script>

<ServicePageFrame page={ServicePage.Rollback}>
	<ServiceRecordContent {detail}>
		{#snippet children({ rollbackActive })}
			<RollbackSettingsCard
				{rollbackActive}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
		{/snippet}
	</ServiceRecordContent>
	{#if service.canRollback}
		<ServiceVersionsSection serviceId={service.serviceId} />
	{/if}
</ServicePageFrame>

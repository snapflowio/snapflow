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
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';

interface ServiceStorageViewProps {
	detail: ServiceRecordDetail<Application | Compose>;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { serviceVolumesQueryOptions } from '#lib/api/services/mounts.ts';
import ServiceDataVolumeCard from '#lib/features/services/components/advanced/service-data-volume-card.svelte';
import ServiceMountsSection from '#lib/features/services/components/advanced/service-mounts-section.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { detail }: ServiceStorageViewProps = $props();

const service = getServiceDetail();
const volumes = createQuery(() =>
	serviceVolumesQueryOptions(service.serviceId)
);
const usesVolumes = $derived((volumes.data?.length ?? 0) > 0);
</script>

<ServiceMountsSection detail={service}>
	<ServiceRecordContent {detail}>
		{#snippet children({ dataVolumeId })}
			{#if dataVolumeId !== null || usesVolumes}
				<ServiceDataVolumeCard
					{service}
					description="One disk that holds every volume of this service."
				/>
			{/if}
		{/snippet}
	</ServiceRecordContent>
</ServiceMountsSection>

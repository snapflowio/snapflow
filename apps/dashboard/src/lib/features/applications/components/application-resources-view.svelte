<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import ServiceResourcesSection from '#lib/features/services/components/advanced/service-resources-section.svelte';
import ServiceScalingSection from '#lib/features/services/components/advanced/service-scaling-section.svelte';
import ServiceUlimitsSection from '#lib/features/services/components/advanced/service-ulimits-section.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getApplicationDetail();
</script>

<ServicePageFrame page={ServicePage.Resources}>
	<ServiceRecordContent {detail}>
		{#snippet children(application)}
			{const section = $derived({
				settings: application,
				canWrite: service.canWrite,
				onSave: detail.save,
			})}
			<ServiceResourcesSection {...section} />
			<ServiceScalingSection {...section} />
			<ServiceUlimitsSection {...section} />
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>

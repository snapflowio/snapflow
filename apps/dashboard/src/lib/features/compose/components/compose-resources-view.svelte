<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getComposeDetail } from '#lib/features/compose/state/compose-detail.svelte.ts';
import ServiceResourcesSection from '#lib/features/services/components/advanced/service-resources-section.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getComposeDetail();
</script>

<ServicePageFrame page={ServicePage.Resources}>
	<ServiceRecordContent {detail}>
		{#snippet children(compose)}
			<ServiceResourcesSection
				settings={compose}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>

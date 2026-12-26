<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { ApplicationSourceType } from '@snapflow/api-client';
import ApplicationBuildCard from '#lib/features/applications/components/application-build-card.svelte';
import DeploymentCommandsCard from '#lib/features/applications/components/deployment-commands-card.svelte';
import ApplicationSourceSection from '#lib/features/applications/components/source/application-source-section.svelte';
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import ServiceCommandSection from '#lib/features/services/components/advanced/service-command-section.svelte';
import ServiceDeleteSection from '#lib/features/services/components/general/service-delete-section.svelte';
import ServiceDetailsCard from '#lib/features/services/components/general/service-details-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getApplicationDetail();
</script>

<ServicePageFrame page={ServicePage.General}>
	<ServiceRecordContent {detail}>
		{#snippet children(application)}
			<ServiceDetailsCard
				service={application}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
			<ApplicationSourceSection {application} canWrite={service.canWrite} />
			{#if application.sourceType !== ApplicationSourceType.Docker}
				<ApplicationBuildCard {application} canWrite={service.canWrite} />
			{/if}
			<ServiceCommandSection
				settings={application}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
			<DeploymentCommandsCard
				{application}
				canWrite={service.canWrite}
				onSave={detail.save}
			/>
		{/snippet}
	</ServiceRecordContent>
	<ServiceDeleteSection detail={service} />
</ServicePageFrame>

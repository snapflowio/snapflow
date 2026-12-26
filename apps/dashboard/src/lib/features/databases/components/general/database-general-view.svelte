<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import DatabaseArgumentsCard from '#lib/features/databases/components/general/database-arguments-card.svelte';
import DatabaseCredentialsCard from '#lib/features/databases/components/general/database-credentials-card.svelte';
import DatabaseDeleteSection from '#lib/features/databases/components/general/database-delete-section.svelte';
import DatabaseImageCard from '#lib/features/databases/components/general/database-image-card.svelte';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceDetailsCard from '#lib/features/services/components/general/service-details-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getDatabaseDetail();
</script>

<ServicePageFrame page={ServicePage.General}>
	<ServiceRecordContent {detail}>
		{#snippet children(database)}
			{const card = $derived({
				canWrite: service.canWrite,
				onSave: detail.save,
			})}
			<ServiceDetailsCard
				service={database}
				databaseEngine={database.engine}
				{...card}
			/>
			<DatabaseImageCard {database} {...card} />
			<DatabaseCredentialsCard {database} {service} />
			<DatabaseArgumentsCard {database} {...card} />
		{/snippet}
	</ServiceRecordContent>
	<DatabaseDeleteSection />
</ServicePageFrame>

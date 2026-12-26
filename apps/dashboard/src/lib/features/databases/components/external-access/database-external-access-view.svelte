<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import DatabaseTlsCard from '#lib/features/databases/components/external-access/database-tls-card.svelte';
import ExternalAddressCard from '#lib/features/databases/components/external-access/external-address-card.svelte';
import ExternalPortCard from '#lib/features/databases/components/external-access/external-port-card.svelte';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getDatabaseDetail();
</script>

<ServicePageFrame page={ServicePage.ExternalAccess}>
	<ServiceRecordContent {detail}>
		{#snippet children(database)}
			<ExternalPortCard {database} canWrite={service.canWrite} />
			{#if database.tlsSupported}
				<DatabaseTlsCard
					{database}
					canWrite={service.canWrite}
					onSave={detail.save}
				/>
			{/if}
			{#if database.externalPort !== null && service.canReadEnv}
				{#key database.externalPort}
					<ExternalAddressCard {database} />
				{/key}
			{/if}
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>

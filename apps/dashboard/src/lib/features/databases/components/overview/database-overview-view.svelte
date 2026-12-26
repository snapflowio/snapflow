<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import DatabaseConnectionCard from '#lib/features/databases/components/overview/database-connection-card.svelte';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceOverviewView from '#lib/features/services/components/overview/service-overview-view.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getDatabaseDetail();
</script>

{#snippet access()}
	<ServiceRecordContent {detail}>
		{#snippet children(database)}
			<DatabaseConnectionCard {database} {service} />
		{/snippet}
	</ServiceRecordContent>
{/snippet}

<ServiceOverviewView {access} />

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import DataVolumeCard from '#lib/features/databases/components/storage/data-volume-card.svelte';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceMountsSection from '#lib/features/services/components/advanced/service-mounts-section.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getDatabaseDetail();
</script>

<ServiceMountsSection detail={service}>
	<ServiceRecordContent {detail}>
		{#snippet children(database)}
			<DataVolumeCard {database} {service} />
		{/snippet}
	</ServiceRecordContent>
</ServiceMountsSection>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import DatabaseBackupsView from '#lib/features/backups/components/database-backups-view.svelte';
import { canDumpEngine } from '#lib/features/backups/lib/database-connection.ts';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { DATABASE_ENGINE_LABEL } from '#lib/features/services/lib/database-engine.ts';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import DatabaseArrowUp from '~icons/keyline-icons/database-arrow-up-two-tone';

const detail = getServiceDetail();
const source = getDatabaseDetail();
</script>

<ServiceRecordContent detail={source}>
	{#snippet children(database)}
		{#if canDumpEngine(database.engine)}
			<DatabaseBackupsView
				{detail}
				defaultDatabase={database.databaseName ?? ''}
			/>
		{:else}
			<ServicePageFrame page={ServicePage.Backups}>
				<EmptyState
					icon={DatabaseArrowUp}
					title={`${DATABASE_ENGINE_LABEL[database.engine]} has no dump backups`}
					description="Back up its data volume instead."
				>
					{#snippet actions()}
						<Chip
							variant="secondary"
							size="compact"
							href={servicePageHref(
								detail.service,
								detail.projectId,
								ServicePage.VolumeBackups
							)}
						>
							Open volume backups
						</Chip>
					{/snippet}
				</EmptyState>
			</ServicePageFrame>
		{/if}
	{/snippet}
</ServiceRecordContent>

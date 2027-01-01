<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Database } from '@snapflow/api-client';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import RebuildDatabaseModal from '#lib/features/databases/components/general/rebuild-database-modal.svelte';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceDeleteSection from '#lib/features/services/components/general/service-delete-section.svelte';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { goto } from '$app/navigation';
import Hammer from '~icons/keyline-icons/hammer-two-tone';

const service = getServiceDetail();
const detail = getDatabaseDetail();

async function rebuild(database: Database): Promise<void> {
	const deployment = await modals.open(
		RebuildDatabaseModal,
		{ database },
		{ size: ModalSize.Sm }
	);
	if (deployment && service.canReadDeployments) {
		void goto(service.deploymentHref(deployment.id));
	}
}
</script>

<ServiceDeleteSection detail={service}>
	{#if service.canDeploy && detail.query.data}
		{const database = $derived(detail.query.data)}
		<SettingsRow
			label="Rebuild database"
			description="Starts the database over with an empty data volume. Use it when the data is broken or you want a clean start."
		>
			<Chip
				variant="destructive-secondary"
				leftIcon={Hammer}
				onclick={() => void rebuild(database)}
			>
				Rebuild database
			</Chip>
		</SettingsRow>
	{/if}
</ServiceDeleteSection>

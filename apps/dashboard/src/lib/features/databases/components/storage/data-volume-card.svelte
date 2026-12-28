<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Database, Volume } from '@snapflow/api-client';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface DataVolumeCardProps {
	database: Database;
	service: ServiceDetail;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { usableDatabaseVolumesQueryOptions } from '#lib/api/databases.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import ServiceDataVolumeCard from '#lib/features/services/components/advanced/service-data-volume-card.svelte';
import {
	DATABASE_ENGINE_LABEL,
	databaseDataLabel,
} from '#lib/features/services/lib/database-engine.ts';
import { goto } from '$app/navigation';
import ChangeDataVolumeModal from './change-data-volume-modal.svelte';

let { database, service }: DataVolumeCardProps = $props();

const permission = getOrganizationPermission();
const canChange = $derived(
	service.canWrite && service.canDeploy && permission.can({ volumes: ['read'] })
);
const usableQuery = createQuery(() => ({
	...usableDatabaseVolumesQueryOptions(database.id),
	enabled: canChange,
}));
const usable = $derived(usableQuery.data ?? []);
const engine = $derived(DATABASE_ENGINE_LABEL[database.engine]);

async function change(): Promise<void> {
	const deployment = await modals.open(ChangeDataVolumeModal, {
		database,
		volumes: usable,
	});
	if (deployment && service.canReadDeployments) {
		void goto(service.deploymentHref(deployment.id));
	}
}
</script>

{#snippet actions()}
	{#if canChange && usable.length > 0}
		<Chip variant="secondary" size="compact" onclick={() => void change()}>
			Use existing data
		</Chip>
	{/if}
{/snippet}

{#snippet rows({ databaseData }: Volume)}
	<SettingsRow label="Last used by">
		{databaseData ? databaseDataLabel(databaseData) : 'Not started yet'}
	</SettingsRow>
{/snippet}

{#snippet note()}
	{#if canChange && usableQuery.data?.length === 0}
		<SettingsNote>
			<p class="text-pretty text-(--text-muted) text-sm">
				No other volume holds {engine} data. When you rebuild or delete a
				{engine}
				database and keep its volume, you can use that data here.
			</p>
		</SettingsNote>
	{/if}
{/snippet}

<ServiceDataVolumeCard
	{service}
	description="The volume that holds the data of this database."
	{actions}
	{rows}
	{note}
/>

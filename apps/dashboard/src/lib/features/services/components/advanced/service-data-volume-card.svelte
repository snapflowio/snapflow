<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Volume } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ServiceDataVolumeCardProps {
	service: ServiceDetail;
	description: string;
	actions?: Snippet;
	rows?: Snippet<[Volume]>;
	note?: Snippet;
}
</script>

<script lang="ts">
import { VolumeState } from '@snapflow/api-client';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { growServiceDataVolumeMutationOptions } from '#lib/api/services/mounts.ts';
import { serviceDataVolumeQueryOptions } from '#lib/api/volumes.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import GrowVolumeModal from '#lib/features/volumes/components/grow-volume-modal.svelte';
import {
	canGrowVolume,
	volumeSizeLabel,
} from '#lib/features/volumes/lib/volume-size.ts';
import { volumeHref } from '#lib/features/volumes/lib/volumes-list.ts';

let { service, description, actions, rows, note }: ServiceDataVolumeCardProps =
	$props();

const permission = getOrganizationPermission();
const query = createQuery(() =>
	serviceDataVolumeQueryOptions(service.serviceId)
);
const volume = $derived(query.data?.volume ?? null);
const growable = $derived(
	service.canWrite &&
		service.canDeploy &&
		query.data !== undefined &&
		(volume === null || canGrowVolume(volume))
);
const waitsForDeployment = $derived(
	volume !== null &&
		volume.targetSizeGiB !== null &&
		volume.state === VolumeState.Ready &&
		!service.deploying
);
const growth = createMutation(() =>
	growServiceDataVolumeMutationOptions(service.serviceId)
);

async function grow(sizeGiB: number): Promise<void> {
	const { deployment } = await growth.mutateAsync({ sizeGiB });
	if (deployment) service.showDeployment(deployment);
}

function openGrow(): void {
	const restarts =
		volume !== null &&
		!service.stopped &&
		service.changesQuery.data?.deployed !== false;
	void modals.open(GrowVolumeModal, {
		volume,
		title: volume ? 'Grow data volume' : 'Set data volume size',
		description: volume
			? 'All data stays on the volume.'
			: 'The first deployment uses a volume of this size.',
		submitLabel: volume ? 'Grow volume' : 'Save size',
		notice: restarts
			? {
					title: `${service.name} restarts.`,
					description:
						'It is offline while the volume grows, then the same version starts again.',
				}
			: null,
		onGrow: grow,
	});
}
</script>

{#snippet cardActions()}
	{@render actions?.()}
	{#if growable}
		<Chip
			variant="secondary"
			size="compact"
			disabled={service.deploying}
			onclick={openGrow}
		>
			{volume ? 'Grow' : 'Set size'}
		</Chip>
	{/if}
{/snippet}

<SectionCard
	title="Data volume"
	{description}
	actions={cardActions}
	body="flush"
>
	<SettingsRows>
		<QueryView
			{query}
			errorMessage="Couldn't load the data volume"
			loadingMessage="Loading the data volume"
			class="py-4"
		>
			{#if volume}
				<SettingsRow label="Volume">
					{#if permission.can({ volumes: ['read'] })}
						<a
							href={volumeHref(volume.id)}
							class="min-w-0 truncate rounded-sm text-link outline-none focus-visible:focus-ring"
						>
							{volume.name}
						</a>
					{:else}
						<span class="min-w-0 truncate">{volume.name}</span>
					{/if}
				</SettingsRow>
				<SettingsRow label="Status">
					<ResourceStateBadge
						state={volume.state}
						errorReason={volume.errorReason}
					/>
				</SettingsRow>
				<SettingsRow label="Size">{volumeSizeLabel(volume)}</SettingsRow>
				{@render rows?.(volume)}
				<SettingsRow label="Last backup">
					{#if volume.lastBackupAt}
						<Timestamp value={volume.lastBackupAt} />
					{:else}
						<span class="text-(--text-muted)">Never</span>
					{/if}
				</SettingsRow>
				{#if waitsForDeployment}
					<SettingsNote>
						<p class="text-pretty text-(--text-muted) text-sm">
							The next deployment grows this volume.
						</p>
					</SettingsNote>
				{/if}
			{:else}
				<SettingsNote>
					<p class="text-pretty text-(--text-muted) text-sm">
						The first deployment creates an empty volume of
						{VOLUME_SIZE_LIMITS.DEFAULT_GIB}
						GiB, unless you set another size.
					</p>
				</SettingsNote>
			{/if}
			{@render note?.()}
		</QueryView>
	</SettingsRows>
</SectionCard>

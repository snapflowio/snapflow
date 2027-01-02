<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ContainerRegistry } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deletePlatformRegistryMutationOptions,
	platformRegistriesQueryOptions,
	updatePlatformRegistryMutationOptions,
} from '#lib/api/admin/platform-settings.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import { copyId } from '#lib/features/admin/lib/lists/admin-list.ts';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import EditRegistryModal from '#lib/features/registries/components/edit-registry-modal.svelte';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Container from '~icons/keyline-icons/container-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import CreatePlatformRegistryModal from './create-platform-registry-modal.svelte';

const registriesQuery = createQuery(() => platformRegistriesQueryOptions());
const update = createMutation(() => updatePlatformRegistryMutationOptions());
const remove = createMutation(() => deletePlatformRegistryMutationOptions());

function openCreate(): void {
	void modals.open(CreatePlatformRegistryModal, {});
}

function openEdit(registry: ContainerRegistry): void {
	void modals.open(EditRegistryModal, {
		registry,
		platform: true,
		onEditRegistry: (changes) => update.mutateAsync({ changes, registry }),
	});
}

function confirmDelete(registry: ContainerRegistry): void {
	void confirm({
		title: 'Delete registry',
		text: [
			'Are you sure you want to delete ',
			{ text: registry.registryName, bold: true },
			'? ',
			{
				text: 'Images from this registry are pulled without credentials afterwards.',
				error: true,
			},
		],
		confirmLabel: 'Delete registry',
		tone: ConfirmTone.Danger,
		action: () => remove.mutateAsync(registry),
	});
}
</script>

<SectionCard
	title="Platform registries"
	description="Credentials the platform pulls public images with, such as a Docker Hub account."
>
	<QueryView
		errorMessage={adminLoadErrorMessage(
			registriesQuery.error,
			'platform registries'
		)}
		loadingMessage="Loading platform registries"
		query={registriesQuery}
	>
		{#snippet children(registries)}
			{#each registries as registry (registry.id)}
				<SettingsResourceRow
					title={registry.registryName}
					meta={registry.registryUrl}
					icon={Container}
					actionsLabel={`${registry.registryName} actions`}
					actions={[
						{
							icon: Pen,
							label: 'Edit',
							onSelect: () => openEdit(registry),
						},
						{
							icon: Copy,
							label: 'Copy ID',
							onSelect: () => copyId(registry.id),
						},
						{
							icon: Bin2,
							label: 'Delete',
							destructive: true,
							onSelect: () => confirmDelete(registry),
						},
					]}
				/>
			{:else}
				<SettingsGroupCell tone="muted"
					>No platform registries yet.</SettingsGroupCell
				>
			{/each}
			<SettingsGroupCell>
				<Chip
					variant="secondary"
					size="compact"
					leftIcon={Plus}
					onclick={openCreate}
				>
					Add registry
				</Chip>
			</SettingsGroupCell>
		{/snippet}
	</QueryView>
</SectionCard>

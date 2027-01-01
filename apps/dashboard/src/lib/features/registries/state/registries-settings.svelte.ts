/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerRegistry } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deleteRegistryMutationOptions,
	registriesQueryOptions,
	testStoredRegistryMutationOptions,
	updateRegistryMutationOptions,
} from '#lib/api/registries.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import {
	ACKNOWLEDGE_FRICTION,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateRegistryModal from '#lib/features/registries/components/create-registry-modal.svelte';
import EditRegistryModal from '#lib/features/registries/components/edit-registry-modal.svelte';
import { deleteRegistryCopy } from '#lib/features/registries/lib/registry-confirm-copy.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import PlugZap from '~icons/keyline-icons/plug-zap-two-tone';

const CREATE_OPTIONS = { size: ModalSize.Lg } as const;

export class RegistriesSettings {
	readonly #permission = getOrganizationPermission();
	readonly #removal = createMutation(() => deleteRegistryMutationOptions());
	readonly #test = createMutation(() => testStoredRegistryMutationOptions());
	readonly #update = createMutation(() => updateRegistryMutationOptions());
	readonly query = createQuery(() => registriesQueryOptions());

	readonly canWrite = $derived(this.#permission.can({ registries: ['write'] }));
	readonly canDelete = $derived(
		this.#permission.can({ registries: ['delete'] })
	);
	readonly registries: readonly ContainerRegistry[] = $derived(
		this.query.data ?? []
	);
	readonly create: ResourceCreateAction | undefined = $derived(
		this.canWrite
			? {
					label: 'Add registry',
					onSelect: () =>
						void modals.open(CreateRegistryModal, {}, CREATE_OPTIONS),
				}
			: undefined
	);

	edit = (registry: ContainerRegistry): void => {
		void modals.open(EditRegistryModal, {
			registry,
			onEditRegistry: (body) =>
				this.#update.mutateAsync({ path: { id: registry.id }, body }),
		});
	};

	confirmDelete = (registry: ContainerRegistry): void => {
		void confirm({
			...deleteRegistryCopy(registry),
			tone: ConfirmTone.Danger,
			friction: ACKNOWLEDGE_FRICTION,
			action: async () => {
				await this.#removal.mutateAsync(registry);
				toast.success(`Deleted ${registry.registryName}`);
			},
		});
	};

	rowActions = (registry: ContainerRegistry): ResourceRowAction[] => [
		{
			icon: PlugZap,
			label: 'Test login',
			onSelect: () => this.#test.mutate({ path: { id: registry.id } }),
		},
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(registry.id, 'registry ID'),
		},
		{
			icon: Pen,
			label: 'Edit',
			visible: this.canWrite,
			onSelect: () => this.edit(registry),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete,
			onSelect: () => this.confirmDelete(registry),
		},
	];
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Destination } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	destinationsQueryOptions,
	testStoredDestinationMutationOptions,
} from '#lib/api/destinations.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import DeleteDestinationModal from '#lib/features/destinations/components/delete-destination-modal.svelte';
import DestinationModal from '#lib/features/destinations/components/destination-modal.svelte';
import EncryptionKeyModal from '#lib/features/destinations/components/encryption-key-modal.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import PlugZap from '~icons/keyline-icons/plug-zap-two-tone';

const CONFIRM_OPTIONS = { size: ModalSize.Sm } as const;

export class DestinationsSettings {
	readonly #permission = getOrganizationPermission();
	readonly #test = createMutation(() => testStoredDestinationMutationOptions());
	readonly query = createQuery(() => destinationsQueryOptions());

	readonly canWrite = $derived(
		this.#permission.can({ destinations: ['write'] })
	);
	readonly canDelete = $derived(
		this.#permission.can({ destinations: ['delete'] })
	);
	readonly destinations: readonly Destination[] = $derived(
		this.query.data ?? []
	);
	readonly create: ResourceCreateAction | undefined = $derived(
		this.canWrite
			? { label: 'Add destination', onSelect: () => this.edit(null) }
			: undefined
	);

	edit = (destination: Destination | null): void => {
		void modals.open(DestinationModal, { destination });
	};

	rowActions = (destination: Destination): ResourceRowAction[] => [
		{
			icon: PlugZap,
			label: 'Test connection',
			onSelect: () =>
				this.#test.mutate({ path: { destinationId: destination.id } }),
		},
		{
			icon: KeyRound,
			label: 'Show encryption key',
			visible: this.canWrite && destination.encryptionRecipient !== null,
			onSelect: () => void modals.open(EncryptionKeyModal, { destination }),
		},
		{
			icon: Pen,
			label: 'Edit',
			visible: this.canWrite,
			onSelect: () => this.edit(destination),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete,
			onSelect: () =>
				void modals.open(
					DeleteDestinationModal,
					{ destination },
					CONFIRM_OPTIONS
				),
		},
	];
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Copy from '@lucide/svelte/icons/copy';
import Pencil from '@lucide/svelte/icons/pencil';
import type { SshKey } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deleteSshKeyMutationOptions,
	sshKeysQueryOptions,
} from '#lib/api/ssh-keys.ts';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import SshKeyModal from '#lib/features/ssh-keys/components/ssh-key-modal.svelte';
import { deleteSshKeyCopy } from '#lib/features/ssh-keys/lib/ssh-key-form.ts';

export class SshKeysSettings {
	readonly #permission = getOrganizationPermission();
	readonly #removal = createMutation(() => deleteSshKeyMutationOptions());
	readonly query = createQuery(() => sshKeysQueryOptions());

	readonly canWrite = $derived(this.#permission.can({ ssh_keys: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ ssh_keys: ['delete'] }));
	readonly sshKeys: readonly SshKey[] = $derived(this.query.data ?? []);
	readonly create: ResourceCreateAction | undefined = $derived(
		this.canWrite
			? { label: 'Add SSH key', onSelect: () => this.open(null) }
			: undefined
	);

	open = (sshKey: SshKey | null): void => {
		void modals.open(SshKeyModal, { sshKey });
	};

	confirmDelete = async (sshKey: SshKey): Promise<void> => {
		const deleted = await confirm({
			...deleteSshKeyCopy(sshKey),
			tone: ConfirmTone.Danger,
			action: () => this.#removal.mutateAsync(sshKey),
		});
		if (deleted) toast.success(`Deleted ${sshKey.name}`);
	};

	rowActions = (sshKey: SshKey): ResourceRowAction[] => [
		{
			icon: Copy,
			label: 'Copy public key',
			onSelect: () => void copyWithToast(sshKey.publicKey, 'public key'),
		},
		{
			icon: Pencil,
			label: 'Edit',
			visible: this.canWrite,
			onSelect: () => this.open(sshKey),
		},
		{
			icon: Trash,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete,
			onSelect: () => void this.confirmDelete(sshKey),
		},
	];
}

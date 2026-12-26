/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SshKnownHost } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deleteSshKnownHostMutationOptions,
	sshKnownHostsQueryOptions,
} from '#lib/api/ssh-keys.ts';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { deleteKnownHostCopy } from '#lib/features/ssh-keys/lib/known-host-confirm-copy.ts';

export class KnownHosts {
	readonly #permission = getOrganizationPermission();
	readonly #removal = createMutation(() => deleteSshKnownHostMutationOptions());
	readonly query = createQuery(() => sshKnownHostsQueryOptions());
	readonly canDelete = $derived(this.#permission.can({ ssh_keys: ['delete'] }));
	readonly records: readonly SshKnownHost[] = $derived(this.query.data ?? []);

	confirmDelete = async (knownHost: SshKnownHost): Promise<void> => {
		const deleted = await confirm({
			...deleteKnownHostCopy(knownHost),
			tone: ConfirmTone.Danger,
			action: () => this.#removal.mutateAsync(knownHost),
		});
		if (deleted) toast.success(`Deleted the host key of ${knownHost.host}`);
	};

	rowActions = (knownHost: SshKnownHost): ResourceRowAction[] => [
		{
			icon: Trash,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete,
			onSelect: () => void this.confirmDelete(knownHost),
		},
	];
}

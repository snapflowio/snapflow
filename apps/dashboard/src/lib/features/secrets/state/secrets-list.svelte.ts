/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Secret } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	allSecretsQueryOptions,
	deleteSecretMutationOptions,
} from '#lib/api/secrets.ts';
import { ClientPagination } from '#lib/components/resource/resource-client-pagination.svelte.ts';
import {
	activeSort,
	resourceListSortConfig,
	sortRows,
} from '#lib/components/resource/resource-list.ts';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateSecretModal from '#lib/features/secrets/components/create-secret-modal.svelte';
import EditSecretModal from '#lib/features/secrets/components/edit-secret-modal.svelte';
import SecretVersionModal from '#lib/features/secrets/components/secret-version-modal.svelte';
import { deleteSecretCopy } from '#lib/features/secrets/lib/secret-confirm-copy.ts';
import {
	matchesSecret,
	SECRET_PANEL_PARAM,
	SECRET_SORT_ACCESSORS,
	SECRET_SORT_OPTIONS,
	secretsSearchSchema,
} from '#lib/features/secrets/lib/secrets-list.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import RotateCw from '~icons/keyline-icons/rotate-cw-two-tone';

const SHEET = { size: ModalSize.Sheet } as const;

export class SecretsList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(secretsSearchSchema);

	readonly search = this.#params.text('search');
	readonly secretsQuery = createQuery(() => allSecretsQueryOptions());
	readonly deleteMutation = createMutation(() => deleteSecretMutationOptions());

	readonly canWrite = $derived(this.#permission.can({ secrets: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ secrets: ['delete'] }));
	readonly #sort = $derived(
		activeSort(this.#params.current.sort, this.#params.current.dir)
	);
	readonly secrets: readonly Secret[] = $derived.by(() => {
		const filtered = (this.secretsQuery.data ?? []).filter((secret) =>
			matchesSecret(secret, this.search.value)
		);
		return sortRows(filtered, this.#sort, SECRET_SORT_ACCESSORS);
	});
	readonly pagination = new ClientPagination(
		() => this.secrets,
		() => [this.search.value, this.#sort]
	);
	readonly panel = new OpenRowParam(
		() => this.secrets,
		(secret) => secret.id,
		{ param: SECRET_PANEL_PARAM, pushOnSwitch: true }
	);
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			SECRET_SORT_OPTIONS,
			this.#sort,
			(column, direction) => {
				void this.#params.update({ sort: column, dir: direction });
			}
		)
	);

	openCreate = (): void => {
		void modals.open(CreateSecretModal, {}, SHEET);
	};

	clearSearch = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '' });
	};

	confirmDelete = (secret: Secret): void => {
		void confirm({
			...deleteSecretCopy(secret),
			tone: ConfirmTone.Danger,
			friction: { typeName: secret.name },
			action: async () => {
				await this.deleteMutation.mutateAsync(secret);
				if (this.panel.openId === secret.id) this.panel.close();
			},
		});
	};

	rowActions = (secret: Secret): ResourceRowAction[] => [
		{
			icon: Pen,
			label: 'Edit',
			onSelect: () => {
				void modals.open(EditSecretModal, { secret }, SHEET);
			},
			visible: this.canWrite,
		},
		{
			icon: RotateCw,
			label: 'Rotate value',
			onSelect: () => {
				void modals.open(SecretVersionModal, { secret });
			},
			visible: this.canWrite,
		},
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(secret.id, 'secret ID'),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			onSelect: () => this.confirmDelete(secret),
			visible: this.canDelete,
		},
	];

	contextActions = (rowId: string | null): ResourceRowAction[] => {
		if (rowId === null) {
			return [
				{
					icon: Plus,
					label: 'New secret',
					onSelect: this.openCreate,
					visible: this.canWrite,
				},
			];
		}
		const secret = this.secrets.find((candidate) => candidate.id === rowId);
		return secret ? this.rowActions(secret) : [];
	};
}

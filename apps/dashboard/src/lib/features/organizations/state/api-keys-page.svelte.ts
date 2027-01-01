/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	type ApiKeyChange,
	type ApiKeyListItem,
	apiKeysQueryOptions,
	deleteApiKeyMutationOptions,
	updateApiKeyMutationOptions,
} from '#lib/api/organizations/api-keys.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { auditApiKeyHref } from '#lib/features/audit/lib/audit-list.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import ApiKeyBudgetModal from '#lib/features/organizations/components/api-keys/api-key-budget-modal.svelte';
import RenameApiKeyModal from '#lib/features/organizations/components/rename-api-key-modal.svelte';
import {
	apiKeyProjectLimit,
	apiKeyStatus,
} from '#lib/features/organizations/lib/api-key-display.ts';
import {
	apiKeysSearchSchema,
	deleteApiKeyCopy,
	matchesApiKey,
} from '#lib/features/organizations/lib/api-keys-page.ts';
import { ApiKeyCreation } from '#lib/features/organizations/state/api-key-creation.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { afterNavigate, goto } from '$app/navigation';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Gauge from '~icons/keyline-icons/gauge-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';

function expiredRank(apiKey: ApiKeyListItem): number {
	return Number(apiKeyStatus(apiKey) === 'expired');
}

export class ApiKeysPage {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
	readonly #organizationId = $derived(this.#auth.activeOrganizationId ?? '');

	readonly #params = new SearchParams(apiKeysSearchSchema);
	readonly search = this.#params.text('search');
	readonly apiKeysQuery = createQuery(() =>
		apiKeysQueryOptions(this.#organizationId)
	);
	readonly updateMutation = createMutation(() =>
		updateApiKeyMutationOptions(this.#organizationId)
	);
	readonly removeMutation = createMutation(() =>
		deleteApiKeyMutationOptions(this.#organizationId)
	);

	readonly #canUpdate = $derived(this.#permission.can({ apiKey: ['update'] }));
	readonly canEditBudget = $derived(this.#canUpdate);
	readonly #canDelete = $derived(this.#permission.can({ apiKey: ['delete'] }));
	readonly #canViewAudit = $derived(
		this.#permission.can({ audit_logs: ['read'] })
	);
	readonly allKeys = $derived(this.apiKeysQuery.data ?? []);
	readonly apiKeys = $derived(
		this.allKeys
			.filter((apiKey) => matchesApiKey(apiKey, this.search.value))
			.toSorted((left, right) => expiredRank(left) - expiredRank(right))
	);
	readonly creation = new ApiKeyCreation(() =>
		this.allKeys.some(({ projectIds }) => projectIds !== null)
	);
	readonly create: ResourceCreateAction = $derived({
		label: 'Create API key',
		disabled: this.creation.disabledReason !== undefined,
		disabledReason: this.creation.disabledReason,
		onSelect: () => void this.creation.show(),
	});

	projectLimit = ({ projectIds }: ApiKeyListItem): string | null =>
		projectIds &&
		apiKeyProjectLimit(
			projectIds,
			new Map(
				this.creation.projectOptions?.map(({ label, value }) => [value, label])
			)
		);

	constructor() {
		afterNavigate(() => {
			if (this.#params.current.create) void this.#createFromUrl();
		});
	}

	#createFromUrl = async (): Promise<void> => {
		await this.#params.update({ create: undefined });
		await this.creation.show();
	};

	saveChange = (change: ApiKeyChange): void => {
		this.updateMutation.mutate(change);
	};

	openRename = (apiKey: ApiKeyListItem): void => {
		void modals.open(RenameApiKeyModal, {
			apiKey,
			onRename: (target, name) =>
				this.updateMutation.mutateAsync({ apiKey: target, name }),
		});
	};

	openBudget = (apiKey: ApiKeyListItem): void => {
		void modals.open(ApiKeyBudgetModal, {
			apiKey,
			canEdit: this.canEditBudget,
		});
	};

	requestDelete = (apiKey: ApiKeyListItem): void => {
		void confirm({
			...deleteApiKeyCopy(apiKey),
			tone: ConfirmTone.Danger,
			action: () => this.removeMutation.mutateAsync(apiKey),
		});
	};

	rowActions = (apiKey: ApiKeyListItem): ResourceRowAction[] => [
		{
			icon: Copy,
			label: 'Copy prefix',
			visible: Boolean(apiKey.start),
			onSelect: () => void copyWithToast(apiKey.start ?? '', 'key prefix'),
		},
		{
			icon: Pen,
			label: 'Rename',
			onSelect: () => this.openRename(apiKey),
			visible: this.#canUpdate,
		},
		{
			icon: Gauge,
			label: 'Budget',
			onSelect: () => this.openBudget(apiKey),
		},
		{
			icon: History,
			label: 'View activity',
			visible: this.#canViewAudit,
			onSelect: () => void goto(auditApiKeyHref(apiKey.id)),
		},
		{
			icon: apiKey.enabled ? Pause : Play,
			label: apiKey.enabled ? 'Disable' : 'Enable',
			onSelect: () => this.saveChange({ apiKey, enabled: !apiKey.enabled }),
			visible: this.#canUpdate,
		},
		{
			icon: Ban,
			label: 'Revoke',
			destructive: true,
			visible: this.#canDelete,
			onSelect: () => this.requestDelete(apiKey),
		},
	];
}

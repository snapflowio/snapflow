/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProvider } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	connectGitProviderMutationOptions,
	deleteGitProviderMutationOptions,
	gitProvidersQueryOptions,
	testGitProviderMutationOptions,
	updateGitProviderMutationOptions,
} from '#lib/api/git-providers.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import GitProviderModal from '#lib/features/git-providers/components/git-provider-modal.svelte';
import { deleteGitProviderCopy } from '#lib/features/git-providers/lib/git-provider-form.ts';
import {
	gitProviderReturnNotice,
	gitProviderReturnSchema,
} from '#lib/features/git-providers/lib/git-provider-return.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import FolderCode from '~icons/keyline-icons/folder-code-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import PlugZap from '~icons/keyline-icons/plug-zap-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';
import Users from '~icons/keyline-icons/users-two-tone';

const MODAL_OPTIONS = { size: ModalSize.Lg } as const;

function pageAction(
	label: string,
	icon: ResourceRowAction['icon'],
	url: string | null
): ResourceRowAction {
	return {
		label,
		icon,
		visible: url !== null,
		onSelect: () => {
			if (url) window.open(url, '_blank', 'noopener');
		},
	};
}

export class GitProvidersSettings {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(gitProviderReturnSchema);
	readonly #removal = createMutation(() => deleteGitProviderMutationOptions());
	readonly #connect = createMutation(() => connectGitProviderMutationOptions());
	readonly #test = createMutation(() => testGitProviderMutationOptions());
	readonly #update = createMutation(() => updateGitProviderMutationOptions());
	readonly query = createQuery(() => gitProvidersQueryOptions());

	readonly canWrite = $derived(
		this.#permission.can({ git_providers: ['write'] })
	);
	readonly canDelete = $derived(
		this.#permission.can({ git_providers: ['delete'] })
	);
	readonly providers: readonly GitProvider[] = $derived(this.query.data ?? []);
	readonly notice = $derived(
		this.query.data !== undefined
			? gitProviderReturnNotice(this.#params.current, this.providers)
			: null
	);
	readonly create: ResourceCreateAction | undefined = $derived(
		this.canWrite
			? {
					label: 'Add git provider',
					onSelect: () => void this.openEditor(null),
				}
			: undefined
	);

	dismissNotice = (): void => {
		void this.#params.update({
			connected: undefined,
			pending: undefined,
			error: undefined,
		});
	};

	connect = ({ id, name }: GitProvider): void => {
		this.#connect.mutate(
			{ path: { gitProviderId: id } },
			{
				onSuccess: ({ url }) => {
					if (url) window.location.assign(url);
					else toast.success(`${name} is connected`);
				},
			}
		);
	};

	openEditor = async (provider: GitProvider | null): Promise<void> => {
		const saved = await modals.open(
			GitProviderModal,
			{ provider },
			MODAL_OPTIONS
		);
		if (saved && !provider) this.connect(saved);
	};

	confirmDelete = (provider: GitProvider): void => {
		void confirm({
			...deleteGitProviderCopy(provider),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.#removal.mutateAsync(provider);
				toast.success(`Deleted ${provider.name}`);
			},
		});
	};

	rowActions = (provider: GitProvider): ResourceRowAction[] => {
		const path = { gitProviderId: provider.id };
		const shared = provider.sharedWithOrganization;
		const manageable = provider.canManage && this.canWrite;
		return [
			{
				icon: RefreshCw,
				label: provider.connected ? 'Reconnect' : 'Connect',
				visible: manageable,
				onSelect: () => this.connect(provider),
			},
			{
				icon: PlugZap,
				label: 'Test connection',
				visible: provider.connected,
				onSelect: () => this.#test.mutate({ path }),
			},
			pageAction(
				'Choose repositories on GitHub',
				FolderCode,
				provider.installationUrl
			),
			pageAction('Open the GitHub App', SquareArrowOutUpRight, provider.appUrl),
			{
				icon: Users,
				label: shared ? 'Stop sharing' : 'Share with the organization',
				visible: manageable,
				onSelect: () =>
					this.#update.mutate({
						path,
						body: { sharedWithOrganization: !shared },
					}),
			},
			{
				icon: Pen,
				label: 'Edit',
				visible: provider.canManage && this.canWrite,
				onSelect: () => void this.openEditor(provider),
			},
			{
				icon: Bin2,
				label: 'Delete',
				destructive: true,
				visible: provider.canManage && this.canDelete,
				onSelect: () => this.confirmDelete(provider),
			},
		];
	};
}

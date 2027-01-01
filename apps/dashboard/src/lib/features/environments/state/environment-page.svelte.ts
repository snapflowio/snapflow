/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ServiceListItem } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { PersistedState } from 'runed';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import {
	environmentServicesQueryOptions,
	ServiceBulkAction,
} from '#lib/api/services/services.ts';
import { CollectionView } from '#lib/components/resource/collection-view.ts';
import type { ResourceBulkAction } from '#lib/components/resource/resource-bulk-action-bar.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ResourceSelection } from '#lib/components/resource/resource-selection.svelte.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	environmentVariablesHref,
	projectVariablesHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import DuplicateProjectModal from '#lib/features/projects/components/duplicate-project-modal.svelte';
import ChangeServicesModal from '#lib/features/services/components/modals/change-services-modal.svelte';
import DeleteServicesModal from '#lib/features/services/components/modals/delete-services-modal.svelte';
import MoveServicesModal from '#lib/features/services/components/modals/move-services-modal.svelte';
import { isServiceStopped } from '#lib/features/services/lib/service-lifecycle.ts';
import { goto } from '$app/navigation';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FolderArrowRight from '~icons/keyline-icons/folder-arrow-right-two-tone';
import FolderOpen from '~icons/keyline-icons/folder-open-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';
import { ServiceCollection } from './service-collection.svelte.ts';

const VIEW_STORAGE_KEY = 'snapflow-environment-view';
const ENVIRONMENT_LABEL = 'Environment';
const DUPLICATE_OPTIONS = { size: ModalSize.Lg } as const;

type FailedServiceIds = readonly string[];

interface EnvironmentPageArgs {
	projectId: string;
	environmentId: string;
}

export class EnvironmentPage {
	readonly #permission = getOrganizationPermission();
	readonly #args: () => EnvironmentPageArgs;

	readonly view = new PersistedState<CollectionView>(
		VIEW_STORAGE_KEY,
		CollectionView.Table
	);
	readonly projectQuery;
	readonly environmentQuery;
	readonly servicesQuery;

	readonly canCreate = $derived(this.#permission.can({ services: ['write'] }));
	readonly canCreateSandbox = $derived(
		this.#permission.can({ sandboxes: ['write'] })
	);
	readonly canReadSandboxes = $derived(
		this.#permission.can({ sandboxes: ['read'] })
	);
	readonly canMove = $derived(
		this.#permission.can({ services: ['write'], environments: ['read'] })
	);
	readonly canDeploy = $derived(this.#permission.can({ services: ['deploy'] }));
	readonly canDelete = $derived(this.#permission.can({ services: ['delete'] }));
	readonly canDuplicate = $derived(
		this.#permission.can({ projects: ['write'] }) &&
			this.#permission.can({ services: ['write'] })
	);
	readonly canReadEnv = $derived(this.#permission.can({ env_vars: ['read'] }));
	readonly list = new ServiceCollection(() => ({
		services: this.servicesQuery.data ?? [],
		acrossProjects: false,
	}));
	readonly variablesActions: readonly ResourceRowAction[] = $derived([
		{
			icon: Layers,
			label: 'Environment variables',
			visible: this.canReadEnv,
			onSelect: () => {
				const { projectId, environmentId } = this.#args();
				void goto(environmentVariablesHref(projectId, environmentId));
			},
		},
		{
			icon: FolderOpen,
			label: 'Project variables',
			visible: this.canReadEnv,
			onSelect: () => void goto(projectVariablesHref(this.#args().projectId)),
		},
	]);
	readonly selection = new ResourceSelection(
		() => this.list.shown,
		(service) => service.id
	);
	readonly selecting = $derived(this.selection.selected.length > 0);
	readonly bulkActions: readonly ResourceBulkAction[] = $derived(
		[
			{
				id: 'deploy',
				label: 'Deploy',
				icon: Rocket,
				onSelect: () =>
					this.change(ServiceBulkAction.Deploy, this.selection.selected),
				visible: this.canDeploy,
			},
			{
				id: 'start',
				label: 'Start',
				icon: Play,
				onSelect: () =>
					this.change(ServiceBulkAction.Start, this.selection.selected),
				visible: this.canDeploy,
			},
			{
				id: 'stop',
				label: 'Stop',
				icon: Square,
				onSelect: () =>
					this.change(ServiceBulkAction.Stop, this.selection.selected),
				visible: this.canDeploy,
			},
			{
				id: 'move',
				label: 'Move',
				icon: FolderArrowRight,
				onSelect: () => this.move(this.selection.selected),
				visible: this.canMove,
			},
			{
				id: 'duplicate',
				label: 'Duplicate',
				icon: Copy,
				onSelect: () => this.duplicate(this.selection.selected),
				visible: this.canDuplicate,
			},
			{
				id: 'delete',
				label: 'Delete',
				icon: Bin2,
				destructive: true,
				onSelect: () => this.remove(this.selection.selected),
				visible: this.canDelete,
			},
		].filter((action) => action.visible)
	);

	constructor(args: () => EnvironmentPageArgs) {
		this.#args = args;
		this.projectQuery = createQuery(() =>
			projectQueryOptions(this.#args().projectId)
		);
		this.environmentQuery = createQuery(() =>
			environmentQueryOptions(this.#args().environmentId)
		);
		this.servicesQuery = createQuery(() =>
			environmentServicesQueryOptions(this.#args().environmentId)
		);
	}

	change = (
		action: ServiceBulkAction,
		services: readonly ServiceListItem[]
	): void => {
		void modals.open(ChangeServicesModal, {
			action,
			environmentId: this.#args().environmentId,
			services,
			onChanged: this.#finishBulk,
		});
	};

	move = (services: readonly ServiceListItem[]): void => {
		void modals
			.open(MoveServicesModal, {
				services,
				currentEnvironmentId: this.#args().environmentId,
			})
			.then(this.#finishBulk);
	};

	remove = (services: readonly ServiceListItem[]): void => {
		void modals.open(DeleteServicesModal, { services }).then(this.#finishBulk);
	};

	duplicate = (services: readonly ServiceListItem[]): void => {
		const { projectId, environmentId } = this.#args();
		void modals.open(
			DuplicateProjectModal,
			{
				projectId,
				sourceEnvironmentId: environmentId,
				environments: [
					{
						id: environmentId,
						name: this.environmentQuery.data?.name ?? ENVIRONMENT_LABEL,
					},
				],
				selectedServiceIds: services.map(({ id }) => id),
			},
			DUPLICATE_OPTIONS
		);
	};

	toggle = (service: ServiceListItem, selected: boolean): void => {
		this.selection.ids = selected
			? [...this.selection.ids, service.id]
			: this.selection.ids.filter((id) => id !== service.id);
	};

	#finishBulk = (failedIds: FailedServiceIds | undefined): void => {
		if (failedIds) this.selection.ids = [...failedIds];
	};

	serviceActions = (service: ServiceListItem): ResourceRowAction[] => [
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(service.id, 'service ID'),
		},
		{
			icon: Rocket,
			label: 'Deploy',
			onSelect: () => this.change(ServiceBulkAction.Deploy, [service]),
			visible: this.canDeploy,
		},
		{
			icon: Play,
			label: 'Start',
			onSelect: () => this.change(ServiceBulkAction.Start, [service]),
			visible: this.canDeploy && isServiceStopped(service),
		},
		{
			icon: Square,
			label: 'Stop',
			onSelect: () => this.change(ServiceBulkAction.Stop, [service]),
			visible: this.canDeploy && !isServiceStopped(service),
		},
		{
			icon: FolderArrowRight,
			label: 'Move',
			onSelect: () => this.move([service]),
			visible: this.canMove,
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			onSelect: () => this.remove([service]),
			visible: this.canDelete,
		},
	];

	contextActions = (rowId: string | null): ResourceRowAction[] =>
		this.selection.contextActions(rowId, {
			empty: () => [],
			bulk: this.bulkActions,
			noun: 'service',
			row: this.serviceActions,
		});
}

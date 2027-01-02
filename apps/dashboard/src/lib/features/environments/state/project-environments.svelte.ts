/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EnvironmentSummary } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deleteEnvironmentMutationOptions,
	environmentsQueryOptions,
} from '#lib/api/environments.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	type ConfirmCopy,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import EnvironmentModal from '#lib/features/environments/components/environment-modal.svelte';
import RelocateEnvironmentModal from '#lib/features/environments/components/relocate-environment-modal.svelte';
import {
	EnvironmentModalMode,
	type EnvironmentModalState,
} from '#lib/features/environments/lib/environment-modal-state.ts';
import { freeCopyName } from '#lib/features/environments/lib/environment-name.ts';
import {
	defaultEnvironment,
	environmentHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { workloadsBlockingDeletion } from '#lib/features/environments/lib/workload-counts.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { goto } from '$app/navigation';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Server from '~icons/keyline-icons/server-two-tone';

interface ProjectEnvironmentsArgs {
	projectId: string;
	environmentId: string | null;
}

const RELOCATE_OPTIONS = { size: ModalSize.Lg } as const;

function deleteEnvironmentCopy(environment: EnvironmentSummary): ConfirmCopy {
	const blocking = workloadsBlockingDeletion(environment);
	return {
		title: 'Delete environment',
		text: blocking
			? [
					{
						text: `This environment still has ${blocking}. Delete or move them first.`,
						error: true,
					},
				]
			: [
					'Are you sure you want to delete the environment ',
					{ text: environment.name, bold: true },
					'? ',
					{ text: 'This action cannot be undone.', error: true },
				],
		confirmLabel: 'Delete environment',
	};
}

export class ProjectEnvironments {
	readonly #permission = getOrganizationPermission();
	readonly #args: () => ProjectEnvironmentsArgs;
	readonly query;
	readonly deleteMutation = createMutation(() =>
		deleteEnvironmentMutationOptions()
	);

	readonly canWrite = $derived(
		this.#permission.can({ environments: ['write'] })
	);
	readonly canRelocate = $derived(
		this.#permission.can({ environments: ['write'], services: ['deploy'] })
	);
	readonly canDelete = $derived(
		this.#permission.can({ environments: ['delete'] })
	);
	readonly all: readonly EnvironmentSummary[] = $derived.by(
		() => this.query.data ?? []
	);
	readonly current = $derived(
		this.all.find(
			(environment) => environment.id === this.#args().environmentId
		)
	);

	constructor(args: () => ProjectEnvironmentsArgs) {
		this.#args = args;
		this.query = createQuery(() =>
			environmentsQueryOptions(this.#args().projectId)
		);
	}

	href = (environment: Pick<EnvironmentSummary, 'id' | 'projectId'>): string =>
		environmentHref(environment.projectId, environment.id);

	openCreate = (): void => {
		this.#openModal({ mode: EnvironmentModalMode.Create });
	};

	openEdit = (environment: EnvironmentSummary): void => {
		this.#openModal({ mode: EnvironmentModalMode.Edit, environment });
	};

	openDuplicate = (environment: EnvironmentSummary): void => {
		this.#openModal({
			mode: EnvironmentModalMode.Duplicate,
			environment,
			name: freeCopyName(
				environment.name,
				this.all.map(({ name }) => name)
			),
		});
	};

	openRelocate = (environment: EnvironmentSummary): void => {
		void modals.open(
			RelocateEnvironmentModal,
			{ environment },
			RELOCATE_OPTIONS
		);
	};

	requestDelete = (environment: EnvironmentSummary): void => {
		void confirm({
			...deleteEnvironmentCopy(environment),
			tone: ConfirmTone.Danger,
			action: () => this.#remove(environment),
		});
	};

	actions = (environment: EnvironmentSummary): ResourceRowAction[] => [
		{
			icon: Pen,
			label: 'Edit',
			visible: this.canWrite && !environment.isDefault,
			onSelect: () => this.openEdit(environment),
		},
		{
			icon: Copy,
			label: 'Duplicate',
			visible: this.canWrite,
			onSelect: () => this.openDuplicate(environment),
		},
		{
			icon: Server,
			label: 'Move to another machine',
			visible: this.canRelocate && environment.serviceCount > 0,
			onSelect: () => this.openRelocate(environment),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete && !environment.isDefault,
			onSelect: () => this.requestDelete(environment),
		},
	];

	#openModal(state: EnvironmentModalState): void {
		void modals.open(EnvironmentModal, {
			projectId: this.#args().projectId,
			state,
		});
	}

	async #remove(environment: EnvironmentSummary): Promise<void> {
		await this.deleteMutation.mutateAsync(environment);
		if (environment.id !== this.#args().environmentId) return;
		const next = defaultEnvironment(
			this.all.filter(({ id }) => id !== environment.id)
		);
		if (next) void goto(this.href(next));
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Pencil from '@lucide/svelte/icons/pencil';
import type { ServicePatch } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deleteServicePatchMutationOptions,
	servicePatchesQueryOptions,
	updateServicePatchMutationOptions,
} from '#lib/api/services/patches.ts';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

export class PatchesList {
	readonly #detail: ServiceDetail;
	readonly query;
	readonly toggle = createMutation(() => updateServicePatchMutationOptions());
	readonly removal = createMutation(() => deleteServicePatchMutationOptions());

	readonly patches: readonly ServicePatch[] = $derived.by(
		() => this.query.data ?? []
	);
	readonly #byPath = $derived(
		new Map(this.patches.map((patch) => [patch.filePath, patch]))
	);

	constructor(detail: ServiceDetail) {
		this.#detail = detail;
		this.query = createQuery(() =>
			servicePatchesQueryOptions(this.#detail.serviceId)
		);
	}

	get canWrite(): boolean {
		return this.#detail.canWrite;
	}

	find = (filePath: string): ServicePatch | null =>
		this.#byPath.get(filePath) ?? null;

	isToggling = ({ id }: ServicePatch): boolean =>
		this.toggle.isPending && this.toggle.variables.patch.id === id;

	isEnabled = (patch: ServicePatch): boolean =>
		this.toggle.isPending && this.toggle.variables.patch.id === patch.id
			? (this.toggle.variables.body.enabled ?? patch.enabled)
			: patch.enabled;

	setEnabled = (patch: ServicePatch, enabled: boolean): void => {
		this.toggle.mutate({ patch, body: { enabled } });
	};

	rowActions = (
		patch: ServicePatch,
		onEdit: (patch: ServicePatch) => void,
		onDelete: (patch: ServicePatch) => void
	): ResourceRowAction[] => [
		{
			icon: Pencil,
			label: 'Edit',
			visible: this.canWrite,
			onSelect: () => onEdit(patch),
		},
		{
			icon: Trash,
			label: 'Delete',
			destructive: true,
			visible: this.canWrite,
			onSelect: () => onDelete(patch),
		},
	];
}

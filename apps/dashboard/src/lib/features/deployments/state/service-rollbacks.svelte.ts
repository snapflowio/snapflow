/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DeploymentListItem, Rollback } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	rollbackServiceMutationOptions,
	serviceRollbacksQueryOptions,
} from '#lib/api/deployments.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	canRollbackDeployment,
	rollbackDeploymentCopy,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import History from '~icons/keyline-icons/history-two-tone';

export class ServiceRollbacks {
	readonly #permission = getOrganizationPermission();
	readonly canRollback = $derived(
		this.#permission.can({ deployments: ['rollback'] })
	);
	readonly query;
	readonly mutation = createMutation(() => rollbackServiceMutationOptions());
	readonly #byDeployment: ReadonlyMap<string, Rollback> = $derived.by(
		() =>
			new Map(
				(this.query.data?.items ?? []).flatMap((rollback) =>
					rollback.deploymentId && !rollback.live
						? [[rollback.deploymentId, rollback]]
						: []
				)
			)
	);

	constructor(serviceId: () => string) {
		this.query = createQuery(() => ({
			...serviceRollbacksQueryOptions(serviceId()),
			enabled: this.canRollback,
		}));
	}

	rollbackOf = (deployment: DeploymentListItem): Rollback | null =>
		canRollbackDeployment(deployment)
			? (this.#byDeployment.get(deployment.id) ?? null)
			: null;

	available = (deployment: DeploymentListItem | null): boolean =>
		this.canRollback &&
		deployment !== null &&
		this.rollbackOf(deployment) !== null;

	request = (deployment: DeploymentListItem): void => {
		const rollback = this.rollbackOf(deployment);
		if (!rollback) return;
		void confirm({
			...rollbackDeploymentCopy(deployment),
			action: () => this.mutation.mutateAsync(rollback),
		});
	};

	rowAction = (deployment: DeploymentListItem): ResourceRowAction => ({
		icon: History,
		label: 'Rollback',
		onSelect: () => this.request(deployment),
		visible: this.available(deployment),
	});
}

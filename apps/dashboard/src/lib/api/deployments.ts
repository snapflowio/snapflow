/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	cancelDeployment,
	clearServiceDeployments,
	type Deployment,
	type DeploymentKind,
	type DeploymentStatus,
	deleteDeployment,
	killDeployment,
	type Rollback,
	type RollbackList,
	RollbackState,
	rollbackService,
	type Service,
} from '@snapflow/api-client';
import {
	getDeploymentLogsOptions,
	getDeploymentLogsQueryKey,
	getDeploymentOptions,
	getDeploymentQueryKey,
	getProjectStatisticsQueryKey,
	listDeploymentQueueOptions,
	listDeploymentQueueQueryKey,
	listDeploymentsInfiniteOptions,
	listDeploymentsOptions,
	listDeploymentsQueryKey,
	listServiceRollbacksOptions,
	listServiceRollbacksQueryKey,
} from '@snapflow/api-client/svelte-query';
import { LOG_TAIL } from '@snapflow/schemas/log/constants/log.constants';
import {
	mutationOptions,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import { BACKUP_RUN_KEYS } from './backups.ts';
import { operationQueryKey } from './client/operation-key.ts';
import { PREVIEW_LIST_KEYS } from './previews.ts';
import { SCHEDULE_RUN_KEYS } from './schedules.ts';

const DEPLOYMENT_PAGE_SIZE = 50;
const LIVE_LOG_TAIL = 1_000;
const ROLLBACK_COPY_REFRESH_MILLISECONDS = 5_000;

export interface DeploymentFilters {
	q?: string;
	serviceId?: string;
	environmentId?: string;
	projectId?: string;
	kind?: DeploymentKind;
	status?: DeploymentStatus;
}

export const DEPLOYMENT_LIST_KEYS: readonly QueryKey[] = [
	listDeploymentsQueryKey(),
	listDeploymentsInfiniteOptions().queryKey,
	listDeploymentQueueQueryKey(),
	getProjectStatisticsQueryKey(),
	operationQueryKey(listServiceRollbacksQueryKey({ path: { serviceId: '' } })),
];

export function deploymentsInfiniteQueryOptions(filters: DeploymentFilters) {
	return listDeploymentsInfiniteOptions({
		query: { ...filters, limit: DEPLOYMENT_PAGE_SIZE },
	});
}

export function latestServiceDeploymentsQueryOptions(
	serviceId: string,
	limit: number
) {
	return listDeploymentsOptions({ query: { serviceId, limit } });
}

export function latestDeploymentsQueryOptions(limit: number) {
	return listDeploymentsOptions({ query: { limit } });
}

export function deploymentQueueQueryOptions() {
	return listDeploymentQueueOptions();
}

export function deploymentQueryOptions(deploymentId: string) {
	return getDeploymentOptions({ path: { deploymentId } });
}

export function deploymentLogsQueryKey(deploymentId: string): QueryKey {
	return getDeploymentLogsQueryKey({ path: { deploymentId } });
}

export function deploymentLogsQueryOptions(
	deploymentId: string,
	live: boolean
) {
	return queryOptions({
		...getDeploymentLogsOptions({
			path: { deploymentId },
			query: { tail: live ? LIVE_LOG_TAIL : LOG_TAIL.MAXIMUM },
		}),
		placeholderData: (previous, query) =>
			query?.queryKey[0].path.deploymentId === deploymentId
				? previous
				: undefined,
	});
}

export function cancelDeploymentMutationOptions() {
	return mutationOptions({
		mutationFn: async (deployment: Deployment) =>
			(await cancelDeployment({ path: { deploymentId: deployment.id } })).data,
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Deployment cancelled',
			failure: 'Failed to cancel deployment',
		},
	});
}

export function killDeploymentMutationOptions() {
	return mutationOptions({
		mutationFn: async (deployment: Deployment) =>
			(await killDeployment({ path: { deploymentId: deployment.id } })).data,
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Deployment killed',
			failure: 'Failed to kill deployment',
		},
	});
}

export function deleteDeploymentMutationOptions() {
	return mutationOptions({
		mutationFn: async (deployment: Deployment) => {
			await deleteDeployment({ path: { deploymentId: deployment.id } });
			return deployment;
		},
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Deployment deleted',
			failure: 'Failed to delete deployment',
		},
	});
}

export function clearServiceDeploymentsMutationOptions() {
	return mutationOptions({
		mutationFn: async (service: Service) => {
			await clearServiceDeployments({ path: { serviceId: service.id } });
			return service;
		},
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Deployments cleared',
			failure: 'Failed to clear deployments',
		},
	});
}

export function serviceRollbacksQueryOptions(serviceId: string) {
	return listServiceRollbacksOptions({ path: { serviceId } });
}

export function refetchWhileCopying(query: {
	state: { data: RollbackList | undefined };
}): number | false {
	const copying = query.state.data?.items.some(
		({ state }) => state === RollbackState.Copying
	);
	return copying ? ROLLBACK_COPY_REFRESH_MILLISECONDS : false;
}

export function rollbackServiceMutationOptions() {
	return mutationOptions({
		mutationFn: async (rollback: Rollback) =>
			(await rollbackService({ path: { rollbackId: rollback.id } })).data,
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Rollback initiated successfully',
			failure: 'Error initiating rollback',
		},
	});
}

export function deploymentRealtimeQueryKeys(
	deploymentId: string
): readonly QueryKey[] {
	return [
		...DEPLOYMENT_LIST_KEYS,
		...BACKUP_RUN_KEYS,
		...SCHEDULE_RUN_KEYS,
		...PREVIEW_LIST_KEYS,
		getDeploymentQueryKey({ path: { deploymentId } }),
	];
}

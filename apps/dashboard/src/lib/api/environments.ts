/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateEnvironment,
	createEnvironment,
	type DuplicateEnvironment,
	deleteEnvironment,
	duplicateEnvironment,
	type EnvironmentSummary,
	type RelocateEnvironment,
	relocateEnvironment,
	type UpdateEnvironment,
	updateEnvironment,
} from '@snapflow/api-client';
import {
	getEnvironmentOptions,
	getEnvironmentQueryKey,
	listEnvironmentsOptions,
	listEnvironmentsQueryKey,
	listServicesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
	type QueryKey,
} from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import { unlessTextConflict } from '#lib/api/errors/text-conflict.ts';
import { PROJECT_LIST_KEYS, projectQueryKey } from '#lib/api/projects.ts';

export const ENVIRONMENT_LISTS_QUERY_KEY: QueryKey = operationQueryKey(
	listEnvironmentsQueryKey({ query: { projectId: '' } })
);

type EnvironmentReference = Pick<EnvironmentSummary, 'id' | 'projectId'>;

export interface EnvironmentChange {
	environment: EnvironmentReference;
	body: UpdateEnvironment;
}

export interface EnvironmentDuplication {
	environment: EnvironmentReference;
	body: DuplicateEnvironment;
}

export interface EnvironmentRelocation {
	environment: EnvironmentReference;
	body: RelocateEnvironment;
}

export function environmentQueryKey(environmentId: string): QueryKey {
	return getEnvironmentQueryKey({ path: { environmentId } });
}

function invalidateEnvironment(
	{ id, projectId }: EnvironmentReference,
	context: MutationFunctionContext
): Promise<unknown> {
	return Promise.all([
		context.client.invalidateQueries({ queryKey: environmentQueryKey(id) }),
		context.client.invalidateQueries({ queryKey: projectQueryKey(projectId) }),
	]);
}

export function environmentsQueryOptions(projectId: string) {
	return listEnvironmentsOptions({ query: { projectId } });
}

export function environmentQueryOptions(environmentId: string) {
	return getEnvironmentOptions({ path: { environmentId } });
}

export function createEnvironmentMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: CreateEnvironment) =>
			(await createEnvironment({ body })).data,
		onSuccess: (environment, _body, _result, context) =>
			invalidateEnvironment(environment, context),
		meta: {
			invalidates: [ENVIRONMENT_LISTS_QUERY_KEY, ...PROJECT_LIST_KEYS],
			success: 'Environment created',
			failure: 'Failed to create environment',
		},
	});
}

export function updateEnvironmentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ environment, body }: EnvironmentChange) =>
			(
				await updateEnvironment({
					path: { environmentId: environment.id },
					body,
				})
			).data,
		onSuccess: (environment, _change, _result, context) =>
			invalidateEnvironment(environment, context),
		meta: {
			invalidates: [ENVIRONMENT_LISTS_QUERY_KEY],
			success: 'Environment updated',
			failure: unlessTextConflict('Failed to update environment'),
		},
	});
}

export function relocateEnvironmentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ environment, body }: EnvironmentRelocation) =>
			(
				await relocateEnvironment({
					path: { environmentId: environment.id },
					body,
				})
			).data,
		onSuccess: (environment, _relocation, _result, context) =>
			invalidateEnvironment(environment, context),
		meta: {
			invalidates: [ENVIRONMENT_LISTS_QUERY_KEY, listServicesQueryKey()],
			success: 'The move has started',
			failure: 'Failed to move environment',
		},
	});
}

export function duplicateEnvironmentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ environment, body }: EnvironmentDuplication) =>
			(
				await duplicateEnvironment({
					path: { environmentId: environment.id },
					body,
				})
			).data,
		onSuccess: (environment, _duplication, _result, context) =>
			invalidateEnvironment(environment, context),
		meta: {
			invalidates: [ENVIRONMENT_LISTS_QUERY_KEY, ...PROJECT_LIST_KEYS],
			success: 'Environment duplicated',
			failure: 'Failed to duplicate environment',
		},
	});
}

export function deleteEnvironmentMutationOptions() {
	return appMutationOptions({
		mutationFn: async (environment: EnvironmentSummary) => {
			await deleteEnvironment({ path: { environmentId: environment.id } });
			return environment;
		},
		onSuccess: (environment, _environment, _result, context) =>
			context.client.invalidateQueries({
				queryKey: projectQueryKey(environment.projectId),
			}),
		meta: {
			invalidates: [ENVIRONMENT_LISTS_QUERY_KEY, ...PROJECT_LIST_KEYS],
			success: (environment) => `Deleted ${environment.name}`,
			failure: 'Failed to delete environment',
		},
	});
}

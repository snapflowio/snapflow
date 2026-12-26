/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiErrorCode,
	type DeleteServiceData,
	deleteService,
	deployEnvironmentServices,
	listServices,
	moveService,
	replaceServiceTags,
	type Service,
	startEnvironmentServices,
	stopEnvironmentServices,
} from '@snapflow/api-client';
import {
	getApplicationQueryKey,
	getComposeQueryKey,
	getConvertedComposeQueryKey,
	getDatabaseQueryKey,
	getServiceChangesOptions,
	getServiceChangesQueryKey,
	getServiceOptions,
	getServiceQueryKey,
	listServiceContainersQueryKey,
	listServicesOptions,
	listServicesQueryKey,
	listTagsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { SERVICE_BULK_LIMITS } from '@snapflow/schemas/service/constants/service-bulk.constants';
import {
	type MutationFunctionContext,
	type MutationMeta,
	mutationOptions,
	type QueryKey,
} from '@tanstack/svelte-query';
import { stateChangeFetch } from '#lib/api/client/api-client.ts';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { resolveMutationMessage } from '#lib/api/client/mutation-meta.ts';
import { settleEach } from '#lib/api/client/settle-each.ts';
import { DEPLOYMENT_LIST_KEYS } from '#lib/api/deployments.ts';
import { ENVIRONMENT_LISTS_QUERY_KEY } from '#lib/api/environments.ts';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { isTextConflict } from '#lib/api/errors/text-conflict.ts';
import { PROJECT_LIST_KEYS } from '#lib/api/projects.ts';
import { serviceDataVolumeQueryKey } from '#lib/api/volumes.ts';

export interface ServiceMove {
	services: readonly Service[];
	environmentId: string;
}

export interface ServiceDeletion {
	services: readonly Service[];
	deleteVolumes: boolean;
	deleteBackupFiles: boolean;
}

export const ServiceBulkAction = {
	Deploy: 'deploy',
	Start: 'start',
	Stop: 'stop',
} as const;

export type ServiceBulkAction =
	(typeof ServiceBulkAction)[keyof typeof ServiceBulkAction];

export interface ServiceBulkChange {
	action: ServiceBulkAction;
	environmentId: string;
	services: readonly Service[];
}

export interface ServiceBulkOutcome {
	service: Service;
	error: string | null;
}

export interface ServiceTagChange {
	serviceId: string;
	tagIds: string[];
}

const BULK_REQUEST: Readonly<
	Record<
		ServiceBulkAction,
		| typeof deployEnvironmentServices
		| typeof startEnvironmentServices
		| typeof stopEnvironmentServices
	>
> = {
	[ServiceBulkAction.Deploy]: deployEnvironmentServices,
	[ServiceBulkAction.Start]: startEnvironmentServices,
	[ServiceBulkAction.Stop]: stopEnvironmentServices,
};
const MISSING_RESULT_MESSAGE = 'The server did not report a result.';

export const SERVICE_LIST_KEYS: readonly QueryKey[] = [
	listServicesQueryKey(),
	ENVIRONMENT_LISTS_QUERY_KEY,
	...PROJECT_LIST_KEYS,
];

export function serviceKindQueryKeys(serviceId: string): readonly QueryKey[] {
	return [
		getApplicationQueryKey({ path: { applicationId: serviceId } }),
		getComposeQueryKey({ path: { composeId: serviceId } }),
		getDatabaseQueryKey({ path: { databaseId: serviceId } }),
	];
}

export function serviceQueryKey(serviceId: string): QueryKey {
	return getServiceQueryKey({ path: { serviceId } });
}

export function serviceSaveOptions<TService>(
	store: (
		service: TService,
		context: MutationFunctionContext
	) => Promise<unknown>
) {
	return <TBody = void>(
		save: (body: TBody) => Promise<{ data: TService }>,
		meta: MutationMeta
	) =>
		mutationOptions({
			mutationFn: async (body: TBody) => (await save(body)).data,
			onSuccess: (service, _body, _result, context) => store(service, context),
			meta: {
				...meta,
				failure: (error, body) =>
					isTextConflict(error)
						? undefined
						: resolveMutationMessage(meta.failure, error, body),
			},
		});
}

export function environmentServicesQueryOptions(environmentId: string) {
	return allPagesOptions(
		listServicesQueryKey({ query: { environmentId } }),
		async (cursor, signal) =>
			(await listServices({ query: { environmentId, cursor }, signal })).data
	);
}

export function allServicesQueryOptions() {
	return allPagesOptions(
		listServicesQueryKey(),
		async (cursor, signal) =>
			(await listServices({ query: { cursor }, signal })).data
	);
}

export function serviceSearchQueryOptions(q: string, limit: number) {
	return listServicesOptions({ query: { q, limit } });
}

export function serviceQueryOptions(serviceId: string) {
	return getServiceOptions({ path: { serviceId } });
}

export function serviceChangesQueryKey(serviceId: string): QueryKey {
	return getServiceChangesQueryKey({ path: { serviceId } });
}

export function serviceChangesQueryOptions(serviceId: string) {
	return getServiceChangesOptions({ path: { serviceId } });
}

async function bulkOutcomes({
	action,
	environmentId,
	services,
}: ServiceBulkChange): Promise<ServiceBulkOutcome[]> {
	try {
		const { data } = await BULK_REQUEST[action]({
			path: { environmentId },
			body: { serviceIds: services.map(({ id }) => id) },
			fetch: stateChangeFetch,
		});
		const results = new Map(
			data.results.map(({ serviceId, error }) => [
				serviceId,
				error?.message ?? null,
			])
		);
		return services.map((service) => {
			const error = results.get(service.id);
			return {
				service,
				error: error === undefined ? MISSING_RESULT_MESSAGE : error,
			};
		});
	} catch (error) {
		const { message } = SnapflowError.fromUnknown(error);
		return services.map((service) => ({ service, error: message }));
	}
}

export function changeServicesMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ services, ...change }: ServiceBulkChange) => {
			const outcomes: ServiceBulkOutcome[] = [];
			for (
				let start = 0;
				start < services.length;
				start += SERVICE_BULK_LIMITS.MAXIMUM_SERVICES
			) {
				const batch = services.slice(
					start,
					start + SERVICE_BULK_LIMITS.MAXIMUM_SERVICES
				);
				outcomes.push(...(await bulkOutcomes({ ...change, services: batch })));
			}
			return outcomes;
		},
		meta: { invalidates: [...SERVICE_LIST_KEYS, ...DEPLOYMENT_LIST_KEYS] },
	});
}

export function replaceServiceTagsMutationOptions() {
	return mutationOptions({
		mutationFn: ({ serviceId, tagIds }: ServiceTagChange) =>
			replaceServiceTags({ path: { serviceId }, body: { tagIds } }),
		onSuccess: (_tags, { serviceId }, _result, { client }) =>
			Promise.all(
				serviceKindQueryKeys(serviceId).map((queryKey) =>
					client.invalidateQueries({ queryKey })
				)
			),
		meta: {
			invalidates: [listServicesQueryKey(), listTagsQueryKey()],
			failure: 'Failed to save the tags',
		},
	});
}

export function moveServicesMutationOptions() {
	return mutationOptions({
		mutationFn: ({ services, environmentId }: ServiceMove) =>
			settleEach(services, (service) =>
				moveService({
					path: { serviceId: service.id },
					body: { environmentId },
				})
			),
		meta: {
			invalidates: SERVICE_LIST_KEYS,
			failure: 'Failed to move services',
		},
	});
}

async function deleteServiceIfPresent(
	serviceId: string,
	query: NonNullable<DeleteServiceData['query']>
): Promise<void> {
	try {
		await deleteService({ path: { serviceId }, query });
	} catch (error) {
		if (!hasErrorCode(error, ApiErrorCode.ServiceNotFound)) throw error;
	}
}

export function deleteServicesMutationOptions() {
	return mutationOptions({
		mutationFn: ({
			services,
			deleteVolumes,
			deleteBackupFiles,
		}: ServiceDeletion) =>
			settleEach(services, (service) =>
				deleteServiceIfPresent(service.id, {
					deleteVolumes: String(deleteVolumes),
					deleteBackupFiles: String(deleteBackupFiles),
				})
			),
		meta: {
			invalidates: SERVICE_LIST_KEYS,
			failure: 'Failed to delete services',
		},
	});
}

export function serviceRealtimeQueryKeys(
	serviceId: string
): readonly QueryKey[] {
	return [
		...SERVICE_LIST_KEYS,
		serviceQueryKey(serviceId),
		serviceChangesQueryKey(serviceId),
		...serviceKindQueryKeys(serviceId),
		getConvertedComposeQueryKey({ path: { composeId: serviceId } }),
		listServiceContainersQueryKey({ path: { serviceId } }),
		serviceDataVolumeQueryKey(serviceId),
	];
}

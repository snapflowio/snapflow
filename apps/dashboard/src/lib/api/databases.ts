/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ChangeDatabasePassword,
	type ChangeDatabaseVolume,
	type CreateDatabase,
	changeDatabasePassword,
	changeDatabaseVolume,
	createDatabase,
	type Database,
	getDatabaseCredentials,
	type RebuildDatabase,
	rebuildDatabase,
	type SaveDatabaseEnvironment,
	type SaveDatabaseExternalPort,
	saveDatabaseEnvironment,
	saveDatabaseExternalPort,
	type UpdateDatabase,
	updateDatabase,
} from '@snapflow/api-client';
import {
	getDatabaseOptions,
	getDatabaseQueryKey,
	listServicesQueryKey,
	listUsableDatabaseVolumesOptions,
	listUsableDatabaseVolumesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
	type QueryKey,
} from '@tanstack/svelte-query';
import { rolloutFetch } from '#lib/api/client/api-client.ts';
import { DEPLOYMENT_LIST_KEYS } from '#lib/api/deployments.ts';
import {
	SERVICE_LIST_KEYS,
	serviceChangesQueryKey,
	serviceQueryKey,
	serviceSaveOptions,
} from '#lib/api/services/services.ts';
import { VOLUME_QUERY_KEYS } from '#lib/api/volumes.ts';

const DATA_REPLACED_KEYS: readonly QueryKey[] = [
	...DEPLOYMENT_LIST_KEYS,
	...VOLUME_QUERY_KEYS,
];

export function usableDatabaseVolumesQueryOptions(databaseId: string) {
	return listUsableDatabaseVolumesOptions({ path: { databaseId } });
}

export function databaseQueryOptions(databaseId: string) {
	return getDatabaseOptions({ path: { databaseId } });
}

function storeDatabase(
	database: Database,
	{ client }: MutationFunctionContext
): Promise<unknown> {
	client.setQueryData(
		getDatabaseQueryKey({ path: { databaseId: database.id } }),
		database
	);
	return Promise.all([
		client.invalidateQueries({ queryKey: serviceQueryKey(database.id) }),
		client.invalidateQueries({ queryKey: serviceChangesQueryKey(database.id) }),
	]);
}

function refreshDatabase(
	databaseId: string,
	{ client }: MutationFunctionContext
): Promise<unknown> {
	return Promise.all([
		client.invalidateQueries({
			queryKey: getDatabaseQueryKey({ path: { databaseId } }),
		}),
		client.invalidateQueries({ queryKey: serviceQueryKey(databaseId) }),
		client.invalidateQueries({
			queryKey: listUsableDatabaseVolumesQueryKey({ path: { databaseId } }),
		}),
	]);
}

const saveDatabaseOptions = serviceSaveOptions(storeDatabase);

export function createDatabaseMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: CreateDatabase) =>
			(await createDatabase({ body })).data,
		meta: {
			invalidates: SERVICE_LIST_KEYS,
			success: 'Database created',
			failure: 'Failed to create the database',
		},
	});
}

export function updateDatabaseMutationOptions(databaseId: string) {
	return saveDatabaseOptions(
		(body: UpdateDatabase) => updateDatabase({ path: { databaseId }, body }),
		{
			invalidates: [listServicesQueryKey()],
			success: 'Database updated',
			failure: 'Failed to update the database',
		}
	);
}

export function saveDatabaseEnvironmentMutationOptions(databaseId: string) {
	return saveDatabaseOptions(
		(body: SaveDatabaseEnvironment) =>
			saveDatabaseEnvironment({ path: { databaseId }, body }),
		{
			success: 'Environment saved',
			failure: 'Failed to save the environment',
		}
	);
}

export function saveDatabaseExternalPortMutationOptions(databaseId: string) {
	return saveDatabaseOptions(
		(body: SaveDatabaseExternalPort) =>
			saveDatabaseExternalPort({ path: { databaseId }, body }),
		{ failure: 'Failed to change the public port' }
	);
}

export function revealDatabaseCredentialsMutationOptions(databaseId: string) {
	return mutationOptions({
		mutationFn: async () =>
			(await getDatabaseCredentials({ path: { databaseId } })).data,
		gcTime: 0,
		meta: { failure: 'Failed to load the credentials' },
	});
}

export function changeDatabasePasswordMutationOptions(databaseId: string) {
	return mutationOptions({
		mutationFn: (body: ChangeDatabasePassword) =>
			changeDatabasePassword({
				path: { databaseId },
				body,
				fetch: rolloutFetch,
			}),
		gcTime: 0,
		onSettled: (_data, _error, _body, _result, { client }) =>
			client.invalidateQueries({
				queryKey: getDatabaseQueryKey({ path: { databaseId } }),
			}),
		meta: {
			success: 'Password changed',
			failure: 'Failed to change the password',
		},
	});
}

export function rebuildDatabaseMutationOptions(databaseId: string) {
	return mutationOptions({
		mutationFn: async (body: RebuildDatabase) =>
			(
				await rebuildDatabase({
					path: { databaseId },
					body,
					fetch: rolloutFetch,
				})
			).data,
		onSuccess: (_deployment, _body, _result, context) =>
			refreshDatabase(databaseId, context),
		meta: {
			invalidates: DATA_REPLACED_KEYS,
			success: 'Rebuild started',
			failure: 'Failed to rebuild the database',
		},
	});
}

export function changeDatabaseVolumeMutationOptions(databaseId: string) {
	return mutationOptions({
		mutationFn: async (body: ChangeDatabaseVolume) =>
			(
				await changeDatabaseVolume({
					path: { databaseId },
					body,
					fetch: rolloutFetch,
				})
			).data,
		onSuccess: (_deployment, _body, _result, context) =>
			refreshDatabase(databaseId, context),
		meta: {
			invalidates: DATA_REPLACED_KEYS,
			success: 'Volume change started',
			failure: 'Failed to change the data volume',
		},
	});
}

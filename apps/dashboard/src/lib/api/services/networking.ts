/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateServiceBasicAuth,
	type CreateServicePort,
	type CreateServiceRedirect,
	createServiceBasicAuth,
	createServicePort,
	createServiceRedirect,
	deleteBasicAuth,
	deletePort,
	deleteRedirect,
	type ServiceBasicAuth,
	type ServicePort,
	type ServiceRedirect,
	type UpdateServiceBasicAuth,
	type UpdateServicePort,
	type UpdateServiceRedirect,
	updateBasicAuth,
	updatePort,
	updateRedirect,
} from '@snapflow/api-client';
import {
	listServiceBasicAuthOptions,
	listServiceBasicAuthQueryKey,
	listServicePortsOptions,
	listServicePortsQueryKey,
	listServiceRedirectsOptions,
	listServiceRedirectsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, type QueryKey } from '@tanstack/svelte-query';

export interface ServicePortChange {
	port: ServicePort;
	body: UpdateServicePort;
}

export function servicePortsQueryKey(serviceId: string): QueryKey {
	return listServicePortsQueryKey({ path: { serviceId } });
}

export function servicePortsQueryOptions(serviceId: string) {
	return listServicePortsOptions({ path: { serviceId } });
}

export function createServicePortMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateServicePort) =>
			(await createServicePort({ path: { serviceId }, body })).data,
		onSuccess: (_created, _body, _result, { client }) =>
			client.invalidateQueries({ queryKey: servicePortsQueryKey(serviceId) }),
		meta: {
			success: 'Port created',
			failure: 'Failed to create the port',
		},
	});
}

export function updateServicePortMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ port, body }: ServicePortChange) =>
			(await updatePort({ path: { portId: port.id }, body })).data,
		onSuccess: ({ serviceId }, _change, _result, { client }) =>
			client.invalidateQueries({ queryKey: servicePortsQueryKey(serviceId) }),
		meta: {
			success: 'Port updated',
			failure: 'Failed to update the port',
		},
	});
}

export function deleteServicePortMutationOptions() {
	return mutationOptions({
		mutationFn: async (port: ServicePort) => {
			await deletePort({ path: { portId: port.id } });
			return port;
		},
		onSuccess: ({ serviceId }, _port, _result, { client }) =>
			client.invalidateQueries({ queryKey: servicePortsQueryKey(serviceId) }),
		meta: {
			success: 'Port deleted',
			failure: 'Failed to delete the port',
		},
	});
}

export interface ServiceRedirectChange {
	redirect: ServiceRedirect;
	body: UpdateServiceRedirect;
}

export function serviceRedirectsQueryKey(serviceId: string): QueryKey {
	return listServiceRedirectsQueryKey({ path: { serviceId } });
}

export function serviceRedirectsQueryOptions(serviceId: string) {
	return listServiceRedirectsOptions({ path: { serviceId } });
}

export function createServiceRedirectMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateServiceRedirect) =>
			(await createServiceRedirect({ path: { serviceId }, body })).data,
		onSuccess: (_created, _body, _result, { client }) =>
			client.invalidateQueries({
				queryKey: serviceRedirectsQueryKey(serviceId),
			}),
		meta: {
			success: 'Redirect created',
			failure: 'Failed to create the redirect',
		},
	});
}

export function updateServiceRedirectMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ redirect, body }: ServiceRedirectChange) =>
			(await updateRedirect({ path: { redirectId: redirect.id }, body })).data,
		onSuccess: ({ serviceId }, _change, _result, { client }) =>
			client.invalidateQueries({
				queryKey: serviceRedirectsQueryKey(serviceId),
			}),
		meta: {
			success: 'Redirect updated',
			failure: 'Failed to update the redirect',
		},
	});
}

export function deleteServiceRedirectMutationOptions() {
	return mutationOptions({
		mutationFn: async (redirect: ServiceRedirect) => {
			await deleteRedirect({ path: { redirectId: redirect.id } });
			return redirect;
		},
		onSuccess: ({ serviceId }, _redirect, _result, { client }) =>
			client.invalidateQueries({
				queryKey: serviceRedirectsQueryKey(serviceId),
			}),
		meta: {
			success: 'Redirect deleted',
			failure: 'Failed to delete the redirect',
		},
	});
}

export interface ServiceBasicAuthChange {
	credential: ServiceBasicAuth;
	body: UpdateServiceBasicAuth;
}

export function serviceBasicAuthQueryKey(serviceId: string): QueryKey {
	return listServiceBasicAuthQueryKey({ path: { serviceId } });
}

export function serviceBasicAuthQueryOptions(serviceId: string) {
	return listServiceBasicAuthOptions({ path: { serviceId } });
}

export function createServiceBasicAuthMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateServiceBasicAuth) =>
			(await createServiceBasicAuth({ path: { serviceId }, body })).data,
		onSuccess: (_created, _body, _result, { client }) =>
			client.invalidateQueries({
				queryKey: serviceBasicAuthQueryKey(serviceId),
			}),
		meta: {
			success: 'User created',
			failure: 'Failed to create the user',
		},
	});
}

export function updateServiceBasicAuthMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ credential, body }: ServiceBasicAuthChange) =>
			(await updateBasicAuth({ path: { basicAuthId: credential.id }, body }))
				.data,
		onSuccess: ({ serviceId }, _change, _result, { client }) =>
			client.invalidateQueries({
				queryKey: serviceBasicAuthQueryKey(serviceId),
			}),
		meta: {
			success: 'User updated',
			failure: 'Failed to update the user',
		},
	});
}

export function deleteServiceBasicAuthMutationOptions() {
	return mutationOptions({
		mutationFn: async (credential: ServiceBasicAuth) => {
			await deleteBasicAuth({ path: { basicAuthId: credential.id } });
			return credential;
		},
		onSuccess: ({ serviceId }, _credential, _result, { client }) =>
			client.invalidateQueries({
				queryKey: serviceBasicAuthQueryKey(serviceId),
			}),
		meta: {
			success: 'User deleted',
			failure: 'Failed to delete the user',
		},
	});
}

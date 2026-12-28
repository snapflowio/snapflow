/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateDomain,
	createSandboxDomain,
	createServiceDomain,
	type Domain,
	DomainOwnerKind,
	DomainVerificationState,
	deleteDomain,
	generateServiceDomain,
	listDomains,
	listSandboxDomains,
	listServiceDomains,
	type UpdateDomain,
	updateDomain,
	validateDomain,
} from '@snapflow/api-client';
import {
	listDomainsQueryKey,
	listSandboxDomainsQueryKey,
	listServiceDomainsQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	mutationOptions,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';

const VERIFICATION_POLL_MILLISECONDS = 10_000;
const UNSETTLED_STATES: ReadonlySet<DomainVerificationState> = new Set([
	DomainVerificationState.Pending,
	DomainVerificationState.Validating,
]);

const DOMAIN_LIST_KEYS: readonly QueryKey[] = [
	listDomainsQueryKey(),
	operationQueryKey(listServiceDomainsQueryKey({ path: { serviceId: '' } })),
	operationQueryKey(listSandboxDomainsQueryKey({ path: { sandboxId: '' } })),
];

export interface DomainOwner {
	kind: Exclude<DomainOwnerKind, typeof DomainOwnerKind.Preview>;
	id: string;
}

export interface DomainChange {
	domain: Domain;
	body: UpdateDomain;
}

export function domainSettled({
	verificationState,
}: Pick<Domain, 'verificationState'>): boolean {
	return !UNSETTLED_STATES.has(verificationState);
}

function verificationPoll({ state }: { state: { data?: Domain[] } }) {
	return state.data?.every(domainSettled) === false
		? VERIFICATION_POLL_MILLISECONDS
		: false;
}

export function ownedDomainsQueryOptions({ kind, id }: DomainOwner) {
	const ofService = { path: { serviceId: id } };
	const ofSandbox = { path: { sandboxId: id } };
	const queryKey: QueryKey =
		kind === DomainOwnerKind.Service
			? listServiceDomainsQueryKey(ofService)
			: listSandboxDomainsQueryKey(ofSandbox);
	return queryOptions({
		queryKey,
		queryFn: async ({ signal }) =>
			kind === DomainOwnerKind.Service
				? (await listServiceDomains({ ...ofService, signal })).data
				: (await listSandboxDomains({ ...ofSandbox, signal })).data,
		refetchInterval: verificationPoll,
	});
}

export function serviceDomainsQueryOptions(serviceId: string) {
	return ownedDomainsQueryOptions({
		kind: DomainOwnerKind.Service,
		id: serviceId,
	});
}

export function allDomainsQueryOptions() {
	return {
		...allPagesOptions(
			listDomainsQueryKey(),
			async (cursor, signal) =>
				(await listDomains({ query: { cursor }, signal })).data
		),
		refetchInterval: verificationPoll,
	};
}

export function createDomainMutationOptions({ kind, id }: DomainOwner) {
	return mutationOptions({
		mutationFn: async (body: CreateDomain) =>
			kind === DomainOwnerKind.Service
				? (await createServiceDomain({ path: { serviceId: id }, body })).data
				: (await createSandboxDomain({ path: { sandboxId: id }, body })).data,
		meta: {
			invalidates: DOMAIN_LIST_KEYS,
			success: 'Domain created',
			failure: 'Failed to create the domain',
		},
	});
}

export function generateServiceDomainMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async () =>
			(await generateServiceDomain({ path: { serviceId } })).data,
		meta: { failure: 'Failed to generate a domain' },
	});
}

export function updateDomainMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ domain, body }: DomainChange) =>
			(await updateDomain({ path: { domainId: domain.id }, body })).data,
		meta: {
			invalidates: DOMAIN_LIST_KEYS,
			success: 'Domain updated',
			failure: 'Failed to update the domain',
		},
	});
}

export function validateDomainMutationOptions() {
	return appMutationOptions({
		mutationFn: async (domain: Domain) =>
			(await validateDomain({ path: { domainId: domain.id } })).data,
		meta: {
			invalidates: DOMAIN_LIST_KEYS,
			success: ({ isValid, domain }) =>
				isValid ? `${domain.host} is verified` : undefined,
			failure: 'Failed to validate the domain',
		},
	});
}

export function deleteDomainMutationOptions() {
	return mutationOptions({
		mutationFn: async (domain: Domain) => {
			await deleteDomain({ path: { domainId: domain.id } });
			return domain;
		},
		meta: {
			invalidates: DOMAIN_LIST_KEYS,
			success: 'Domain deleted',
			failure: 'Failed to delete the domain',
		},
	});
}

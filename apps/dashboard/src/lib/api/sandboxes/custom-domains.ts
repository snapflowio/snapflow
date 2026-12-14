/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateCustomDomain,
	type CustomDomain,
	CustomDomainState,
	createCustomDomain,
	deleteCustomDomain,
	type Exposure,
	ExposureDesiredState,
	ExposureKind,
	ensurePreviewExposure,
	listCustomDomains,
	listSandboxExposures,
} from '@snapflow/api-client';
import { listSandboxExposuresQueryKey } from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import type { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { collectCursorPages } from '#lib/api/client/cursor-pagination.ts';

const VERIFYING_REFRESH_MILLISECONDS = 10_000;
const VERIFYING_STATES: ReadonlySet<CustomDomain['state']> = new Set([
	CustomDomainState.Pending,
	CustomDomainState.Validating,
	CustomDomainState.Deleting,
]);

type ExposureTarget = {
	port: Exposure['targetPort'];
	exposureName: Exposure['name'];
};

export type SandboxCustomDomain = CustomDomain & ExposureTarget;

export type AddCustomDomain = CreateCustomDomain &
	(Pick<ExposureTarget, 'port'> | { exposureId: Exposure['id'] });

const CUSTOM_DOMAINS_KEY = 'custom-domains';
const WEB_EXPOSURES_KEY = 'web-exposures';

function sandboxCustomDomainsKey(sandboxId: string) {
	return [
		...listSandboxExposuresQueryKey({ path: { sandboxId } }),
		CUSTOM_DOMAINS_KEY,
	] as const;
}

async function listWebExposures(
	sandboxId: string,
	signal: AbortSignal
): Promise<Exposure[]> {
	const { data: exposures } = await listSandboxExposures({
		path: { sandboxId },
		signal,
	});
	return exposures.filter(
		(exposure) =>
			exposure.kind === ExposureKind.Http &&
			exposure.desiredState === ExposureDesiredState.Active
	);
}

export function sandboxWebExposuresQueryOptions(sandboxId: string) {
	return queryOptions({
		queryKey: [
			...listSandboxExposuresQueryKey({ path: { sandboxId } }),
			WEB_EXPOSURES_KEY,
		] as const,
		queryFn: ({ signal }) => listWebExposures(sandboxId, signal),
	});
}

export function sandboxCustomDomainsQueryOptions(sandboxId: string) {
	return queryOptions({
		queryKey: sandboxCustomDomainsKey(sandboxId),
		queryFn: async ({ signal }): Promise<SandboxCustomDomain[]> => {
			const webExposures = await listWebExposures(sandboxId, signal);
			const domains = await Promise.all(
				webExposures.map(async (exposure) =>
					(
						await collectCursorPages(
							async (cursor) =>
								(
									await listCustomDomains({
										path: { sandboxId, exposureId: exposure.id },
										query: { cursor },
										signal,
									})
								).data
						)
					).map((domain) => ({
						...domain,
						port: exposure.targetPort,
						exposureName: exposure.name,
					}))
				)
			);
			return domains.flat();
		},
		refetchInterval: (query) =>
			query.state.data?.some(({ state }) => VERIFYING_STATES.has(state))
				? VERIFYING_REFRESH_MILLISECONDS
				: false,
	});
}

export function addCustomDomainMutationOptions(
	sandboxId: string,
	submission: IdempotentSubmission
) {
	return mutationOptions({
		mutationFn: async (input: AddCustomDomain) => {
			const exposureId =
				'exposureId' in input
					? input.exposureId
					: (
							await ensurePreviewExposure({
								path: { sandboxId, port: input.port },
							})
						).data.id;
			const request = {
				path: { sandboxId, exposureId },
				body: { hostname: input.hostname },
			};
			return (
				await submission.send(request, (headers) =>
					createCustomDomain({ ...request, headers })
				)
			).data;
		},
		meta: {
			invalidates: [sandboxCustomDomainsKey(sandboxId)],
			success: 'Domain added; add the DNS records to verify it',
			failure: 'Failed to add the domain',
		},
	});
}

export function removeCustomDomainMutationOptions(sandboxId: string) {
	return mutationOptions({
		mutationFn: async (domain: Pick<CustomDomain, 'id' | 'exposureId'>) => {
			await deleteCustomDomain({
				path: {
					sandboxId,
					exposureId: domain.exposureId,
					domainId: domain.id,
				},
			});
		},
		meta: {
			invalidates: [sandboxCustomDomainsKey(sandboxId)],
			success: 'Domain removal started',
			failure: 'Failed to remove the domain',
		},
	});
}

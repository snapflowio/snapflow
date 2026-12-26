/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AcceptableLegalAcceptanceKind,
	ApiErrorCode,
	acceptLegalDocument,
	type LegalAcceptanceState,
} from '@snapflow/api-client';
import {
	getAuthenticatedUserOptions,
	listHostMachinesQueryKey,
	listLegalAcceptancesOptions,
	listLegalAcceptancesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import { refreshAll } from '$app/navigation';

const ACCEPTANCE_FAILED = 'Failed to record your acceptance';

interface OrganizationAcceptance {
	version: string;
	organizationId: string;
}

export function authenticatedUserQueryOptions() {
	return getAuthenticatedUserOptions();
}

export function legalAcceptancesQueryOptions() {
	return listLegalAcceptancesOptions();
}

export function needsAcceptance(
	states: readonly LegalAcceptanceState[] | undefined,
	kind: AcceptableLegalAcceptanceKind
): boolean {
	return (
		states?.some((state) => state.kind === kind && !state.upToDate) ?? false
	);
}

export function acceptTermsMutationOptions() {
	return mutationOptions({
		mutationFn: async (version: string) =>
			(
				await acceptLegalDocument({
					body: { kind: AcceptableLegalAcceptanceKind.Terms, version },
				})
			).data,
		onSuccess: async (_acceptance, _version, _result, context) => {
			await Promise.all([context.client.invalidateQueries(), refreshAll()]);
		},
		meta: { failure: ACCEPTANCE_FAILED },
	});
}

export function acceptHostTermsMutationOptions() {
	return mutationOptions({
		mutationFn: async (acceptance: OrganizationAcceptance) =>
			(
				await acceptLegalDocument({
					body: {
						kind: AcceptableLegalAcceptanceKind.HostTerms,
						...acceptance,
					},
				})
			).data,
		meta: {
			invalidates: [listLegalAcceptancesQueryKey(), listHostMachinesQueryKey()],
			success: 'Host terms accepted',
			failure: ACCEPTANCE_FAILED,
		},
	});
}

export function acceptImmediatePerformanceMutationOptions() {
	return mutationOptions({
		mutationFn: async (acceptance: OrganizationAcceptance) =>
			(
				await acceptLegalDocument({
					body: {
						kind: AcceptableLegalAcceptanceKind.ImmediatePerformanceRequest,
						...acceptance,
					},
				})
			).data,
		meta: {
			invalidates: [listLegalAcceptancesQueryKey()],
			failure: ACCEPTANCE_FAILED,
		},
	});
}

export function isTermsAcceptanceRequired(error: unknown): boolean {
	return hasErrorCode(error, ApiErrorCode.TermsAcceptanceRequired);
}

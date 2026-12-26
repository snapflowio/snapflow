/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminListOrganizationsData,
	type AdminOrganization,
	adminCreateOrganizationQuota,
	adminDeleteOrganizationQuota,
	adminLiftAccountSuspension,
	adminSuspendAccount,
	adminSuspendOrganization,
	adminUnsuspendOrganization,
	adminUpdateOrganizationEgressTier,
	adminUpdateOrganizationLimits,
	adminUpdateOrganizationQuota,
	type CreateOrganizationQuota,
	type OrganizationSuspension,
	type SuspendAccount,
	type UpdateEgressTierOverride,
	type UpdateOrganizationLimits,
	type UpdateOrganizationQuota,
} from '@snapflow/api-client';
import {
	adminGetOrganizationEgressTierOptions,
	adminGetOrganizationEgressTierQueryKey,
	adminGetOrganizationLimitsOptions,
	adminGetOrganizationLimitsQueryKey,
	adminGetOrganizationOptions,
	adminGetOrganizationQueryKey,
	adminListOrganizationQuotasOptions,
	adminListOrganizationQuotasQueryKey,
	adminListOrganizationsInfiniteOptions,
	adminListOrganizationsQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
} from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';

export type OrganizationQuotaValues = Omit<
	CreateOrganizationQuota,
	'allowedGpuTypes'
>;

export interface AdminOrganizationSuspension {
	organization: AdminOrganization;
	suspension: OrganizationSuspension;
}

export interface PaymentSuspension {
	organization: AdminOrganization;
	suspension: SuspendAccount;
}

type OrganizationQuotaSave =
	| { create: OrganizationQuotaValues }
	| { update: UpdateOrganizationQuota };

const listInvalidates = () => [adminListOrganizationsQueryKey()];

function invalidateOrganization(
	organizationId: string,
	context: MutationFunctionContext
): Promise<void> {
	return context.client.invalidateQueries({
		queryKey: adminGetOrganizationQueryKey({ path: { organizationId } }),
	});
}

export async function invalidateOrganizationLimits(
	organizationId: string,
	context: MutationFunctionContext
): Promise<void> {
	await Promise.all([
		invalidateOrganization(organizationId, context),
		context.client.invalidateQueries({
			queryKey: quotasQueryKey(organizationId),
		}),
		context.client.invalidateQueries({
			queryKey: adminGetOrganizationLimitsQueryKey({
				path: { organizationId },
			}),
		}),
	]);
}

function quotasQueryKey(organizationId: string) {
	return adminListOrganizationQuotasQueryKey({
		path: { organizationId },
	});
}

export function adminOrganizationsInfiniteQueryOptions(
	query: AdminListOrganizationsData['query']
) {
	return adminListOrganizationsInfiniteOptions({ query });
}

export function adminOrganizationQueryOptions(organizationId: string) {
	return adminGetOrganizationOptions({ path: { organizationId } });
}

export function adminOrganizationQuotasQueryOptions(organizationId: string) {
	return adminListOrganizationQuotasOptions({ path: { organizationId } });
}

export function adminOrganizationLimitsQueryOptions(organizationId: string) {
	return adminGetOrganizationLimitsOptions({ path: { organizationId } });
}

export function suspendOrganizationMutationOptions() {
	return mutationOptions({
		mutationFn: ({ organization, suspension }: AdminOrganizationSuspension) =>
			adminSuspendOrganization({
				path: { organizationId: organization.id },
				body: suspension,
			}),
		onSuccess: (_result, { organization }, _mutateResult, context) =>
			invalidateOrganization(organization.id, context),
		meta: {
			success: 'Organization suspended',
			failure: 'Failed to suspend organization',
			invalidates: listInvalidates(),
		},
	});
}

export function unsuspendOrganizationMutationOptions() {
	return mutationOptions({
		mutationFn: (organization: AdminOrganization) =>
			adminUnsuspendOrganization({
				path: { organizationId: organization.id },
			}),
		onSuccess: (_result, organization, _mutateResult, context) =>
			invalidateOrganization(organization.id, context),
		meta: {
			success: 'Organization unsuspended',
			failure: 'Failed to unsuspend organization',
			invalidates: listInvalidates(),
		},
	});
}

export function suspendPaymentsMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ organization, suspension }: PaymentSuspension) =>
			(
				await adminSuspendAccount({
					path: { organizationId: organization.id },
					body: suspension,
				})
			).data,
		onSuccess: (_result, { organization }, _mutateResult, context) =>
			invalidateOrganization(organization.id, context),
		meta: {
			success:
				'Payments suspended. Execute the downloaded batch on the compliance Safe',
			failure: 'Failed to suspend payments',
			invalidates: listInvalidates(),
		},
	});
}

export function liftPaymentSuspensionMutationOptions() {
	return appMutationOptions({
		mutationFn: async (organization: AdminOrganization) =>
			(
				await adminLiftAccountSuspension({
					path: { organizationId: organization.id },
				})
			).data,
		onSuccess: (_result, organization, _mutateResult, context) =>
			invalidateOrganization(organization.id, context),
		meta: {
			success: ({ batch }) =>
				batch
					? 'Suspension lifted. Execute the downloaded batch on the compliance Safe'
					: 'Suspension lifted',
			failure: 'Failed to lift the payment suspension',
			invalidates: listInvalidates(),
		},
	});
}

export function updateOrganizationLimitsMutationOptions(
	organizationId: string
) {
	return mutationOptions({
		mutationFn: (limits: UpdateOrganizationLimits) =>
			adminUpdateOrganizationLimits({
				path: { organizationId },
				body: limits,
			}),
		meta: {
			success: 'Organization limits updated',
			failure: 'Failed to update organization limits',
			invalidates: [
				adminGetOrganizationLimitsQueryKey({ path: { organizationId } }),
			],
		},
	});
}

export function saveOrganizationQuotaMutationOptions(organizationId: string) {
	return mutationOptions({
		mutationFn: async (save: OrganizationQuotaSave) => {
			const path = { organizationId };
			await ('create' in save
				? adminCreateOrganizationQuota({ path, body: save.create })
				: adminUpdateOrganizationQuota({ path, body: save.update }));
		},
		meta: {
			success: 'Quota saved',
			failure: 'Failed to save quota',
			invalidates: [quotasQueryKey(organizationId)],
		},
	});
}

export function removeOrganizationQuotaMutationOptions(organizationId: string) {
	return mutationOptions({
		mutationFn: () =>
			adminDeleteOrganizationQuota({ path: { organizationId } }),
		meta: {
			success: 'Quota removed',
			failure: 'Failed to remove quota',
			invalidates: [quotasQueryKey(organizationId)],
		},
	});
}

export function adminOrganizationEgressTierQueryOptions(
	organizationId: string
) {
	return adminGetOrganizationEgressTierOptions({ path: { organizationId } });
}

export function updateOrganizationEgressTierMutationOptions(
	organizationId: string
) {
	return mutationOptions({
		mutationFn: (override: UpdateEgressTierOverride) =>
			adminUpdateOrganizationEgressTier({
				path: { organizationId },
				body: override,
			}),
		meta: {
			success: 'Egress tier updated',
			failure: 'Failed to update the egress tier',
			invalidates: [
				adminGetOrganizationEgressTierQueryKey({ path: { organizationId } }),
			],
		},
	});
}

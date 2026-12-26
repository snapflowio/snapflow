/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminHostVerification,
	HostVerificationSortField,
	HostVerificationStatus,
} from '@snapflow/api-client';
import * as z from 'zod';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { HOST_VERIFICATION_STATUS_LABELS } from '#lib/features/listings/lib/host-verification.ts';

const ALL_HOSTS = 'all';

export const HOST_VERIFICATION_STATUS_OPTIONS = [
	HostVerificationStatus.Pending,
	HostVerificationStatus.Verified,
	HostVerificationStatus.Revoked,
].map((status) => ({
	label: HOST_VERIFICATION_STATUS_LABELS[status],
	value: status,
}));

export const HOST_VERIFICATION_SORT_OPTIONS = [
	{ id: 'requested', label: 'Requested' },
	{ id: 'expires', label: 'Expires' },
] as const;

export const HOST_VERIFICATION_SORT_FIELDS = {
	requested: HostVerificationSortField.RequestedAt,
	expires: HostVerificationSortField.ExpiresAt,
} as const satisfies Record<
	SortColumn<typeof HOST_VERIFICATION_SORT_OPTIONS>,
	HostVerificationSortField
>;

export const HOST_VERIFICATION_FILTER_KEYS = ['status'] as const;

export const HOST_VERIFICATION_CLEARED_FILTERS = { status: ALL_HOSTS } as const;

export const HOST_VERIFICATION_EMPTY_MESSAGES = {
	[HostVerificationStatus.Pending]: 'No hosts are waiting for a review',
	[HostVerificationStatus.Verified]: 'No hosts are verified',
	[HostVerificationStatus.Revoked]: 'No verifications were revoked',
	[ALL_HOSTS]: 'No host asked for verification yet',
} as const;

export const hostVerificationsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['requested', 'expires']),
	status: z
		.enum([
			HostVerificationStatus.Pending,
			HostVerificationStatus.Verified,
			HostVerificationStatus.Revoked,
			ALL_HOSTS,
		])
		.catch(HostVerificationStatus.Pending),
});

export type HostVerificationStatusFilter = z.infer<
	typeof hostVerificationsSearchSchema
>['status'];

export function hostVerificationStatusQuery(
	status: HostVerificationStatusFilter
):
	| Exclude<HostVerificationStatus, typeof HostVerificationStatus.None>
	| undefined {
	return status === ALL_HOSTS ? undefined : status;
}

export function hostVerificationStatusFilterValues(
	status: HostVerificationStatusFilter
): HostVerificationStatus[] {
	return status === ALL_HOSTS ? [] : [status];
}

export function hostVerificationStatusFromFilter(
	values: readonly HostVerificationStatus[]
): HostVerificationStatusFilter {
	const latest = values.at(-1);
	return latest === undefined || latest === HostVerificationStatus.None
		? ALL_HOSTS
		: latest;
}

export function canVerifyHost(host: AdminHostVerification): boolean {
	return host.status !== HostVerificationStatus.Verified;
}

export function canRevokeHost(host: AdminHostVerification): boolean {
	return host.status === HostVerificationStatus.Verified;
}

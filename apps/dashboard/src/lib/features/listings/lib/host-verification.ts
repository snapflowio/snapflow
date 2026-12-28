/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostVerification,
	HostVerificationKind,
	HostVerificationStatus,
} from '@snapflow/api-client';

export const HOST_VERIFICATION_STATUS_LABELS = {
	[HostVerificationStatus.None]: 'Not verified',
	[HostVerificationStatus.Pending]: 'Pending review',
	[HostVerificationStatus.Verified]: 'Verified',
	[HostVerificationStatus.Revoked]: 'Revoked',
} as const satisfies Record<HostVerificationStatus, string>;

export const HOST_VERIFICATION_KIND_LABELS = {
	[HostVerificationKind.Business]: 'Business',
	[HostVerificationKind.Datacenter]: 'Datacenter',
} as const satisfies Record<HostVerificationKind, string>;

export const HOST_VERIFICATION_KIND_OPTIONS = Object.values(
	HostVerificationKind
).map((kind) => ({ label: HOST_VERIFICATION_KIND_LABELS[kind], value: kind }));

export function canRequestHostVerification(
	verification: HostVerification
): boolean {
	return (
		verification.status === HostVerificationStatus.None ||
		verification.status === HostVerificationStatus.Revoked
	);
}

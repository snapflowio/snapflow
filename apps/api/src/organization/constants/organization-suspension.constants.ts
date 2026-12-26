/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';

export const ORGANIZATION_SUSPENSION = {
	RESOURCE_BATCH_SIZE: 100,
	JOB_LOCK_TTL_SECONDS: 60,
	STOP_CONCURRENCY: 10,
	STOP_WORKLOADS_JOB: 'stop-suspended-organization-workloads',
	DEACTIVATE_SNAPSHOTS_JOB: 'deactivate-suspended-organization-snapshots',
	REFRESH_EXPIRED_JOB: 'refresh-expired-organization-suspensions',
} as const;

export const SUSPENDED_SERVICE_RESTORE = {
	JOB: 'restore-suspension-stopped-services',
	LOCK_TTL_SECONDS: 120,
	BATCH_SIZE: 20,
	MAX_ATTEMPTS: 30,
} as const;

export const SUSPENSION_KINDS_RESTORING_SERVICES = [
	OrganizationSuspensionKind.SANCTIONS,
] as const satisfies readonly OrganizationSuspensionKind[];

export const ORGANIZATION_SUSPENSION_REASON = {
	EMAIL_UNVERIFIED: 'Please verify your email address',
	OWNER_BANNED: 'The organization owner account is suspended',
	ABUSE: 'A workload broke the acceptable use policy and is under review',
	PAYMENT_REVIEW:
		'Payments from the team wallet are suspended while Snapflow reviews them',
	SANCTIONS:
		'This account cannot be used. Snapflow is required by law to stop service. You can contact us to correct an error.',
	CONTRACT_ENDED:
		'The contract has ended. Export your data and withdraw your balance before the account is deleted.',
} as const;

export const ORGANIZATION_SUSPENSION_KIND_REASON = {
	[OrganizationSuspensionKind.MANUAL]: null,
	[OrganizationSuspensionKind.EMAIL_UNVERIFIED]:
		ORGANIZATION_SUSPENSION_REASON.EMAIL_UNVERIFIED,
	[OrganizationSuspensionKind.OWNER_BANNED]:
		ORGANIZATION_SUSPENSION_REASON.OWNER_BANNED,
	[OrganizationSuspensionKind.ABUSE]: ORGANIZATION_SUSPENSION_REASON.ABUSE,
	[OrganizationSuspensionKind.PAYMENT_REVIEW]:
		ORGANIZATION_SUSPENSION_REASON.PAYMENT_REVIEW,
	[OrganizationSuspensionKind.SANCTIONS]:
		ORGANIZATION_SUSPENSION_REASON.SANCTIONS,
	[OrganizationSuspensionKind.CONTRACT_ENDED]:
		ORGANIZATION_SUSPENSION_REASON.CONTRACT_ENDED,
} as const satisfies Record<OrganizationSuspensionKind, string | null>;

export const ORGANIZATION_SUSPENSION_DISPLAY_ORDER = [
	OrganizationSuspensionKind.SANCTIONS,
	OrganizationSuspensionKind.CONTRACT_ENDED,
	OrganizationSuspensionKind.ABUSE,
	OrganizationSuspensionKind.PAYMENT_REVIEW,
	OrganizationSuspensionKind.OWNER_BANNED,
	OrganizationSuspensionKind.MANUAL,
	OrganizationSuspensionKind.EMAIL_UNVERIFIED,
] as const satisfies readonly OrganizationSuspensionKind[];

export const ADMIN_LIFTED_SUSPENSION_KINDS = Object.values(
	OrganizationSuspensionKind
).filter(
	(kind) =>
		kind !== OrganizationSuspensionKind.SANCTIONS &&
		kind !== OrganizationSuspensionKind.PAYMENT_REVIEW
);

export const CONTRACT_END_SUPERSEDED_KINDS = [
	OrganizationSuspensionKind.EMAIL_UNVERIFIED,
	OrganizationSuspensionKind.OWNER_BANNED,
] as const satisfies readonly OrganizationSuspensionKind[];

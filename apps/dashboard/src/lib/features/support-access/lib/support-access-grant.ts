/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	SupportAccessGrant,
	SupportAccessGrantKind,
} from '@snapflow/api-client';
import {
	SUPPORT_ACCESS_GRANT_HOURS,
	SUPPORT_ACCESS_REASON_MAXIMUM_LENGTH,
} from '@snapflow/schemas/support-access/constants/support-access.constants';
import * as z from 'zod';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';

const META_SEPARATOR = ' · ';
const UNKNOWN_PERSON = {
	customer: 'a removed user',
	emergency: 'Snapflow staff',
} as const satisfies Record<SupportAccessGrantKind, string>;
const DAY_HOURS = 24;
const WORKDAY_HOURS = 8;

const DURATION_HOURS = [
	SUPPORT_ACCESS_GRANT_HOURS.minimum,
	WORKDAY_HOURS,
	DAY_HOURS,
	SUPPORT_ACCESS_GRANT_HOURS.maximum,
] as const;

export const SUPPORT_ACCESS_DURATION_OPTIONS: readonly ChipOption[] =
	DURATION_HOURS.map((hours) => ({
		value: String(hours),
		label: hours === 1 ? '1 hour' : `${hours} hours`,
	}));

export const DEFAULT_SUPPORT_ACCESS_DURATION = String(DAY_HOURS);

export const supportAccessFormSchema = z.object({
	reason: z
		.string()
		.trim()
		.min(1, 'Say why support needs access')
		.max(SUPPORT_ACCESS_REASON_MAXIMUM_LENGTH),
	durationHours: z.string(),
	noticeWithheld: z.boolean(),
});

export type SupportAccessFormValues = z.infer<typeof supportAccessFormSchema>;

export const SupportAccessGrantStatus = {
	Active: 'active',
	Pending: 'pending',
	Revoked: 'revoked',
	Expired: 'expired',
} as const;

export type SupportAccessGrantStatus =
	(typeof SupportAccessGrantStatus)[keyof typeof SupportAccessGrantStatus];

export const SUPPORT_ACCESS_STATUS_BADGE = {
	[SupportAccessGrantStatus.Active]: { label: 'Active', variant: 'success' },
	[SupportAccessGrantStatus.Pending]: {
		label: 'Waiting for approval',
		variant: 'warning',
	},
	[SupportAccessGrantStatus.Revoked]: { label: 'Revoked', variant: 'neutral' },
	[SupportAccessGrantStatus.Expired]: { label: 'Ended', variant: 'neutral' },
} as const satisfies Record<
	SupportAccessGrantStatus,
	{ label: string; variant: 'success' | 'warning' | 'neutral' }
>;

const KIND_TITLE = {
	customer: 'Support access',
	emergency: 'Emergency access',
} as const satisfies Record<SupportAccessGrantKind, string>;

export function supportAccessGrantTitle(grant: SupportAccessGrant): string {
	return KIND_TITLE[grant.kind];
}

export function supportAccessGrantStatus(
	grant: SupportAccessGrant,
	now = new Date()
): SupportAccessGrantStatus {
	if (grant.active) return SupportAccessGrantStatus.Active;
	if (grant.revokedAt) return SupportAccessGrantStatus.Revoked;
	if (new Date(grant.expiresAt) <= now) return SupportAccessGrantStatus.Expired;
	return SupportAccessGrantStatus.Pending;
}

export function supportAccessGrantMeta(grant: SupportAccessGrant): string {
	const personName = (person: SupportAccessGrant['grantedBy']) =>
		person?.name ?? UNKNOWN_PERSON[grant.kind];
	const parts =
		grant.kind === 'customer'
			? [`Granted by ${personName(grant.grantedBy)}`]
			: [
					`Requested by ${personName(grant.requestedBy)}`,
					...(grant.approvedAt
						? [`approved by ${personName(grant.approvedBy)}`]
						: []),
				];
	parts.push(
		grant.revokedAt
			? `revoked ${formatRelativeTime(grant.revokedAt)} by ${personName(grant.revokedBy)}`
			: `ends ${formatRelativeTime(grant.expiresAt)}`,
		grant.reason
	);
	return parts.join(META_SEPARATOR);
}

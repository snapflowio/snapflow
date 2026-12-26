/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	SUPPORT_ACCESS_GRANT_HOURS,
	SUPPORT_ACCESS_REASON_MAXIMUM_LENGTH,
} from '@snapflow/schemas/support-access/constants/support-access.constants';
import * as z from 'zod';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import type { SupportAccessGrant } from '../entities/support-access-grant.entity';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';
import { isSupportAccessGrantActive } from '../utils/support-access-grant.util';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const reasonField = z
	.string()
	.trim()
	.min(1)
	.max(SUPPORT_ACCESS_REASON_MAXIMUM_LENGTH)
	.meta({ description: 'Why Snapflow staff need access' });

const durationHoursField = z
	.int()
	.min(SUPPORT_ACCESS_GRANT_HOURS.minimum)
	.max(SUPPORT_ACCESS_GRANT_HOURS.maximum)
	.meta({ description: 'How many hours the access lasts' });

export const supportAccessGrantKindSchema = contract(
	'SupportAccessGrantKind',
	z.enum(SupportAccessGrantKind).meta({
		description:
			'customer: an owner granted access; emergency: two Snapflow admins approved access without the customer',
	})
);

const supportAccessActorSchema = contract(
	'SupportAccessActor',
	z.object({ id: z.uuid(), name: z.string() })
);

export const supportAccessGrantSchema = contract(
	'SupportAccessGrant',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid(),
		kind: supportAccessGrantKindSchema,
		reason: z.string(),
		grantedBy: supportAccessActorSchema.nullable(),
		requestedBy: supportAccessActorSchema.nullable(),
		approvedBy: supportAccessActorSchema.nullable(),
		revokedBy: supportAccessActorSchema.nullable(),
		approvedAt: nullableTimestamp,
		revokedAt: nullableTimestamp,
		expiresAt: timestamp,
		notifyAfter: nullableTimestamp,
		noticeWithheld: z.boolean().meta({
			description: 'Whether a legal order forbids telling the customer',
		}),
		active: z.boolean().meta({
			description: 'Whether staff can sign in as members right now',
		}),
		createdAt: timestamp,
	})
);

export type SupportAccessGrantDto = z.input<typeof supportAccessGrantSchema>;

export const openSupportAccessGrantSchema = contract(
	'OpenSupportAccessGrant',
	z.strictObject({ reason: reasonField, durationHours: durationHoursField })
);

export type OpenSupportAccessGrantDto = z.output<
	typeof openSupportAccessGrantSchema
>;

export const requestEmergencySupportAccessSchema = contract(
	'RequestEmergencySupportAccess',
	z.strictObject({
		reason: reasonField,
		durationHours: durationHoursField,
		noticeWithheld: z.boolean().meta({
			description:
				'Set when a legal order forbids telling the customer; no notice is sent',
		}),
	})
);

export type RequestEmergencySupportAccessDto = z.output<
	typeof requestEmergencySupportAccessSchema
>;

export type SupportAccessActorNames = ReadonlyMap<string, string>;

function actor(names: SupportAccessActorNames, userId: string | null) {
	const name = userId ? names.get(userId) : undefined;
	return userId && name !== undefined ? { id: userId, name } : null;
}

export function toSupportAccessGrantDto(
	grant: SupportAccessGrant,
	names: SupportAccessActorNames,
	now: Date
): SupportAccessGrantDto {
	return {
		id: grant.id,
		organizationId: grant.organizationId,
		kind: grant.kind,
		reason: grant.reason,
		grantedBy: actor(names, grant.grantedBy),
		requestedBy: actor(names, grant.requestedBy),
		approvedBy: actor(names, grant.approvedBy),
		revokedBy: actor(names, grant.revokedBy),
		approvedAt: grant.approvedAt?.toISOString() ?? null,
		revokedAt: grant.revokedAt?.toISOString() ?? null,
		expiresAt: grant.expiresAt.toISOString(),
		notifyAfter: grant.notifyAfter?.toISOString() ?? null,
		noticeWithheld: grant.noticeWithheld,
		active: isSupportAccessGrantActive(grant, now),
		createdAt: grant.createdAt.toISOString(),
	};
}

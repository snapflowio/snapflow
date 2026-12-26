/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../constants/audit-principal.constants';
import type { AuditLog } from '../entities/audit-log.entity';
import { withoutStaffIdentity } from '../utils/audit-staff-identity.util';

export const auditLogSchema = contract(
	'AuditLog',
	z.object({
		id: z.string(),
		actorId: z.string(),
		actorType: contract('AuditActorType', z.enum(AUDIT_ACTOR_TYPE)),
		actorDisplayName: z.string().optional(),
		actorEmail: z.string().optional(),
		credentialType: contract(
			'AuditCredentialType',
			z.enum(AUDIT_CREDENTIAL_TYPE)
		),
		credentialId: z.string().optional(),
		impersonated: z.boolean().meta({
			description: 'Whether Snapflow support acted as this user',
		}),
		organizationId: z.string().optional(),
		userId: z.string().optional(),
		action: z.string(),
		targetType: z.string().optional(),
		targetId: z.string().optional(),
		statusCode: z.int().optional(),
		errorMessage: z.string().optional(),
		ipAddress: z.string().optional(),
		userAgent: z.string().optional(),
		source: z.string().optional(),
		metadata: z.record(z.string(), z.unknown()).optional(),
		createdAt: z.iso.datetime(),
	})
);

export type AuditLogDto = z.input<typeof auditLogSchema>;

export function toAuditLogDto(entry: AuditLog): AuditLogDto {
	const auditLog = withoutStaffIdentity(entry);
	return {
		id: auditLog.id,
		actorId: auditLog.actorId,
		actorType: auditLog.actorType,
		actorDisplayName: auditLog.actorDisplayName ?? undefined,
		actorEmail: auditLog.actorEmail ?? undefined,
		credentialType: auditLog.credentialType,
		credentialId: auditLog.credentialId ?? undefined,
		impersonated: auditLog.impersonatedBy !== null && !auditLog.staffAction,
		organizationId: auditLog.organizationId ?? undefined,
		userId: auditLog.userId ?? undefined,
		action: auditLog.action,
		targetType: auditLog.targetType ?? undefined,
		targetId: auditLog.targetId ?? undefined,
		statusCode: auditLog.statusCode ?? undefined,
		errorMessage: auditLog.errorMessage ?? undefined,
		ipAddress: auditLog.ipAddress ?? undefined,
		userAgent: auditLog.userAgent ?? undefined,
		source: auditLog.source ?? undefined,
		metadata: auditLog.metadata ?? undefined,
		createdAt: auditLog.createdAt.toISOString(),
	};
}

export const auditLogPageSchema = cursorPage('AuditLogPage', auditLogSchema);

export type AuditLogPageDto = z.input<typeof auditLogPageSchema>;

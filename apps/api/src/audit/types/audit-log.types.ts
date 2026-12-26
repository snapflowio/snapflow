/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import type { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type {
	AuditActorType,
	AuditCredentialType,
} from '../constants/audit-principal.constants';
import type { AuditLogMetadata } from '../entities/audit-log.entity';

export interface CreateAuditLogInput {
	actorId: string;
	actorType: AuditActorType;
	actorDisplayName?: string;
	actorEmail?: string;
	credentialType: AuditCredentialType;
	credentialId?: string;
	impersonatedBy?: string;
	organizationId?: string;
	staffAction?: boolean;
	userId?: string;
	action: AuditAction;
	targetType?: AuditTarget;
	targetId?: string;
	statusCode?: number;
	errorMessage?: string;
	ipAddress?: string;
	userAgent?: string;
	source?: string;
	metadata?: AuditLogMetadata;
}

export type UpdateAuditLogInput = Pick<
	CreateAuditLogInput,
	'statusCode' | 'errorMessage' | 'targetId' | 'organizationId' | 'metadata'
>;

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SetMetadata } from '@nestjs/common';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';

export type TypedRequest<T> = Omit<Request, 'body'> & { body: T };

export const MASKED_AUDIT_VALUE = '********';

type AuditTargetIdentifier = string | readonly string[] | null | undefined;

export type AuditOrganizationResolver = (
	request: Request,
	manager: EntityManager
) => Promise<string | null> | AuditTargetIdentifier;

export interface AuditContext<Result = unknown> {
	action: AuditAction;
	targetType?: AuditTarget;
	organizationIdFromRequest?: AuditOrganizationResolver;
	organizationIdFromResult?: (result: Result) => string | null | undefined;
	targetIdFromRequest?: (req: Request) => AuditTargetIdentifier;
	targetIdFromResult?: (result: Result) => AuditTargetIdentifier;
	requestMetadata?: Record<string, (req: Request) => unknown>;
	resultMetadata?: Record<string, (result: Result) => unknown>;
}

export const AUDIT_CONTEXT_KEY = 'audit_context';

export const Audit = <Result>(context: AuditContext<Result>) =>
	SetMetadata(AUDIT_CONTEXT_KEY, context);

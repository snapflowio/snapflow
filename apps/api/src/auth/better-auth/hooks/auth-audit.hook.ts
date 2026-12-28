/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';
import { getIP } from 'better-auth/api';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../../audit/constants/audit-principal.constants';
import type { AuditLogMetadata } from '../../../audit/entities/audit-log.entity';
import type { AuditService } from '../../../audit/services/audit.service';
import { sanitizeAuditMetadata } from '../../../audit/utils/audit-metadata.util';
import { CustomHeaders } from '../../../common/constants/header.constants';
import { stringField } from '../../../common/utils/string-field.util';
import { AUTH_AUDIT_RULES } from '../../constants/auth-audit.constants';
import type { AuthMiddlewareContext } from './request-session';

const USER_AGENT_HEADER = 'user-agent';

export async function auditAuthRequest(
	auditService: Pick<AuditService, 'createCompletedLog'>,
	context: AuthMiddlewareContext
): Promise<void> {
	const rule = AUTH_AUDIT_RULES[context.path];
	const { session, returned } = context.context;
	if (!rule || !session || !context.request) return;
	const request = { body: context.body, returned, session };
	if (rule.applies && !rule.applies(request)) return;
	const actor = rule.actor?.(request) ?? session.user;
	const actorId = stringField(actor, 'id') ?? session.user.id;
	const { headers } = context.request;
	await auditService.createCompletedLog({
		actorType: AUDIT_ACTOR_TYPE.HUMAN,
		actorId,
		actorDisplayName: stringField(actor, 'name') ?? undefined,
		actorEmail: stringField(actor, 'email') ?? undefined,
		credentialType: AUDIT_CREDENTIAL_TYPE.SESSION,
		credentialId: session.session.id,
		impersonatedBy: rule.actor
			? undefined
			: (stringField(session.session, 'impersonatedBy') ?? undefined),
		userId: actorId,
		organizationId: rule.organizationId?.(request) ?? undefined,
		action: rule.action,
		targetType: rule.targetType,
		targetId: rule.targetId(request) ?? undefined,
		statusCode: HttpStatus.OK,
		ipAddress: getIP(context.request, context.context.options) ?? undefined,
		userAgent: headers.get(USER_AGENT_HEADER) ?? undefined,
		source: headers.get(CustomHeaders.SOURCE.name) ?? undefined,
		metadata: bodyMetadata(context.body, rule.bodyFields),
	});
}

function bodyMetadata(
	body: unknown,
	fields: readonly string[] = []
): AuditLogMetadata | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const entries = fields.flatMap((field) => {
		const value: unknown = Reflect.get(body, field);
		return value === undefined ? [] : [[field, value] as const];
	});
	if (entries.length === 0) return undefined;
	return { body: sanitizeAuditMetadata(Object.fromEntries(entries)) };
}

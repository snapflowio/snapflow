/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MikroORM } from '@mikro-orm/postgresql';
import { parseOrganizationRoles } from '@snapflow/organization-access';
import { APIError } from 'better-auth/api';
import { SAFE_HTTP_METHODS } from '../../../common/constants/http-method.constants';
import { stringField } from '../../../common/utils/string-field.util';
import { requestOrganizationId } from '../../../organization/better-auth/request-organization';
import type { OrganizationService } from '../../../organization/services/organization.service';
import {
	SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE,
	SanctionsCaseErrorCode,
} from '../../../settlement/constants/sanctions.constants';
import { holdsOwnerRole } from '../../../settlement/queries/sanctions/member-organizations.query';
import { personAccessSuspended } from '../../../settlement/queries/sanctions/person-access.query';
import {
	ORGANIZATION_KEYED_AUTH_PATHS,
	ORGANIZATION_SCOPED_AUTH_PREFIXES,
	ORGANIZATION_SLUG_FIELD,
	SANCTIONS_SUSPENDED_AUTH_PATHS,
} from '../../constants/auth-paths.constants';
import {
	type AuthMiddlewareContext,
	type AuthSession,
	resolveRequestSession,
} from '../hooks/request-session';

export interface SanctionedPersonDependencies {
	orm: MikroORM;
	organizations: Pick<OrganizationService, 'findMembership'>;
}

async function organizationStopDecides(
	context: AuthMiddlewareContext,
	session: AuthSession,
	organizations: SanctionedPersonDependencies['organizations']
): Promise<boolean> {
	const organizationScoped = ORGANIZATION_SCOPED_AUTH_PREFIXES.some((prefix) =>
		context.path.startsWith(prefix)
	);
	const safe = SAFE_HTTP_METHODS.has(context.method.toUpperCase());
	if (
		organizationScoped
			? !ORGANIZATION_KEYED_AUTH_PATHS.has(context.path)
			: !safe
	) {
		return false;
	}
	const input: unknown = safe ? context.query : context.body;
	if (
		[context.body, context.query].some(
			(source: unknown) => stringField(source, ORGANIZATION_SLUG_FIELD) !== null
		)
	) {
		return false;
	}
	const organizationId = requestOrganizationId(input, session);
	if (!organizationId) return false;
	const membership = await organizations.findMembership(
		organizationId,
		session.user.id
	);
	return (
		membership !== null &&
		holdsOwnerRole(parseOrganizationRoles(membership.role))
	);
}

export async function assertSanctionedPersonAdmitted(
	context: AuthMiddlewareContext,
	{ orm, organizations }: SanctionedPersonDependencies
): Promise<void> {
	if (SANCTIONS_SUSPENDED_AUTH_PATHS.has(context.path)) return;
	const session = await resolveRequestSession(context);
	if (
		!session ||
		!(await personAccessSuspended(orm.em.fork(), session.user.id)) ||
		(await organizationStopDecides(context, session, organizations))
	) {
		return;
	}
	throw APIError.from('FORBIDDEN', {
		code: SanctionsCaseErrorCode.MEMBER_ACCESS_SUSPENDED,
		message: SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE,
	});
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getSessionFromCtx } from 'better-auth/api';
import type { AuthMiddlewareContext } from '../../auth/better-auth/hooks/request-session';
import { AUTH_PATH } from '../../auth/constants/auth-paths.constants';
import { stringField } from '../../common/utils/string-field.util';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import { OrganizationEvents } from '../constants/organization-events.constants';
import { OrganizationActiveChangedEvent } from '../events/organization-active-changed.event';
import { OrganizationMembershipChangedEvent } from '../events/organization-membership-changed.event';
import { OrganizationRolesChangedEvent } from '../events/organization-roles-changed.event';
import type { OrganizationService } from '../services/organization.service';
import {
	assertNotPersonal,
	loadOrganization,
	type OrganizationHookDependencies,
} from './organization-hooks';
import { requestOrganizationId } from './request-organization';
import { assertRoleDefinitionValid } from './role-definition';
import {
	assertRoleRenameAllowed,
	type RoleRenameDependencies,
} from './role-rename';

const ROLE_DEFINITION_PATHS: ReadonlySet<string> = new Set([
	AUTH_PATH.ORGANIZATION_UPDATE_ROLE,
	AUTH_PATH.ORGANIZATION_DELETE_ROLE,
]);

export interface OrganizationAuthHookDependencies
	extends OrganizationHookDependencies {
	organizations: OrganizationHookDependencies['organizations'] &
		Pick<OrganizationService, 'recordLastActiveOrganization'> &
		RoleRenameDependencies;
}

export async function guardOrganizationRequest(
	context: AuthMiddlewareContext,
	dependencies: OrganizationAuthHookDependencies
): Promise<void> {
	assertRoleDefinitionValid(context);
	await assertRoleRenameAllowed(context, dependencies.organizations);
	const organizationId = stringField(context.body, 'organizationId');
	if (!organizationId || context.path !== AUTH_PATH.ORGANIZATION_LEAVE) return;
	assertNotPersonal(
		await loadOrganization(dependencies.organizations, organizationId),
		ORGANIZATION_ERROR.PERSONAL_ORGANIZATION_UNLEAVABLE
	);
}

export async function handleOrganizationResponse(
	context: AuthMiddlewareContext,
	{ organizations, eventEmitter }: OrganizationAuthHookDependencies
): Promise<void> {
	const isRoleDefinitionChange = ROLE_DEFINITION_PATHS.has(context.path);
	if (
		context.path !== AUTH_PATH.ORGANIZATION_SET_ACTIVE &&
		context.path !== AUTH_PATH.ORGANIZATION_LEAVE &&
		!isRoleDefinitionChange
	) {
		return;
	}
	const session = await getSessionFromCtx(context);
	if (!session) return;

	if (context.path === AUTH_PATH.ORGANIZATION_SET_ACTIVE) {
		await organizations.recordLastActiveOrganization(
			session.user.id,
			stringField(context.context.returned, 'id')
		);
		eventEmitter.emit(
			OrganizationEvents.ACTIVE_CHANGED,
			new OrganizationActiveChangedEvent(session.session.id)
		);
		return;
	}
	const organizationId = requestOrganizationId(context.body, session);
	if (!organizationId) return;
	if (isRoleDefinitionChange) {
		await eventEmitter.emitAsync(
			OrganizationEvents.ROLES_CHANGED,
			new OrganizationRolesChangedEvent(organizationId)
		);
		return;
	}
	await eventEmitter.emitAsync(
		OrganizationEvents.MEMBERSHIP_CHANGED,
		new OrganizationMembershipChangedEvent(organizationId, session.user.id)
	);
}

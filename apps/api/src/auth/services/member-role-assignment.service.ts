/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	isStaticOrganizationRole,
	ORGANIZATION_ROLE,
	ORGANIZATION_ROLE_SEPARATOR,
	parseOrganizationRoles,
} from '@snapflow/organization-access';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { MEMBER_BASE_ROLE_COUNT } from '../../organization/constants/organization.constants';
import { OrganizationRole } from '../../organization/entities/organization-role.entity';
import { MEMBER_ACCESS_ERRORS } from '../../organization/exceptions/member-access.exception';
import { ORGANIZATION_MEMBERSHIP_ERRORS } from '../../organization/exceptions/organization-membership.exception';
import { countBaseRoles } from '../../organization/utils/organization-permissions.util';
import { OrganizationAccessService } from './organization-access.service';

function holdsOwnerRole(role: string): boolean {
	return parseOrganizationRoles(role).includes(ORGANIZATION_ROLE.OWNER);
}

@Injectable()
export class MemberRoleAssignmentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async assignableRole(
		context: OrganizationAuthContext,
		roles: readonly string[]
	): Promise<string> {
		const role = [...new Set(roles)].join(ORGANIZATION_ROLE_SEPARATOR);
		await this.assertAssignable(context, role);
		return role;
	}

	async assertAssignable(
		context: OrganizationAuthContext,
		role: string
	): Promise<void> {
		const names = parseOrganizationRoles(role);
		if (holdsOwnerRole(role)) {
			throw ORGANIZATION_MEMBERSHIP_ERRORS.ownerRoleDashboardOnly();
		}
		if (countBaseRoles(names) !== MEMBER_BASE_ROLE_COUNT) {
			throw ORGANIZATION_MEMBERSHIP_ERRORS.baseRoleRequired();
		}
		await this.assertCustomRolesExist(
			context.organizationId,
			names.filter((name) => !isStaticOrganizationRole(name))
		);
		if (!(await this.organizationAccess.credentialWithinOwn(context, role))) {
			throw ORGANIZATION_MEMBERSHIP_ERRORS.roleAboveOwn();
		}
	}

	async assertManageable(
		context: OrganizationAuthContext,
		role: string
	): Promise<void> {
		if (holdsOwnerRole(role)) {
			throw ORGANIZATION_MEMBERSHIP_ERRORS.ownerRoleDashboardOnly();
		}
		if (!(await this.organizationAccess.credentialWithinOwn(context, role))) {
			throw MEMBER_ACCESS_ERRORS.memberAboveOwn();
		}
	}

	private async assertCustomRolesExist(
		organizationId: string,
		names: readonly string[]
	): Promise<void> {
		if (names.length === 0) return;
		const found = await this.entityManager
			.fork()
			.find(
				OrganizationRole,
				{ organizationId, role: { $in: [...names] } },
				{ fields: ['role'] }
			);
		const known = new Set(found.map(({ role }) => role));
		const missing = names.filter((name) => !known.has(name));
		if (missing.length > 0) {
			throw ORGANIZATION_MEMBERSHIP_ERRORS.rolesNotFound(missing);
		}
	}
}

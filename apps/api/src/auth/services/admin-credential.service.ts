/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	type CredentialPermissions,
	SYSTEM_ADMIN_CREDENTIAL_PERMISSIONS,
} from '@snapflow/organization-access';
import type { Request } from 'express';
import {
	AUTH_CREDENTIAL_TYPES,
	isOrganizationAuthContext,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import {
	grantsPermission,
	type PermissionPair,
	permissionPairs,
} from '../../organization/utils/organization-permissions.util';
import { SystemRole } from '../../user/enums/system-role.enum';
import { AuthAddonService } from './auth-addon.service';
import { OrganizationAccessService } from './organization-access.service';

export function requestsSystemAdminPermission(
	permissions: CredentialPermissions
): boolean {
	return permissionPairs(permissions).some(isSystemAdminPair);
}

@Injectable()
export class AdminCredentialService {
	constructor(
		private readonly authAddonService: AuthAddonService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async hasSessionSecondFactor(request: Request): Promise<boolean> {
		const { authSession, user } = request;
		if (
			!authSession ||
			!isOrganizationAuthContext(user) ||
			user.credential.type !== AUTH_CREDENTIAL_TYPES.SESSION
		) {
			return false;
		}
		return this.authAddonService.hasVerifiedSecondFactor(
			authSession,
			request.headers
		);
	}

	async apiKeyGrants(
		context: OrganizationAuthContext,
		permissions: CredentialPermissions
	): Promise<boolean> {
		const required = permissionPairs(permissions);
		const { credential } = context;
		if (
			context.role !== SystemRole.ADMIN ||
			credential.type !== AUTH_CREDENTIAL_TYPES.API_KEY ||
			required.length === 0 ||
			!required.every(
				(pair) =>
					isSystemAdminPair(pair) &&
					grantsPermission(credential.permissions, pair)
			)
		) {
			return false;
		}
		const granted = await this.organizationAccess.grantedToContext(
			context,
			required
		);
		return granted.length === required.length;
	}

	async actsAsAdmin(
		request: Request,
		permissions: CredentialPermissions
	): Promise<boolean> {
		const { user } = request;
		if (!isOrganizationAuthContext(user) || user.role !== SystemRole.ADMIN) {
			return false;
		}
		if (user.credential.type === AUTH_CREDENTIAL_TYPES.API_KEY) {
			return this.apiKeyGrants(user, permissions);
		}
		return this.hasSessionSecondFactor(request);
	}
}

function isSystemAdminPair(pair: PermissionPair): boolean {
	return grantsPermission(SYSTEM_ADMIN_CREDENTIAL_PERMISSIONS, pair);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { OrganizationPermissions } from '@snapflow/organization-access';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { secretReferences } from '../../service/utils/env/env-resolution.util';
import { OrganizationAccessService } from './organization-access.service';

const ENV_VARS_READ: OrganizationPermissions = { env_vars: ['read'] };
const ENV_VARS_WRITE: OrganizationPermissions = { env_vars: ['write'] };
const SECRETS_USE: OrganizationPermissions = { secrets: ['use'] };

@Injectable()
export class EnvVarAccessService {
	constructor(private readonly organizationAccess: OrganizationAccessService) {}

	canRead(context: OrganizationAuthContext): Promise<boolean> {
		return this.organizationAccess.grantsAllToContext(context, ENV_VARS_READ);
	}

	async redact<Dto extends { env: string | null }>(
		context: OrganizationAuthContext,
		dto: Dto
	): Promise<Dto> {
		return (await this.canRead(context)) ? dto : { ...dto, env: null };
	}

	async assertWritable(
		context: OrganizationAuthContext,
		env: string | undefined
	): Promise<void> {
		if (env === undefined) return;
		if (
			!(await this.organizationAccess.grantsAllToContext(
				context,
				ENV_VARS_WRITE
			))
		) {
			throw new AccessDeniedException();
		}
	}

	async assertSecretsUsable(
		context: OrganizationAuthContext,
		saved: readonly string[],
		submitted: readonly (string | undefined)[]
	): Promise<void> {
		const referenced = new Set(saved.flatMap(secretReferences));
		const adds = submitted.some(
			(text) =>
				text !== undefined &&
				secretReferences(text).some((name) => !referenced.has(name))
		);
		if (
			adds &&
			!(await this.organizationAccess.grantsAllToContext(context, SECRETS_USE))
		) {
			throw new AccessDeniedException();
		}
	}
}

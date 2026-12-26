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
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ServiceTagService } from '../../service/services/configuration/service-tag.service';
import { type ComposeDto, toComposeDto } from '../dto/compose.dto';
import type { ComposeRecord } from '../types/compose-project.types';
import { ComposeService } from './compose.service';
import { ComposeFileCipher } from './compose-file-cipher.service';

const SERVICES_DEPLOY: OrganizationPermissions = { services: ['deploy'] };

@Injectable()
export class ComposePresenter {
	constructor(
		private readonly projects: ComposeService,
		private readonly files: ComposeFileCipher,
		private readonly tags: ServiceTagService,
		private readonly envVars: EnvVarAccessService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async present(
		authContext: OrganizationAuthContext,
		record: ComposeRecord
	): Promise<ComposeDto> {
		const [envReadable, deployable, tags] = await Promise.all([
			this.envVars.canRead(authContext),
			this.organizationAccess.grantsAllToContext(authContext, SERVICES_DEPLOY),
			this.tags.list(record.service.id),
		]);
		return {
			...toComposeDto(record, {
				env: this.projects.environment(record),
				composeFile: this.files.open(record),
				tags,
			}),
			...(!envReadable && { env: null, composeFile: null }),
			...(!deployable && { refreshToken: null }),
		};
	}
}

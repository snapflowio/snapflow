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
import {
	type ApplicationDto,
	type ApplicationSecrets,
	toApplicationDto,
} from '../dto/application.dto';
import {
	type ApplicationRecord,
	ApplicationService,
} from './application.service';

const HIDDEN_SECRETS = {
	env: null,
	buildArgs: null,
	buildSecrets: null,
	previewEnv: null,
	previewBuildArgs: null,
	previewBuildSecrets: null,
} as const satisfies Record<keyof ApplicationSecrets, null>;

const SERVICES_DEPLOY: OrganizationPermissions = { services: ['deploy'] };

@Injectable()
export class ApplicationPresenter {
	constructor(
		private readonly applications: ApplicationService,
		private readonly tags: ServiceTagService,
		private readonly envVars: EnvVarAccessService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async present(
		authContext: OrganizationAuthContext,
		record: ApplicationRecord
	): Promise<ApplicationDto> {
		const [envReadable, deployable, tags] = await Promise.all([
			this.envVars.canRead(authContext),
			this.organizationAccess.grantsAllToContext(authContext, SERVICES_DEPLOY),
			this.tags.list(record.service.id),
		]);
		const dto = toApplicationDto(
			record.service,
			record.application,
			this.applications.secrets(record),
			tags
		);
		return {
			...dto,
			...(!envReadable && HIDDEN_SECRETS),
			...(!deployable && { refreshToken: null }),
		};
	}
}

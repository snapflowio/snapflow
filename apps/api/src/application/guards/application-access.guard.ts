/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { ResourceRequest } from '../../common/guards/resource-access.guard';
import { isValidUuid } from '../../common/utils/uuid.util';
import { ProjectScopedAccessGuard } from '../../organization/guards/project-scoped-access.guard';
import { serviceLocation } from '../../organization/queries/project-location.query';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';
import { Application } from '../entities/application.entity';
import { ApplicationNotFoundException } from '../exceptions/application-not-found.exception';

@Injectable()
export class ApplicationAccessGuard extends ProjectScopedAccessGuard {
	protected async locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null> {
		const applicationId = request.params.applicationId;
		if (!isValidUuid(applicationId)) return null;
		const application = await this.entityManager.findOne(
			Application,
			{ service: applicationId },
			{ fields: ['service'] }
		);
		return application
			? serviceLocation(this.entityManager, applicationId)
			: null;
	}

	protected notFound(): ApplicationNotFoundException {
		return new ApplicationNotFoundException();
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotFoundException } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { ResourceRequest } from '../../common/guards/resource-access.guard';
import { ProjectScopedAccessGuard } from '../../organization/guards/project-scoped-access.guard';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';
import { DEPLOYMENT_ERRORS } from '../exceptions/deployment.exception';
import { rollbackLocation } from '../queries/deployment-location.query';

@Injectable()
export class RollbackAccessGuard extends ProjectScopedAccessGuard {
	protected locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null> {
		return rollbackLocation(this.entityManager, request.params.rollbackId);
	}

	protected notFound(): NotFoundException {
		return DEPLOYMENT_ERRORS.rollbackNotFound();
	}
}

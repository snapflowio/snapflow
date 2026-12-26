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
import { ProjectScopedAccessGuard } from '../../organization/guards/project-scoped-access.guard';
import { environmentLocation } from '../../organization/queries/project-location.query';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';
import { EnvironmentNotFoundException } from '../exceptions/environment-not-found.exception';

@Injectable()
export class EnvironmentAccessGuard extends ProjectScopedAccessGuard {
	protected locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null> {
		return environmentLocation(
			this.entityManager,
			request.params.environmentId
		);
	}

	protected notFound(): EnvironmentNotFoundException {
		return new EnvironmentNotFoundException();
	}
}

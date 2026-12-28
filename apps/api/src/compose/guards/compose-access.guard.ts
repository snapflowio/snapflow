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
import { Compose } from '../entities/compose.entity';
import { ComposeNotFoundException } from '../exceptions/compose-not-found.exception';

@Injectable()
export class ComposeAccessGuard extends ProjectScopedAccessGuard {
	protected async locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null> {
		const { composeId } = request.params;
		if (!isValidUuid(composeId)) return null;
		const compose = await this.entityManager.findOne(
			Compose,
			{ service: composeId },
			{ fields: ['service'] }
		);
		return compose ? serviceLocation(this.entityManager, composeId) : null;
	}

	protected notFound(): ComposeNotFoundException {
		return new ComposeNotFoundException();
	}
}

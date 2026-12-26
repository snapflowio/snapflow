/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass } from '@mikro-orm/core';
import type { ResourceRequest } from '../../common/guards/resource-access.guard';
import { isValidUuid } from '../../common/utils/uuid.util';
import { ProjectScopedAccessGuard } from '../../organization/guards/project-scoped-access.guard';
import { serviceLocation } from '../../organization/queries/project-location.query';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';

interface ServiceChild {
	id: string;
	serviceId: string | null;
}

export abstract class ServiceChildAccessGuard extends ProjectScopedAccessGuard {
	protected abstract readonly entity: EntityClass<ServiceChild>;
	protected abstract readonly param: string;

	protected async locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null> {
		const id = request.params[this.param];
		if (!isValidUuid(id)) return null;
		const child = await this.entityManager.findOne(
			this.entity,
			{ id },
			{ fields: ['serviceId'], disableIdentityMap: true }
		);
		return child?.serviceId
			? serviceLocation(this.entityManager, child.serviceId)
			: null;
	}
}

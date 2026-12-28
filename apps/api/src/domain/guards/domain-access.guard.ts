/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type NotFoundException } from '@nestjs/common';
import type { ResourceRequest } from '../../common/guards/resource-access.guard';
import { isValidUuid } from '../../common/utils/uuid.util';
import { sandboxLocation } from '../../organization/queries/project-location.query';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';
import { ServiceChildAccessGuard } from '../../service/guards/service-child-access.guard';
import { Domain } from '../entities/domain.entity';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';

@Injectable()
export class DomainAccessGuard extends ServiceChildAccessGuard {
	protected readonly entity = Domain;
	protected readonly param = 'domainId';

	protected override async locate(
		request: ResourceRequest
	): Promise<ScopedProjectLocation | null> {
		const { domainId } = request.params;
		if (!isValidUuid(domainId)) return null;
		const domain = await this.entityManager.findOne(
			Domain,
			{ id: domainId },
			{ fields: ['sandboxId'], disableIdentityMap: true }
		);
		return domain?.sandboxId
			? sandboxLocation(this.entityManager, domain.sandboxId)
			: super.locate(request);
	}

	protected notFound(): NotFoundException {
		return DOMAIN_ERRORS.notFound();
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type NotFoundException } from '@nestjs/common';
import {
	ResourceAccessGuard,
	type ResourceRequest,
} from '../../common/guards/resource-access.guard';
import { isValidUuid } from '../../common/utils/uuid.util';
import { Destination } from '../entities/destination.entity';
import { DESTINATION_ERRORS } from '../exceptions/destination.exception';

@Injectable()
export class DestinationAccessGuard extends ResourceAccessGuard {
	constructor(private readonly entityManager: EntityManager) {
		super();
	}

	protected async organizationIdOf({
		params: { destinationId },
	}: ResourceRequest): Promise<string | null> {
		if (!isValidUuid(destinationId)) return null;
		const destination = await this.entityManager.findOne(
			Destination,
			{ id: destinationId },
			{ fields: ['organizationId'], disableIdentityMap: true }
		);
		return destination?.organizationId ?? null;
	}

	protected notFound(): NotFoundException {
		return DESTINATION_ERRORS.notFound();
	}
}

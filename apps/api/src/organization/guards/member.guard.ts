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
import { Member } from '../entities/member.entity';
import { MEMBER_ACCESS_ERRORS } from '../exceptions/member-access.exception';

@Injectable()
export class MemberGuard extends ResourceAccessGuard {
	constructor(private readonly entityManager: EntityManager) {
		super();
	}

	protected async organizationIdOf(
		request: ResourceRequest
	): Promise<string | null> {
		const member = await this.entityManager
			.fork()
			.findOne(
				Member,
				{ id: request.params.memberId },
				{ fields: ['organizationId'] }
			);
		return member?.organizationId ?? null;
	}

	protected notFound(): NotFoundException {
		return MEMBER_ACCESS_ERRORS.memberNotFound();
	}
}

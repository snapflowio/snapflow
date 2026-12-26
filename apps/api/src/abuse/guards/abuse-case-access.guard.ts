/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import {
	ResourceAccessGuard,
	type ResourceRequest,
} from '../../common/guards/resource-access.guard';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import {
	sandboxLocation,
	serviceLocation,
} from '../../organization/queries/project-location.query';
import { MemberAccessService } from '../../organization/services/member-access.service';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';
import { usageAttribution } from '../../usage/queries/usage-attribution.query';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { AbuseErrorCode } from '../constants/abuse.constants';
import { AbuseCase } from '../entities/abuse-case.entity';

const READ_METHOD = 'GET';

@Injectable()
export class AbuseCaseAccessGuard extends ResourceAccessGuard {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService,
		private readonly organizationAccess: OrganizationAccessService
	) {
		super();
	}

	protected async organizationIdOf(
		{ params: { caseId }, method }: ResourceRequest,
		authContext: OrganizationAuthContext
	): Promise<string | null> {
		if (!isValidUuid(caseId)) return null;
		const { organizationId } = authContext;
		const abuseCase = await this.entityManager.findOne(
			AbuseCase,
			{ id: caseId, organizationId },
			{ fields: ['ownerKind', 'ownerId'], disableIdentityMap: true }
		);
		if (!abuseCase) return null;
		const granted = await this.organizationAccess.grantedToContext(
			authContext,
			[
				{
					resource:
						abuseCase.ownerKind === WorkloadOwnerKind.SANDBOX
							? 'sandboxes'
							: 'services',
					action: method === READ_METHOD ? 'read' : 'write',
				},
			]
		);
		if (granted.length === 0) return null;
		const location = await this.locate(abuseCase);
		const reachable = location
			? await this.memberAccess.allows(authContext, location)
			: await this.memberAccess.reachesOutsideProjects(authContext);
		return reachable ? organizationId : null;
	}

	protected notFound(): NotFoundException {
		return new NotFoundException(
			apiError(AbuseErrorCode.CASE_NOT_FOUND, 'The abuse case does not exist.')
		);
	}

	private async locate(
		abuseCase: Pick<AbuseCase, 'ownerKind' | 'ownerId'>
	): Promise<ScopedProjectLocation | null> {
		const { sandboxId, serviceId } = await usageAttribution(
			this.entityManager,
			abuseCase
		);
		if (sandboxId) return sandboxLocation(this.entityManager, sandboxId);
		return serviceId ? serviceLocation(this.entityManager, serviceId) : null;
	}
}

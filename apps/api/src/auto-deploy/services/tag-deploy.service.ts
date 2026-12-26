/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { SERVICE_BULK_LIMITS } from '@snapflow/schemas/service/constants/service-bulk.constants';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { intersectIds } from '../../organization/utils/project-scope.util';
import { Service } from '../../service/entities/service.entity';
import { ServiceTag } from '../../service/entities/service-tag.entity';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { Tag } from '../../tag/entities/tag.entity';
import { TagNotFoundException } from '../../tag/exceptions/tag-not-found.exception';
import { AUTO_DEPLOY_TITLES } from '../constants/auto-deploy.constants';
import { AUTO_DEPLOY_ERRORS } from '../exceptions/auto-deploy.exception';

@Injectable()
export class TagDeployService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService,
		private readonly actions: ServiceActionService
	) {}

	async deploy(
		authContext: OrganizationAuthContext,
		tagName: string
	): Promise<Deployment[]> {
		const services = await this.taggedServices(authContext, tagName);
		const origin = credentialOrigin(authContext.credential);
		return this.entityManager.transactional(async (manager) => {
			const deployments: Deployment[] = [];
			for (const service of services) {
				deployments.push(
					await this.actions.enqueueFor(
						manager,
						service,
						DeploymentKind.DEPLOY,
						{ title: AUTO_DEPLOY_TITLES.byTag(tagName) },
						origin
					)
				);
			}
			return deployments;
		});
	}

	private async taggedServices(
		authContext: OrganizationAuthContext,
		name: string
	): Promise<Service[]> {
		const { organizationId } = authContext;
		const tag = await this.entityManager.findOne(Tag, { organizationId, name });
		if (!tag) throw new TagNotFoundException();
		const links = await this.entityManager.find(ServiceTag, { tagId: tag.id });
		const serviceIds = intersectIds([
			links.map(({ serviceId }) => serviceId),
			await this.memberAccess.scopedServiceIds(authContext),
		]);
		const services = await this.entityManager.find(
			Service,
			{
				id: { $in: serviceIds ?? [] },
				organizationId,
				kind: { $in: [ServiceKind.APPLICATION, ServiceKind.COMPOSE] },
			},
			{
				orderBy: { id: QueryOrder.ASC },
				limit: SERVICE_BULK_LIMITS.MAXIMUM_SERVICES + 1,
			}
		);
		if (services.length === 0) throw AUTO_DEPLOY_ERRORS.noTaggedServices();
		if (services.length > SERVICE_BULK_LIMITS.MAXIMUM_SERVICES) {
			throw AUTO_DEPLOY_ERRORS.tooManyTaggedServices();
		}
		return services;
	}
}

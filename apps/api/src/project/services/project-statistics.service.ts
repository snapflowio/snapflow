/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { Environment } from '../../environment/entities/environment.entity';
import {
	environmentSandboxCounts,
	totalSandboxes,
} from '../../environment/queries/environment-sandbox.query';
import { projectEnvironments } from '../../organization/queries/project-location.query';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type ProjectScope,
	scopeAllows,
	scopedProjectIds,
} from '../../organization/utils/project-scope.util';
import type { ProjectStatisticsDto } from '../dto/project-statistics.dto';
import { Project } from '../entities/project.entity';
import {
	deploymentCounts,
	serviceCounts,
} from '../queries/project-statistics.query';

const DEPLOYMENT_WINDOW_DAYS = 7;
const DEPLOYMENT_WINDOW_MILLISECONDS =
	DEPLOYMENT_WINDOW_DAYS * MILLISECONDS_PER_DAY;

@Injectable()
export class ProjectStatisticsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService
	) {}

	async statistics(
		authContext: OrganizationAuthContext
	): Promise<ProjectStatisticsDto> {
		const { organizationId } = authContext;
		const [scope, serviceIds] = await Promise.all([
			this.memberAccess.scopeOf(authContext),
			this.memberAccess.scopedServiceIds(authContext),
		]);
		const projectIds = scopedProjectIds(scope);
		const recentSince = new Date(Date.now() - DEPLOYMENT_WINDOW_MILLISECONDS);
		const previousSince = new Date(
			recentSince.getTime() - DEPLOYMENT_WINDOW_MILLISECONDS
		);
		const [projects, environments, services, sandboxes, deployments] =
			await Promise.all([
				this.entityManager.count(Project, {
					organizationId,
					...(projectIds && { id: { $in: projectIds } }),
				}),
				this.environmentCount(organizationId, scope),
				serviceCounts(this.entityManager, organizationId, serviceIds),
				environmentSandboxCounts(
					this.entityManager,
					organizationId,
					projectIds,
					scope
				),
				deploymentCounts(this.entityManager, organizationId, serviceIds, {
					recentSince,
					previousSince,
				}),
			]);
		return {
			projects,
			environments,
			services,
			sandboxes: totalSandboxes(sandboxes),
			deployments,
		};
	}

	private async environmentCount(
		organizationId: string,
		scope: ProjectScope
	): Promise<number> {
		const projectIds = scopedProjectIds(scope);
		if (!projectIds) {
			return this.entityManager.count(Environment, { organizationId });
		}
		const environments = await projectEnvironments(
			this.entityManager,
			organizationId,
			projectIds
		);
		return environments.filter((environment) => scopeAllows(scope, environment))
			.length;
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { Service } from '../../service/entities/service.entity';
import type { UpdateEnvironmentDto } from '../dto/environment.dto';
import type { Environment } from '../entities/environment.entity';
import { ENVIRONMENT_ERRORS } from '../exceptions/environment-rule.exception';
import { changeDeployTarget } from './deploy-target.util';

type EnvironmentTargetChange = Pick<
	UpdateEnvironmentDto,
	'deployTarget' | 'machineId' | 'placement'
>;

export async function applyDeployTarget(
	manager: EntityManager,
	environment: Environment,
	{ deployTarget, machineId, placement }: EnvironmentTargetChange,
	scope: ProjectScope
): Promise<void> {
	if (
		deployTarget === undefined &&
		machineId === undefined &&
		placement === undefined
	) {
		return;
	}
	await assertFollowersInScope(manager, environment, scope);
	if (placement !== undefined) environment.placement = placement;
	const next = await changeDeployTarget(
		manager,
		environment.organizationId,
		environment,
		{ deployTarget, machineId }
	);
	environment.deployTarget = next.deployTarget ?? environment.deployTarget;
	environment.machineId = next.machineId;
	environment.acceptsContainerIsolation = next.acceptsContainerIsolation;
}

async function assertFollowersInScope(
	manager: EntityManager,
	{ id, projectId }: Environment,
	scope: ProjectScope
): Promise<void> {
	if (scope.unrestricted) return;
	const followers = await manager.find(
		Service,
		{ environmentId: id, deployTargetOverride: null },
		{ fields: ['id'] }
	);
	const reachable = followers.every((service) =>
		scopeAllows(scope, {
			projectId,
			environmentId: id,
			serviceId: service.id,
		})
	);
	if (!reachable) throw ENVIRONMENT_ERRORS.servicesOutOfReach();
}
